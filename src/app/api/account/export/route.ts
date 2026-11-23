import { exportAccountData } from "@/features/account/privacy";
import { getSessionUser } from "@/server/auth/session";
import { can } from "@/server/authz/policy";

/** The signed-in person's own data as a JSON download. Never cached. */
export async function GET(): Promise<Response> {
  const user = await getSessionUser();
  if (!user || !can(user, { action: "account.export", userId: user.userId })) {
    return new Response("Unauthorized", { status: 401 });
  }
  const data = await exportAccountData(user.userId);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="tutorbase-duomenys.json"',
      "Cache-Control": "no-store",
    },
  });
}
