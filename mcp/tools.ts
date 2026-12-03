import { SECTIONS, type SectionId } from '../onepager/blocks'
import type { AssetInput } from './assets'
import { listBlocks, setSection } from './blocks'
import { checkSite } from './check'
import type { Ctx, Site } from './context'
import { deleteItem } from './delete'
import { describeEntry } from './describe'
import { ToolError } from './errors'
import { setLogo } from './logo'
import { listItems, readEntry } from './read'
import { setColors } from './theme'
import { writeEntries, type WriteItem } from './write'

export type Tool = {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  run: (ctx: Ctx, args: Record<string, unknown>) => Promise<unknown>
}

const string = (args: Record<string, unknown>, key: string, optional = false) => {
  const value = args[key]
  if (value === undefined && optional) return undefined
  if (typeof value !== 'string' || !value) throw new ToolError(`"${key}" must be a text`)
  return value
}

const object = (value: unknown, name: string) => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ToolError(`"${name}" must be an object`)
  }
  return value as Record<string, unknown>
}

const assetSchema = {
  type: 'object',
  description:
    'New image: { "url": "https://…" } (local dev also { "file": "<path>" }). Leave out to keep the current one.',
  properties: { url: { type: 'string' }, file: { type: 'string' } },
}

const saved = (ctx: Ctx, result: object) => ({
  ...result,
  note:
    ctx.storage.kind === 'github'
      ? 'Saved as a commit; the staging site shows it after the next build (about 2–3 minutes).'
      : 'Saved to the local files.',
})

export const buildTools = (site: Site): Tool[] => {
  const entries = [...site.entries.keys()]
  const entryArg = { type: 'string', enum: entries, description: 'Keystatic entry key' }
  return [
    {
      name: 'list_blocks',
      description:
        'Start here. Lists the home page sections in page order with their on/off switch and the entries holding their content, plus the other editable entries (hero, logo, footer, legal pages). A section shows when it is on and has content.',
      inputSchema: { type: 'object', properties: {} },
      run: (ctx) => listBlocks(ctx),
    },
    {
      name: 'describe_entry',
      description:
        'Field tree of one entry: kinds, labels, options, limits. Call before writing. Collections have a slugField that names the item.',
      inputSchema: { type: 'object', properties: { entry: entryArg }, required: ['entry'] },
      run: async (ctx, args) => describeEntry(ctx.site, string(args, 'entry')!),
    },
    {
      name: 'read_content',
      description:
        'Current content of an entry. For a collection without slug it lists the items (slug and title). Texts (mdx) come as Markdown strings, images and files as their stored value.',
      inputSchema: {
        type: 'object',
        properties: { entry: entryArg, slug: { type: 'string' } },
        required: ['entry'],
      },
      run: async (ctx, args) => {
        const entry = string(args, 'entry')!
        const slug = string(args, 'slug', true)
        if (ctx.site.entries.get(entry)?.kind === 'collection' && !slug) {
          return { items: await listItems(ctx, entry) }
        }
        return readEntry(ctx, entry, slug)
      },
    },
    {
      name: 'write_content',
      description:
        'Create or update one or more entries, saved together as one change. Patch semantics: given fields are merged into the current content, lists replace the whole list, omitted fields stay. Texts (mdx) must be plain Markdown (headings, paragraphs, lists, links, emphasis, quotes); no components, images or HTML. Images and files: keep the stored value or pass { "url": "https://…" }. To create a collection item pass create: true and its fields (slug is made from the title unless given). Everything is checked first; nothing is saved if a check fails.',
      inputSchema: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            minItems: 1,
            maxItems: 20,
            items: {
              type: 'object',
              properties: {
                entry: entryArg,
                slug: { type: 'string' },
                create: { type: 'boolean' },
                patch: {
                  type: 'object',
                  description:
                    'Fields to change, shaped like describe_entry shows. Images in lists: keep the stored value or give { "url": "https://…" }.',
                },
              },
              required: ['entry', 'patch'],
            },
          },
        },
        required: ['items'],
      },
      run: async (ctx, args) => {
        if (!Array.isArray(args.items)) throw new ToolError('"items" must be a list')
        const items: WriteItem[] = args.items.map((raw, index) => {
          const item = object(raw, `items[${index}]`)
          return {
            key: string(item, 'entry')!,
            slug: string(item, 'slug', true),
            create: item.create === true,
            patch: object(item.patch, `items[${index}].patch`),
          }
        })
        return saved(ctx, await writeEntries(ctx, items))
      },
    },
    {
      name: 'delete_content',
      description: 'Delete one collection item (e.g. a FAQ) with its files.',
      inputSchema: {
        type: 'object',
        properties: { entry: entryArg, slug: { type: 'string' } },
        required: ['entry', 'slug'],
      },
      run: async (ctx, args) =>
        saved(ctx, {
          removed: await deleteItem(ctx, string(args, 'entry')!, string(args, 'slug')!),
        }),
    },
    {
      name: 'set_section',
      description: 'Switch a home page section on or off.',
      inputSchema: {
        type: 'object',
        properties: {
          section: { type: 'string', enum: SECTIONS.map((section) => section.id) },
          on: { type: 'boolean' },
        },
        required: ['section', 'on'],
      },
      run: async (ctx, args) => {
        if (typeof args.on !== 'boolean') throw new ToolError('"on" must be true or false')
        return saved(ctx, await setSection(ctx, string(args, 'section') as SectionId, args.on))
      },
    },
    {
      name: 'set_logo',
      description:
        'Set the site logo (image and alt text) and whether the hero shows the logo instead of the site name.',
      inputSchema: {
        type: 'object',
        properties: { image: assetSchema, alt: { type: 'string' }, showLogo: { type: 'boolean' } },
      },
      run: async (ctx, args) =>
        saved(
          ctx,
          await setLogo(ctx, {
            image: args.image as AssetInput | undefined,
            alt: string(args, 'alt', true),
            showLogo: typeof args.showLogo === 'boolean' ? args.showLogo : undefined,
          }),
        ),
    },
    {
      name: 'set_colors',
      description: `Set brand colour tokens in config/theme.css. Tokens and their defaults: ${Object.entries(
        site.tokenDefaults,
      )
        .map(([token, value]) => `${token} (${value})`)
        .join(', ')}. Values: hex, rgb(), hsl(), oklch(), color-mix() or var(--color-…).`,
      inputSchema: {
        type: 'object',
        properties: {
          tokens: {
            type: 'array',
            minItems: 1,
            items: {
              type: 'object',
              properties: {
                token: { type: 'string', enum: Object.keys(site.tokenDefaults) },
                value: { type: 'string' },
              },
              required: ['token', 'value'],
            },
          },
        },
        required: ['tokens'],
      },
      run: async (ctx, args) => {
        const pairs = Array.isArray(args.tokens)
          ? args.tokens.map((raw, index) => {
              const pair = object(raw, `tokens[${index}]`)
              return [string(pair, 'token')!, string(pair, 'value')!] as const
            })
          : Object.entries(object(args.tokens, 'tokens'))
        if (pairs.some(([, value]) => typeof value !== 'string')) {
          throw new ToolError('Token values must be texts')
        }
        const tokens = Object.fromEntries(pairs) as Record<string, string>
        return saved(ctx, { colors: await setColors(ctx, tokens) })
      },
    },
    {
      name: 'check_site',
      description:
        'Check all editable content the way Keystatic and the site build would; lists errors and texts only the CMS can change.',
      inputSchema: { type: 'object', properties: {} },
      run: (ctx) => checkSite(ctx),
    },
  ]
}
