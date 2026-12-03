import { rm } from 'node:fs/promises'
import type { EntryInfo } from './context'
import { ToolError } from './errors'
import { materialize } from './materialize'
import type { Snapshot } from './storage'

const TEXT_FILE = /\.(mdx|md|mdoc|yaml|yml|json)$/

export const contentExtension = (info: EntryInfo) => {
  const field = info.contentField ? info.schema[info.contentField] : undefined
  const extension = (field as { contentExtension?: unknown } | undefined)?.contentExtension
  return typeof extension === 'string' ? extension : '.mdx'
}

// Where Keystatic's local mode keeps an entry: its data file and the folder for extra files
export const entryLayout = (info: EntryInfo, slug?: string) => {
  if (info.kind === 'collection' && !slug) {
    throw new ToolError(`"${info.key}" is a collection: pass the item's slug`)
  }
  const path = info.kind === 'collection' ? info.path.replace(/\*+/, slug!) : info.path
  const extension = info.contentField ? contentExtension(info) : '.yaml'
  return path.endsWith('/')
    ? { dir: path, dataFile: `${path}index${extension}` }
    : { dir: `${path}/`, dataFile: `${path}${extension}` }
}

export const entryTextPaths = (snapshot: Snapshot, info: EntryInfo, slug?: string) => {
  const { dir, dataFile } = entryLayout(info, slug)
  const sidecars = snapshot.paths.filter((path) => path.startsWith(dir) && TEXT_FILE.test(path))
  return [...new Set([dataFile, ...sidecars])].filter((path) => snapshot.paths.includes(path))
}

// Slugs of a collection, from its data files
export const collectionSlugs = (snapshot: Snapshot, info: EntryInfo) => {
  const marker = '\u0000'
  const { dataFile } = entryLayout(info, marker)
  const [before, after] = dataFile.split(marker) as [string, string]
  return snapshot.paths
    .filter((path) => path.startsWith(before) && path.endsWith(after))
    .map((path) => path.slice(before.length, path.length - after.length))
    .filter((slug) => slug.length > 0 && !slug.includes('/'))
}

export const withMaterialized = async <T>(
  snapshot: Pick<Snapshot, 'paths'>,
  files: Map<string, string | Uint8Array>,
  run: (root: string) => Promise<T>,
) => {
  const root = await materialize(snapshot, files)
  try {
    return await run(root)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}
