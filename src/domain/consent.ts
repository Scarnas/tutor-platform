/**
 * Only the birth year is stored, so age is taken as the youngest it could be: someone born in
 * 2010 is treated as 15 for the whole of 2026. This errs on the side of guardian control.
 */
export function minimumAge(birthYear: number, now: Date): number {
  return now.getUTCFullYear() - birthYear - 1;
}

export function canHaveOwnLogin(birthYear: number, now: Date, minimumLoginAge: number): boolean {
  return minimumAge(birthYear, now) >= minimumLoginAge;
}

export function isMinor(birthYear: number, now: Date): boolean {
  return minimumAge(birthYear, now) < 18;
}
