import React, { useMemo, useState } from "react";
import { ArrowLeft, Flame, Minus, Plus } from "lucide-react";
import { api } from "../api.js";
import { cn } from "../lib/utils.js";
import { Button } from "../components/ui/button.jsx";
import { Badge } from "../components/ui/badge.jsx";
import { Input } from "../components/ui/input.jsx";
import { Dialog, DialogTitle } from "../components/ui/dialog.jsx";

export default function OrderView({
  order, menu, categories, currency,
  printKot, printReceipt,
  onOrderChange, onDone, onError,
}) {
  const fired = order.items.filter((r) => r.kot_status !== "Pending");
  const [cart, setCart] = useState(
    order.items
      .filter((r) => r.kot_status === "Pending")
      .map((r) => ({
        item_code: r.item, item_name: r.item_name, qty: r.qty, rate: r.rate,
        notes: r.notes || "", kitchen_station: r.kitchen_station,
      }))
  );
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("All");
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);

  const hasUncategorized = useMemo(() => menu.some((m) => !m.category), [menu]);
  const pills = useMemo(
    () => ["All", ...categories, ...(hasUncategorized ? ["Other"] : [])],
    [categories, hasUncategorized]
  );

  const filteredMenu = useMemo(() => {
    const q = search.toLowerCase();
    return menu.filter((m) => {
      const inCat = cat === "All" || (m.category || "Other") === cat;
      return inCat && m.item_name?.toLowerCase().includes(q);
    });
  }, [menu, search, cat]);

  const firedTotal = fired.reduce((s, r) => s + r.amount, 0);
  const cartTotal = cart.reduce((s, r) => s + r.qty * r.rate, 0);
  const grandTotal = firedTotal + cartTotal;
  const fmt = (n) => `${currency || ""} ${Number(n).toFixed(2)}`.trim();

  const addItem = (m) =>
    setCart((c) => {
      const i = c.findIndex((r) => r.item_code === m.item_code);
      if (i >= 0) return c.map((r, j) => (j === i ? { ...r, qty: r.qty + 1 } : r));
      return [...c, { item_code: m.item_code, item_name: m.item_name, qty: 1, rate: m.rate, notes: "", kitchen_station: m.kitchen_station }];
    });

  const bumpQty = (i, d) =>
    setCart((c) => c.map((r, j) => (j === i ? { ...r, qty: r.qty + d } : r)).filter((r) => r.qty > 0));

  const persistCart = async () => api.updateItems(order.name, cart);

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); } catch (e) { onError(e.message); } finally { setBusy(false); }
  };

  const fire = () =>
    run(async () => {
      await persistCart();
      const { order: updated, tickets } = await api.fireKot(order.name);
      if (printKot) tickets.forEach((t) => printDoc("KOT Ticket", t, "KOT Thermal"));
      onOrderChange(updated);
      setCart([]);
    });

  const settle = (payments) =>
    run(async () => {
      if (cart.length) await persistCart();
      await api.settle(order.name, payments);
      if (printReceipt) printDoc("Restaurant Order", order.name, "Receipt Thermal");
      onDone();
    });

  return (
    <div className="flex h-full">
      {/* menu */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="space-y-3 border-b border-border bg-card p-3">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search menu…" />
          <div className="flex gap-2 overflow-x-auto pb-0.5">
            {pills.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={cn(
                  "shrink-0 rounded-full border px-3.5 py-1 text-xs font-medium transition-colors",
                  cat === c
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:text-foreground"
                )}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto p-3 sm:grid-cols-3 xl:grid-cols-4">
          {filteredMenu.map((m) => (
            <button
              key={m.item_code}
              onClick={() => addItem(m)}
              className="flex flex-col rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-colors hover:border-primary/50 active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="text-sm font-medium leading-tight">{m.item_name}</span>
              {m.category && (
                <span className="mt-0.5 text-[11px] text-muted-foreground">{m.category}</span>
              )}
              <span className="num mt-auto pt-2 text-sm font-semibold text-primary">{fmt(m.rate)}</span>
            </button>
          ))}
          {!filteredMenu.length && (
            <div className="col-span-full py-10 text-center text-sm text-muted-foreground">
              {menu.length
                ? "Nothing matches this search / category."
                : "No menu items. Add rows to an enabled Restaurant Menu in the Desk."}
            </div>
          )}
        </div>
      </div>

      {/* ticket */}
      <div className="flex w-[380px] shrink-0 flex-col border-l border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <div className="font-semibold">Table {order.table?.replace("TBL-", "")}</div>
            <div className="num text-xs text-muted-foreground">{order.name}</div>
          </div>
          <Button variant="ghost" size="sm" onClick={onDone}>
            <ArrowLeft size={14} /> Floor
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-1">
          {fired.map((r) => (
            <Line key={r.name} name={r.item_name} qty={r.qty} amount={fmt(r.amount)} tag={r.kot_status} locked />
          ))}
          {cart.map((r, i) => (
            <Line key={i} name={r.item_name} qty={r.qty} amount={fmt(r.qty * r.rate)}
              onMinus={() => bumpQty(i, -1)} onPlus={() => bumpQty(i, 1)} />
          ))}
          {!fired.length && !cart.length && (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Tap menu items to start the order.
            </div>
          )}
        </div>

        <div className="border-t border-border p-4">
          <div className="mb-3 flex justify-between text-lg font-semibold">
            <span>Total</span>
            <span className="num">{fmt(grandTotal)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={!cart.length || busy} onClick={fire}>
              <Flame size={15} /> Fire
            </Button>
            <Button
              variant="outline"
              className="border-primary text-primary hover:bg-primary/10"
              disabled={grandTotal <= 0 || busy}
              onClick={() => setPaying(true)}
            >
              Settle {fmt(grandTotal)}
            </Button>
          </div>
          <Button
            variant="destructive"
            size="sm"
            className="mt-2 w-full"
            disabled={busy}
            onClick={() => run(async () => { await api.cancelOrder(order.name); onDone(); })}
          >
            Cancel order
          </Button>
        </div>
      </div>

      <PayModal
        open={paying}
        total={grandTotal}
        fmt={fmt}
        busy={busy}
        onClose={() => setPaying(false)}
        onConfirm={settle}
      />
    </div>
  );
}

function Line({ name, qty, amount, tag, locked, onMinus, onPlus }) {
  const tagVariant = tag === "Ready" ? "success" : tag === "Fired" ? "warning" : "default";
  return (
    <div className="flex items-center gap-2 border-b border-border/60 py-2 last:border-0">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm">{name}</div>
        {tag && <Badge variant={tagVariant} className="mt-0.5">{tag}</Badge>}
      </div>
      {locked ? (
        <span className="num text-sm text-muted-foreground">×{qty}</span>
      ) : (
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={onMinus}><Minus size={13} /></Button>
          <span className="num w-6 text-center text-sm">{qty}</span>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={onPlus}><Plus size={13} /></Button>
        </div>
      )}
      <span className="num w-20 text-right text-sm">{amount}</span>
    </div>
  );
}

function PayModal({ open, total, fmt, busy, onClose, onConfirm }) {
  const [mode, setMode] = useState("Cash");
  const [amount, setAmount] = useState("");
  const value = amount === "" ? total : Number(amount);
  const change = value - total;

  return (
    <Dialog open={open} onClose={onClose}>
      <DialogTitle>Settle order</DialogTitle>
      <div className="mb-3 flex gap-2">
        {["Cash", "Credit Card", "Bank Draft"].map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={cn(
              "flex-1 rounded-lg border px-2 py-2 text-sm transition-colors",
              mode === m ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
            )}
          >
            {m}
          </button>
        ))}
      </div>
      <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Amount tendered
      </label>
      <Input
        type="number"
        inputMode="decimal"
        placeholder={total.toFixed(2)}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="num mb-2 h-14 text-2xl"
      />
      <div className="mb-4 flex justify-between text-sm text-muted-foreground">
        <span>Due {fmt(total)}</span>
        <span className={change < 0 ? "text-destructive" : "text-free"}>
          {change < 0 ? `Short ${fmt(-change)}` : `Change ${fmt(change)}`}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onClose}>Back</Button>
        <Button disabled={busy || change < 0} onClick={() => onConfirm([{ mode_of_payment: mode, amount: value }])}>
          Confirm payment
        </Button>
      </div>
    </Dialog>
  );
}

function printDoc(doctype, name, format) {
  const params = new URLSearchParams({
    doctype, name, format,
    no_letterhead: "1",
    trigger_print: "1",
  });
  window.open(`/printview?${params}`, "_blank", "width=420,height=600");
}
