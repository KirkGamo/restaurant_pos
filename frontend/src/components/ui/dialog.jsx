import React from "react";
import { cn } from "../../lib/utils.js";

export function Dialog({ open, onClose, children, className }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={cn("w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-xl", className)}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

export function DialogTitle({ className, ...props }) {
  return <h2 className={cn("mb-4 text-lg font-semibold", className)} {...props} />;
}
