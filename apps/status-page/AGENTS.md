# AGENTS.md — apps/status-page

Public, unauthenticated, multi-tenant: the page is resolved from the request
host or the `[domain]` segment. Assume every response you touch is served to
anonymous visitors and cached.

## Gated content

Pages can be gated (password, email domain, IP range). Any new surface that
renders page content (route, API handler, feed, embed) applies the same gate
the HTML route applies. Mirror `apps/status-page/src/app/api/markdown/[[...path]]`
and `apps/status-page/src/app/api/status/[[...path]]`.

The decision lives in `packages/services/src/page-access`. A new tRPC
procedure that returns page content reads through a
`packages/services/src/public-status-page` verb that calls
`requirePageAccess`, with a visitor from `visitorFromCtx`
(`packages/api/src/lib/page-access.ts`): it carries the password rate limit,
whose budget every entry point must share, so never build a visitor another
way. `guardTRPCSource` filters on a
spoofable header and is not a security boundary.

The viewer session is passed as `viewerAuth`, never as `auth`: viewer ids and
dashboard user ids share a numeric space.

Never log or report tRPC `input`: it carries page passwords and subscriber
tokens.

## Caching

Markdown and JSON representations negotiate on `Accept` at the same URL, so
every response sets `Vary: Accept` plus a strong ETag. Cache-control depends on
the page's access type: a gated page must not inherit a public TTL.

## Theming

Themes come from `@openstatus/theme-store` as OKLCH CSS variables; add or edit
a theme there. `--radius` is themed and this app sets it to `0rem`, so a pill
that stays a pill under a square theme is the bug: fix the component, never add
another override like `.rounded-full` in `globals.css`.

Impact labels are coloured text only, no dots or chevrons. Their hover
affordance is a dashed muted underline, never one tinted with the impact
colour.

## The public board

The pages a visitor reads (`src/components/content/board/`) follow their own
drawing. The Theming rules above and the look in `docs/DESIGN.md` (square
corners, no pills, shared tokens, theme colours) do not apply to them.

- Colours, fonts and radii live in `board/board.css`, as `--sp-*` tokens for
  light and `.dark`. Add a token there; do not write a colour into a rule.
- A page theme does not recolour the board, so the tokens are prefixed to keep
  a theme's own variables apart.
- These general rules still bind it: hover only inside `@media (hover: hover)`,
  with an `:active` state for touch; 16px inputs and 44px targets on touch;
  4.5:1 contrast for text and 3:1 for icons, focus rings and meaningful borders,
  in both modes; a visible `:focus-visible` ring; a `data-slot` on each part.

## Theme explorer

`/` renders the theme explorer, which is also where a request resolving to no
`page` row would end up. The proxy rewrites those to a 404
(`resolveUnresolvedHostAction`) so an unknown slug or custom domain never
answers with the explorer.

Shoot visible changes: `node scripts/screenshot.mjs --app status-page /acme`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
