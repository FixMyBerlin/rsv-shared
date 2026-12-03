import { entryInfo, type Ctx } from './context'
import { collectionSlugs, entryLayout, entryTextPaths } from './entryFiles'
import { ToolError } from './errors'
import { readSnapshotEntry } from './read'
import { referencedAssets } from './serialize'
import { assertWritable } from './storage'

// Deletes a collection item with its data file, extra texts and files
export const deleteItem = async (ctx: Ctx, key: string, slug: string) => {
  const info = entryInfo(ctx.site, key)
  if (info.kind !== 'collection') {
    throw new ToolError(`"${key}" is a single entry, not a collection; it can't be deleted`)
  }
  const snapshot = await ctx.storage.snapshot()
  if (!collectionSlugs(snapshot, info).includes(slug)) {
    throw new ToolError(`${key}/${slug} not found`, 404)
  }
  const value = await readSnapshotEntry(ctx, snapshot, info, slug)
  const { dir } = entryLayout(info, slug)
  const paths = new Set([
    ...entryTextPaths(snapshot, info, slug),
    ...snapshot.paths.filter((path) => path.startsWith(dir)),
    ...referencedAssets(info, value, slug),
  ])
  const removed = [...paths].filter((path) => snapshot.paths.includes(path))
  for (const path of removed) assertWritable(ctx.site, path)
  await ctx.storage.commit(
    { additions: [], deletions: removed },
    `Content: delete ${key}/${slug} (MCP)`,
    snapshot.head,
  )
  return removed
}
