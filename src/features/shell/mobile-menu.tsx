"use client";

import { ListIcon, XIcon } from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import { useState, type ReactNode } from "react";

/**
 * The navigation sheet for small screens. Radix Dialog supplies the focus trap, Escape to
 * close and scroll locking. Clicking any link inside closes the sheet.
 */
export function MobileMenu({
  labels,
  children,
}: {
  labels: { open: string; close: string; title: string };
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label={labels.open}
        className="text-ink flex size-11 items-center justify-center rounded-sm lg:hidden"
      >
        <ListIcon size={24} aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          className="animate-sheet-in bg-paper fixed inset-0 z-30 flex flex-col overflow-y-auto lg:hidden"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          <div className="container-page flex h-16 shrink-0 items-center justify-between">
            <Dialog.Title className="font-display text-xl">{labels.title}</Dialog.Title>
            <Dialog.Close
              aria-label={labels.close}
              className="text-ink flex size-11 items-center justify-center rounded-sm"
            >
              <XIcon size={24} aria-hidden />
            </Dialog.Close>
          </div>
          <div className="container-page flex-1 pb-10">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
