import type { ComponentSchema, Config } from '@keystatic/core'
import { ToolError } from './errors'
import type { Storage } from './storage'

export type EntryInfo = {
  key: string
  kind: 'singleton' | 'collection'
  label: string
  path: string
  schema: Record<string, ComponentSchema>
  contentField?: string
  slugField?: string
  astroKey: string
}

export type Site = {
  config: Config
  entries: Map<string, EntryInfo>
  astro: Record<string, { schema?: unknown }>
  tokenDefaults: Record<string, string>
}

export type Ctx = { site: Site; storage: Storage; allowFile?: boolean; fetch?: typeof fetch }

const ASTRO_ALIASES: Record<string, string> = { homepageQuotes: 'onepagerQuotes' }

const contentFieldOf = (format: unknown) => {
  if (!format || typeof format !== 'object') return undefined
  const field = (format as { contentField?: unknown }).contentField
  return typeof field === 'string' ? field : undefined
}

export const createSite = (
  config: Config,
  collections: Record<string, unknown>,
  sharedThemeCss: string,
): Site => {
  const navigation = config.ui?.navigation
  const keys = (Array.isArray(navigation) ? navigation : Object.values(navigation ?? {}).flat())
    .map(String)
    .filter((key) => key !== '---')

  const entries = new Map<string, EntryInfo>()
  for (const key of keys) {
    const singleton = config.singletons?.[key]
    const collection = config.collections?.[key]
    const entry = singleton ?? collection
    if (!entry || entry.label.includes('[READONLY]')) continue
    entries.set(key, {
      key,
      kind: singleton ? 'singleton' : 'collection',
      label: entry.label,
      path: entry.path ?? (singleton ? `${key}/` : `${key}/*`),
      schema: entry.schema,
      contentField: contentFieldOf(entry.format),
      slugField: collection?.slugField,
      astroKey: ASTRO_ALIASES[key] ?? key,
    })
  }

  const tokenDefaults: Record<string, string> = {}
  for (const match of sharedThemeCss.matchAll(/(--color-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    tokenDefaults[match[1]!] = match[2]!.trim()
  }

  return {
    config,
    entries,
    astro: collections as Site['astro'],
    tokenDefaults,
  }
}

export const entryInfo = (site: Site, key: string) => {
  const info = site.entries.get(key)
  if (!info) {
    throw new ToolError(
      `Entry "${key}" is unknown or not editable. Editable: ${[...site.entries.keys()].join(', ')}`,
    )
  }
  return info
}
