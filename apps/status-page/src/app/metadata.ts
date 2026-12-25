import type { Metadata } from "next";

import { splitPageAddress } from "@/lib/page-address";
import { THEME_EXPLORER_URL } from "@/lib/theme-explorer-host";

export const TITLE = "Status Page";
export const DESCRIPTION =
  "Status page customization with built-in themes. Explore all themes and contribute your own theme.";

/** The product's own icons, served by the page itself. */
export const pageIcons = {
  icon: [
    { url: "/assets/favicon.svg", type: "image/svg+xml" },
    { url: "/assets/icons/48x48.png", sizes: "48x48", type: "image/png" },
    { url: "/assets/icons/192x192.png", sizes: "192x192", type: "image/png" },
  ],
  apple: [
    { url: "/assets/icons/180x180.png", sizes: "180x180" },
    { url: "/assets/icons/167x167.png", sizes: "167x167" },
  ],
} satisfies Metadata["icons"];

export const defaultMetadata: Metadata = {
  title: {
    template: `%s | ${TITLE}`,
    default: TITLE,
  },
  icons: pageIcons,
  description: DESCRIPTION,
  metadataBase: new URL("https://www.openstatus.dev"),
  // Unresolved hosts render the 404 off this layout — keep them out of the
  // index. Status pages and the theme explorer set their own `robots`.
  robots: { index: false, follow: false },
};

export const twitterMetadata: Metadata["twitter"] = {
  title: TITLE,
  description: DESCRIPTION,
  card: "summary_large_image",
};

export const ogMetadata: Metadata["openGraph"] = {
  title: TITLE,
  description: DESCRIPTION,
  type: "website",
};

/**
 * What a link to a page shows where it is shared, served by the page's own
 * host. A page without one has no picture.
 */
export function previewImages(customDomain: string | null | undefined) {
  if (!customDomain) return [];
  return [
    {
      // `/assets` is at the host itself, also for a page under a path
      url: `https://${splitPageAddress(customDomain).host}/assets/og.png`,
      width: 1200,
      height: 630,
      type: "image/png",
      alt: "nchats Status",
    },
  ];
}

/** Theme explorer only: no status page or 404 takes its canonical address. */
export function themeExplorerMetadata({
  indexable,
}: {
  indexable: boolean;
}): Metadata {
  return {
    alternates: { canonical: THEME_EXPLORER_URL },
    robots: indexable
      ? { index: true, follow: true }
      : { index: false, follow: false },
    twitter: twitterMetadata,
    openGraph: ogMetadata,
  };
}
