import NextLink from "next/link";

import { BoardIcon } from "./icons";

export function BoardTop({ children }: { children: React.ReactNode }) {
  return (
    <header data-slot="board-top" className="sp-top">
      {children}
    </header>
  );
}

/** The wide logo, light and dark, and what this site is. */
export function BoardBrand({ href, tag }: { href: string; tag: string }) {
  return (
    <NextLink
      data-slot="board-brand"
      className="sp-brand"
      href={href}
      aria-label={`nchats ${tag}`}
    >
      {/* `/assets` is what the proxy leaves alone */}
      <img
        className="sp-logo-light"
        src="/assets/logo.svg"
        alt=""
        width={101}
        height={28}
      />
      <img
        className="sp-logo-dark"
        src="/assets/logo-dark.svg"
        alt=""
        width={101}
        height={28}
      />
      <span>{tag}</span>
    </NextLink>
  );
}

export function BoardNav({
  label,
  items,
}: {
  label: string;
  items: { key: string; label: string; href: string; active: boolean }[];
}) {
  return (
    <nav data-slot="board-nav" className="sp-nav" aria-label={label}>
      {items.map((item) => (
        <NextLink
          key={item.key}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
        >
          {item.label}
        </NextLink>
      ))}
    </nav>
  );
}

export function BoardControls({ children }: { children: React.ReactNode }) {
  return (
    <div data-slot="board-controls" className="sp-ctl">
      {children}
    </div>
  );
}

/**
 * The link to the same page in the other language, named only by that
 * language's own name. A full load, since the other page has its own messages
 * and events.
 */
export function BoardLanguageLink({
  href,
  locale,
  name,
}: {
  href: string;
  /** The language of the page it leads to, and its name in that language. */
  locale: string;
  name: string;
}) {
  return (
    <a
      data-slot="board-language"
      className="sp-lang"
      href={href}
      hrefLang={locale}
      lang={locale}
    >
      <BoardIcon name="translate" size="sm" />
      <span>{name}</span>
    </a>
  );
}

export function BoardFoot({
  owner,
  siteHref,
  siteLabel,
  sourceHref,
  sourceLabel,
  zone,
}: {
  owner: string;
  siteHref: string;
  siteLabel: string;
  sourceHref: string;
  sourceLabel: string;
  /** Left out where no page says which zone its times are in. */
  zone?: string;
}) {
  return (
    <footer data-slot="board-foot" className="sp-foot">
      <span>{owner}</span>
      <a href={siteHref} target="_blank" rel="noreferrer">
        {siteLabel}
      </a>
      <a className="sp-src" href={sourceHref} target="_blank" rel="noreferrer">
        <BoardIcon name="code" size="xs" />
        {sourceLabel}
        <BoardIcon name="open_in_new" size="xs" />
      </a>
      {zone ? (
        <span className="sp-tz">
          <BoardIcon name="schedule" size="xs" />
          {zone}
        </span>
      ) : null}
    </footer>
  );
}
