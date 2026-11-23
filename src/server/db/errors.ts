/** PostgreSQL error codes this app reacts to. */
const EXCLUSION_VIOLATION = "23P01";
const UNIQUE_VIOLATION = "23505";

function postgresCode(error: unknown): string | null {
  for (let current = error, depth = 0; current && depth < 4; depth += 1) {
    if (typeof current !== "object") return null;
    const { code, cause } = current as { code?: unknown; cause?: unknown };
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = cause;
  }
  return null;
}

/** True when an insert or update lost to the lessons overlap constraint: the slot is taken. */
export function isExclusionViolation(error: unknown): boolean {
  return postgresCode(error) === EXCLUSION_VIOLATION;
}

export function isUniqueViolation(error: unknown): boolean {
  return postgresCode(error) === UNIQUE_VIOLATION;
}
