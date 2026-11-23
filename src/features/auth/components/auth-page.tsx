import type { ReactNode } from "react";

/** The shared frame of the sign-in pages: an h1, a short lead and the form below. */
export function AuthPage({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children: ReactNode;
}) {
  return (
    <>
      <header className="pt-12 pb-8 md:pt-20">
        <h1 className="text-3xl md:text-4xl">{title}</h1>
        {lead ? <p className="text-ink-soft mt-4 text-lg">{lead}</p> : null}
      </header>
      {children}
    </>
  );
}
