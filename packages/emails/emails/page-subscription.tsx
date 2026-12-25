/** @jsxRuntime automatic @jsxImportSource react */

import { z } from "zod";

import { VERIFICATION_LINK_MS } from "../src/verification-link";
import { Actions } from "./_components/actions";
import { subscriberCopy } from "./_components/copy";
import { Footer } from "./_components/footer";
import { formatLinkTerm } from "./_components/format";
import { Heading } from "./_components/heading";
import { emailLanguage } from "./_components/language";
import { Layout, statusPageBrand } from "./_components/layout";

export const PageSubscriptionSchema = z.object({
  page: z.string(),
  link: z.string(),
  /** The status page's default language. */
  locale: z.string().optional(),
  /** The names of the chosen services; none means the whole page. */
  components: z.array(z.string()).optional(),
  /** How long the link works; none means the full term. */
  linkTermMs: z.number().optional(),
  img: z
    .object({
      src: z.string(),
      alt: z.string(),
      href: z.string(),
    })
    .optional(),
});

export type PageSubscriptionProps = z.infer<typeof PageSubscriptionSchema>;

const PageSubscriptionEmail = ({
  page,
  link,
  img,
  locale,
  components,
  linkTermMs = VERIFICATION_LINK_MS,
}: PageSubscriptionProps) => {
  const language = emailLanguage(locale);
  const copy = subscriberCopy[language].subscription;
  const term = formatLinkTerm(linkTermMs, language);
  return (
    <Layout
      language={language}
      preview={copy.preview(term)}
      brand={statusPageBrand(page, img?.href ?? link, img?.src, language)}
      pill={{ tone: "neutral", label: copy.pill }}
      footer={<Footer language={language} reason={copy.reason(page)} />}
    >
      <Heading title={copy.title(page)}>
        {components?.length
          ? copy.bodyForServices(components.join(", "), term)
          : copy.body(term)}
      </Heading>
      <Actions primary={{ label: copy.action, href: link }} />
    </Layout>
  );
};

PageSubscriptionEmail.PreviewProps = {
  link: "https://slug.openstatus.dev/verify/token",
  page: "Acme",
} satisfies PageSubscriptionProps;

export default PageSubscriptionEmail;
