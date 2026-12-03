import { describe, expect, test } from 'bun:test'
import { load } from 'js-yaml'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { Ctx } from './context'
import { localStorage } from './localStorage'
import { listItems, readEntry } from './read'
import type { Storage } from './storage'
import { tempContent } from './test/fixtures'
import { loadTestSite } from './test/site'
import { writeEntries } from './write'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

const setup = async (options: { allowFile?: boolean } = {}) => {
  const root = await tempContent()
  const ctx: Ctx = { site: await loadTestSite(), storage: localStorage(root), ...options }
  return { root, ctx }
}

const files = async (root: string) => {
  const state = new Map<string, string>()
  const entries = await readdir(root, { recursive: true, withFileTypes: true })
  for (const entry of entries.filter((e) => e.isFile())) {
    const path = join(entry.parentPath, entry.name)
    state.set(
      relative(root, path),
      createHash('sha1')
        .update(await readFile(path))
        .digest('hex'),
    )
  }
  return state
}

const splitFrontmatter = (path: string, text: string) => {
  if (path.endsWith('.yaml')) return { data: load(text), body: '' }
  const match = /^---\n([\s\S]*?)---\n?([\s\S]*)$/.exec(text)
  return match ? { data: load(match[1]!), body: match[2]! } : { data: {}, body: text }
}

describe('writeEntries', () => {
  test('round-trips every entry', async () => {
    const { root, ctx } = await setup()
    const before = await files(root)
    const texts = new Map<string, string>()
    for (const path of before.keys()) {
      if (/\.(mdx|yaml)$/.test(path)) texts.set(path, await readFile(join(root, path), 'utf8'))
    }
    const items: { key: string; slug?: string; value: Record<string, unknown> }[] = []
    for (const key of ctx.site.entries.keys()) {
      const info = ctx.site.entries.get(key)!
      const slugs =
        info.kind === 'collection' ? (await listItems(ctx, key)).map((i) => i.slug) : [undefined]
      for (const slug of slugs) items.push({ key, slug, value: await readEntry(ctx, key, slug) })
    }
    const rewritten: string[] = []
    for (const { key, slug } of items) {
      rewritten.push(...(await writeEntries(ctx, [{ key, slug, patch: {} }])).written)
    }
    const after = await files(root)
    expect([...after.keys()].sort()).toEqual([...before.keys()].sort())
    for (const { key, slug, value } of items) {
      expect({ key, slug, value: await readEntry(ctx, key, slug) }).toEqual({ key, slug, value })
    }
    // Keystatic fills in fields a file lacks, so only stored values must stay
    for (const [path, text] of texts) {
      const now = splitFrontmatter(path, await readFile(join(root, path), 'utf8'))
      const was = splitFrontmatter(path, text)
      expect({ path, data: now.data }).toMatchObject({ path, data: was.data as object })
      expect({ path, body: now.body }).toEqual({ path, body: was.body })
    }
    if (rewritten.length) console.log('reformatted on round trip:', rewritten)
  }, 30_000)

  test('patches one field', async () => {
    const { ctx } = await setup()
    const before = await readEntry(ctx, 'homepage')
    await writeEntries(ctx, [{ key: 'homepage', patch: { faq: { title: 'Fragen' } } }])
    const after = await readEntry(ctx, 'homepage')
    expect((after.faq as { title: string }).title).toBe('Fragen')
    expect((after.faq as { active: boolean }).active).toBe(
      (before.faq as { active: boolean }).active,
    )
    expect(after.bodyTimeline).toBe(before.bodyTimeline)
    expect(after.overview).toEqual(before.overview)
  })

  test('rejects an invalid select and leaves files untouched', async () => {
    const { root, ctx } = await setup()
    const before = await files(root)
    expect(
      writeEntries(ctx, [{ key: 'homepage', patch: { news: { variant: 'bogus' } } }]),
    ).rejects.toThrow('news.variant')
    expect(await files(root)).toEqual(before)
  })

  test('rejects unknown fields', async () => {
    const { ctx } = await setup()
    expect(writeEntries(ctx, [{ key: 'footer', patch: { nope: 1 } }])).rejects.toThrow('nope')
  })

  test('stores a new hero image like Keystatic', async () => {
    const { root, ctx } = await setup({ allowFile: true })
    const png = join(root, 'new.png')
    await writeFile(png, PNG)
    await writeEntries(ctx, [{ key: 'homepageHero', patch: { image: { file: png } } }])
    expect(existsSync(join(root, 'src/content/homepageHero/image.png'))).toBe(true)
    expect(existsSync(join(root, 'src/content/homepageHero/image.jpg'))).toBe(false)
    expect((await readEntry(ctx, 'homepageHero')).image).toBe(
      '../../content/homepageHero/image.png',
    )
  })

  test('inserting a new image keeps the existing one', async () => {
    const { root, ctx } = await setup({ allowFile: true })
    const old = 'src/content/homepage/images/overview/images/0/image.png'
    const before = await readFile(join(root, old))
    const png = join(root, 'new.png')
    await writeFile(png, Buffer.concat([PNG, Buffer.from('new')]))
    const current = (await readEntry(ctx, 'homepage')).overview as { images: unknown[] }
    await writeEntries(ctx, [
      {
        key: 'homepage',
        patch: { overview: { images: [{ image: { file: png }, alt: 'Neu' }, ...current.images] } },
      },
    ])
    const images = ((await readEntry(ctx, 'homepage')).overview as { images: { image: string }[] })
      .images
    expect(new Set(images.map((item) => item.image)).size).toBe(2)
    expect(await readFile(join(root, old))).toEqual(before)
  })

  test('rejects files that are not images in image fields', async () => {
    const { root, ctx } = await setup({ allowFile: true })
    const pdf = join(root, 'plan.pdf')
    await writeFile(pdf, '%PDF-1.4 test')
    expect(
      writeEntries(ctx, [{ key: 'homepageHero', patch: { image: { file: pdf } } }]),
    ).rejects.toThrow('image')
    const fake = join(root, 'fake.png')
    await writeFile(fake, 'not really a png')
    expect(
      writeEntries(ctx, [{ key: 'homepageHero', patch: { image: { file: fake } } }]),
    ).rejects.toThrow('not a valid .png')
  })

  test('rejects { file } when local files are not allowed', async () => {
    const { root, ctx } = await setup()
    const png = join(root, 'new.png')
    await writeFile(png, PNG)
    expect(
      writeEntries(ctx, [{ key: 'homepageHero', patch: { image: { file: png } } }]),
    ).rejects.toThrow('url')
  })

  test('accepts --- inside a text field', async () => {
    const { ctx } = await setup()
    await writeEntries(ctx, [
      {
        key: 'faqs',
        create: true,
        slug: 'bauzeit',
        patch: { title: 'Bauzeit 2026---2028', order: 5, body: 'Text' },
      },
    ])
    expect((await readEntry(ctx, 'faqs', 'bauzeit')).title).toBe('Bauzeit 2026---2028')
  })

  test('creates a faq', async () => {
    const { root, ctx } = await setup()
    const result = await writeEntries(ctx, [
      {
        key: 'faqs',
        create: true,
        patch: { title: 'Wie breit ist der Weg?', order: 99, body: 'Vier Meter.' },
      },
    ])
    expect(result.slugs).toEqual(['wie-breit-ist-der-weg'])
    expect(existsSync(join(root, 'src/content/faqs/wie-breit-ist-der-weg.mdx'))).toBe(true)
    const faq = await readEntry(ctx, 'faqs', 'wie-breit-ist-der-weg')
    expect(faq.title).toBe('Wie breit ist der Weg?')
    expect(faq.body).toContain('Vier Meter.')
  })

  test('refuses slug collisions', async () => {
    const { ctx } = await setup()
    await writeEntries(ctx, [{ key: 'faqs', create: true, patch: { title: 'Straße', body: 'a' } }])
    expect(
      writeEntries(ctx, [{ key: 'faqs', create: true, patch: { title: 'STRASSE', body: 'b' } }]),
    ).rejects.toThrow('exists')
    expect(
      writeEntries(ctx, [{ key: 'faqs', create: true, slug: '../x', patch: { title: 'x' } }]),
    ).rejects.toThrow('slug')
  })

  test('removes unreferenced array images', async () => {
    const { root, ctx } = await setup()
    const image = 'src/content/homepage/images/overview/images/0/image.png'
    expect(existsSync(join(root, image))).toBe(true)
    const result = await writeEntries(ctx, [
      { key: 'homepage', patch: { overview: { images: [] } } },
    ])
    expect(result.removed).toEqual([image])
    expect(existsSync(join(root, image))).toBe(false)
  })

  test('fails on a missing asset', async () => {
    const { root, ctx } = await setup()
    const before = await files(root)
    const images = [{ image: '../../content/homepage/images/nope.png', alt: 'x' }]
    expect(
      writeEntries(ctx, [{ key: 'homepage', patch: { overview: { images } } }]),
    ).rejects.toThrow('nope.png')
    expect(await files(root)).toEqual(before)
  })

  test('rejects components in new text', async () => {
    const { ctx } = await setup()
    expect(
      writeEntries(ctx, [{ key: 'homepage', patch: { bodyRoute: 'Text\n\n<Button />' } }]),
    ).rejects.toThrow('Button')
  })

  test('refuses to change a text with components', async () => {
    const { root, ctx } = await setup()
    await writeFile(join(root, 'src/content/homepage/bodyTimeline.mdx'), '<YouTubePreview />\n')
    expect(
      writeEntries(ctx, [{ key: 'homepage', patch: { bodyTimeline: 'Neu' } }]),
    ).rejects.toThrow('CMS')
    await writeEntries(ctx, [{ key: 'homepage', patch: { faq: { title: 'Fragen' } } }])
    expect(await readFile(join(root, 'src/content/homepage/bodyTimeline.mdx'), 'utf8')).toBe(
      '<YouTubePreview />\n',
    )
  })

  test('writes several entries in one commit', async () => {
    const { ctx } = await setup()
    let commits = 0
    const storage: Storage = {
      ...ctx.storage,
      commit: (...args) => {
        commits++
        return ctx.storage.commit(...args)
      },
    }
    await writeEntries({ ...ctx, storage }, [
      { key: 'homepage', patch: { faq: { title: 'Fragen' } } },
      { key: 'footer', patch: { name: 'Neuer Name' } },
    ])
    expect(commits).toBe(1)
  })
})
