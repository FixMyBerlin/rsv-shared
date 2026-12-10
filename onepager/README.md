# One-pager blocks

Standard building blocks for RSV one-pager sites. Every site uses the same blocks; only branding (`config/`) and content (Keystatic) differ.

## What a site contains

| File                                             | Content                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `src/content.config.ts`                          | `export const collections = onepagerCollections`                                            |
| `keystatic.config.tsx`                           | Storage and CMS name; `singletons`, `collections` and `navigation` from `onepagerKeystatic` |
| `src/pages/index.astro`                          | `<OnepagerHome />`                                                                          |
| `src/pages/impressum.astro`, `datenschutz.astro` | `<LegalEntryPage collection="imprintpage" />` / `"privacypolicypage"`                       |
| `src/pages/404.astro`                            | `<NotFound />`                                                                              |
| `config/theme.css`                               | Imports `shared/onepager/theme.css`, then overrides the brand tokens                        |
| `config/config.ts`                               | `META` (site title, description), `BASE_CONFIG` (repo name, Trassenscout API URL)           |
| `config/map.ts`                                  | `MAP_CONFIG`, optional `SELECTED_LINE_COLOR`                                                |
| `config/styles.ts`                               | Map status colours                                                                          |
| `astro.config.mjs`                               | `onepagerMcp()` next to `keystatic()`, server builds only (see `shared/mcp/README.md`)      |

## New site checklist

1. Copy an existing one-pager site repo (its `src/pages/index.astro` renders `<OnepagerHome />`) without `src/content` and `src/content_cache`.
2. Copy `shared/onepager/starter/src` into the new repo's `src`, and `starter/config/theme.css` to `config/theme.css`.
3. Set `config/config.ts`, `config/map.ts`, `config/styles.ts`, the brand tokens and `public/favicon.png`.
4. Set `TRASSENSCOUT_PROJECT_API_URL`; the build fails if that API doesn't answer.
5. Keystatic on Netlify:
   - GitHub App with the site's callback URL `https://<site>/api/keystatic/github/oauth/callback`
   - env `KEYSTATIC_GITHUB_CLIENT_ID`, `KEYSTATIC_GITHUB_CLIENT_SECRET`, `KEYSTATIC_SECRET`, `PUBLIC_KEYSTATIC_GITHUB_APP_SLUG`, `KEYSTATIC_STORAGE_KIND=github`, `ASTRO_OUTPUT_MODE=server`, `ASTRO_USE_NETLIFY_ADAPTER=true`
   - `astro.config.mjs` needs `vite.ssr.noExternal: ['@keystatic/core', '@keystar/ui', '@react-aria/i18n']`, otherwise the login returns 500
   - MCP for editors: env `MCP_BRANCH` with the staging branch (never the production branch)
6. Fill the content in Keystatic; sections without content stay hidden.

## Branding

All colour tokens and their defaults are in `theme.css`. A site overrides what differs, usually `accent`, `accent-light`, `button`, `on-button`, `link`, `tint` and `hero-overlay`. Logo instead of the site name: "Logo statt Name" in the hero and an image under "Website Logo".

## Layout options

Set in Keystatic, the defaults are the first value:

- Hero, "Darstellung": image as background with the text on it, or text on the left and the image on the right
- All sections, "Titel und Einleitung": intro beside the title, or below it

## Adding a block

1. Fields: `cms/keystatic.ts` (form) and `cms/astro.ts` (schema). Defaults belong in the schema.
2. Component in `sections/`, reading content only through `content.ts`.
3. Id, anchor and menu label in `blocks.ts` (`SECTIONS`), plus its switch and content entries (`BLOCKS`, used by the MCP); visibility in `sections/visibility.ts`; render order in `pages/OnepagerHome.astro`.

Sites get the block with their next shared update; no site file changes.

## Rules

- Runtime code (the MCP) imports `cms/contentCollections.ts`, never `cms/collections.ts`: the route geometries fetch from Trassenscout and write files when imported.
- Blocks read content only through `content.ts`. Sites still on the old multi-page layout don't define the one-pager collections but type-check all of `shared/`.
- No brand colours in blocks; use tokens.
- Before pushing shared: type-check, lint and build every site that uses `shared/` against the new shared, and compare the one-pager sites' output with the last build.
- Removing a Keystatic field also means removing its key from all content files, otherwise Keystatic can't open the entry.
- After schema changes in shared, restart dev with `npx astro dev --force` (the content cache doesn't notice them).
