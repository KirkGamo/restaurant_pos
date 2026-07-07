import React, { useEffect, useState } from "react";
import { api } from "../api.js";

const POLL_MS = 30000; // safety net; realtime events drive updates

export default function KitchenView({ rt, onError }) {
  const [tickets, setTickets] = useState([]);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api.openTickets().then((t) => alive && setTickets(t)).catch((e) => onError(e.message));
    load();
    const id = setInterval(load, POLL_MS);
    const unsub = rt?.on((data) => {
      if (data.kind === "kot" || data.kind === "order") load();
    });
    return () => { alive = false; clearInterval(id); unsub?.(); };
  }, [rt, onError]);

  const mark = async (ticket, row, status) => {
    try {
      const updated = await api.updateKotItem(ticket, row, status);
      setTickets((ts) =>
        updated.status === "Completed"
          ? ts.filter((t) => t.name !== updated.name)
          : ts.map((t) => (t.name === updated.name ? updated : t))
      );
    } catch (e) { onError(e.message); }
  };

  if (!tickets.length)
    return <div className="flex h-full items-center justify-center text-dim">No open tickets. All quiet on the pass.</div>;

  return (
    <div className="grid h-full auto-rows-min grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-2 xl:grid-cols-4">
      {tickets.map((t) => (
        <div key={t.name} className="rounded-xl border border-line bg-panel">
          <div className="flex items-baseline justify-between border-b border-line px-3 py-2">
            <span className="font-semibold">Table {t.table?.replace("TBL-", "")}</span>
            <span className="num text-xs text-dim">{t.name}</span>
          </div>
          <div className="px-3 py-1">
            {t.items.map((r) => (
              <div key={r.name} className="flex items-center gap-2 border-b border-line/40 py-2 last:border-0">
                <span className="num text-flame">×{r.qty}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{r.item_name}</div>
                  {r.notes && <div className="truncate text-xs text-dim">{r.notes}</div>}
                </div>
                {r.status !== "Ready" ? (
                  <div className="flex gap-1">
                    {r.status === "Queued" && (
                      <SmallBtn onClick={() => mark(t.name, r.name, "Preparing")} label="Start" />
                    )}
                    <SmallBtn onClick={() => mark(t.name, r.name, "Ready")} label="Ready" solid />
                  </div>
                ) : (
                  <span className="text-xs uppercase tracking-wider text-free">Ready</span>
                )}
              </div>
            ))}
          </div>
          <div className="px-3 pb-2 text-right text-[11px] uppercase tracking-wider text-dim">
            {t.kitchen_station} · {t.status}
          </div>
        </div>
      ))}
    </div>
  );
}

const SmallBtn = ({ label, onClick, solid }) => (
  <button onClick={onClick}
    className={`rounded-md px-3 py-1.5 text-xs font-medium ${
      solid ? "bg-free text-ink" : "border border-line text-dim"}`}
    style={{ minHeight: 32 }}>
    {label}
  </button>
);
