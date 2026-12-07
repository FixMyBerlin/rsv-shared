import type { Config } from '@keystatic/core'
import { z } from 'astro/zod'
import { plugin } from 'bun'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createSite, type Site } from '../context'

let registered = false
const registerAstroStubs = () => {
  if (registered) return
  registered = true
  plugin({
    name: 'astro-stubs',
    setup(build) {
      build.module('astro:env/client', () => ({
        exports: { KEYSTATIC_STORAGE_KIND: 'local', ASTRO_ENV: 'development' },
        loader: 'object',
      }))
      build.module('astro:assets', () => ({
        exports: { Image: () => null, Picture: () => null, getImage: async () => ({}) },
        loader: 'object',
      }))
      build.module('astro:content', () => ({
        exports: { defineCollection: (d: unknown) => d, reference: () => z.string(), z },
        loader: 'object',
      }))
      build.module('astro/loaders', () => ({
        exports: { glob: (options: unknown) => ({ glob: options }) },
        loader: 'object',
      }))
    },
  })
}

let cached: Promise<Site> | undefined

// Loads the site in the current directory (a site root) the way the route does in Astro
export const loadTestSite = () => {
  cached ??= (async () => {
    registerAstroStubs()
    const root = process.cwd()
    const config = (await import(join(root, 'keystatic.config.tsx'))).default as Config
    const { onepagerContentCollections } = await import(
      join(root, 'shared/onepager/cms/contentCollections.ts')
    )
    const themeCss = await readFile(join(root, 'shared/onepager/theme.css'), 'utf8')
    return createSite(config, onepagerContentCollections, themeCss)
  })()
  return cached
}
