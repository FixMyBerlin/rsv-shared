import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { readFile, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { localStorage } from './localStorage'
import { materialize } from './materialize'
import { assertWritable } from './storage'
import { tempContent } from './test/fixtures'
import { loadTestSite } from './test/site'

describe('localStorage', () => {
  test('snapshot lists content files', async () => {
    const snapshot = await localStorage(await tempContent()).snapshot()
    expect(snapshot.paths).toContain('src/content/homepage/index.mdx')
    expect(snapshot.paths).toContain('config/theme.css')
    expect(snapshot.paths.every((path) => !path.includes('\\') && !path.startsWith('/'))).toBe(true)
    const texts = await snapshot.readText(['src/content/homepage/index.mdx', 'missing.yaml'])
    expect(texts.get('src/content/homepage/index.mdx')).toContain('---')
    expect(texts.has('missing.yaml')).toBe(false)
  })

  test('commit writes and deletes', async () => {
    const root = await tempContent()
    const storage = localStorage(root)
    await storage.commit(
      {
        additions: [
          { path: 'src/content/faqs/neu.mdx', contents: new TextEncoder().encode('Neu') },
        ],
        deletions: ['src/content/homepage/bodyTimeline.mdx'],
      },
      'test',
    )
    expect(await readFile(join(root, 'src/content/faqs/neu.mdx'), 'utf8')).toBe('Neu')
    expect(existsSync(join(root, 'src/content/homepage/bodyTimeline.mdx'))).toBe(false)
  })
})

describe('assertWritable', () => {
  test('rejects escapes', async () => {
    const site = await loadTestSite()
    for (const path of ['src/content/../../x', '/etc/x', 'src/foo.ts', 'src\\content\\x', '']) {
      expect(() => assertWritable(site, path)).toThrow()
    }
    assertWritable(site, 'src/content/faqs/a.mdx')
    assertWritable(site, 'config/theme.css')
    assertWritable(site, 'public/downloads/participation/a.pdf')
  })
})

describe('materialize', () => {
  test('keeps overrides and placeholders', async () => {
    const snapshot = await localStorage(await tempContent()).snapshot()
    const dir = await materialize(snapshot, new Map([['src/content/footer/index.yaml', 'a: 1']]))
    try {
      expect(await readFile(join(dir, 'src/content/footer/index.yaml'), 'utf8')).toBe('a: 1')
      expect((await stat(join(dir, 'src/content/homepage/index.mdx'))).size).toBe(0)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
