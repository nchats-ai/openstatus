import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

/**
 * `NODE_ENV` is read through this alias rather than as a literal
 * `process.env.NODE_ENV` member access, which some bundlers fold into a
 * build-time string; the alias keeps it a runtime value.
 */
const processEnv: Record<string, string | undefined> = process.env;

/** An unset variable and an empty one both mean "keep the default". */
function optionalSetting<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) => (value === "" ? undefined : value),
    schema.optional(),
  );
}

/** `address@example.com` or `Name <address@example.com>`, one line. */
const fromHeader = z.string().refine(
  (value) => {
    if (/\p{Cc}/u.test(value)) return false;
    const named = /^[^<>@]*<([^<>]*)>$/.exec(value);
    return z.email().safeParse(named ? named[1] : value).success;
  },
  { message: "Expected `address@domain` or `Name <address@domain>`" },
);

export const env = createEnv({
  server: {
    RESEND_API_KEY: z.string().min(1),
    NODE_ENV: z.string().prefault("development"),
    // Sender settings; unset keeps the addresses of openstatus.dev.
    EMAIL_SUBSCRIBERS_ADDRESS: optionalSetting(z.email()),
    EMAIL_ALERTS_FROM: optionalSetting(fromHeader),
    EMAIL_ACCOUNT_FROM: optionalSetting(fromHeader),
    EMAIL_PERSONAL_FROM: optionalSetting(fromHeader),
  },
  runtimeEnv: {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    NODE_ENV: processEnv.NODE_ENV,
    EMAIL_SUBSCRIBERS_ADDRESS: process.env.EMAIL_SUBSCRIBERS_ADDRESS,
    EMAIL_ALERTS_FROM: process.env.EMAIL_ALERTS_FROM,
    EMAIL_ACCOUNT_FROM: process.env.EMAIL_ACCOUNT_FROM,
    EMAIL_PERSONAL_FROM: process.env.EMAIL_PERSONAL_FROM,
  },
});
