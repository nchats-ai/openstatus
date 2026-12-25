// For the packages that build a subscriber link but do not depend on
// `@openstatus/emails`. A module of its own, so a test that stubs the
// subscriptions package keeps the real helpers.
export {
  statusPageUrl,
  unlessUnconfigured,
} from "@openstatus/emails/src/settings";
export { SendAnswerLostError } from "@openstatus/emails/src/send-error";
export { VERIFICATION_LINK_MS } from "@openstatus/emails/src/verification-link";
