/** Set when the self-hosted image is built: nothing may count on the hosted service's vendors. */
export const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOST === "true";
