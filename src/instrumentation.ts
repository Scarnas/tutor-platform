import type { Instrumentation } from "next";

/**
 * Runs once when the server process starts. Loading the environment module here means a
 * missing or invalid variable stops the server at boot, not on the first request.
 */
export async function register(): Promise<void> {
  await import("@/config/env");
}

/**
 * Counts every error the server catches as a site event, next to the log line. Only the route,
 * the error's class and its digest are kept: the message can quote user input.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { recordSiteEvents } = await import("@/features/insights/record");
    const digest =
      typeof error === "object" && error !== null && "digest" in error
        ? String(error.digest).slice(0, 64)
        : null;
    await recordSiteEvents([
      {
        name: "error.server",
        route: context.routePath,
        props: {
          routeType: context.routeType,
          errorName: error instanceof Error ? error.name : "UnknownError",
          digest,
        },
      },
    ]);
  } catch {
    // Reporting an error must never raise another one.
  }
};
