import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { CONSENT_COOKIE, META_PIXEL_ID, parseAcceptedCategories } from "@/config/cookies";
import { MetaPixel } from "@/features/insights/components/meta-pixel";
import { PageBeacon } from "@/features/insights/components/page-beacon";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/**
 * Header, main landmark and footer shared by the public site and the sign-in pages. The sign-in
 * pages pass `adTracking={false}`: their addresses carry one-time tokens that must not reach Meta.
 */
export async function PublicShell({
  children,
  adTracking = true,
}: {
  children: ReactNode;
  adTracking?: boolean;
}) {
  const accepted = parseAcceptedCategories((await cookies()).get(CONSENT_COOKIE)?.value);

  return (
    <>
      <PageBeacon />
      <MetaPixel pixelId={META_PIXEL_ID} enabled={adTracking && accepted.includes("marketing")} />
      <SiteHeader />
      <main id="turinys" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
