import "server-only";
import { notFound } from "next/navigation";
import { requireArea } from "@/server/authz/guard";

/** The signed-in tutor with a profile id that is known to exist. For tutor area pages. */
export async function requireTutorPage() {
  const user = await requireArea("tutor");
  if (!user.tutorProfileId) notFound();
  return { ...user, tutorProfileId: user.tutorProfileId };
}
