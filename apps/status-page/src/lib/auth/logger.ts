import type { LoggerInstance } from "@auth/core/types";
import { withoutQueryParams } from "@openstatus/utils/src/query-error";
// Import from next-auth, not @auth/core: guarantees the same class next-auth
// throws, even if the catalog and next-auth pin different @auth/core versions.
import { AuthError } from "next-auth";

/**
 * Auth.js' default logger, minus `UnknownAction`: scanners probing
 * `/api/auth/<anything>` already get a 400, and each probe would otherwise
 * reach Sentry as a new issue via captureConsoleIntegration.
 */
export const logger: Partial<LoggerInstance> = {
  error(logged) {
    const error = withoutQueryParams(logged) as Error;
    if (error instanceof AuthError && error.type === "UnknownAction") return;

    const name = error instanceof AuthError ? error.type : error.name;
    console.error(`[auth][error] ${name}: ${error.message}`);

    const cause = error.cause;
    if (cause && typeof cause === "object" && "err" in cause) {
      const { err: thrown, ...data } = cause as { err: unknown };
      const err = withoutQueryParams(thrown);
      if (err instanceof Error) console.error("[auth][cause]:", err.stack);
      console.error("[auth][details]:", JSON.stringify(data, null, 2));
    } else if (error.stack) {
      console.error(error.stack.replace(/.*/, "").substring(1));
    }
  },
};
