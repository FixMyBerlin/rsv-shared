import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import { ToolError } from './errors'
import { inSnapshot, isSafePath, THEME_PATH, type Storage } from './storage'

const listFiles = async (root: string, dir: string): Promise<string[]> => {
  if (!existsSync(join(root, dir))) return []
  const entries = await readdir(join(root, dir), { withFileTypes: true, recursive: true })
  return entries
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
}

const removeEmptyParents = async (root: string, path: string) => {
  let dir = dirname(path)
  while (dir.includes('/') && dir !== 'src/content') {
    try {
      await rmdir(join(root, dir))
    } catch {
      return
    }
    dir = dirname(dir)
  }
}

// Files in a site checkout, used in `astro dev` and in tests
export const localStorage = (root: string): Storage => ({
  kind: 'local',
  async snapshot() {
    const paths = [
      ...(await listFiles(root, 'src/content')),
      ...(await listFiles(root, 'public')),
      ...(existsSync(join(root, THEME_PATH)) ? [THEME_PATH] : []),
    ].filter(inSnapshot)
    return {
      paths,
      async readText(wanted) {
        const texts = new Map<string, string>()
        for (const path of wanted) {
          if (!isSafePath(path) || !existsSync(join(root, path))) continue
          texts.set(path, await readFile(join(root, path), 'utf8'))
        }
        return texts
      },
      async readBytes(path) {
        if (!isSafePath(path) || !existsSync(join(root, path))) return null
        return new Uint8Array(await readFile(join(root, path)))
      },
    }
  },
  async commit(change) {
    for (const path of [...change.additions.map((file) => file.path), ...change.deletions]) {
      if (!isSafePath(path)) throw new ToolError(`Writing "${path}" is not allowed`)
    }
    for (const file of change.additions) {
      const target = join(root, file.path)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(`${target}.mcp-tmp`, file.contents)
      await rename(`${target}.mcp-tmp`, target)
    }
    for (const path of change.deletions) {
      await rm(join(root, path), { force: true })
      await removeEmptyParents(root, path)
    }
  },
})
