import type { Site } from './context'
import { ToolError } from './errors'
import { assetDirectories } from './schema'

export type Change = {
  additions: { path: string; contents: Uint8Array }[]
  deletions: string[]
}

export type Snapshot = {
  paths: string[]
  head?: string
  readText(paths: string[]): Promise<Map<string, string>>
  readBytes(path: string): Promise<Uint8Array | null>
}

export type Storage = {
  kind: 'local' | 'github'
  snapshot(): Promise<Snapshot>
  commit(change: Change, message: string, head?: string): Promise<void>
}

export const THEME_PATH = 'config/theme.css'

// Paths a snapshot covers: everything the MCP reads, checks or writes
export const inSnapshot = (path: string) =>
  path.startsWith('src/content/') || path.startsWith('public/') || path === THEME_PATH

export const isSafePath = (path: string) =>
  path.length > 0 &&
  !path.startsWith('/') &&
  !path.includes('\\') &&
  path.split('/').every((part) => part !== '' && part !== '.' && part !== '..')

export const assertWritable = (site: Site, path: string) => {
  const dirs = assetDirectories([...site.entries.values()].map((entry) => entry.schema))
  const allowed =
    isSafePath(path) &&
    (path.startsWith('src/content/') ||
      path === THEME_PATH ||
      dirs.some((dir) => path.startsWith(`${dir}/`)))
  if (!allowed) throw new ToolError(`Writing "${path}" is not allowed`)
}
