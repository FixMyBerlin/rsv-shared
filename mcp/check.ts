import type { Ctx, EntryInfo } from './context'
import { collectionSlugs, entryTextPaths, withMaterialized } from './entryFiles'
import { compileErrors, hasComponents } from './markdown'
import { verifyEntry } from './verify'

const body = (text: string) => text.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '')

// Everything Keystatic or the Astro build would complain about, for all editable entries
export const checkSite = async (ctx: Ctx) => {
  const snapshot = await ctx.storage.snapshot()
  const entries: { info: EntryInfo; slug?: string }[] = []
  for (const info of ctx.site.entries.values()) {
    if (info.kind === 'singleton') entries.push({ info })
    else for (const slug of collectionSlugs(snapshot, info)) entries.push({ info, slug })
  }
  const paths = [
    ...new Set(entries.flatMap(({ info, slug }) => entryTextPaths(snapshot, info, slug))),
  ]
  const texts = await snapshot.readText(paths)

  const errors = await withMaterialized(snapshot, texts, async (root) => {
    const found: string[] = []
    for (const { info, slug } of entries) found.push(...(await verifyEntry(ctx, root, info, slug)))
    return found
  })
  const notes: string[] = []
  for (const [path, text] of texts) {
    if (!path.endsWith('.mdx')) continue
    for (const error of await compileErrors(body(text))) errors.push(`${path}: ${error}`)
    if (hasComponents(body(text))) {
      notes.push(`${path}: contains components; the MCP can't change this text, use the CMS`)
    }
  }
  return { errors, notes }
}
