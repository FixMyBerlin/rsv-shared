import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Ctx } from './context'
import { deleteItem } from './delete'
import { localStorage } from './localStorage'
import { setLogo } from './logo'
import { listItems, readEntry } from './read'
import { tempContent } from './test/fixtures'
import { loadTestSite } from './test/site'
import { setColors } from './theme'
import { writeEntries } from './write'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

const setup = async (options: Partial<Ctx> = {}) => {
  const root = await tempContent()
  const ctx: Ctx = { site: await loadTestSite(), storage: localStorage(root), ...options }
  return { root, ctx }
}

const answering = (body: Uint8Array | string, type: string) =>
  (async () =>
    new Response(body as unknown as BodyInit, {
      headers: { 'content-type': type },
    })) as unknown as typeof fetch

describe('deleteItem', () => {
  test('deletes a sponsor with its files', async () => {
    const { root, ctx } = await setup()
    const removed = await deleteItem(ctx, 'logosSponsors', 'bmftr')
    expect(removed).toEqual(
      expect.arrayContaining([
        'src/content/logosSponsors/bmftr.yaml',
        'src/content/logosSponsors/bmftr/image.svg',
      ]),
    )
    expect(existsSync(join(root, 'src/content/logosSponsors/bmftr.yaml'))).toBe(false)
    expect((await listItems(ctx, 'logosSponsors')).map((item) => item.slug)).not.toContain('bmftr')
  })

  test('refuses singletons and unknown items', async () => {
    const { ctx } = await setup()
    expect(deleteItem(ctx, 'homepage', 'x')).rejects.toThrow('collection')
    expect(deleteItem(ctx, 'faqs', 'gibt-es-nicht')).rejects.toThrow('not found')
  })
})

describe('setLogo', () => {
  test('sets the logo and shows it in the hero', async () => {
    const { root, ctx } = await setup({ allowFile: true })
    await writeFile(join(root, 'logo.png'), PNG)
    await setLogo(ctx, { image: { file: join(root, 'logo.png') }, alt: 'Logo B68', showLogo: true })
    const logo = await readEntry(ctx, 'logoWebsite')
    expect(logo.imageAlt).toBe('Logo B68')
    expect(String(logo.image)).toEndWith('image.png')
    expect((await readEntry(ctx, 'homepageHero')).showLogo).toBe(true)
  })

  test('rejects a URL that answers with a web page', async () => {
    const { ctx } = await setup({ fetch: answering('<html></html>', 'text/html') })
    expect(setLogo(ctx, { image: { url: 'https://example.org/logo' } })).rejects.toThrow('web page')
  })

  test('rejects files over 5 MB and plain http', async () => {
    const big = new Uint8Array(6 * 1024 * 1024)
    const { ctx } = await setup({ fetch: answering(big, 'image/png') })
    expect(setLogo(ctx, { image: { url: 'https://example.org/big.png' } })).rejects.toThrow('5 MB')
    expect(setLogo(ctx, { image: { url: 'http://example.org/a.png' } })).rejects.toThrow('https')
  })

  test('stores an image from a URL', async () => {
    const { ctx } = await setup({ fetch: answering(PNG, 'image/png') })
    await writeEntries(ctx, [
      { key: 'homepageHero', patch: { image: { url: 'https://example.org/hero' } } },
    ])
    expect((await readEntry(ctx, 'homepageHero')).image).toBe(
      '../../content/homepageHero/image.png',
    )
  })
})

describe('setColors', () => {
  test('updates a known token and keeps the rest', async () => {
    const { root, ctx } = await setup()
    const before = await readFile(join(root, 'config/theme.css'), 'utf8')
    const result = await setColors(ctx, { '--color-accent': '#123456' })
    const after = await readFile(join(root, 'config/theme.css'), 'utf8')
    expect(after).toBe(before.replace(/--color-accent: [^;]+;/, '--color-accent: #123456;'))
    expect(result['--color-accent']).toBe('#123456')
  })

  test('adds a missing token inside @theme', async () => {
    const { root, ctx } = await setup()
    const path = join(root, 'config/theme.css')
    await writeFile(path, (await readFile(path, 'utf8')).replace(/\n.*--color-tint:[^\n]*/, ''))
    await setColors(ctx, { '--color-tint': 'color-mix(in oklab, #fff 35%, transparent)' })
    const css = await readFile(path, 'utf8')
    const theme = css.slice(css.indexOf('@theme'), css.lastIndexOf('}') + 1)
    expect(theme).toContain('--color-tint: color-mix(in oklab, #fff 35%, transparent);')
  })

  test('rejects unknown tokens and unsafe values', async () => {
    const { root, ctx } = await setup()
    const before = await readFile(join(root, 'config/theme.css'), 'utf8')
    expect(setColors(ctx, { '--color-foo': '#fff' })).rejects.toThrow('--color-foo')
    for (const value of [
      'red; } body {',
      'rgb(/*)',
      'rgb(")',
      'rgb(0))',
      'rgb(0) url(https://example.org)',
      'rgb(0) rgb(1)',
      '#fff$&',
    ]) {
      expect(setColors(ctx, { '--color-accent': value })).rejects.toThrow('colour')
    }
    await setColors(ctx, { '--color-accent': 'color-mix(in oklab, var(--color-link) 35%, white)' })
    expect(await readFile(join(root, 'config/theme.css'), 'utf8')).toBe(
      before.replace(
        /--color-accent: [^;]+;/,
        '--color-accent: color-mix(in oklab, var(--color-link) 35%, white);',
      ),
    )
  })
})
