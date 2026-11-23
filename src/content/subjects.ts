/**
 * Reference data for subjects. Slugs are public URLs (/korepetitoriai/<slug>) and must stay
 * stable; to rename one, change it here and add a redirect in src/content/routes.ts.
 * Display names live in messages/<locale>/domain.json under `subjects`.
 */
export const subjectCatalog = [
  { key: "mathematics", slug: "matematika", category: "school" },
  { key: "lithuanian", slug: "lietuviu-kalba", category: "school" },
  { key: "english", slug: "anglu-kalba", category: "school" },
  { key: "physics", slug: "fizika", category: "school" },
  { key: "chemistry", slug: "chemija", category: "school" },
  { key: "biology", slug: "biologija", category: "school" },
  { key: "history", slug: "istorija", category: "school" },
  { key: "informatics", slug: "informatika", category: "school" },
  { key: "german", slug: "vokieciu-kalba", category: "school" },
  { key: "french", slug: "prancuzu-kalba", category: "school" },
  { key: "university_mathematics", slug: "aukstoji-matematika", category: "university" },
  { key: "programming", slug: "programavimas", category: "university" },
] as const;

export type SubjectKey = (typeof subjectCatalog)[number]["key"];
export type SubjectSlug = (typeof subjectCatalog)[number]["slug"];

export const subjectKeys = subjectCatalog.map((subject) => subject.key) as [
  SubjectKey,
  ...SubjectKey[],
];

export function isSubjectKey(value: string): value is SubjectKey {
  return (subjectKeys as readonly string[]).includes(value);
}

export function subjectBySlug(slug: string) {
  return subjectCatalog.find((subject) => subject.slug === slug) ?? null;
}

/** University subjects are taught at university level only: school classes do not apply. */
export function isUniversitySubject(key: string): boolean {
  return subjectCatalog.some((subject) => subject.key === key && subject.category === "university");
}

export const TUTOR_LANGUAGES = ["lt", "en", "ru", "pl", "de", "fr"] as const;
export type TutorLanguage = (typeof TUTOR_LANGUAGES)[number];
