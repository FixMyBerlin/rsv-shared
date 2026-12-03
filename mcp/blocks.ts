import { BLOCKS, SECTIONS, type SectionId } from '../onepager/blocks'
import { entryInfo, type Ctx } from './context'
import { collectionSlugs } from './entryFiles'
import { ToolError } from './errors'
import { readSnapshotEntry } from './read'
import { writeEntries } from './write'

const valueAt = (value: unknown, path: string[]) =>
  path.reduce<unknown>(
    (current, key) =>
      typeof current === 'object' && current !== null
        ? (current as Record<string, unknown>)[key]
        : undefined,
    value,
  )

export const listBlocks = async (ctx: Ctx) => {
  const snapshot = await ctx.storage.snapshot()
  const homepageInfo = entryInfo(ctx.site, 'homepage')
  const homepage = await readSnapshotEntry(ctx, snapshot, homepageInfo)
  const used = new Set<string>()

  const sections = SECTIONS.map(({ id, menuLabel, anchor }) => {
    const block = BLOCKS[id]
    const [, ...switchPath] = block.switch?.split('.') ?? []
    const entries = block.entries.map((ref) => {
      const key = ref.split('.')[0]!
      used.add(key)
      const info = entryInfo(ctx.site, key)
      return info.kind === 'collection' && ref === key
        ? { ref, items: collectionSlugs(snapshot, info).length }
        : { ref }
    })
    const on = block.switch ? valueAt(homepage, switchPath) !== false : null
    return { id, menuLabel, anchor, on, entries }
  })

  const other = [...ctx.site.entries.keys()].filter((key) => !used.has(key))
  return { sections, other }
}

export const setSection = async (ctx: Ctx, id: SectionId, on: boolean) => {
  const block = (BLOCKS as Partial<Record<string, (typeof BLOCKS)[SectionId]>>)[id]
  if (!block) {
    throw new ToolError(
      `Unknown section "${id}". Sections: ${SECTIONS.map((s) => s.id).join(', ')}`,
    )
  }
  if (!block.switch) {
    throw new ToolError(`"${id}" has no switch; it shows whenever its text is not empty`)
  }
  const [key, ...path] = block.switch.split('.') as [string, ...string[]]
  const patch = path.reduceRight<unknown>((inner, part) => ({ [part]: inner }), on) as Record<
    string,
    unknown
  >
  return writeEntries(ctx, [{ key, patch }], `Sections: ${id} ${on ? 'on' : 'off'} (MCP)`)
}
