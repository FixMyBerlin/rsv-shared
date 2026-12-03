import { entryInfo, type Ctx, type EntryInfo } from './context'
import { collectionSlugs, entryTextPaths, withMaterialized } from './entryFiles'
import { ToolError } from './errors'
import { readFromFolder } from './read'
import { defaultValue, referencedAssets, serializeEntry } from './serialize'
import { assertWritable } from './storage'
import { verifyEntry } from './verify'

export type WriteItem = {
  key: string
  slug?: string
  create?: boolean
  patch: Record<string, unknown>
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const slugify = (title: string) =>
  title
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

// macOS treats these as the same file name
const foldSlug = (slug: string) => slug.toLowerCase().replace(/ß/g, 'ss')

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// Objects merge, everything else (lists included) is replaced
export const mergePatch = (base: unknown, patch: unknown): unknown => {
  if (!isObject(base) || !isObject(patch)) return patch
  const out: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) out[key] = mergePatch(base[key], value)
  }
  return out
}

const resolveSlug = (info: EntryInfo, item: WriteItem, existing: string[]) => {
  if (info.kind === 'singleton') {
    if (item.create)
      throw new ToolError(`"${info.key}" is a single entry; update it without create`)
    return undefined
  }
  if (!item.create) {
    if (!item.slug) throw new ToolError(`"${info.key}" is a collection: pass the item's slug`)
    if (!existing.includes(item.slug))
      throw new ToolError(`${info.key}/${item.slug} not found`, 404)
    return item.slug
  }
  const title = info.slugField ? item.patch[info.slugField] : undefined
  const slug = item.slug ?? (typeof title === 'string' ? slugify(title) : '')
  if (!SLUG.test(slug)) {
    throw new ToolError(`"${slug}" is not a valid slug (lowercase letters, digits and dashes)`)
  }
  if (existing.some((other) => foldSlug(other) === foldSlug(slug))) {
    throw new ToolError(`${info.key}/${slug} already exists`)
  }
  return slug
}

// Checks every change in a temp folder first, then saves all of them as one commit
export const writeEntries = async (ctx: Ctx, items: WriteItem[], message?: string) => {
  if (!items.length) throw new ToolError('Nothing to write')
  const snapshot = await ctx.storage.snapshot()
  const exists = new Set(snapshot.paths)
  const files = new Map<string, string | Uint8Array>()
  const currentTexts = new Map<string, string>()
  const deletions = new Set<string>()
  const checks: { info: EntryInfo; slug?: string }[] = []
  const ids: string[] = []

  for (const item of items) {
    const info = entryInfo(ctx.site, item.key)
    const existing = info.kind === 'collection' ? collectionSlugs(snapshot, info) : []
    const slug = resolveSlug(info, item, existing)
    const id = slug ? `${info.key}/${slug}` : info.key
    if (ids.includes(id)) throw new ToolError(`${id} appears twice; put its changes in one item`)
    ids.push(id)

    const texts = item.create
      ? new Map<string, string>()
      : await snapshot.readText(entryTextPaths(snapshot, info, slug))
    for (const [path, text] of texts) currentTexts.set(path, text)
    const previous = item.create
      ? null
      : await withMaterialized(snapshot, texts, (root) =>
          readFromFolder(ctx.site, root, info, slug),
        )
    if (!item.create && !previous) throw new ToolError(`${id} not found`, 404)

    const value = mergePatch(previous ?? defaultValue(info.schema), item.patch) as Record<
      string,
      unknown
    >
    const out = await serializeEntry(ctx, info, value, {
      slug,
      otherSlugs: existing.filter((other) => other !== slug),
      previous,
      exists: (path) => exists.has(path),
    })
    for (const [path, contents] of out.files) files.set(path, contents)
    for (const path of referencedAssets(info, previous, slug)) {
      if (!out.referenced.has(path)) deletions.add(path)
    }
    checks.push({ info, slug })
  }

  for (const path of [...files.keys(), ...deletions]) assertWritable(ctx.site, path)
  const candidate = { paths: snapshot.paths.filter((path) => !deletions.has(path)) }
  const errors = await withMaterialized(
    candidate,
    new Map([...currentTexts, ...files]),
    async (root) =>
      (
        await Promise.all(checks.map(({ info, slug }) => verifyEntry(ctx, root, info, slug)))
      ).flat(),
  )
  if (errors.length) throw new ToolError(`Not saved:\n${errors.join('\n')}`)

  const additions = [...files]
    .filter(
      ([path, contents]) => typeof contents !== 'string' || currentTexts.get(path) !== contents,
    )
    .map(([path, contents]) => ({
      path,
      contents: typeof contents === 'string' ? new TextEncoder().encode(contents) : contents,
    }))
  const removed = [...deletions].filter((path) => exists.has(path))
  if (additions.length || removed.length) {
    await ctx.storage.commit(
      { additions, deletions: removed },
      message ?? `Content: ${ids.join(', ')} (MCP)`,
      snapshot.head,
    )
  }
  return {
    written: additions.map((file) => file.path),
    removed,
    slugs: checks.map((check) => check.slug),
  }
}
