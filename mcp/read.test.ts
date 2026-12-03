import { describe, expect, test } from 'bun:test'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { entryInfo } from './context'
import { entryLayout } from './entryFiles'
import { localStorage } from './localStorage'
import { listItems, readEntry } from './read'
import { FIXTURE, tempContent } from './test/fixtures'
import { loadTestSite } from './test/site'

const testCtx = async () => ({
  site: await loadTestSite(),
  storage: localStorage(await tempContent()),
})

describe('entryLayout', () => {
  test('follows the Keystatic paths', async () => {
    const site = await loadTestSite()
    expect(entryLayout(entryInfo(site, 'homepage'))).toEqual({
      dir: 'src/content/homepage/',
      dataFile: 'src/content/homepage/index.mdx',
    })
    expect(entryLayout(entryInfo(site, 'footer')).dataFile).toBe('src/content/footer/index.yaml')
    expect(entryLayout(entryInfo(site, 'faqs'), 'a')).toEqual({
      dir: 'src/content/faqs/a/',
      dataFile: 'src/content/faqs/a.mdx',
    })
    expect(() => entryLayout(entryInfo(site, 'faqs'))).toThrow('slug')
  })
})

describe('readEntry', () => {
  test('reads the homepage', async () => {
    const homepage = await readEntry(await testCtx(), 'homepage')
    expect((homepage.timeline as { title: string }).title).toBe('Der Zeitplan')
    expect(typeof homepage.bodyTimeline).toBe('string')
  })

  test('lists faqs', async () => {
    const items = await listItems(await testCtx(), 'faqs')
    const files = (await readdir(join(FIXTURE, 'src/content/faqs'))).filter((name) =>
      name.endsWith('.mdx'),
    )
    expect(items).toHaveLength(files.length)
    expect(items.every((item) => item.slug && item.title)).toBe(true)
    const faq = await readEntry(await testCtx(), 'faqs', items[0]!.slug)
    expect(faq.title).toBe(items[0]!.title)
  })

  test('needs a known slug for collections', async () => {
    const ctx = await testCtx()
    expect(readEntry(ctx, 'faqs')).rejects.toThrow('slug')
    expect(readEntry(ctx, 'faqs', 'gibt-es-nicht')).rejects.toThrow('not found')
  })
})
