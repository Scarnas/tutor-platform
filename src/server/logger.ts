type Fields = Record<string, string | number | boolean | null | undefined>;

/**
 * Structured logs on stdout/stderr. Callers pass ids and codes only: never names, emails,
 * phone numbers or message bodies.
 */
function write(level: "info" | "warn" | "error", event: string, fields: Fields = {}): void {
  const line = JSON.stringify({ level, event, time: new Date().toISOString(), ...fields });
  (level === "error" ? process.stderr : process.stdout).write(`${line}\n`);
}

export const logger = {
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, error: unknown, fields?: Fields) =>
    write("error", event, {
      ...fields,
      error: error instanceof Error ? error.name : "UnknownError",
      detail: error instanceof Error ? error.message : undefined,
    }),
};
