import React from "react";
import { cn } from "../../lib/utils.js";

const variants = {
  default: "bg-muted text-muted-foreground",
  success: "bg-free/10 text-free",
  warning: "bg-busy/10 text-busy",
  info: "bg-hold/10 text-hold",
  outline: "border border-border text-muted-foreground",
};

export function Badge({ className, variant = "default", ...props }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
