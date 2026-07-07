import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import { Card, CardContent, CardHeader } from "../components/ui/card.jsx";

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
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        No open tickets. All quiet on the pass.
      </div>
    );

  return (
    <div className="grid h-full auto-rows-min grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-2 xl:grid-cols-4">
      {tickets.map((t) => (
        <Card key={t.name}>
          <CardHeader className="justify-between">
            <span className="font-semibold">Table {t.table?.replace("TBL-", "")}</span>
            <span className="num text-xs text-muted-foreground">{t.name}</span>
          </CardHeader>
          <CardContent className="py-1">
            {t.items.map((r) => (
              <div key={r.name} className="flex items-center gap-2 border-b border-border/60 py-2 last:border-0">
                <span className="num font-semibold text-primary">×{r.qty}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{r.item_name}</div>
                  {r.notes && <div className="truncate text-xs text-muted-foreground">{r.notes}</div>}
                </div>
                {r.status !== "Ready" ? (
                  <div className="flex gap-1">
                    {r.status === "Queued" && (
                      <Button variant="outline" size="sm" onClick={() => mark(t.name, r.name, "Preparing")}>
                        Start
                      </Button>
                    )}
                    <Button size="sm" onClick={() => mark(t.name, r.name, "Ready")}>
                      Ready
                    </Button>
                  </div>
                ) : (
                  <Badge variant="success">Ready</Badge>
                )}
              </div>
            ))}
          </CardContent>
          <div className="flex items-center justify-between px-4 pb-3">
            <Badge variant="outline">{t.kitchen_station}</Badge>
            <span className="text-[11px] uppercase tracking-wide text-muted-foreground">{t.status}</span>
          </div>
        </Card>
      ))}
    </div>
  );
}
