## About this fork

This is [openstatus](https://github.com/openstatusHQ/openstatus) at commit
[`c5dbcde87319`](https://github.com/openstatusHQ/openstatus/commit/c5dbcde87319c2bc6e6669233aa1b7c76043a726),
under the same AGPL-3.0 license. Modified by nchats in December 2026, with these
changes:

- The status page is available in Brazilian Portuguese (`pt`).
- Subscriber e-mails (confirm subscription, incident update and maintenance) are
  written in Brazilian Portuguese when the page's default language is `pt`.
- A subscription is confirmed by a button on the page the e-mail's link opens:
  opening the link, as mail scanners do, confirms nothing.
- E-mails carry only the sender, names, addresses and links you configure
  (below).
- Subscriber e-mails carry the one-click unsubscribe headers (RFC 8058). The
  `status-page` image answers them at `POST /api/unsubscribe/<token>`, at the
  root of the page's host.
- The status page footer links to this repository.
- An instance without an OpenPanel client ID sends no analytics, and the images
  are built without one. The server and the workflows send their logs to Axiom
  only with an `AXIOM_TOKEN`.
- A status page can live under a path of another page's host
  (`status.acme.com/en`, below).
- The upstream GitHub workflows are replaced by one that builds four images.
- The status page has a new design and carries the nchats brand. Its new
  sentences in German, French, Hindi, Japanese, Korean and Turkish have not been
  reviewed by native speakers.
- Its calendar shows the days before there was anything to publish as days
  without data.
- A status report in `monitoring` stays open until it is resolved.
- Choosing some services and then none of them is refused when subscribing or
  changing a subscription, instead of being stored as every service.
- Deleting the last service a subscriber chose ends their subscription, instead
  of turning it into one of every service. No e-mail tells them.

The nchats name and logo are not offered under the AGPL-3.0 license: replace
them in a copy of your own.

### A page under a path

Store `status.acme.com/en` as a page's custom domain and that page is served at
`https://status.acme.com/en`, beside the page of `status.acme.com`. The host's
DNS and certificate cover both. Set it through the API (`UpdateStatusPage`,
`custom_domain`): the dashboard form first registers the address with Vercel,
which takes a host name only.

- The path is one segment and one of the app's languages (`en`, `pt`, …). The
  page under it is always shown in its own default language: give it that one
  language, as the language switcher does not work under a path.
  `status.acme.com/en` without such a page stays the host's page in English.
- When the host has a page of its own, both must be in the same workspace. While
  it has none, any workspace may take a path under it, and another one may later
  take the host itself: create the host's own page first.
- Status JSON (`/en/api/status/…`), markdown, feeds and e-mail links work under
  the path. The Statuspage-compatible API has no address under it:
  `/api/v2/en/summary.json` serves the page.
- Pages of one host in different default languages declare each other as
  translations (`hreflang`) on the overview, events and monitors routes, with
  the host's own page as `x-default`. A page that is not public or not indexed
  is left out.
- The host's `sitemap.xml` lists both pages. `robots.txt` is per host and follows
  the page of `status.acme.com`: with no page there, it disallows everything.
- Password and IP restriction keep visitors under the path. Sign-in by e-mail
  link is not supported there: it looks the page up by host name alone, so it
  throws unless the host's page is itself limited to e-mail domains, and then
  checks the domains of that page.
- The Slack subscribe command finds a page by host name only.
- API v1's subscribe route sends a link to the page by its slug, for any page
  with a custom domain (upstream's behaviour).

### E-mail settings

All are required, by all four images, and none has a default. They are read at
run time:

- `server` and `workflows` do not start while one is missing or invalid, and name
  it.
- `status-page` and `dashboard` build and start without them; an e-mail that
  needs a missing one is not sent, and its name is logged. With
  `SELF_HOST=true` the dashboard also prints the link of a sign-in e-mail it
  could not send: keep its log private.

The upstream Helm chart sets only `DASHBOARD_URL`, and the compose files read
`.env.docker`: add the missing ones there before using those.

| Variable | Format | Used for |
| --- | --- | --- |
| `EMAIL_SUBSCRIBERS_ADDRESS` | `address@example.com` | `From` of status page e-mails to visitors; the page title is the sender name |
| `EMAIL_ALERTS_FROM` | `Name <address@example.com>` or an address | `From` of monitor, private location, webhook and incident alerts |
| `EMAIL_ACCOUNT_FROM` | same | `From` of dashboard sign-in links, invitations and account notices |
| `EMAIL_PERSONAL_FROM` | same | `From` of e-mails written as from a person (welcome, follow-ups, plan and pause notices) |
| `EMAIL_REPLY_TO` | same | `Reply-To` |
| `EMAIL_SUPPORT_ADDRESS` | `address@example.com` | Support link in the footer |
| `EMAIL_FOOTER_NAME` | one line of text | Your name in the footer, the header and the signature |
| `EMAIL_FOOTER_ADDRESS` | one line of text | Postal address in the footer |
| `EMAIL_SITE_URL` | `https://www.example.com` | Link behind the header of account, alert and billing e-mails |
| `EMAIL_STATUS_PAGE_DOMAIN` | `example.com` | Links to a status page without a custom domain: `https://<slug>.example.com` |
| `DASHBOARD_URL` | `https://app.example.com` | Links into the dashboard (upstream's variable) |

Subjects and texts still call the software openstatus.

### Building the images

The workflow in `.github/workflows/images.yml` runs on every push to `main` and
on demand, and publishes `ghcr.io/nchats-ai/openstatus-<name>:<commit sha>` for
`status-page`, `server`, `workflows` and `dashboard`. To build one locally:

```sh
docker build -f apps/status-page/Dockerfile -t openstatus-status-page .
```

### Reporting problems

Report a security problem in our changes through this repository's private
vulnerability reporting ("Report a vulnerability" under the Security tab). Issues
are closed here: bugs in upstream code go to
[openstatus](https://github.com/openstatusHQ/openstatus).

<p align="center" style="margin-top: 120px">

  <h3 align="center">openstatus</h3>

  <p align="center">The open-source status page, backed by real checks.
    <br />
    <a href="https://www.openstatus.dev"><strong>Learn more »</strong></a>
    <br />
    <br />
    <a href="https://www.openstatus.dev/docs">Documentation</a>
    ·
    <a href="https://www.openstatus.dev">Website</a>
    ·
    <a href="https://www.openstatus.dev/discord">Discord</a>
  </p>

  <p align="center">
  <a href="https://status.openstatus.dev"><img src="https://status.openstatus.dev/badge/v2?variant=outline" alt="openstatus status"></a>

  </p>
  <p align="center">
      <a href="https://github.com/openstatushq/openstatus/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue.svg" alt="License"></a>
      <a href="https://github.com/openstatushq/openstatus/stargazers"><img src="https://img.shields.io/github/stars/openstatushq/openstatus?style=social" alt="GitHub stars"></a>
      <a href="https://www.openstatus.dev/discord"><img src="https://img.shields.io/discord/1129008226264940625?color=7289da&logo=discord&logoColor=white" alt="Discord"></a>
</p>

## About openstatus

openstatus is the open-source **status page**, backed by real checks. Publish a branded status page on your own domain, let **uptime monitoring** from 27 regions set its status, and send **incident updates** to your subscribers. One flat price, no per-seat or per-subscriber fees.

Incident response is built in, and everything is also declared in YAML or Terraform, applied from the CLI or CI, and operable from Claude, ChatGPT, or Cursor over MCP. Available as a managed service or self-hosted.

<p align="center">
  <img src="https://www.openstatus.dev/assets/landing/statuspage-meow.png" alt="openstatus status page" width="720" />
</p>

## Why openstatus?

- **Status pages + monitoring in one tool** — the page shows what the checks measure, with no separate monitoring service to wire up
- **27 global regions** checking in parallel across 3 cloud providers
- **Flat pricing** — unlimited members on paid plans, no per-seat or per-subscriber charges
- **Open source & self-hostable** — AGPL-3.0, private-locations run in a single 8.5MB Docker image
- **Incident communication** — subscriber notifications via email, RSS, and webhooks
- **Incident response** — declare and run incidents from the dashboard or Slack, with severity, commander, and a full timeline
- **Infra as code** — monitors, status pages, and notifications in YAML or Terraform, applied from the CLI or CI
- **Built for humans and agents** — MCP server, `--json` CLI, typed API, read-only or read-write key scopes, every mutation in the audit log

### Status pages

Beautiful, customizable status pages with custom domains, password protection, maintenance windows, and subscriber notifications via email and RSS. Build trust and keep your users informed during incidents.

### Uptime Monitoring

Monitor your servers, websites and APIs from 27 regions across multiple cloud providers globally. Get notified via Slack, Discord, PagerDuty, email, and more when your services are down or slow.

### Incident response

Declare, coordinate, and resolve incidents from the dashboard or right inside Slack.

- **Dashboard** — declare an incident, set its severity (critical, major, minor), assign a commander, and move it from open → mitigated → resolved. Every change lands on the incident timeline.
- **Slack** — mention the openstatus agent to declare, update, resolve, or add notes to an incident without leaving the conversation. Bind an incident to a Slack channel so the team coordinates in one place.
- **Status page updates** — link a status report to an incident so your users see what your team is working on.
- **Agents** — the same incident tools are available over MCP, so Claude, ChatGPT, or Cursor can manage incidents too.

## Recognitions
<br />
<br />
<p align="center">
  <a href="https://vercel.com/open-source-program">
    <img alt="Vercel OSS Program" src="https://vercel.com/oss/program-badge-2026.svg" />
  </a>
</p>
<br />
<br />

<a href="https://trendshift.io/repositories/1780" target="_blank"><img src="https://trendshift.io/api/badge/repositories/1780" alt="openstatus | Trendshift" style="width: 250px; height: 55px;" width="250" height="55"/></a>
<a href="https://news.ycombinator.com/item?id=37740870"><img alt="Featured on Hacker News" src="https://hackerbadge.now.sh/api?id=37740870" style="width: 250px; height: 55px;" width="250" height="55" /></a>
<a href="https://www.producthunt.com/posts/openstatus-2?utm_source=badge-top-post-badge&utm_medium=badge" target="_blank"><img alt="openstatus - #2 Product of the Day on Product Hunt" src="https://api.producthunt.com/widgets/embed-image/v1/top-post-badge.svg?post_id=openstatus-2&theme=light&period=daily" style="width: 250px; height: 55px;" width="250" height="55" /></a>

## Tooling

Everything the dashboard does is reachable from your terminal, your infrastructure code, and your AI assistant — all sharing a single API key.

- **[API](https://www.openstatus.dev/tooling/api)** — typed JSON-over-HTTP (ConnectRPC) with a [Node SDK](https://github.com/openstatusHQ/sdk-node)
- **[CLI](https://www.openstatus.dev/tooling/cli)** — interactive for humans, `--json` for agents, YAML monitoring as code
- **[Terraform](https://www.openstatus.dev/tooling/terraform)** — monitors, notifications, and status pages as HCL
- **[MCP server](https://www.openstatus.dev/tooling/mcp-server)** — connect Claude, ChatGPT, Cursor, or any MCP client to your workspace

## Getting Started

### With Docker (Recommended)

The fastest way to get started for both development and self-hosting:

```sh
# 1. Copy environment file
cp .env.docker.example .env.docker

# 2. Start all services
docker compose up -d

# 3. Access the application
open http://localhost:3002  # Dashboard
open http://localhost:3003  # Status Pages
```

Full guide: [DOCKER.md](DOCKER.md)

### Self-Hosting with Coolify

We provide pre-built Docker images for easy deployment:

```bash
ghcr.io/openstatushq/openstatus-server:latest
ghcr.io/openstatushq/openstatus-dashboard:latest
ghcr.io/openstatushq/openstatus-workflows:latest
ghcr.io/openstatushq/openstatus-private-location:latest
ghcr.io/openstatushq/openstatus-status-page:latest
ghcr.io/openstatushq/openstatus-checker:latest
```

[Complete Coolify Deployment Guide](./COOLIFY_DEPLOYMENT.md)

### Self-Hosting with Railway

Deploy the full stack (dashboard, status pages, API, workflows, probes, libSQL, and Tinybird Local) to one Railway project with one click:

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/new/template/openstatus?utm_medium=integration&utm_source=button&utm_campaign=openstatus)

The template source and the setup instructions are in [ephraimduncan/openstatus-railway](https://github.com/ephraimduncan/openstatus-railway).

### Manual Setup

#### Requirements

- [Node.js](https://nodejs.org/en/)
- [pnpm](https://pnpm.io/)
- [Turso CLI](https://docs.turso.tech/quickstart).

#### Dashboard

See [apps/dashboard/README.md](apps/dashboard/README.md) for full steps (env, db, login, troubleshooting).

#### Status page

1. Install dependencies

`pnpm install`

2. Run the server

`pnpm -w dev:status-page`.

#### Web (marketing site)

1. Install dependencies

`pnpm install`

2. Run the server

`pnpm -w dev:web`.


## Tech Stack

- [Next.js](https://nextjs.org/) - Dashboard
- [Hono](https://hono.dev/) - API server
- [Go](https://go.dev/) - Checker
- [Turso](https://turso.tech/) - Database
- [Drizzle](https://orm.drizzle.team/) - ORM
- [Tinybird](https://tinybird.co/?ref=openstatus.dev) - Analytics
- [Tailwind CSS](https://tailwindcss.com/) - Styling
- [shadcn/ui](https://ui.shadcn.com/) - UI components

## Contributing

If you want to help us build the best status page and monitoring platform, check our [contributing guidelines](CONTRIBUTING.md).

<a href="https://github.com/openstatushq/openstatus/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=openstatushq/openstatus" />
</a>

![openstatus repository activity](https://repobeats.axiom.co/api/embed/180eee159c0128f683a30f15f51ac35bdbd9fa44.svg "Repobeats analytics image")

## Contact

Interested in our enterprise plan or need special features? Email us at [ping@openstatus.dev](mailto:ping@openstatus.dev) or book a call.

<a href="https://cal.com/team/openstatus/30min"><img alt="Book us with Cal.com" src="https://cal.com/book-with-cal-dark.svg" /></a>

## License

Distributed under the [AGPL-3.0 License](LICENSE).
