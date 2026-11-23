import type { ReactNode } from "react";
import { PublicShell } from "@/features/shell/public-shell";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <PublicShell adTracking={false}>
      <div className="container-page pb-24">
        <div className="max-w-[30rem]">{children}</div>
      </div>
    </PublicShell>
  );
}
