import "server-only";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getSessionUser, type SessionUser } from "@/server/auth/session";
import { can, HOME_ROUTE, type Permission, type Role } from "./policy";

/** Thrown by server actions when the caller lacks a permission. Never shown raw to the user. */
export class AuthorizationError extends Error {
  constructor(readonly reason: "unauthenticated" | "forbidden") {
    super(reason);
    this.name = "AuthorizationError";
  }
}

/** For pages: anonymous visitors are sent to sign in. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (user) return user;
  return redirect({ href: "/login", locale: await getLocale() });
}

const AREA_PERMISSION = {
  guardian: "area.guardian",
  student: "area.student",
  tutor: "area.tutor",
  admin: "area.admin",
} as const satisfies Record<Role, Permission["action"]>;

/** For area layouts: a signed-in user with a different role is sent to their own home. */
export async function requireArea(...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (roles.some((role) => can(user, { action: AREA_PERMISSION[role] }))) return user;
  return redirect({ href: HOME_ROUTE[user.role], locale: await getLocale() });
}

/**
 * For pages showing one resource: a user who may not see it gets a 404, which does not reveal
 * whether the resource exists.
 */
export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user, permission)) notFound();
  return user;
}

/** For server actions: throws instead of redirecting so the action can return a form error. */
export async function authorize(permission: Permission): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthorizationError("unauthenticated");
  if (!can(user, permission)) throw new AuthorizationError("forbidden");
  return user;
}

/** For server actions that only need a signed-in user before loading the resource to check. */
export async function authenticate(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthorizationError("unauthenticated");
  return user;
}

export function assertCan(user: SessionUser, permission: Permission): void {
  if (!can(user, permission)) throw new AuthorizationError("forbidden");
}
