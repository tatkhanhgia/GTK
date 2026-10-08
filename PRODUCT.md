# Product

<!-- impeccable:product-schema 1 -->

> Written 2026-10-08 by `/impeccable init` without a live interview: sir's brief said to answer
> from the repository and mark anything the repository does not prove as an assumption.
> Lines tagged **[assumption]** need sir's confirmation. Untagged lines cite repository evidence.

## Platform

web

## Users

- **Primary [assumption]:** Vietnamese-speaking developers and tech-curious readers who arrive on a
  single article (search, a shared link) and want a practical, first-hand account of building with
  AI tools, web frameworks, and backend systems. Evidence for the topic mix: the four published
  articles (TDD/API contracts, JDBC timezones, AI-assisted UI/React/Go/ORM/CMS, AI agent harnesses).
- **Secondary [assumption]:** people evaluating GTK as an engineer (peers, collaborators, possible
  employers) who skim the home page and author page to understand how GTK works.
- **The author himself:** the site is the public face of notes GTK already keeps in his Obsidian
  vault (`src/content.config.ts` reads `/Users/mac/Documents/Obsidian/GTK/Knowledge`).

## Product Purpose

GTKBlog is GTK's personal Vietnamese tech and AI blog. It publishes field notes written while building
real systems ("Ghi chép thực chiến về AI, web app và sản phẩm số", home hero copy). Success
**[assumption]**: a reader finishes an article, understands the decision it records, and reads a second
one.

## Positioning

The writing comes from work actually done, not tutorials written for traffic: each article is a vault
note GTK wrote during real work and chose to publish (`publish: true` gate). Home copy states it
directly: "Tôi viết lại những gì học được khi xây GTKBlog, thử nghiệm AI workflow và biến các ý tưởng
sản phẩm nhỏ thành hệ thống chạy thật."

## Operating Context

- Authoring happens in Obsidian. A note under `Knowledge/` with frontmatter `publish: true` becomes an
  article at build time. Frontmatter fields used: `title`, `description`, `created`, `topic`,
  `image`, `imageAlt` (`source` is no longer shown).
- The site is static (Astro SSG), deployed to Cloudflare Workers at
  https://gtk-web.gtk-public-proto.workers.dev. Publishing a note requires a rebuild and deploy.
- Reading happens on phones and desktops alike **[assumption: no analytics in the repo]**.

## Capabilities and Constraints

- Live surfaces: home (`/vi/`), blog hub (`/vi/blog/`), article (`/vi/blog/<slug>/`), and a 404
  page. `/vi/about/` and `/vi/me/` still build as placeholders, but by sir's decision (2026-10-08)
  they are hidden from nav/footer and marked `noindex` until they have content.
- Vietnamese only. English strings exist in code, but routing builds `vi` only and the language
  switch is hidden (commit 7562bdc).
- Temporarily hidden by sir's decision: products, login/accounts, newsletter, language switch.
  Do not resurface them without sir.
- No backend, database, comments, search, or analytics. Content is whatever the vault holds at
  build time.
- Article metadata available: title, description, created date, topic (one slug such as
  `java-jdbc-timezone`, shown through a human label map in `src/lib/topics.ts`), optional cover
  image, computed reading time. Tags are not populated.
- Vault notes use Obsidian conventions (`[[wikilinks]]`, a closing `## Liên quan` section). The
  build turns wikilinks to published notes into links and drops or flattens the rest
  (`src/lib/remark-wikilinks.mjs`). Not supported yet: embeds `![[...]]`, heading anchors
  `[[slug#heading]]`, note file names that are not `YYYY-MM-DD-slug`.
- Light and dark themes, persisted in `localStorage` (`gtk-theme`).
- Undecided: whether About/Me will be written in the vault or elsewhere; whether English returns.

## Brand Commitments

- Name: **GTKBlog** (also "GTK Blog" in page titles). Logo: inline SVG mark in
  `src/components/Logo.astro`.
- Voice: first person ("tôi"), plain, practical Vietnamese; reports what was built and learned.
- Visual identity is recorded by the incumbent code, not here (see DESIGN.md when written).

## Evidence on Hand

- Four published articles in the vault (slugs under `dist/vi/blog/`).
- No author profile, social links, timeline, skills, testimonials, readership numbers, or products
  exist yet (`src/data/vi/author.json` is empty). Future work must not invent any of these.
- All four published articles carry an illustrated cover image from the vault (`image` frontmatter);
  a drawn "notebook" placeholder covers notes without one.
- The public byline is "GTK" on every article (sir's decision, 2026-10-08).

## Product Principles

1. **Reading first.** The article page is the product; everything else routes readers into it.
2. **Real notes, honestly framed.** Show what exists. Hidden or unfinished sections stay hidden
   rather than shipping as empty promises.
3. **Vietnamese is the primary language.** Typography, line height, and font coverage must serve
   Vietnamese diacritics without clipping or fallback glyphs.
4. **Vault is the source of truth.** Design must tolerate whatever a note contains: no cover image,
   long titles, tables, code, missing description.

## Accessibility & Inclusion

- Target WCAG 2.2 AA. Evidence of intent: contrast tokens tuned to 4.5:1 in
  `src/styles/tokens.css` (`--primary-text`, `--muted-foreground`) and reduced-motion handling in
  `src/styles/effects.css`.
- Vietnamese diacritics must render correctly at every size, including drop caps and headings.
