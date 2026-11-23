"use client";

import { useEffect } from "react";
import { track } from "@/features/insights/client";
import { Button } from "@/ui/button";

/**
 * The error boundary for every page. It shows a fixed message and never renders the thrown
 * error. The copy is inlined because the message catalogue may be what failed to load. Only
 * the error's digest is reported, which matches the server's log line for the same failure.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { digest } = error;
  useEffect(() => {
    const known = digest !== undefined && /^[A-Za-z0-9_$.-]{1,64}$/.test(digest);
    track("error.client", {
      source: "boundary",
      errorName: "RenderError",
      digest: known ? digest : undefined,
    });
  }, [digest]);

  return (
    <main id="turinys" className="container-page py-20">
      <h1 className="max-w-[20ch] text-3xl md:text-4xl">Puslapio parodyti nepavyko</h1>
      <p className="max-w-measure text-ink-soft mt-5 text-lg">
        Klaida mūsų pusėje. Bandykite įkelti puslapį iš naujo, o jei nepavyks, parašykite mums.
      </p>
      <Button onClick={reset} variant="secondary" className="mt-8">
        Bandyti dar kartą
      </Button>
    </main>
  );
}
