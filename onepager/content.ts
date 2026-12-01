import { astroFaqsDefinition } from '@shared/cms/faqs.astro'
import { astroHomepageFactsDefinition } from '@shared/cms/homepageFacts.astro'
import { astroHomepageMilestonesDefinition } from '@shared/cms/homepageMilestones.astro'
import {
  astroFooterDefinition,
  astroOnepagerHeroDefinition,
  astroOnepagerHomepageDefinition,
  astroOnepagerPartnersDefinition,
  astroOnepagerQuotesDefinition,
  astroOnepagerRoutesegmentsDefinition,
  astroOnepagerSponsorsDefinition,
} from '@shared/onepager/cms/astro'
import type { z } from 'astro/zod'
import { getCollection, getEntry, render } from 'astro:content'

// Collection names a one-pager site registers in its src/content.config.ts
type Definitions = {
  homepage: typeof astroOnepagerHomepageDefinition
  homepageHero: typeof astroOnepagerHeroDefinition
  footer: typeof astroFooterDefinition
  onepagerQuotes: typeof astroOnepagerQuotesDefinition
  homepageFacts: typeof astroHomepageFactsDefinition
  homepageMilestones: typeof astroHomepageMilestonesDefinition
  logosSponsors: typeof astroOnepagerSponsorsDefinition
  logosPartners: typeof astroOnepagerPartnersDefinition
  routesegments: typeof astroOnepagerRoutesegmentsDefinition
  faqs: typeof astroFaqsDefinition
}

type CollectionName = keyof Definitions
type SchemaOf<S> = S extends (ctx: never) => infer R ? R : S
type DataOf<D> = D extends { schema?: infer S }
  ? SchemaOf<Exclude<S, undefined>> extends infer Z extends z.ZodTypeAny
    ? z.output<Z>
    : never
  : never

export type OnepagerEntry<C extends CollectionName> = {
  id: string
  collection: C
  body?: string
  data: DataOf<Definitions[C]>
} & (C extends 'routesegments' ? { slug: string } : unknown)

// Cast once here, so shared/ still type-checks in sites without these collections
const anyGetCollection = getCollection as unknown as (collection: string) => Promise<unknown[]>
const anyGetEntry = getEntry as unknown as (collection: string, id: string) => Promise<unknown>
const anyRender = render as unknown as (entry: unknown) => ReturnType<typeof render>

export const getOnepagerCollection = async <C extends CollectionName>(collection: C) =>
  (await anyGetCollection(collection)) as OnepagerEntry<C>[]

export const getOnepagerEntry = async <C extends CollectionName>(collection: C, id: string) =>
  (await anyGetEntry(collection, id)) as OnepagerEntry<C> | undefined

export const renderEntry = (entry: OnepagerEntry<CollectionName>) => anyRender(entry)
