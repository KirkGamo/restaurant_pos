import React, { useMemo, useState } from "react";
import { api } from "../api.js";

export default function OrderView({ order, menu, currency, printKot, printReceipt, onOrderChange, onDone, onError }) {
  // fired lines are locked; pending lines are the editable cart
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
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);

  const filteredMenu = useMemo(
    () => menu.filter((m) => m.item_name?.toLowerCase().includes(search.toLowerCase())),
    [menu, search]
  );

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
      <div className="flex min-w-0 flex-1 flex-col border-r border-line">
        <div className="p-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search menu…"
            className="w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-paper placeholder-dim outline-none focus:border-flame"
          />
        </div>
        <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto px-3 pb-3 sm:grid-cols-3 xl:grid-cols-4">
          {filteredMenu.map((m) => (
            <button
              key={m.item_code}
              onClick={() => addItem(m)}
              className="flex flex-col rounded-xl border border-line bg-panel p-3 text-left hover:border-flame/60 active:scale-[.98]"
            >
              <span className="text-sm font-medium leading-tight">{m.item_name}</span>
              <span className="num mt-auto pt-2 text-flame">{fmt(m.rate)}</span>
            </button>
          ))}
          {!filteredMenu.length && (
            <div className="col-span-full py-10 text-center text-dim">
              No menu items. Add rows to an enabled Restaurant Menu in the Desk.
            </div>
          )}
        </div>
      </div>

      {/* ticket */}
      <div className="flex w-[380px] shrink-0 flex-col bg-panel">
        <div className="flex items-baseline justify-between border-b border-line px-4 py-3">
          <div>
            <div className="font-semibold">Table {order.table?.replace("TBL-", "")}</div>
            <div className="num text-xs text-dim">{order.name}</div>
          </div>
          <button className="text-sm text-dim underline" onClick={onDone}>Back to floor</button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
          {fired.map((r) => (
            <Line key={r.name} name={r.item_name} qty={r.qty} amount={fmt(r.amount)}
              tag={r.kot_status} locked />
          ))}
          {cart.map((r, i) => (
            <Line key={i} name={r.item_name} qty={r.qty} amount={fmt(r.qty * r.rate)}
              onMinus={() => bumpQty(i, -1)} onPlus={() => bumpQty(i, 1)} />
          ))}
          {!fired.length && !cart.length && (
            <div className="py-10 text-center text-sm text-dim">Tap menu items to start the order.</div>
          )}
        </div>

        <div className="border-t border-line p-4">
          <div className="mb-3 flex justify-between text-lg font-semibold">
            <span>Total</span><span className="num">{fmt(grandTotal)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={!cart.length || busy}
              onClick={fire}
              className="rounded-lg bg-flame py-3 font-semibold text-ink disabled:opacity-40"
            >
              Fire to kitchen
            </button>
            <button
              disabled={grandTotal <= 0 || busy}
              onClick={() => setPaying(true)}
              className="rounded-lg border border-flame py-3 font-semibold text-flame disabled:opacity-40"
            >
              Settle {fmt(grandTotal)}
            </button>
          </div>
          <button
            disabled={busy}
            onClick={() => run(async () => { await api.cancelOrder(order.name); onDone(); })}
            className="mt-2 w-full py-2 text-sm text-dim underline"
          >
            Cancel order
          </button>
        </div>
      </div>

      {paying && (
        <PayModal total={grandTotal} fmt={fmt} busy={busy}
          onClose={() => setPaying(false)} onConfirm={settle} />
      )}
    </div>
  );
}

function Line({ name, qty, amount, tag, locked, onMinus, onPlus }) {
  return (
    <div className="flex items-center gap-2 border-b border-line/50 py-2">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm">{name}</div>
        {tag && <div className="text-[11px] uppercase tracking-wider text-dim">{tag}</div>}
      </div>
      {locked ? (
        <span className="num text-sm text-dim">×{qty}</span>
      ) : (
        <div className="flex items-center gap-1">
          <QtyBtn label="−" onClick={onMinus} />
          <span className="num w-6 text-center text-sm">{qty}</span>
          <QtyBtn label="+" onClick={onPlus} />
        </div>
      )}
      <span className="num w-20 text-right text-sm">{amount}</span>
    </div>
  );
}

const QtyBtn = ({ label, onClick }) => (
  <button onClick={onClick}
    className="h-8 w-8 rounded-md border border-line text-paper hover:border-flame"
    style={{ minHeight: 32 }}>
    {label}
  </button>
);

function printDoc(doctype, name, format) {
  const params = new URLSearchParams({
    doctype,
    name,
    format,
    no_letterhead: "1",
    trigger_print: "1",
  });
  window.open(`/printview?${params}`, "_blank", "width=420,height=600");
}

function PayModal({ total, fmt, busy, onClose, onConfirm }) {
  const [mode, setMode] = useState("Cash");
  const [amount, setAmount] = useState(total.toFixed(2));
  const change = Number(amount || 0) - total;

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-ink/80 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-4 text-lg font-semibold">Settle order</h2>
        <div className="mb-3 flex gap-2">
          {["Cash", "Credit Card", "Bank Draft"].map((m) => (
            <button key={m} onClick={() => setMode(m)}
              className={`flex-1 rounded-lg border px-2 py-2 text-sm ${
                mode === m ? "border-flame text-flame" : "border-line text-dim"}`}>
              {m}
            </button>
          ))}
        </div>
        <label className="mb-1 block text-xs uppercase tracking-wider text-dim">Amount tendered</label>
        <input type="number" inputMode="decimal" value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="num mb-2 w-full rounded-lg border border-line bg-ink px-3 py-3 text-xl outline-none focus:border-flame" />
        <div className="mb-4 flex justify-between text-sm text-dim">
          <span>Due {fmt(total)}</span>
          <span className={change < 0 ? "text-busy" : "text-free"}>
            {change < 0 ? `Short ${fmt(-change)}` : `Change ${fmt(change)}`}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onClose} className="rounded-lg border border-line py-3 text-dim">Back</button>
          <button
            disabled={busy || change < 0}
            onClick={() => onConfirm([{ mode_of_payment: mode, amount: Number(amount) }])}
            className="rounded-lg bg-flame py-3 font-semibold text-ink disabled:opacity-40">
            Confirm payment
          </button>
        </div>
      </div>
    </div>
  );
}
