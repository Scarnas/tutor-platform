import { sql } from "drizzle-orm";
import { subjectCatalog } from "@/content/subjects";
import type { Executor } from "./client";
import { subjects } from "./schema";

/**
 * Brings the subjects table in line with src/content/subjects.ts. Runs after every migration,
 * so reference data never depends on the demo seed.
 */
export async function syncSubjects(executor: Executor): Promise<void> {
  await executor
    .insert(subjects)
    .values(subjectCatalog.map((subject, index) => ({ ...subject, sortOrder: index + 1 })))
    .onConflictDoUpdate({
      target: subjects.key,
      set: {
        slug: sql`excluded.slug`,
        category: sql`excluded.category`,
        sortOrder: sql`excluded.sort_order`,
      },
    });
}
