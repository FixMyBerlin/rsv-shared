import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Snapshot } from './storage'

// Temp copy of the snapshot: given files with content, every other path as an empty file
export const materialize = async (
  snapshot: Pick<Snapshot, 'paths'>,
  files: Map<string, string | Uint8Array>,
) => {
  const root = await mkdtemp(join(tmpdir(), 'rsv-mcp-'))
  const write = async (path: string, contents: string | Uint8Array) => {
    await mkdir(dirname(join(root, path)), { recursive: true })
    await writeFile(join(root, path), contents)
  }
  for (const path of snapshot.paths) {
    if (!files.has(path)) await write(path, '')
  }
  for (const [path, contents] of files) await write(path, contents)
  return root
}
