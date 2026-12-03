import { createReader } from '@keystatic/core/reader'
import { entryInfo, type Ctx, type EntryInfo, type Site } from './context'
import { collectionSlugs, entryTextPaths, withMaterialized } from './entryFiles'
import { ToolError } from './errors'
import type { Snapshot } from './storage'

type Value = Record<string, unknown>
type ReadOptions = { resolveLinkedFiles: true }
type LooseReader = {
  singletons: Record<string, { read(options: ReadOptions): Promise<Value | null> }>
  collections: Record<string, { read(slug: string, options: ReadOptions): Promise<Value | null> }>
}

export const keystaticReader = (site: Site, root: string) =>
  createReader(root, site.config) as unknown as LooseReader

// Reads one entry from a folder that holds its files
export const readFromFolder = async (site: Site, root: string, info: EntryInfo, slug?: string) => {
  const reader = keystaticReader(site, root)
  const options: ReadOptions = { resolveLinkedFiles: true }
  return info.kind === 'singleton'
    ? reader.singletons[info.key]!.read(options)
    : reader.collections[info.key]!.read(slug!, options)
}

export const readSnapshotEntry = async (
  ctx: Ctx,
  snapshot: Snapshot,
  info: EntryInfo,
  slug?: string,
) => {
  const paths = entryTextPaths(snapshot, info, slug)
  const texts = await snapshot.readText(paths)
  return withMaterialized(snapshot, texts, (root) => readFromFolder(ctx.site, root, info, slug))
}

export const readEntry = async (ctx: Ctx, key: string, slug?: string) => {
  const info = entryInfo(ctx.site, key)
  if (info.kind === 'collection' && !slug) {
    throw new ToolError(`"${key}" is a collection: pass the item's slug`)
  }
  const value = await readSnapshotEntry(ctx, await ctx.storage.snapshot(), info, slug)
  if (!value) throw new ToolError(`${key}${slug ? `/${slug}` : ''} not found`, 404)
  return value
}

export const listItems = async (ctx: Ctx, key: string) => {
  const info = entryInfo(ctx.site, key)
  if (info.kind !== 'collection') throw new ToolError(`"${key}" is not a collection`)
  const snapshot = await ctx.storage.snapshot()
  const slugs = collectionSlugs(snapshot, info).sort()
  const paths = slugs.flatMap((slug) => entryTextPaths(snapshot, info, slug))
  const texts = await snapshot.readText(paths)
  return withMaterialized(snapshot, texts, async (root) => {
    const items: { slug: string; title: string }[] = []
    for (const slug of slugs) {
      const value = await readFromFolder(ctx.site, root, info, slug)
      const title = info.slugField ? value?.[info.slugField] : undefined
      items.push({ slug, title: typeof title === 'string' ? title : slug })
    }
    return items
  })
}
