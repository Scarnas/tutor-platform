"use client";

import { Button } from "./button";

export function PrintButton({ children }: { children: string }) {
  return (
    <Button variant="secondary" size="sm" onClick={() => window.print()} data-print-hidden>
      {children}
    </Button>
  );
}
