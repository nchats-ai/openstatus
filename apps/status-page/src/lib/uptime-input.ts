import type { RouterInputs, RouterOutputs } from "@openstatus/api";

type Page = NonNullable<RouterOutputs["statusPage"]["get"]>;
type UptimeInput = RouterInputs["statusPage"]["getUptime"];

/**
 * What the calendar is asked with. The server's prefetch and the client's query
 * build it here, so both make one cache key.
 */
export function uptimeInput(
  slug: string,
  page: Pick<Page, "pageComponents">,
  view: {
    cardType: UptimeInput["cardType"];
    barType: UptimeInput["barType"];
    days: UptimeInput["days"];
  },
) {
  return {
    slug,
    pageComponentIds: page.pageComponents.map((c) => c.id.toString()),
    ...view,
  };
}
