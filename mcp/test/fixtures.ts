import { cp, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Small content set (from B68) the tests run on, so they don't depend on a site's live content
export const FIXTURE = join(import.meta.dir, 'fixture')

export const tempContent = async () => {
  const root = await mkdtemp(join(tmpdir(), 'rsv-mcp-test-'))
  await cp(FIXTURE, root, { recursive: true })
  return root
}
