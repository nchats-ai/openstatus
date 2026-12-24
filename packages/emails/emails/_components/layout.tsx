/** @jsxRuntime automatic @jsxImportSource react */

import { locales } from "@openstatus/locales";
import type * as React from "react";
import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Link,
  Preview,
  Section,
} from "react-email";

import { emailSetting } from "../../src/settings";
import { subscriberCopy } from "./copy";
import { Footer } from "./footer";
import type { EmailLanguage } from "./language";
import { Pill } from "./pill";
import { colors, styles, type Tone } from "./styles";

export interface Brand {
  name: string;
  href: string;
  /** Hosted PNG; inline SVG data URIs are stripped by Gmail. */
  logo?: string;
}

/** The header of an e-mail that speaks for the service, not for a status page. */
function serviceBrand(): Brand {
  return {
    name: emailSetting("EMAIL_FOOTER_NAME"),
    href: emailSetting("EMAIL_SITE_URL"),
  };
}

// Tokenized links (verify, magic link) are one-time: a mail scanner following
// the header link would consume them, so the brand points at the page itself:
// its origin, and the path of a page that lives under one (`/en`).
function pageHome(href: string) {
  try {
    const { origin, pathname } = new URL(href);
    const [, segment] = pathname.split("/");
    const name = segment?.toLowerCase();
    const mounted = locales.some((locale) => locale === name);
    return mounted ? `${origin}/${segment}` : origin;
  } catch {
    return href;
  }
}

export function statusPageBrand(
  page: string,
  href: string,
  logo?: string,
  language: EmailLanguage = "en",
) {
  const named =
    /\bstatus$/i.test(page) ||
    (language === "pt-BR" && /^status\b/i.test(page));
  return {
    name: named ? page : subscriberCopy[language].brand(page),
    href: pageHome(href),
    logo,
  } satisfies Brand;
}

interface LayoutProps {
  preview: string;
  pill?: { tone: Tone; label: string };
  brand?: Brand;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  language?: EmailLanguage;
}

export function Layout({
  preview,
  pill,
  brand = serviceBrand(),
  footer = <Footer />,
  children,
  language = "en",
}: LayoutProps) {
  return (
    <Html lang={language}>
      <Head>
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
      </Head>
      <Preview>{preview}</Preview>
      <Body style={styles.main}>
        <Container style={styles.container}>
          <Section style={styles.card}>
            <Section style={styles.header}>
              <table
                role="presentation"
                width="100%"
                cellPadding={0}
                cellSpacing={0}
              >
                <tbody>
                  <tr>
                    {brand.logo ? (
                      <td width={40} valign="middle">
                        <Img
                          src={brand.logo}
                          width="28"
                          height="28"
                          alt=""
                          style={{ display: "block", borderRadius: "999px" }}
                        />
                      </td>
                    ) : null}
                    <td valign="middle">
                      <Link
                        href={brand.href}
                        style={{
                          color: colors.foreground,
                          fontSize: "15px",
                          fontWeight: 600,
                          textDecoration: "none",
                        }}
                      >
                        {brand.name}
                      </Link>
                    </td>
                    {pill ? (
                      <td align="right" valign="middle">
                        <Pill tone={pill.tone}>{pill.label}</Pill>
                      </td>
                    ) : null}
                  </tr>
                </tbody>
              </table>
            </Section>
            <Section style={styles.content}>{children}</Section>
          </Section>
          {footer}
        </Container>
      </Body>
    </Html>
  );
}
