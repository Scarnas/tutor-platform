import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { TUTOR_LANGUAGES, type SubjectKey } from "@/content/subjects";
import { EXAM_TRACKS, LEVELS, UNIVERSITY_LEVEL } from "@/domain/levels";
import { AccountSettings } from "@/features/account/components/account-settings";
import {
  removeTutorPhotoAction,
  saveOffersAction,
  updateTutorProfileAction,
  uploadTutorPhotoAction,
} from "@/features/teach/actions";
import { requireTutorPage } from "@/features/teach/require-tutor";
import { getTutorProfile, listTutorOffers } from "@/features/teach/service";
import { getOwnPhotos } from "@/features/tutors/photos";
import { db } from "@/server/db/client";
import { subjects, users } from "@/server/db/schema";
import { ActionForm } from "@/ui/action-form";
import {
  FileField,
  FormChoiceField,
  FormFieldset,
  FormTextAreaField,
  FormTextField,
} from "@/ui/form-fields";
import { PortraitSlot } from "@/ui/portrait-slot";
import { AppPageHeader, Section } from "@/ui/section";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/teach/profile", { locale: await getLocale() });
}

const cellInput =
  "tabular min-h-11 w-full rounded-sm border border-line-strong bg-surface px-2 text-base hover:border-ink";

export default async function TutorProfilePage() {
  const [user, t, domain, common] = await Promise.all([
    requireTutorPage(),
    getTranslations("teach.profile"),
    getTranslations("domain"),
    getTranslations("common"),
  ]);
  const [profile, offers, photos, catalogue, [account]] = await Promise.all([
    getTutorProfile(user.tutorProfileId),
    listTutorOffers(user.tutorProfileId),
    getOwnPhotos(user.tutorProfileId),
    db
      .select({ id: subjects.id, key: subjects.key, category: subjects.category })
      .from(subjects)
      .orderBy(asc(subjects.sortOrder)),
    db.select({ phone: users.phone }).from(users).where(eq(users.id, user.userId)),
  ]);
  if (!profile) return null;
  // A photo that was turned down is not shown back; the public one stays in its place.
  const shownPhoto = photos.inReview?.status === "pending" ? photos.inReview : photos.approved;
  const { minHourlyRateCents, maxHourlyRateCents } = policy.pricing;

  return (
    <>
      <AppPageHeader title={t("title")} lead={t("lead")} />

      <Section title={t("photo.title")}>
        <div className="flex max-w-[40rem] flex-col gap-6 sm:flex-row sm:items-start">
          <PortraitSlot
            name={user.fullName}
            label={domain("portraitAlt", { name: user.fullName })}
            photo={
              shownPhoto
                ? { id: shownPhoto.id, alt: domain("portraitPhotoAlt", { name: user.fullName }) }
                : null
            }
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <p className="text-ink-soft">
              {t(
                photos.inReview?.status === "pending"
                  ? "photo.pending"
                  : photos.inReview?.status === "rejected"
                    ? "photo.rejected"
                    : photos.approved
                      ? "photo.approved"
                      : "photo.none",
              )}
            </p>
            <ActionForm action={uploadTutorPhotoAction} className="mt-5 flex flex-col gap-5">
              <FileField
                name="photo"
                label={t("photo.file")}
                hint={t("photo.hint")}
                accept="image/jpeg,image/png,image/webp"
                required
              />
              <SubmitButton pendingLabel={common("actions.saving")} className="self-start">
                {t("photo.upload")}
              </SubmitButton>
            </ActionForm>
            {photos.approved || photos.inReview ? (
              <ActionForm action={removeTutorPhotoAction} className="mt-4">
                <SubmitButton variant="secondary" size="sm" pendingLabel={common("actions.saving")}>
                  {t("photo.remove")}
                </SubmitButton>
              </ActionForm>
            ) : null}
          </div>
        </div>
      </Section>

      <Section title={t("publicTitle")}>
        <ActionForm action={updateTutorProfileAction} className="flex max-w-[40rem] flex-col gap-6">
          <FormTextField
            name="headline"
            label={t("headline")}
            hint={t("headlineHint")}
            defaultValue={profile.headline}
            maxLength={140}
            required
          />
          <FormTextAreaField
            name="bio"
            label={t("bio")}
            hint={t("bioHint")}
            defaultValue={profile.bio}
            rows={8}
            maxLength={3000}
            required
          />
          <FormTextAreaField
            name="education"
            label={t("education")}
            defaultValue={profile.education}
            maxLength={1500}
            required
          />
          <FormFieldset name="languages" legend={t("languages")}>
            <div className="grid grid-cols-2 gap-x-6 sm:grid-cols-3">
              {TUTOR_LANGUAGES.map((language) => (
                <FormChoiceField
                  key={language}
                  name="languages[]"
                  value={language}
                  label={domain(`languages.${language}`)}
                  defaultChecked={profile.languages.includes(language)}
                  showError={false}
                />
              ))}
            </div>
          </FormFieldset>
          <FormFieldset name="offersOnline" legend={t("formats")}>
            <FormChoiceField
              name="offersOnline"
              label={domain("formats.online")}
              defaultChecked={profile.offersOnline}
              showError={false}
            />
            <FormChoiceField
              name="offersInPerson"
              label={domain("formats.in_person")}
              defaultChecked={profile.offersInPerson}
              showError={false}
            />
          </FormFieldset>
          <FormTextField
            name="city"
            label={t("city")}
            optionalLabel={common("optional")}
            hint={t("cityHint")}
            defaultValue={profile.city ?? ""}
          />
          <FormTextField
            name="meetingUrl"
            type="url"
            label={t("meetingUrl")}
            optionalLabel={common("optional")}
            hint={t("meetingUrlHint")}
            defaultValue={profile.meetingUrl ?? ""}
            placeholder="https://"
          />
          <SubmitButton pendingLabel={common("actions.saving")} className="self-start">
            {common("actions.save")}
          </SubmitButton>
        </ActionForm>
      </Section>

      <Section title={t("offersTitle")}>
        <p className="max-w-measure text-ink-soft mb-6">{t("offersLead")}</p>
        <ActionForm action={saveOffersAction}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[46rem] text-left">
              <thead className="border-line-strong text-ink-soft border-b text-sm">
                <tr>
                  <th scope="col" className="py-3 pr-4 font-medium">
                    {t("offerColumns.subject")}
                  </th>
                  <th scope="col" className="w-28 py-3 pr-3 font-medium">
                    {t("offerColumns.from")}
                  </th>
                  <th scope="col" className="w-28 py-3 pr-3 font-medium">
                    {t("offerColumns.to")}
                  </th>
                  <th scope="col" className="w-24 py-3 pr-4 font-medium">
                    {t("offerColumns.rate")}
                  </th>
                  <th scope="col" className="py-3 font-medium">
                    {t("offerColumns.exams")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {catalogue.map((subject) => {
                  const offer = offers.find((candidate) => candidate.subjectId === subject.id);
                  const name = domain(`subjects.${subject.key as SubjectKey}`);
                  return (
                    <tr key={subject.id} className="align-top">
                      <td className="py-2 pr-4">
                        <input type="hidden" name="subjectId[]" value={subject.id} />
                        <label className="flex min-h-11 cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            name="enabled[]"
                            value={subject.id}
                            defaultChecked={offer !== undefined}
                            aria-label={t("offerLabels.enabled", { subject: name })}
                            className="accent-accent size-5 shrink-0"
                          />
                          <span>{name}</span>
                        </label>
                      </td>
                      {subject.category === "university" ? (
                        // Taught to students only: no school classes to choose.
                        <td colSpan={2} className="text-ink-soft py-2 pr-3">
                          <input type="hidden" name="minLevel[]" value={UNIVERSITY_LEVEL} />
                          <input type="hidden" name="maxLevel[]" value={UNIVERSITY_LEVEL} />
                          <span className="flex min-h-11 items-center">
                            {domain("level", { level: UNIVERSITY_LEVEL })}
                          </span>
                        </td>
                      ) : (
                        (["minLevel", "maxLevel"] as const).map((field) => (
                          <td key={field} className="py-2 pr-3">
                            <select
                              name={`${field}[]`}
                              defaultValue={offer?.[field] ?? (field === "minLevel" ? 5 : 12)}
                              aria-label={t(`offerLabels.${field === "minLevel" ? "from" : "to"}`, {
                                subject: name,
                              })}
                              className={cellInput}
                            >
                              {LEVELS.map((level) => (
                                <option key={level} value={level}>
                                  {domain("levelShort", { level })}
                                </option>
                              ))}
                            </select>
                          </td>
                        ))
                      )}
                      <td className="py-2 pr-4">
                        <input
                          type="number"
                          name="hourlyRate[]"
                          min={minHourlyRateCents / 100}
                          max={maxHourlyRateCents / 100}
                          step={1}
                          inputMode="numeric"
                          defaultValue={offer ? offer.hourlyRateCents / 100 : ""}
                          aria-label={t("offerLabels.rate", { subject: name })}
                          className={cellInput}
                        />
                      </td>
                      <td className="py-2">
                        <div className="flex flex-wrap gap-x-5">
                          {(subject.category === "university" ? [] : EXAM_TRACKS).map((track) => (
                            <label
                              key={track}
                              className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
                            >
                              <input
                                type="checkbox"
                                name="examTracks[]"
                                value={`${subject.id}:${track}`}
                                defaultChecked={offer?.examTracks.includes(track) ?? false}
                                aria-label={t("offerLabels.exam", {
                                  subject: name,
                                  exam: domain(`examTracks.${track}`),
                                })}
                                className="accent-accent size-4"
                              />
                              {track.toUpperCase()}
                            </label>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <SubmitButton pendingLabel={common("actions.saving")} className="mt-6">
            {t("offersSave")}
          </SubmitButton>
        </ActionForm>
      </Section>

      <AccountSettings user={user} phone={account?.phone ?? null} />
    </>
  );
}
