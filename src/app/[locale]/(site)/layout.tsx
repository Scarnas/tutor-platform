import type { ReactNode } from "react";
import { PublicShell } from "@/features/shell/public-shell";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
