import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import FloorView from "./views/FloorView.jsx";
import OrderView from "./views/OrderView.jsx";
import KitchenView from "./views/KitchenView.jsx";
import ShiftBar from "./components/ShiftBar.jsx"; 
import { createRealtime } from "./realtime.js";

export default function App() {
  const [ctx, setCtx] = useState(null);
  const [view, setView] = useState("floor"); // floor | order | kitchen
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try {
      setCtx(await api.getContext());
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  const rtRef = useRef(null);

  useEffect(() => {
    if (!ctx?.site || rtRef.current) return;
    rtRef.current = createRealtime(ctx.site);
    return () => rtRef.current?.close();
  }, [ctx?.site]);

  useEffect(() => {
    if (!rtRef.current) return;
    return rtRef.current.on((data) => {
      if (view === "floor" && (data.kind === "table" || data.kind === "order")) refresh();
      if (view === "order" && order && (data.kind === "kot" || data.kind === "order")) {
        api.getOrder(order.name).then(setOrder).catch(() => {});
      }
    });
  }, [view, order, refresh, ctx?.site]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const openTable = async (table) => {
    try {
      setOrder(await api.openOrder(table.name));
      setView("order");
    } catch (e) {
      setError(e.message);
    }
  };

  const backToFloor = async () => {
    setOrder(null);
    setView("floor");
    refresh();
  };

  if (!ctx && !error)
    return <Centered>Loading floor…</Centered>;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-panel px-4 py-2">
        <span className="text-flame text-lg font-bold tracking-tight">POS</span>
        <span className="text-dim text-sm">{window.pos_user}</span>
        <ShiftBar onError={setError} />
        <nav className="ml-auto flex gap-1">
          <Tab active={view !== "kitchen"} onClick={backToFloor} label="Front of house" />
          <Tab active={view === "kitchen"} onClick={() => setView("kitchen")} label="Kitchen" />
        </nav>
      </header>

      {error && (
        <div className="bg-busy/20 text-busy border-b border-busy/40 px-4 py-2 text-sm">
          {error}
          <button className="ml-3 underline" onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      <main className="min-h-0 flex-1">
        {view === "floor" && ctx && (
          <FloorView floors={ctx.floors} tables={ctx.tables} onPick={openTable} />
        )}
        {view === "order" && order && ctx && (
          <OrderView
            key={order.name}
            order={order}
            menu={ctx.menu}
            currency={ctx.settings.currency}
            printKot={ctx.settings.print_kot_on_fire}
            printReceipt={ctx.settings.print_receipt_on_settle}
            onOrderChange={setOrder}
            onDone={backToFloor}
            onError={setError}
          />
        )}
        {view === "kitchen" && <KitchenView rt={rtRef.current} onError={setError} />}
      </main>
    </div>
  );
}

function Tab({ active, onClick, label }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-md px-4 py-2 text-sm font-medium ${
        active ? "bg-flame text-ink" : "text-dim hover:text-paper"
      }`}
    >
      {label}
    </button>
  );
}

export function Centered({ children }) {
  return <div className="flex h-full items-center justify-center text-dim">{children}</div>;
}
