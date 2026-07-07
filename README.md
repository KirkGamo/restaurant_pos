# Restaurant POS (`restaurant_pos`)

A standalone Frappe app providing a dine-in restaurant POS: floor/table
management, order taking, KOT (Kitchen Order Ticket) routing to kitchen
stations, a touch-first React front end served at `/restaurant-pos`, and a
deferred accounting integration (flip a setting to start generating
Sales Invoices or POS Invoices).

Designed to be installed alongside `qgc_erp` (or any ERPNext site) without
modifying it.

## Architecture

```
restaurant_pos/
├── restaurant_pos/                  # Python package
│   ├── hooks.py                     # website route, install hooks
│   ├── api.py                       # whitelisted endpoints (the POS API)
│   ├── install.py                   # roles + seed data on install
│   ├── restaurant_pos/doctype/      # domain DocTypes
│   └── www/restaurant-pos.{html,py} # serves the built SPA (session auth)
└── frontend/                        # Vite + React + Tailwind SPA
    └── builds into restaurant_pos/public/frontend (fixed filenames)
```

DocTypes:

| DocType                 | Purpose                                          |
|-------------------------|--------------------------------------------------|
| Restaurant POS Settings | Single. Default customer, invoice mode, taxes    |
| Restaurant Floor        | Floors/sections                                  |
| Restaurant Table        | Table, seats, live status, current order link    |
| Kitchen Station         | KOT routing target (grill, bar, ...)             |
| Restaurant Menu (+item) | Menu with per-item rate override + station       |
| Restaurant Order (+item)| The live order; converts to invoice on settle    |
| KOT Ticket (+item)      | Per-station ticket; drives the kitchen view      |

## Install

```bash
cd ~/frappe-bench
bench get-app /path/to/restaurant_pos     # or your git remote
bench --site yoursite.local install-app restaurant_pos

# build the SPA once (and after frontend changes)
cd apps/restaurant_pos/frontend
yarn && yarn build

bench --site yoursite.local migrate
```

Open `https://yoursite.local/restaurant-pos` while logged in.
Guests are redirected to `/login?redirect-to=/restaurant-pos`.

### Frontend dev loop

```bash
cd apps/restaurant_pos/frontend
yarn dev          # Vite on :8080, proxies /api + /assets to bench :8000
```

## Setup checklist

1. **Restaurant POS Settings** → set *Default Customer* (e.g. "Walk-in
   Customer") and leave *Invoice Mode* = `Record Only` for now.
2. Create **Kitchen Stations** (install seeds "Main Kitchen").
3. Create **Restaurant Floors** and **Restaurant Tables**.
4. Create a **Restaurant Menu**, add rows linking ERPNext `Item`s, set
   rates and a kitchen station per row, tick *Enabled*.
5. Assign roles: `Restaurant Manager`, `Restaurant Cashier`, `Kitchen Staff`.

## Deciding accounting later

`Restaurant POS Settings.invoice_mode`:

- **Record Only** (default) — settling marks the order Paid and frees the
  table. No GL impact. Safe while you decide.
- **Sales Invoice** — settling creates a submitted `Sales Invoice`
  (`is_pos=1`, update_stock per settings) with the tendered payments.
- **POS Invoice** — settling creates a `POS Invoice` against the configured
  POS Profile (use if you want ERPNext's closing/consolidation flow).

Orders keep a link to the created invoice either way, so you can backfill
nothing — history stays intact when you flip the switch.

## Integrating with qgc_erp

Nothing in `qgc_erp` needs patching. If you later want cross-app behavior
(e.g. your `erp_ai` assistant answering "how many covers tonight?"), query
`Restaurant Order` / `KOT Ticket` via ORM or add `doc_events` in qgc_erp's
hooks pointing at these DocTypes.

## Realtime

Order/KOT mutations publish `restaurant_pos:update` via
`frappe.publish_realtime`. The SPA currently polls (5s in kitchen view) for
simplicity; wiring frappe's socket.io client into the SPA is a drop-in
upgrade — the server side already emits.
