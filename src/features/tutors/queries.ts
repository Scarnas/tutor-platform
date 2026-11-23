import {
  and,
  asc,
  avg,
  count,
  eq,
  exists,
  gte,
  inArray,
  lte,
  min,
  sql,
  type SQL,
} from "drizzle-orm";
import type { SubjectKey } from "@/content/subjects";
import { LEVEL_BANDS, type ExamTrack } from "@/domain/levels";
import type { TutorRule } from "@/domain/timetable";
import { db } from "@/server/db/client";
import {
  availabilityRules,
  reviews,
  subjects,
  tutorPhotos,
  tutorProfiles,
  tutorSubjects,
  users,
} from "@/server/db/schema";
import { TUTORS_PER_PAGE, type TutorFilters } from "./filters";

export type TutorSubjectOffer = {
  subjectId: string;
  subjectKey: SubjectKey;
  subjectSlug: string;
  minLevel: number;
  maxLevel: number;
  hourlyRateCents: number;
  examTracks: ExamTrack[];
};

export type PublicTutorSummary = {
  id: string;
  slug: string;
  name: string;
  headline: string;
  offersOnline: boolean;
  offersInPerson: boolean;
  city: string | null;
  languages: string[];
  isDemo: boolean;
  /** The approved portrait, if the tutor has one. */
  photoId: string | null;
  offers: TutorSubjectOffer[];
  fromRateCents: number;
  reviewCount: number;
  averageRating: number | null;
};

export type PublicTutor = PublicTutorSummary & { bio: string; education: string };

export type PublishedReview = { id: string; rating: number; body: string; createdAt: Date };

/** Only approved tutors with an active account are ever visible to the public. */
const isPublic = and(eq(tutorProfiles.status, "approved"), eq(users.status, "active"));

function offerMatches(filters: TutorFilters): SQL {
  const conditions: (SQL | undefined)[] = [eq(tutorSubjects.tutorProfileId, tutorProfiles.id)];
  if (filters.subject) conditions.push(eq(subjects.slug, filters.subject));
  if (filters.level) {
    const band = LEVEL_BANDS[filters.level];
    conditions.push(lte(tutorSubjects.minLevel, band.max), gte(tutorSubjects.maxLevel, band.min));
  }
  if (filters.maxPrice) conditions.push(lte(tutorSubjects.hourlyRateCents, filters.maxPrice * 100));
  return exists(
    db
      .select({ one: sql`1` })
      .from(tutorSubjects)
      .innerJoin(subjects, eq(subjects.id, tutorSubjects.subjectId))
      .where(and(...conditions)),
  );
}

function directoryWhere(filters: TutorFilters): SQL | undefined {
  const conditions: (SQL | undefined)[] = [isPublic, offerMatches(filters)];
  if (filters.format === "online") conditions.push(eq(tutorProfiles.offersOnline, true));
  if (filters.format === "in_person") conditions.push(eq(tutorProfiles.offersInPerson, true));
  if (filters.language) {
    conditions.push(sql`${filters.language} = ANY(${tutorProfiles.languages})`);
  }
  return and(...conditions);
}

const summaryColumns = {
  id: tutorProfiles.id,
  slug: tutorProfiles.slug,
  name: users.fullName,
  headline: tutorProfiles.headline,
  offersOnline: tutorProfiles.offersOnline,
  offersInPerson: tutorProfiles.offersInPerson,
  city: tutorProfiles.city,
  languages: tutorProfiles.languages,
  isDemo: tutorProfiles.isDemo,
  photoId: tutorPhotos.id,
};

const approvedPhoto = and(
  eq(tutorPhotos.tutorProfileId, tutorProfiles.id),
  eq(tutorPhotos.status, "approved"),
);

async function loadOffers(tutorIds: string[]): Promise<Map<string, TutorSubjectOffer[]>> {
  const offers = new Map<string, TutorSubjectOffer[]>();
  if (tutorIds.length === 0) return offers;
  const rows = await db
    .select({
      tutorProfileId: tutorSubjects.tutorProfileId,
      subjectId: subjects.id,
      subjectKey: subjects.key,
      subjectSlug: subjects.slug,
      minLevel: tutorSubjects.minLevel,
      maxLevel: tutorSubjects.maxLevel,
      hourlyRateCents: tutorSubjects.hourlyRateCents,
      examTracks: tutorSubjects.examTracks,
    })
    .from(tutorSubjects)
    .innerJoin(subjects, eq(subjects.id, tutorSubjects.subjectId))
    .where(inArray(tutorSubjects.tutorProfileId, tutorIds))
    .orderBy(asc(subjects.sortOrder));
  for (const { tutorProfileId, ...offer } of rows) {
    const list = offers.get(tutorProfileId) ?? [];
    list.push({
      ...offer,
      subjectKey: offer.subjectKey as SubjectKey,
      examTracks: offer.examTracks as ExamTrack[],
    });
    offers.set(tutorProfileId, list);
  }
  return offers;
}

async function loadRatings(
  tutorIds: string[],
): Promise<Map<string, { reviewCount: number; averageRating: number | null }>> {
  const ratings = new Map<string, { reviewCount: number; averageRating: number | null }>();
  if (tutorIds.length === 0) return ratings;
  const rows = await db
    .select({
      tutorProfileId: reviews.tutorProfileId,
      reviewCount: count(),
      averageRating: avg(reviews.rating),
    })
    .from(reviews)
    .where(and(inArray(reviews.tutorProfileId, tutorIds), eq(reviews.status, "published")))
    .groupBy(reviews.tutorProfileId);
  for (const row of rows) {
    ratings.set(row.tutorProfileId, {
      reviewCount: row.reviewCount,
      averageRating: row.averageRating === null ? null : Number(row.averageRating),
    });
  }
  return ratings;
}

async function withOffersAndRatings<Row extends { id: string }>(
  rows: Row[],
): Promise<
  (Row & Pick<PublicTutorSummary, "offers" | "fromRateCents" | "reviewCount" | "averageRating">)[]
> {
  const ids = rows.map((row) => row.id);
  const [offers, ratings] = await Promise.all([loadOffers(ids), loadRatings(ids)]);
  return rows.map((row) => {
    const tutorOffers = offers.get(row.id) ?? [];
    return {
      ...row,
      offers: tutorOffers,
      fromRateCents: Math.min(...tutorOffers.map((offer) => offer.hourlyRateCents)),
      reviewCount: ratings.get(row.id)?.reviewCount ?? 0,
      averageRating: ratings.get(row.id)?.averageRating ?? null,
    };
  });
}

export async function listPublicTutors(
  filters: TutorFilters,
): Promise<{ tutors: PublicTutorSummary[]; total: number; pageCount: number }> {
  const where = directoryWhere(filters);
  const [rows, [totals]] = await Promise.all([
    db
      .select(summaryColumns)
      .from(tutorProfiles)
      .innerJoin(users, eq(users.id, tutorProfiles.userId))
      .leftJoin(tutorPhotos, approvedPhoto)
      .where(where)
      .orderBy(asc(tutorProfiles.approvedAt), asc(tutorProfiles.id))
      .limit(TUTORS_PER_PAGE)
      .offset((filters.page - 1) * TUTORS_PER_PAGE),
    db
      .select({ total: count() })
      .from(tutorProfiles)
      .innerJoin(users, eq(users.id, tutorProfiles.userId))
      .where(where),
  ]);
  const total = totals?.total ?? 0;
  return {
    tutors: await withOffersAndRatings(rows),
    total,
    pageCount: Math.max(1, Math.ceil(total / TUTORS_PER_PAGE)),
  };
}

export type FeaturedTutor = PublicTutorSummary & { bio: string; education: string };

/** Real (not demo) public tutors with an approved portrait, for the home page. */
export async function listFeaturedTutors(limit: number): Promise<FeaturedTutor[]> {
  const rows = await db
    .select({ ...summaryColumns, bio: tutorProfiles.bio, education: tutorProfiles.education })
    .from(tutorProfiles)
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .innerJoin(tutorPhotos, approvedPhoto)
    .where(and(isPublic, eq(tutorProfiles.isDemo, false)))
    .orderBy(asc(tutorProfiles.approvedAt), asc(tutorProfiles.id))
    .limit(limit);
  const tutors = await withOffersAndRatings(rows);
  return tutors.filter((tutor) => tutor.offers.length > 0);
}

export async function getPublicTutor(slug: string): Promise<PublicTutor | null> {
  const rows = await db
    .select({ ...summaryColumns, bio: tutorProfiles.bio, education: tutorProfiles.education })
    .from(tutorProfiles)
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .leftJoin(tutorPhotos, approvedPhoto)
    .where(and(isPublic, eq(tutorProfiles.slug, slug)))
    .limit(1);
  const [tutor] = await withOffersAndRatings(rows);
  return tutor ?? null;
}

export async function listPublishedReviews(tutorProfileId: string): Promise<PublishedReview[]> {
  return db
    .select({
      id: reviews.id,
      rating: reviews.rating,
      body: reviews.body,
      createdAt: reviews.createdAt,
    })
    .from(reviews)
    .where(and(eq(reviews.tutorProfileId, tutorProfileId), eq(reviews.status, "published")))
    .orderBy(sql`${reviews.createdAt} DESC`)
    .limit(50);
}

export type SubjectOverview = {
  key: SubjectKey;
  slug: string;
  category: "school" | "university";
  tutorCount: number;
  fromRateCents: number | null;
};

/** Every subject with how many public tutors teach it and the lowest hourly rate among them. */
export async function listSubjectOverview(): Promise<SubjectOverview[]> {
  const publicOffers = db
    .select({
      subjectId: tutorSubjects.subjectId,
      tutorProfileId: tutorSubjects.tutorProfileId,
      hourlyRateCents: tutorSubjects.hourlyRateCents,
    })
    .from(tutorSubjects)
    .innerJoin(tutorProfiles, eq(tutorProfiles.id, tutorSubjects.tutorProfileId))
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .where(isPublic)
    .as("public_offers");

  const rows = await db
    .select({
      key: subjects.key,
      slug: subjects.slug,
      category: subjects.category,
      tutorCount: count(publicOffers.tutorProfileId),
      fromRateCents: min(publicOffers.hourlyRateCents),
    })
    .from(subjects)
    .leftJoin(publicOffers, eq(publicOffers.subjectId, subjects.id))
    .groupBy(subjects.id)
    .orderBy(asc(subjects.sortOrder));
  return rows.map((row) => ({ ...row, key: row.key as SubjectKey }));
}

/** The lowest and highest hourly rate across all public tutors, or null when there are none. */
export async function getPublicRateRange(): Promise<{ minCents: number; maxCents: number } | null> {
  const [row] = await db
    .select({
      minCents: min(tutorSubjects.hourlyRateCents),
      maxCents: sql<number | null>`max(${tutorSubjects.hourlyRateCents})`,
    })
    .from(tutorSubjects)
    .innerJoin(tutorProfiles, eq(tutorProfiles.id, tutorSubjects.tutorProfileId))
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .where(isPublic);
  if (!row || row.minCents === null || row.maxCents === null) return null;
  return { minCents: row.minCents, maxCents: row.maxCents };
}

/** Weekly windows of every public tutor, for the timetable on the home page. */
export async function listPublicTeachingRules(): Promise<TutorRule[]> {
  return db
    .select({
      tutorProfileId: availabilityRules.tutorProfileId,
      weekday: availabilityRules.weekday,
      startMinute: availabilityRules.startMinute,
      endMinute: availabilityRules.endMinute,
      weeks: availabilityRules.weeks,
    })
    .from(availabilityRules)
    .innerJoin(tutorProfiles, eq(tutorProfiles.id, availabilityRules.tutorProfileId))
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .where(isPublic);
}
