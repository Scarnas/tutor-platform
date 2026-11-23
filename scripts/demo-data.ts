import type { SubjectKey } from "../src/content/subjects";
import type { WeeklyRule } from "../src/domain/availability";
import type { ExamTrack } from "../src/domain/levels";

/**
 * Demo content. Everything here is fictional and labelled as such: accounts live under
 * DEMO_EMAIL_DOMAIN, tutor rows carry is_demo = true, and the surname "Pavyzdys" means
 * "Example". Remove it all with `npm run db:seed:remove`.
 */
export const DEMO_EMAIL_DOMAIN = "demo.tutorbase.test";
export const demoEmail = (name: string): string => `${name}@${DEMO_EMAIL_DOMAIN}`;

const DEMO_BIO =
  "Tai demonstracinis profilis, sukurtas svetainės veikimui parodyti. Čia bus paties korepetitoriaus parašytas prisistatymas: kaip jis dirba, ko tikėtis per pirmąją pamoką ir kokiems mokiniams jo pamokos tinka labiausiai.";
const DEMO_EDUCATION =
  "Demonstracinis įrašas. Čia bus nurodytas korepetitoriaus išsilavinimas ir darbo patirtis.";

const window = (weekdays: number[], startHour: number, endHour: number): WeeklyRule[] =>
  weekdays.map((weekday) => ({ weekday, startMinute: startHour * 60, endMinute: endHour * 60 }));

type DemoOffer = {
  subject: SubjectKey;
  minLevel: number;
  maxLevel: number;
  hourlyRateCents: number;
  examTracks: ExamTrack[];
};

export type DemoTutor = {
  account: string;
  fullName: string;
  slug: string;
  status: "approved" | "pending";
  headline: string;
  bio: string;
  education: string;
  languages: string[];
  offersOnline: boolean;
  offersInPerson: boolean;
  city: string | null;
  offers: DemoOffer[];
  rules: WeeklyRule[];
};

export const demoTutors: DemoTutor[] = [
  {
    account: "korepetitorius",
    fullName: "Jonas Pavyzdys",
    slug: "jonas-pavyzdys",
    status: "approved",
    headline: "Demonstracinis profilis: matematika ir fizika 5-12 klasėms",
    bio: DEMO_BIO,
    education: DEMO_EDUCATION,
    languages: ["lt", "en"],
    offersOnline: true,
    offersInPerson: true,
    city: "Vilnius",
    offers: [
      {
        subject: "mathematics",
        minLevel: 5,
        maxLevel: 12,
        hourlyRateCents: 2500,
        examTracks: ["pupp", "vbe"],
      },
      { subject: "physics", minLevel: 9, maxLevel: 12, hourlyRateCents: 2200, examTracks: ["vbe"] },
    ],
    rules: [...window([1, 2, 3, 4], 16, 20), ...window([6], 10, 14)],
  },
  {
    account: "korepetitore",
    fullName: "Ona Pavyzdienė",
    slug: "ona-pavyzdiene",
    status: "approved",
    headline: "Demonstracinis profilis: lietuvių kalba ir literatūra",
    bio: DEMO_BIO,
    education: DEMO_EDUCATION,
    languages: ["lt"],
    offersOnline: true,
    offersInPerson: false,
    city: null,
    offers: [
      {
        subject: "lithuanian",
        minLevel: 5,
        maxLevel: 12,
        hourlyRateCents: 2400,
        examTracks: ["pupp", "vbe", "mbe"],
      },
    ],
    rules: [...window([2, 4], 15, 19), ...window([7], 10, 13)],
  },
  {
    account: "kalbos",
    fullName: "Petras Pavyzdaitis",
    slug: "petras-pavyzdaitis",
    status: "approved",
    headline: "Demonstracinis profilis: anglų ir vokiečių kalbos",
    bio: DEMO_BIO,
    education: DEMO_EDUCATION,
    languages: ["lt", "en", "de"],
    offersOnline: true,
    offersInPerson: true,
    city: "Kaunas",
    offers: [
      {
        subject: "english",
        minLevel: 1,
        maxLevel: 12,
        hourlyRateCents: 2000,
        examTracks: ["pupp", "vbe"],
      },
      { subject: "german", minLevel: 5, maxLevel: 10, hourlyRateCents: 2000, examTracks: [] },
    ],
    rules: window([1, 3, 5], 14, 19),
  },
  {
    account: "programavimas",
    fullName: "Marija Pavyzdytė",
    slug: "marija-pavyzdyte",
    status: "approved",
    headline: "Demonstracinis profilis: informatika, programavimas, aukštoji matematika",
    bio: DEMO_BIO,
    education: DEMO_EDUCATION,
    languages: ["lt", "en"],
    offersOnline: true,
    offersInPerson: false,
    city: null,
    offers: [
      {
        subject: "informatics",
        minLevel: 5,
        maxLevel: 12,
        hourlyRateCents: 2600,
        examTracks: ["vbe"],
      },
      { subject: "programming", minLevel: 9, maxLevel: 13, hourlyRateCents: 3000, examTracks: [] },
      {
        subject: "university_mathematics",
        minLevel: 13,
        maxLevel: 13,
        hourlyRateCents: 3500,
        examTracks: [],
      },
    ],
    rules: [...window([1, 2, 3, 4, 5], 18, 21), ...window([6], 12, 16)],
  },
  {
    account: "paraiska",
    fullName: "Rasa Pavyzdaitė",
    slug: "rasa-pavyzdaite",
    status: "pending",
    headline: "Demonstracinė paraiška: chemija ir biologija",
    bio: DEMO_BIO,
    education: DEMO_EDUCATION,
    languages: ["lt"],
    offersOnline: true,
    offersInPerson: false,
    city: null,
    offers: [
      {
        subject: "chemistry",
        minLevel: 8,
        maxLevel: 12,
        hourlyRateCents: 2300,
        examTracks: ["vbe"],
      },
      { subject: "biology", minLevel: 7, maxLevel: 12, hourlyRateCents: 2300, examTracks: ["vbe"] },
    ],
    rules: window([2, 4], 16, 19),
  },
];

export const demoAdmin = { account: "admin", fullName: "Demo Administratorius" };

export const demoGuardian = {
  account: "tevai",
  fullName: "Daiva Pavyzdienė",
  phone: "+37060000000",
  startingCreditCents: 15000,
  student: { firstName: "Lukas", level: 9, birthYear: 2011 },
};
