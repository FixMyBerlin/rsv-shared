import { describe, expect, test } from 'bun:test'
import { loadTestSite } from './test/site'

describe('createSite', () => {
  test('lists editable entries', async () => {
    const site = await loadTestSite()
    expect([...site.entries.keys()].sort()).toEqual(
      [
        'homepageHero',
        'logoWebsite',
        'homepage',
        'homepageQuotes',
        'routesegments',
        'homepageFacts',
        'homepageMilestones',
        'faqs',
        'logosSponsors',
        'logosPartners',
        'footer',
        'imprintpage',
        'privacypolicypage',
      ].sort(),
    )
    expect(site.entries.get('homepage')?.contentField).toBe('bodyBeforeQuotes')
    expect(site.entries.get('homepage')?.kind).toBe('singleton')
    expect(site.entries.get('faqs')?.slugField).toBe('title')
    expect(site.entries.get('homepageQuotes')?.astroKey).toBe('onepagerQuotes')
    for (const entry of site.entries.values()) {
      expect(site.astro[entry.astroKey]).toBeDefined()
    }
  })

  test('leaves out the route geometries, which fetch and write files on import', async () => {
    const site = await loadTestSite()
    expect(site.astro.routegeometries).toBeUndefined()
    const route = await Bun.file(new URL('./route.ts', import.meta.url)).text()
    expect(route).not.toContain('cms/collections')
  })

  test('reads token defaults', async () => {
    const site = await loadTestSite()
    expect(site.tokenDefaults['--color-accent']).toBe('#1d4ed8')
    expect(Object.keys(site.tokenDefaults)).toHaveLength(10)
  })
})
