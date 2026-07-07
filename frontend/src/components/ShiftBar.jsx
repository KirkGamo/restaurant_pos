import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { Button } from "./ui/button.jsx";
import { Input, Textarea } from "./ui/input.jsx";
import { Dialog, DialogTitle } from "./ui/dialog.jsx";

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
        <Button variant="outline" size="sm" onClick={() => setModal("close")}>
          <span className="h-1.5 w-1.5 rounded-full bg-free" />
          <span className="num">{shift.name}</span>
          <span className="text-muted-foreground">· Close</span>
        </Button>
      ) : (
        <Button variant="outline" size="sm" className="border-primary/60 text-primary" onClick={() => setModal("open")}>
          Open shift
        </Button>
      )}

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

      <ShiftSummary summary={summary} onClose={() => setSummary(null)} />
    </>
  );
}

function ShiftModal({ mode, onClose, onSubmit }) {
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const opening = mode === "open";

  useEffect(() => {
    if (mode) { setAmount(""); setNotes(""); }
  }, [mode]);

  return (
    <Dialog open={!!mode} onClose={onClose}>
      <DialogTitle>{opening ? "Open shift" : "Close shift"}</DialogTitle>
      <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {opening ? "Opening cash float" : "Counted cash in drawer"}
      </label>
      <Input
        type="number" inputMode="decimal" autoFocus value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="num mb-3 h-14 text-2xl"
      />
      {!opening && (
        <Textarea
          value={notes} onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes (short/over reason, etc.)" rows={2} className="mb-3"
        />
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onClose}>Back</Button>
        <Button disabled={amount === "" || Number(amount) < 0} onClick={() => onSubmit(Number(amount), notes)}>
          {opening ? "Start shift" : "Close shift"}
        </Button>
      </div>
    </Dialog>
  );
}

function ShiftSummary({ summary, onClose }) {
  if (!summary) return null;
  const rows = Object.entries(summary.totals_by_mode || {});
  const fmt = (n) => Number(n).toFixed(2);
  const short = summary.difference < 0;

  return (
    <Dialog open onClose={onClose}>
      <DialogTitle className="mb-1">Shift closed</DialogTitle>
      <div className="num mb-4 text-xs text-muted-foreground">{summary.shift}</div>
      {rows.map(([mode, amt]) => (
        <div key={mode} className="flex justify-between border-b border-border/60 py-1.5 text-sm">
          <span className="text-muted-foreground">{mode}</span>
          <span className="num">{fmt(amt)}</span>
        </div>
      ))}
      <div className="mt-3 flex justify-between text-sm">
        <span className="text-muted-foreground">Expected cash</span>
        <span className="num">{fmt(summary.expected_cash)}</span>
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">Counted cash</span>
        <span className="num">{fmt(summary.counted_cash)}</span>
      </div>
      <div className="mb-4 flex justify-between font-semibold">
        <span>Difference</span>
        <span className={`num ${short ? "text-destructive" : "text-free"}`}>{fmt(summary.difference)}</span>
      </div>
      <Button className="w-full" onClick={onClose}>Done</Button>
    </Dialog>
  );
}
