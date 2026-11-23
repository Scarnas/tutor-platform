import type { SubjectPages, TutorPages } from "../page-content";

/**
 * Editorial content for subject pages (/korepetitoriai/<dalykas>), keyed by subject key.
 * Left empty on purpose: the pages render from data until copy is written. Example:
 *
 *   mathematics: {
 *     intro: "…",
 *     sections: [{ heading: "…", paragraphs: ["…"] }],
 *     faq: [{ question: "…", answer: "…" }],
 *     meta: { title: "…", description: "…" },
 *   },
 */
export const subjectPages: SubjectPages = {};

/** Editorial content for tutor profile pages, keyed by the tutor's slug. */
export const tutorPages: TutorPages = {};
