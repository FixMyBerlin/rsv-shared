import { astroFaqsDefinition } from '@shared/cms/faqs.astro'
import { basePath as faqsBasePath } from '@shared/cms/faqs.keystatic'
import { astroHomepageDefinition } from '@shared/cms/homepage.astro'
import { astroHomepageHeroDefinition } from '@shared/cms/homepageHero.astro'
import { astroHomepageQuotesDefinition } from '@shared/cms/homepageQuotes.astro'
import { astroLogosPartnersDefinition } from '@shared/cms/logosPartners.astro'
import { astroLogosSponsorsDefinition } from '@shared/cms/logosSponsors.astro'
import { astroRoutesegmentsDefinition } from '@shared/cms/routesegments.astro'
import { loader } from '@shared/cms/utils/loader'
import { z } from 'astro/zod'
import { defineCollection, type SchemaContext } from 'astro:content'
import {
  footerBasePath,
  heroBasePath,
  heroLayouts,
  homepageBasePath,
  introLayouts,
  newsVariants,
  partnersBasePath,
  quotesBasePath,
  sponsorsBasePath,
} from './keystatic'

// Returns a base collection's schema so the one-pager can extend it
const schemaOf =
  <S extends z.ZodTypeAny>(def: { schema?: S | ((ctx: SchemaContext) => S) }) =>
  (ctx: SchemaContext) => {
    if (!def.schema) throw new Error('Shared collection has no schema')
    return typeof def.schema === 'function' ? def.schema(ctx) : def.schema
  }

const section = z.object({
  active: z.boolean().default(true),
  title: z.string().optional(),
  intro: z.string().optional(),
})

const images = (ctx: SchemaContext) =>
  z
    .array(
      z.object({
        image: ctx.image(),
        alt: z.string().optional(),
        copyright: z.string().optional(),
      }),
    )
    .optional()

export const astroOnepagerHomepageDefinition = defineCollection({
  loader: loader(homepageBasePath, 'mdx'),
  schema: (ctx) =>
    schemaOf(astroHomepageDefinition)(ctx).extend({
      introLayout: z.enum(introLayouts).default('beside'),
      overview: section.extend({ images: images(ctx) }).default({}),
      quotes: section.default({}),
      route: section
        .extend({ images: images(ctx), showCards: z.boolean().default(true) })
        .default({}),
      map: section.default({}),
      facts: section.default({}),
      timeline: section
        .omit({ intro: true })
        .extend({ images: images(ctx) })
        .default({}),
      participation: section
        .extend({
          download: z.string().nullish(),
          downloadLabel: z.string().optional(),
          facts: z
            .array(
              z.object({
                fact: z.string(),
                subline: z.string().optional(),
                description: z.string().optional(),
              }),
            )
            .optional(),
          images: images(ctx),
        })
        .default({}),
      faq: section.default({}),
      news: section
        .extend({
          variant: z.enum(newsVariants).default('links'),
          items: z
            .array(
              z.object({
                label: z.string(),
                href: z.string(),
                date: z.string().optional(),
                text: z.string().optional(),
              }),
            )
            .default([]),
        })
        .default({}),
      sponsors: section.default({}),
      partners: section.default({}),
    }),
})

export const astroOnepagerHeroDefinition = defineCollection({
  loader: loader(heroBasePath, 'yaml'),
  schema: (ctx) => {
    const shared = schemaOf(astroHomepageHeroDefinition)(ctx)
    // Keystatic no longer writes `participation`, so a saved hero falls back to "off"
    return shared.extend({
      participation: shared.shape.participation.default({ discriminant: false }),
      waypoints: shared.shape.waypoints.default([]),
      layout: z.enum(heroLayouts).default('background'),
      showLogo: z.boolean().optional(),
      showMenu: z.boolean().optional(),
    })
  },
})

// Type-only copy of the shared schema; the entries load via `onepagerQuotes`
export const astroQuotesTypesOnlyDefinition = defineCollection({
  loader: () => [],
  schema: (ctx) => schemaOf(astroHomepageQuotesDefinition)(ctx),
})

export const astroOnepagerQuotesDefinition = defineCollection({
  loader: loader(quotesBasePath, 'yaml'),
  schema: (ctx) =>
    schemaOf(astroHomepageQuotesDefinition)(ctx).extend({ image: ctx.image().optional() }),
})

const logoText = {
  name: z.string().optional(),
  role: z.string().optional(),
  description: z.string().optional(),
}

export const astroOnepagerPartnersDefinition = defineCollection({
  loader: loader(partnersBasePath, 'yaml'),
  schema: (ctx) => schemaOf(astroLogosPartnersDefinition)(ctx).extend(logoText),
})

export const astroOnepagerSponsorsDefinition = defineCollection({
  loader: loader(sponsorsBasePath, 'yaml'),
  schema: (ctx) => schemaOf(astroLogosSponsorsDefinition)(ctx).extend(logoText),
})

// Legacy `type: 'content'` keeps entry.slug for the old route pages; add a loader once they are gone
export const astroOnepagerRoutesegmentsDefinition = defineCollection({
  type: 'content',
  schema: (ctx) =>
    schemaOf(astroRoutesegmentsDefinition)(ctx).extend({
      tsSlug: z
        .string()
        .nullish()
        .transform((v) => v ?? undefined),
      teaser: z.string().optional(),
      length: z.string().optional(),
      participants: z.string().optional(),
      customLabel: z.string().optional(),
      customValue: z.string().optional(),
    }),
})

export const astroFooterDefinition = defineCollection({
  loader: loader(footerBasePath, 'yaml'),
  schema: z.object({
    name: z.string().optional(),
    description: z.string().optional(),
    contact: z.string().optional(),
    copyright: z.string().optional(),
  }),
})

// The one-pager doesn't group FAQ, so the category gets a default
export const astroOnepagerFaqsDefinition = defineCollection({
  loader: loader(faqsBasePath, 'mdx'),
  schema: (ctx) => {
    const shared = schemaOf(astroFaqsDefinition)(ctx)
    return shared.extend({ category: shared.shape.category.default('Allgemein') })
  },
})
