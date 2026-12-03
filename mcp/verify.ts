import { z } from 'astro/zod'
import { load } from 'js-yaml'
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import type { Ctx, EntryInfo } from './context'
import { entryLayout } from './entryFiles'
import { readFromFolder } from './read'

type SafeParse = { safeParse(data: unknown): { success: boolean; error?: z.ZodError } }

const ASTRO_IMAGE = /\.(jpe?g|png|webp|gif|avif|svg|tiff?)$/i

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

export const parseDataFile = (path: string, text: string) => {
  if (/\.ya?ml$/.test(path)) return load(text) ?? {}
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  return match ? (load(match[1]!) ?? {}) : {}
}

// Files Astro's glob loader reads for this entry: data file and same-extension files beside it
const astroFiles = async (root: string, info: EntryInfo, slug?: string) => {
  const { dir, dataFile } = entryLayout(info, slug)
  const extension = dataFile.slice(dataFile.lastIndexOf('.'))
  const found = new Set([dataFile])
  if (existsSync(join(root, dir))) {
    for (const entry of await readdir(join(root, dir), { recursive: true, withFileTypes: true })) {
      const path = relative(root, join(entry.parentPath, entry.name)).split(sep).join('/')
      if (entry.isFile() && path.endsWith(extension)) found.add(path)
    }
  }
  return [...found].filter((path) => !path.split('/').at(-1)!.startsWith('_'))
}

// Errors Keystatic or the Astro build would report for one entry in a folder
export const verifyEntry = async (ctx: Ctx, root: string, info: EntryInfo, slug?: string) => {
  const errors: string[] = []
  const label = slug ? `${info.key}/${slug}` : info.key
  try {
    if (!(await readFromFolder(ctx.site, root, info, slug))) {
      errors.push(`${label}: Keystatic can't find the entry`)
    }
  } catch (error) {
    errors.push(`${label}: Keystatic: ${message(error)}`)
  }

  const definition = ctx.site.astro[info.astroKey] as { schema?: unknown } | undefined
  if (!definition?.schema) return [...errors, `${label}: no Astro collection "${info.astroKey}"`]
  for (const file of await astroFiles(root, info, slug)) {
    const absolute = join(root, file)
    if (!existsSync(absolute)) continue
    const image = () =>
      z
        .string()
        .refine((value) => ASTRO_IMAGE.test(value), {
          message: 'not an image the site can show (jpg, png, webp, gif, avif, svg)',
        })
        .refine((value) => existsSync(resolve(dirname(absolute), value)), {
          message: 'image file not found',
        })
    const schema = (
      typeof definition.schema === 'function' ? definition.schema({ image }) : definition.schema
    ) as SafeParse
    let data: unknown
    try {
      data = parseDataFile(file, await readFile(absolute, 'utf8'))
    } catch (error) {
      errors.push(`${file}: ${message(error)}`)
      continue
    }
    const result = schema.safeParse(data)
    for (const issue of result.error?.issues ?? []) {
      errors.push(`${file}: ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    }
  }
  return errors
}
