import { describe, expect, test } from 'bun:test'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { checkSite } from './check'
import { localStorage } from './localStorage'
import { tempContent } from './test/fixtures'
import { loadTestSite } from './test/site'

const setup = async () => {
  const root = await tempContent()
  return { root, ctx: { site: await loadTestSite(), storage: localStorage(root) } }
}

describe('checkSite', () => {
  test('the site content is clean', async () => {
    const { ctx } = await setup()
    expect((await checkSite(ctx)).errors).toEqual([])
  })

  test('reports a key Keystatic does not know', async () => {
    const { root, ctx } = await setup()
    const name = (await readdir(join(root, 'src/content/faqs'))).find((f) => f.endsWith('.mdx'))!
    const path = join(root, 'src/content/faqs', name)
    await writeFile(path, (await readFile(path, 'utf8')).replace('---\n', '---\nfoo: 1\n'))
    const { errors } = await checkSite(ctx)
    expect(errors.length).toBeGreaterThan(0)
    expect(errors.every((error) => error.includes(name.replace('.mdx', '')))).toBe(true)
  })

  test('reads frontmatter with --- inside a value', async () => {
    const { root, ctx } = await setup()
    const name = (await readdir(join(root, 'src/content/faqs'))).find((f) => f.endsWith('.mdx'))!
    const path = join(root, 'src/content/faqs', name)
    await writeFile(path, (await readFile(path, 'utf8')).replace(/^title: .*$/m, 'title: A---B'))
    expect((await checkSite(ctx)).errors).toEqual([])
  })

  test('reports MDX that does not compile', async () => {
    const { root, ctx } = await setup()
    await writeFile(join(root, 'src/content/homepage/bodyTimeline.mdx'), 'Text\n\n<div\n')
    const { errors } = await checkSite(ctx)
    expect(errors.some((error) => error.includes('bodyTimeline.mdx'))).toBe(true)
  })
})
