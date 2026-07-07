import React, { useCallback, useEffect, useRef, useState } from "react";
import { Moon, Sun, UtensilsCrossed } from "lucide-react";
import { api } from "./api.js";
import { createRealtime } from "./realtime.js";
import { cn } from "./lib/utils.js";
import { Button } from "./components/ui/button.jsx";
import ShiftBar from "./components/ShiftBar.jsx";
import FloorView from "./views/FloorView.jsx";
import OrderView from "./views/OrderView.jsx";
import KitchenView from "./views/KitchenView.jsx";

export default function App() {
  const [ctx, setCtx] = useState(null);
  const [view, setView] = useState("floor"); // floor | order | kitchen
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [dark, setDark] = useState(() => localStorage.getItem("pos-theme") !== "light");
  const rtRef = useRef(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("pos-theme", dark ? "dark" : "light");
  }, [dark]);

  const refresh = useCallback(async () => {
    try {
      setCtx(await api.getContext());
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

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
    return <div className="flex h-full items-center justify-center text-muted-foreground">Loading floor…</div>;

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-4">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <UtensilsCrossed size={16} />
          </span>
          <span className="font-semibold tracking-tight">Restaurant POS</span>
        </div>

        <ShiftBar onError={setError} />

        <nav className="ml-auto flex items-center rounded-lg bg-muted p-1">
          <SegTab active={view !== "kitchen"} onClick={backToFloor} label="Front of house" />
          <SegTab active={view === "kitchen"} onClick={() => setView("kitchen")} label="Kitchen" />
        </nav>

        <Button variant="ghost" size="icon" onClick={() => setDark(!dark)} aria-label="Toggle theme">
          {dark ? <Sun size={16} /> : <Moon size={16} />}
        </Button>

        <span className="hidden text-xs text-muted-foreground sm:block">{window.pos_user || ctx?.user}</span>
      </header>

      {error && (
        <div className="flex items-center gap-3 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <span className="min-w-0 flex-1 truncate">{error}</span>
          <button className="shrink-0 underline" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <main className="min-h-0 flex-1">
        {view === "floor" && ctx && <FloorView floors={ctx.floors} tables={ctx.tables} onPick={openTable} />}
        {view === "order" && order && ctx && (
          <OrderView
            key={order.name}
            order={order}
            menu={ctx.menu}
            categories={ctx.categories || []}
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

function SegTab({ active, onClick, label }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
        active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
      )}
    >
      {label}
    </button>
  );
}
