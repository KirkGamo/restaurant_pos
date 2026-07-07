import React, { useEffect, useState } from "react";
import { api } from "../api.js";

export default function ShiftBar({ onError }) {
  const [shift, setShift] = useState(undefined); // undefined=loading, null=none
  const [modal, setModal] = useState(null); // "open" | "close" | null
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    api.currentShift().then((s) => setShift(s ?? null)).catch((e) => onError(e.message));
  }, [onError]);

  if (shift === undefined) return null;

  return (
    <>
      {shift ? (
        <button onClick={() => setModal("close")}
          className="rounded-md border border-line px-3 py-1.5 text-xs text-dim hover:text-paper">
          Shift <span className="num text-free">{shift.name}</span> · Close
        </button>
      ) : (
        <button onClick={() => setModal("open")}
          className="rounded-md border border-flame px-3 py-1.5 text-xs font-medium text-flame">
          Open shift
        </button>
      )}

      {modal && (
        <ShiftModal
          mode={modal}
          onClose={() => setModal(null)}
          onSubmit={async (amount, notes) => {
            try {
              if (modal === "open") {
                setShift(await api.openShift(amount));
              } else {
                const result = await api.closeShift(amount, notes);
                setShift(null);
                setSummary(result);
              }
              setModal(null);
            } catch (e) {
              onError(e.message);
            }
          }}
        />
      )}

      {summary && <ShiftSummary summary={summary} onClose={() => setSummary(null)} />}
    </>
  );
}

function ShiftModal({ mode, onClose, onSubmit }) {
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const opening = mode === "open";

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-ink/80 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-4 text-lg font-semibold">
          {opening ? "Open shift" : "Close shift"}
        </h2>
        <label className="mb-1 block text-xs uppercase tracking-wider text-dim">
          {opening ? "Opening cash float" : "Counted cash in drawer"}
        </label>
        <input type="number" inputMode="decimal" autoFocus value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="num mb-3 w-full rounded-lg border border-line bg-ink px-3 py-3 text-xl outline-none focus:border-flame" />
        {!opening && (
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (short/over reason, etc.)" rows={2}
            className="mb-3 w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-flame" />
        )}
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onClose} className="rounded-lg border border-line py-3 text-dim">Back</button>
          <button
            disabled={amount === "" || Number(amount) < 0}
            onClick={() => onSubmit(Number(amount), notes)}
            className="rounded-lg bg-flame py-3 font-semibold text-ink disabled:opacity-40">
            {opening ? "Start shift" : "Close shift"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ShiftSummary({ summary, onClose }) {
  const rows = Object.entries(summary.totals_by_mode || {});
  const fmt = (n) => Number(n).toFixed(2);
  const short = summary.difference < 0;

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-ink/80 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 text-lg font-semibold">Shift closed</h2>
        <div className="num mb-4 text-xs text-dim">{summary.shift}</div>
        {rows.map(([mode, amt]) => (
          <div key={mode} className="flex justify-between border-b border-line/50 py-1.5 text-sm">
            <span className="text-dim">{mode}</span>
            <span className="num">{fmt(amt)}</span>
          </div>
        ))}
        <div className="mt-3 flex justify-between text-sm">
          <span className="text-dim">Expected cash</span>
          <span className="num">{fmt(summary.expected_cash)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-dim">Counted cash</span>
          <span className="num">{fmt(summary.counted_cash)}</span>
        </div>
        <div className="mb-4 flex justify-between font-semibold">
          <span>Difference</span>
          <span className={`num ${short ? "text-busy" : "text-free"}`}>{fmt(summary.difference)}</span>
        </div>
        <button onClick={onClose} className="w-full rounded-lg bg-flame py-3 font-semibold text-ink">
          Done
        </button>
      </div>
    </div>
  );
}
