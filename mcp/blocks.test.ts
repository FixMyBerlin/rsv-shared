import { describe, expect, test } from 'bun:test'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { BLOCKS, SECTIONS } from '../onepager/blocks'
import { listBlocks, setSection } from './blocks'
import type { Ctx } from './context'
import { localStorage } from './localStorage'
import { readEntry } from './read'
import { FIXTURE, tempContent } from './test/fixtures'
import { loadTestSite } from './test/site'

const setup = async (): Promise<Ctx> => ({
  site: await loadTestSite(),
  storage: localStorage(await tempContent()),
})

describe('BLOCKS', () => {
  test('every ref names an editable entry and field', async () => {
    const site = await loadTestSite()
    for (const block of Object.values(BLOCKS)) {
      for (const ref of [...block.entries, ...(block.switch ? [block.switch] : [])]) {
        const [key, ...path] = ref.split('.')
        const info = site.entries.get(key!)
        expect({ ref, editable: Boolean(info) }).toEqual({ ref, editable: true })
        let fields: Record<string, unknown> | undefined = info?.schema
        for (const part of path) {
          const field = fields?.[part] as { fields?: Record<string, unknown> } | undefined
          expect({ ref, part, exists: Boolean(field) }).toEqual({ ref, part, exists: true })
          fields = field?.fields
        }
      }
    }
  })
})

describe('listBlocks', () => {
  test('lists sections in page order', async () => {
    const { sections, other } = await listBlocks(await setup())
    expect(sections.map((section) => section.id)).toEqual(SECTIONS.map((section) => section.id))
    const faqFiles = (await readdir(join(FIXTURE, 'src/content/faqs'))).filter((name) =>
      name.endsWith('.mdx'),
    )
    const faq = sections.find((section) => section.id === 'faq')!
    expect(faq.entries).toContainEqual({ ref: 'faqs', items: faqFiles.length })
    expect(sections.find((section) => section.id === 'bodyAfterQuotes')?.on).toBeNull()
    expect(other).toEqual(
      expect.arrayContaining(['homepageHero', 'logoWebsite', 'footer', 'imprintpage']),
    )
    expect(other).not.toContain('faqs')
  })
})

describe('setSection', () => {
  test('switches a section', async () => {
    const ctx = await setup()
    await setSection(ctx, 'news', false)
    expect((await readEntry(ctx, 'homepage')).news).toMatchObject({ active: false })
    await setSection(ctx, 'news', true)
    expect((await readEntry(ctx, 'homepage')).news).toMatchObject({ active: true })
  })

  test('rejects unknown sections and sections without a switch', async () => {
    const ctx = await setup()
    expect(setSection(ctx, 'nope' as never, true)).rejects.toThrow('nope')
    expect(setSection(ctx, 'bodyAfterQuotes', true)).rejects.toThrow('switch')
  })
})
