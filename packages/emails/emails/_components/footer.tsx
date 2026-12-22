/** @jsxRuntime automatic @jsxImportSource react */

import type * as React from "react";
import { Link, Section, Text } from "react-email";

import { emailSetting } from "../../src/settings";
import { subscriberCopy } from "./copy";
import type { EmailLanguage } from "./language";
import { colors, styles } from "./styles";

interface FooterLink {
  label: string;
  href: string;
}

const line = {
  margin: "0 0 6px",
  fontSize: "13px",
  lineHeight: "20px",
  color: colors.muted,
} satisfies React.CSSProperties;

const link = { color: colors.muted, textDecoration: "underline" };

export function Footer({
  reason,
  rule,
  links = [],
  language = "en",
}: {
  language?: EmailLanguage;
  /** Why the reader got this email. */
  reason?: string;
  /** Alert-rule variant, e.g. "latency > 250ms × 3". */
  rule?: string;
  /** Only pass a link where the page behind it exists. */
  links?: FooterLink[];
}) {
  return (
    <Section style={{ padding: "24px 16px 0", textAlign: "center" }}>
      {rule ? (
        <Text style={line}>
          Alert rule: <span style={styles.mono}>{rule}</span>
        </Text>
      ) : null}
      {reason ? <Text style={line}>{reason}</Text> : null}
      {links.length > 0 ? (
        <Text style={line}>
          {links.map((l, i) => (
            <span key={l.href}>
              {i > 0 ? " · " : null}
              <Link href={l.href} style={link}>
                {l.label}
              </Link>
            </span>
          ))}
        </Text>
      ) : null}
      <Text style={{ ...line, margin: 0, color: colors.faint }}>
        {emailSetting("EMAIL_FOOTER_NAME")} ·{" "}
        {emailSetting("EMAIL_FOOTER_ADDRESS")} ·{" "}
        <Link
          href={`mailto:${emailSetting("EMAIL_SUPPORT_ADDRESS")}`}
          style={{ ...link, color: colors.faint }}
        >
          {subscriberCopy[language].support}
        </Link>
      </Text>
    </Section>
  );
}
