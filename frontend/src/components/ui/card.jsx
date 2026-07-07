import React from "react";
import { cn } from "../../lib/utils.js";

export function Card({ className, ...props }) {
  return (
    <div
      className={cn("rounded-xl border border-border bg-card text-card-foreground shadow-sm", className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }) {
  return <div className={cn("flex items-center gap-2 border-b border-border px-4 py-3", className)} {...props} />;
}

export function CardContent({ className, ...props }) {
  return <div className={cn("px-4 py-3", className)} {...props} />;
}
