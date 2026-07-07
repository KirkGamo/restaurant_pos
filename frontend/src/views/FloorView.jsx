import React, { useState } from "react";
import { cn } from "../lib/utils.js";
import { Badge } from "../components/ui/badge.jsx";

const STATUS = {
  Available: { badge: "success", ring: "hover:border-free/60" },
  Occupied: { badge: "warning", ring: "border-busy/40 hover:border-busy/70" },
  Billed: { badge: "info", ring: "border-hold/40 hover:border-hold/70" },
  Reserved: { badge: "info", ring: "border-hold/40 hover:border-hold/70" },
};

export default function FloorView({ floors, tables, onPick }) {
  const [floor, setFloor] = useState(floors[0]?.name || null);
  const visible = tables.filter((t) => !floor || t.floor === floor);

  if (!tables.length)
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-muted-foreground">
        No tables yet — create Restaurant Floors and Tables in the Desk to lay out your room.
      </div>
    );

  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-2 overflow-x-auto border-b border-border bg-card px-4 py-3">
        {floors.map((f) => (
          <button
            key={f.name}
            onClick={() => setFloor(f.name)}
            className={cn(
              "shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
              floor === f.name
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:text-foreground"
            )}
          >
            {f.floor_name}
          </button>
        ))}
      </div>

      <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto p-4 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
        {visible.map((t) => {
          const s = STATUS[t.status] || STATUS.Available;
          return (
            <button
              key={t.name}
              onClick={() => onPick(t)}
              className={cn(
                "flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-border bg-card shadow-sm transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                s.ring
              )}
            >
              <span className="num text-3xl font-bold">{t.table_number}</span>
              <span className="text-xs text-muted-foreground">{t.seats} seats</span>
              <Badge variant={s.badge}>{t.status}</Badge>
            </button>
          );
        })}
      </div>
    </div>
  );
}
