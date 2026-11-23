/**
 * Reviews from real students and parents shown on the home page, copied word for word as they
 * were given. Never invent or edit one: the site promises that reviews come from families whose
 * lessons really happened. The home page hides the section while this list is empty.
 */
export type Testimonial = {
  /** The tutor's first name, as the review names them. */
  tutor: string;
  /** The tutor's profile slug, so the review also appears on their profile page. */
  tutorSlug: string;
  quote: string;
  /** First name, as the family agreed to be shown. Left out when the review was anonymous. */
  name?: string;
  /** Stars out of 5. */
  rating: number;
};

export const testimonials: Testimonial[] = [
  {
    tutor: "Arijus",
    tutorSlug: "arijus-valikonis",
    name: "Jonas",
    rating: 5,
    quote:
      "Iš pradžių matematika man atrodė kaip kalnas, kurio neįmanoma įveikti, bet čia viską išaiškino taip paprastai, kad net keista. Labai gerai, jog galima drąsiai klaust, kai kas nors neaišku – jokių streso ar įtampos. Tikrai pagelbėjo ruošiantis atsiskaitymams.",
  },
  {
    tutor: "Arijus",
    tutorSlug: "arijus-valikonis",
    rating: 5,
    quote:
      "Labai patiko, kad ne tik parodo galutinį atsakymą, bet ir padeda suprasti pačią esmę, kodėl sprendžiam tokiu būdu. Po kelių užsiėmimų pati pagaliau pradėjau gaudytis temose, kurios anksčiau sekėsi sunkiai.",
  },
  {
    tutor: "Arijus",
    tutorSlug: "arijus-valikonis",
    name: "Gediminas",
    rating: 5,
    quote:
      "Vaikui labai tiko ir patiko. Sakė, kad Arijus vienas iš geriausių korepetitorių iš kurių yra bandžius,stipriai rekomenduojam",
  },
  {
    tutor: "Tautvydas",
    tutorSlug: "tautvydas-venckus",
    name: "Gabija",
    rating: 5,
    quote:
      "Tautvydas sugeba paaiškinti netgi tokias temas, kurios mokykloje atrodo kaip visiška mįslė. Labai faina, kad niekur neskuba ir tikrai įsitikina, jog viską perpratau iki galo.",
  },
  {
    tutor: "Tautvydas",
    tutorSlug: "tautvydas-venckus",
    name: "Benas",
    rating: 5,
    quote:
      "Super, padėjo pasiruošti kontroliniui ir uždaryti tas spragas, su kuriomis vargau kelis mėnesius. Pamokos tikrai neprailgsta, nes daug patys sprendžiam, o ne vien sėdim ir klausom.",
  },
  {
    tutor: "Tautvydas",
    tutorSlug: "tautvydas-venckus",
    name: "Gitana",
    rating: 5,
    quote: "Tikrai puikus mokytojas. Sūnaus vidurkis pakilo per du balus!",
  },
  {
    tutor: "Rokas",
    tutorSlug: "rokas-sidagis",
    name: "Mantas",
    rating: 5,
    quote:
      "Rokas dėsto labai aiškiai, o po teorijos iškart duoda panašių uždavinių pasitreniruoti, todėl informacija galvoje susiguli puikiai. Labai gelbėja prieš atsiskaitymus.",
  },
  {
    tutor: "Rokas",
    tutorSlug: "rokas-sidagis",
    name: "Austėja",
    rating: 5,
    quote:
      "Labai patiko tai, kad pamokos nėra šabloninės – viskas pritaikoma prie to, ko man tuo metu labiausiai reikia. Nesijaučia jokio lėkimo, svarbiausia yra supratimas, o ne tiesiog „praeiti programą“.",
  },
  {
    tutor: "Rokas",
    tutorSlug: "rokas-sidagis",
    name: "Dominykas",
    rating: 5,
    quote:
      "Anksčiau visada sustodavau ties pačia uždavinio pradžia ir nežinodavau, nuo ko pradėti. Dabar, žingsnis po žingsnio viską susidėlioju galvoje. Tiems, kas ieško aiškumo – geriausias pasirinkimas.",
  },
  {
    tutor: "Gustavas",
    tutorSlug: "gustavas-bobina",
    name: "Emilija",
    rating: 5,
    quote:
      "Gustavas moka kalbėti suprantamai, be jokių sausų ir nuobodžių terminų. Kai kažkas neaišku, be problemų galim grįžti prie pradžios ir išsiaiškinti iš naujo.",
  },
  {
    tutor: "Gustavas",
    tutorSlug: "gustavas-bobina",
    name: "Paulius",
    rating: 5,
    quote:
      "Labai geras pasirinkimas prieš kontrolinius darbus. Dėmesys telkiamas į praktiką ir realius uždavinius, o ne tik į sausą teoriją, todėl ir jautiesi užtikrintai.",
  },
  {
    tutor: "Gustavas",
    tutorSlug: "gustavas-bobina",
    name: "Viktorija",
    rating: 5,
    quote:
      "Pamokose tvyro labai jauki aura, todėl nebėra gėda paklausti net pačio kvailiausio ar paprasčiausio dalyko. Jaučiu, kaip su kiekviena pamoka vis labiau pasitikiu savo jėgomis.",
  },
  {
    tutor: "Motiejus",
    tutorSlug: "motiejus-gruzdaitis",
    name: "Nojus",
    rating: 5,
    quote:
      "Motiejus išdėsto temą ir iškart padeda išspręsti kelis pavyzdžius, kad pamatyčiau, kaip viskas veikia praktikoje. Man toks mokymosi ritmas yra pats geriausias.",
  },
  {
    tutor: "Motiejus",
    tutorSlug: "motiejus-gruzdaitis",
    name: "Ieva",
    rating: 5,
    quote:
      "Jeigu mokykloje kažką praleidau ar nesupratau, čia greitai užpildom visas spragas. Paaiškinimai labai konkretūs, nereikia mechaniškai kalti jokių formulių.",
  },
  {
    tutor: "Motiejus",
    tutorSlug: "motiejus-gruzdaitis",
    name: "Kajus",
    rating: 5,
    quote: "Naudos tikrai daug, ypač kai užpakalis svyla prieš kontrolinį.",
  },
  {
    tutor: "Matas",
    tutorSlug: "matas-balsys",
    name: "Deimantė",
    rating: 5,
    quote:
      "Matas – begalinės kantrybės žmogus, viską išaiškina ramiai ir suprantamai. Gali klausti dešimt kartų to paties ir žinai, kad niekas į tave kreivai nepažiūrės.",
  },
  {
    tutor: "Matas",
    tutorSlug: "matas-balsys",
    name: "Arminas",
    rating: 5,
    quote:
      "Pradėjau matematiką matyti visai kitaip. Dabar ne tik žinau, kokį veiksmą daryti, bet ir suprantu, iš kur ta taisyklė ar formulė išvis atsiranda. Tikrai verta investuoti laiką.",
  },
  {
    tutor: "Matas",
    tutorSlug: "matas-balsys",
    name: "Saulė",
    rating: 5,
    quote:
      "Viskas labai konkrečiai ir į dešimtuką – koncentruojamės būtent į tas vietas, kur man sunkiausia. Prieš atsiskaitymus dabar sėdžiu kur kas ramesnė.",
  },
];

export function testimonialsFor(tutorSlug: string): Testimonial[] {
  return testimonials.filter((testimonial) => testimonial.tutorSlug === tutorSlug);
}
