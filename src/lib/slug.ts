const LITHUANIAN: Record<string, string> = {
  ą: "a",
  č: "c",
  ę: "e",
  ė: "e",
  į: "i",
  š: "s",
  ų: "u",
  ū: "u",
  ž: "z",
};

/** "Rūta Žemaitė" becomes "ruta-zemaite". Anything outside a-z and 0-9 becomes a hyphen. */
export function slugify(input: string): string {
  return input
    .toLocaleLowerCase("lt")
    .replace(/[ąčęėįšųūž]/g, (letter) => LITHUANIAN[letter] ?? letter)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The first of "base", "base-2", "base-3"... that `isTaken` does not claim. */
export async function uniqueSlug(
  base: string,
  isTaken: (slug: string) => Promise<boolean>,
): Promise<string> {
  const root = base || "korepetitorius";
  for (let suffix = 1; ; suffix += 1) {
    const candidate = suffix === 1 ? root : `${root}-${suffix}`;
    if (!(await isTaken(candidate))) return candidate;
  }
}
