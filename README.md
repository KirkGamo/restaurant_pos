# Restaurant POS (`restaurant_pos`)

A standalone Frappe app for dine-in restaurant service: floor and table
management, order taking with per-station KOT routing, a realtime kitchen
display, 80mm thermal printing for KOTs and receipts, shift-based cash
reconciliation, and a deferred accounting integration — flip one setting to
start generating Sales Invoices or POS Invoices.

Designed to install alongside `qgc_erp` (or any ERPNext v15 site) without
modifying it. Frontend is a Vite + React + Tailwind SPA served at
`/restaurant-pos` on the same site (session auth, no tokens, no CORS).

## Features

- **Floor plan** — floors and tables with live status (Available / Occupied /
  Billed / Reserved); tap a table to open or resume its order
- **Order taking** — menu grid with search, editable cart; fired lines lock
  and show live kitchen status (Fired / Ready)
- **KOT routing** — firing an order creates one KOT Ticket per kitchen
  station for the pending lines
- **Kitchen display** — open tickets per station with Start/Ready bumps;
  fully-ready tickets auto-complete and leave the pass
- **Realtime** — socket.io updates for the floor, kitchen, and open orders,
  with a 30s poll as a safety net when the socket is down
- **Thermal printing** — `KOT Thermal` and `Receipt Thermal` print formats
  sized for 80mm paper; per-feature toggles open the browser print dialog on
  fire / settle. Receipt header and footer text are configurable in settings
- **Shifts** — open with a cash float, settle orders only inside an open
  shift, close with a counted-cash reconciliation (expected cash is computed
  from recorded settlements by Mode of Payment type)
- **Deferred accounting** — orders persist their payments either way;
  `invoice_mode` decides whether settling also creates a submitted
  Sales Invoice / POS Invoice and links it back to the order

## Architecture

```
restaurant_pos/
├── restaurant_pos/                      # Python package
│   ├── hooks.py                         # website route, install hooks
│   ├── api.py                           # whitelisted endpoints (the POS API)
│   ├── install.py                       # roles + seed data on install
│   ├── restaurant_pos/                  # module
│   │   ├── doctype/                     # domain DocTypes
│   │   └── print_format/                # KOT Thermal, Receipt Thermal
│   └── www/restaurant-pos.{html,py}     # serves the built SPA (session auth)
└── frontend/                            # Vite + React + Tailwind SPA
    └── builds into restaurant_pos/public/frontend (fixed filenames)
```

| DocType                  | Purpose                                            |
|--------------------------|----------------------------------------------------|
| Restaurant POS Settings  | Single. Invoice mode, print toggles, receipt text  |
| Restaurant Floor / Table | Room layout; tables carry live status + order link |
| Kitchen Station          | KOT routing target (grill, bar, …)                 |
| Restaurant Menu (+item)  | Menu rows: Item link, rate, course, station        |
| Restaurant Order (+item, +payment) | The live order; payments persisted on settle |
| KOT Ticket (+item)       | Per-station ticket; drives the kitchen view        |
| POS Shift                | Cashier session with cash reconciliation           |

## Install

```bash
cd ~/frappe-bench
bench get-app git@github.com:<you>/restaurant_pos.git
bench --site yoursite.local install-app restaurant_pos

cd apps/restaurant_pos/frontend
yarn && yarn build

bench --site yoursite.local migrate
```

Open `https://yoursite.local/restaurant-pos` while logged in. Guests are
redirected to `/login?redirect-to=/restaurant-pos`.

## Setup checklist

1. **Restaurant POS Settings** — set *Default Customer*; leave *Invoice
   Mode* = `Record Only` until the accounting decision is made. Optionally
   enable *Print KOT on Fire* / *Print Receipt on Settle* and fill the
   receipt header/footer.
2. Create **Kitchen Stations** (install seeds "Main Kitchen").
3. Create **Restaurant Floors** and **Restaurant Tables**.
4. Create an enabled **Restaurant Menu**; each row links an ERPNext `Item`
   with a rate and a kitchen station.
5. Assign roles: `Restaurant Manager`, `Restaurant Cashier`, `Kitchen Staff`.
6. **On every POS/kitchen terminal:** allow browser pop-ups for the site
   origin (printing opens print-dialog windows), and set the thermal
   printer's paper size to 80 mm / receipt with no margins at OS level.

## Service flow

Open shift (cash float) → tap table → add items → **Fire to kitchen**
(KOT per station; prints if enabled) → kitchen bumps items Ready → **Settle**
(refused without an open shift; payments recorded; receipt prints if
enabled; invoice created per `invoice_mode`) → close shift (counted cash vs
expected, difference stored on the POS Shift doc).

## Development

```bash
# terminal 1
bench start                       # web port comes from the Procfile, not
                                  # common_site_config.json — check:
                                  # grep serve Procfile

# terminal 2
cd apps/restaurant_pos/frontend
yarn dev                          # Vite on :8080, proxies /api /assets
                                  # /files /login /printview /socket.io
                                  # to the bench with an explicit Host
                                  # header for site resolution
```

Dev-loop notes (learned the hard way):

- The Vite proxy target port must match the **Procfile's** `bench serve
  --port`, and each proxied route sends `Host: <sitename>` so Frappe
  resolves the right site.
- `base` in `vite.config.js` is applied only on build; dev serves from `/`.
- CSRF: the production page injects `window.csrf_token`; in dev, set
  `bench --site <site> set-config ignore_csrf 1` (dev sites only, never
  production).
- Log in once at `http://localhost:8080/login` so the session cookie exists
  on the dev origin.
- Werkzeug hot-reloads Python on save; Vite hot-reloads the SPA. DocType
  JSON changes always need `bench migrate` (+ `clear-cache` for the
  Settings single, which is served from cache).
- Print formats are standard docs: they re-import on migrate only when the
  file's `modified` timestamp is newer than the DB copy.
- Print-format Jinja is sandboxed: use `frappe.db.get_value`,
  `frappe.get_doc`, `frappe.utils.*`; `frappe.defaults` is not available.

## Deferred decisions

Deliberate deferrals, recorded so they stay decisions rather than surprises:

- **Invoice mode is `Record Only`.** No GL/stock impact until flipped to
  Sales Invoice (`is_pos=1`, optional update_stock) or POS Invoice (needs a
  POS Profile; mind coexistence with any other POS app writing POS Invoices
  on the same site).
- **Taxes apply at invoice time only.** Order totals in the POS are net. If
  live tax display on the ticket is needed, extend
  `RestaurantOrder.validate`.
- **Printing is browser-mediated** (print dialog per ticket/receipt). True
  silent ESC/POS printing to network kitchen printers needs raw printing +
  QZ Tray or a print server — do when real hardware exists.
- **Shift reconciliation counts settlements only.** Pay-ins/pay-outs (petty
  cash from the drawer) are not modeled yet.
- **Receipts are renderings, not stored artifacts.** Header/footer changes
  affect reprints of old orders. For immutable numbered receipts
  (compliance), flip to invoice mode and print the invoice — the receipt
  already shows the linked invoice number when one exists.
- **Naming series have gaps.** Frappe consumes a number per insert attempt,
  including failed ones. Cosmetic; a gapless series is a different naming
  strategy, only worth it against a hard audit requirement.

## Roadmap candidates

Order modifiers (notes exist; structured add-ons/sizes don't), table
transfer/merge, daily sales summary, socket-driven KDS sound alerts, silent
printing. Priority to be decided by friction from real service simulation.