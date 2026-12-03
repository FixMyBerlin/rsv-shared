import { describe, expect, test } from 'bun:test'
import { newsVariants } from '../onepager/cms/keystatic'
import { describeEntry } from './describe'
import { loadTestSite } from './test/site'

describe('describeEntry', () => {
  test('describes the homepage', async () => {
    const { fields } = describeEntry(await loadTestSite(), 'homepage')
    expect(fields.news?.kind).toBe('object')
    expect(fields.news?.fields?.variant?.kind).toBe('select')
    expect(fields.news?.fields?.variant?.options).toEqual([...newsVariants])
    expect(fields.news?.fields?.items?.element?.fields?.href?.kind).toBe('url')
    expect(fields.overview?.fields?.images?.kind).toBe('array')
    expect(fields.overview?.fields?.images?.max).toBe(5)
    expect(fields.overview?.fields?.images?.element?.fields?.image?.kind).toBe('asset')
    expect(fields.overview?.fields?.active?.kind).toBe('checkbox')
    expect(fields.bodyRoute?.kind).toBe('mdx')
  })

  test('describes faqs and route segments', async () => {
    const site = await loadTestSite()
    const faqs = describeEntry(site, 'faqs')
    expect(faqs.kind).toBe('collection')
    expect(faqs.slugField).toBe('title')
    expect(faqs.fields.title?.required).toBe(true)
    expect(faqs.fields.order?.kind).toBe('number')
    expect(faqs.fields.body?.kind).toBe('mdx')
    expect(describeEntry(site, 'routesegments').fields.tsSlug?.kind).toBe('relationship')
  })

  test('rejects entries that are not editable', async () => {
    const site = await loadTestSite()
    expect(() => describeEntry(site, 'routegeometries')).toThrow('not editable')
    expect(() => describeEntry(site, 'faqspage')).toThrow('not editable')
  })
})
