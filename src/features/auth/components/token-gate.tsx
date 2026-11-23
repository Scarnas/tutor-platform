import type { ReactNode } from "react";
import type { Href } from "@/i18n/navigation";
import { isAuthTokenValid, type AuthTokenKind } from "@/server/auth/tokens";
import { ButtonLink } from "@/ui/button";
import { Notice } from "@/ui/notice";

/**
 * Renders its children only for a link whose token is still usable. Otherwise explains that
 * the link has expired and offers the way to get a new one.
 */
export async function TokenGate({
  token,
  kind,
  expired,
  children,
}: {
  token: string | undefined;
  kind: AuthTokenKind;
  expired: { title: string; body: string; action: { label: string; href: Href } };
  children: (token: string) => ReactNode;
}) {
  if (token && (await isAuthTokenValid({ token, kind }))) return children(token);
  return (
    <>
      <Notice tone="error" title={expired.title}>
        {expired.body}
      </Notice>
      <ButtonLink href={expired.action.href} variant="secondary" className="mt-6">
        {expired.action.label}
      </ButtonLink>
    </>
  );
}
