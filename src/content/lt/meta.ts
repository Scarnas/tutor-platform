import type { PageMetaCatalogue } from "../meta";

/**
 * Title and description for every page, in one place. SEO copy can be rewritten here without
 * touching a component. `{subject}` and `{name}` are filled from page data.
 */
export const meta: PageMetaCatalogue = {
  "/": {
    title: "TutorBase: korepetitorių agentūra",
    description: "Parenkame patikrintą korepetitorių pagal mokinio klasę, dalyką ir tikslą.",
  },
  "/how-it-works": {
    title: "Kaip tai veikia",
    description: "Nuo užklausos iki pirmosios pamokos: ką darote jūs ir ką darome mes.",
  },
  "/subjects": {
    title: "Dalykai",
    description: "Mokykliniai ir aukštosios mokyklos dalykai, kurių moko TutorBase korepetitoriai.",
  },
  "/tutors": {
    title: "Korepetitoriai",
    description:
      "TutorBase patikrinti korepetitoriai. Filtruokite pagal dalyką, klasę, formą ir kainą.",
  },
  "/tutors/[subject]": {
    title: "{subject}: korepetitoriai",
    description: "Korepetitoriai, kurie moko šio dalyko: {subject}.",
  },
  "/tutor/[slug]": {
    title: "{name}, korepetitorius",
    description: "{name}: mokomi dalykai, klasės, kainos ir laisvas laikas.",
  },
  "/pricing": {
    title: "Kainos",
    description: "Kiek kainuoja pamokos, kaip mokama ir kokios atšaukimo sąlygos.",
  },
  "/faq": {
    title: "Dažniausiai užduodami klausimai",
    description: "Atsakymai apie korepetitorių parinkimą, pamokas, mokėjimus ir atšaukimą.",
  },
  "/become-a-tutor": {
    title: "Tapk korepetitoriumi",
    description: "Paraiška dirbti TutorBase korepetitoriumi ir kaip vyksta atranka.",
  },
  "/contact": { title: "Kontaktai", description: "Kaip susisiekti su TutorBase agentūra." },
  "/request": {
    title: "Užklausa korepetitoriui parinkti",
    description: "Trumpa forma: dalykas, klasė, tikslas ir jums tinkamas laikas.",
  },
  "/request/sent": { title: "Užklausa išsiųsta", index: false },
  "/legal/privacy": {
    title: "Privatumo politika",
    description: "Kokius asmens duomenis TutorBase tvarko, kam ir kiek laiko.",
  },
  "/legal/terms": {
    title: "Paslaugų teikimo taisyklės",
    description: "TutorBase paslaugų teikimo, apmokėjimo ir atšaukimo taisyklės.",
  },
  "/legal/cookies": {
    title: "Slapukų politika",
    description: "Kokius slapukus naudoja TutorBase svetainė ir kam jie reikalingi.",
  },

  "/login": { title: "Prisijungimas", index: false },
  "/register": { title: "Paskyros kūrimas", index: false },
  "/forgot-password": { title: "Slaptažodžio priminimas", index: false },
  "/reset-password": { title: "Naujas slaptažodis", index: false },
  "/verify-email": { title: "El. pašto patvirtinimas", index: false },
  "/accept-invite": { title: "Mokinio paskyra", index: false },

  "/account": { title: "Paskyra", index: false },
  "/account/lessons": { title: "Pamokos", index: false },
  "/account/lessons/[id]": { title: "Pamoka", index: false },
  "/account/students": { title: "Mokiniai", index: false },
  "/account/balance": { title: "Balansas", index: false },
  "/account/invoices": { title: "Sąskaitos", index: false },
  "/account/invoices/[id]": { title: "Mokėjimo kvitas", index: false },
  "/account/settings": { title: "Nustatymai", index: false },
  "/book/[slug]": { title: "Pamokos rezervacija", index: false },
  "/payment/return": { title: "Mokėjimas", index: false },

  "/teach": { title: "Korepetitoriaus paskyra", index: false },
  "/teach/availability": { title: "Grafikas", index: false },
  "/teach/lessons": { title: "Pamokos", index: false },
  "/teach/lessons/[id]": { title: "Pamoka", index: false },
  "/teach/earnings": { title: "Uždarbis", index: false },
  "/teach/profile": { title: "Profilis", index: false },

  "/admin": { title: "Administravimas", index: false },
  "/admin/requests": { title: "Užklausos", index: false },
  "/admin/requests/[id]": { title: "Užklausa", index: false },
  "/admin/applications": { title: "Paraiškos", index: false },
  "/admin/applications/[id]": { title: "Paraiška", index: false },
  "/admin/users": { title: "Naudotojai", index: false },
  "/admin/lessons": { title: "Pamokos", index: false },
  "/admin/payments": { title: "Mokėjimai", index: false },
  "/admin/reviews": { title: "Atsiliepimai", index: false },
  "/admin/promo-codes": { title: "Nuolaidų kodai", index: false },
  "/admin/reports": { title: "Ataskaitos", index: false },
};
