import React, { useState } from "react";

const STATUS = {
  Available: "border-free/60 bg-free/10 text-free",
  Occupied: "border-busy/60 bg-busy/10 text-busy",
  Billed: "border-hold/60 bg-hold/10 text-hold",
  Reserved: "border-hold/60 bg-hold/10 text-hold",
};

export default function FloorView({ floors, tables, onPick }) {
  const [floor, setFloor] = useState(floors[0]?.name || null);
  const visible = tables.filter((t) => !floor || t.floor === floor);

  if (!tables.length)
    return (
      <div className="flex h-full items-center justify-center text-dim">
        No tables yet — create Restaurant Floors and Tables in the Desk to lay out your room.
      </div>
    );

  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-2 border-b border-line px-4 py-3">
        {floors.map((f) => (
          <button
            key={f.name}
            onClick={() => setFloor(f.name)}
            className={`rounded-full border px-4 py-1.5 text-sm ${
              floor === f.name ? "border-flame text-flame" : "border-line text-dim"
            }`}
          >
            {f.floor_name}
          </button>
        ))}
      </div>

      <div className="grid flex-1 auto-rows-min grid-cols-3 gap-3 overflow-y-auto p-4 sm:grid-cols-4 lg:grid-cols-6">
        {visible.map((t) => (
          <button
            key={t.name}
            onClick={() => onPick(t)}
            className={`flex aspect-square flex-col items-center justify-center rounded-2xl border-2 ${STATUS[t.status] || STATUS.Available}`}
          >
            <span className="num text-2xl font-bold">{t.table_number}</span>
            <span className="text-xs opacity-80">{t.seats} seats</span>
            <span className="mt-1 text-[11px] uppercase tracking-wider opacity-70">{t.status}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
