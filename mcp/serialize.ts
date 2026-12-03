import type { ComponentSchema } from '@keystatic/core'
import { dump } from 'js-yaml'
import { isNewAsset, loadAsset } from './assets'
import type { Ctx, EntryInfo } from './context'
import { contentExtension, entryLayout } from './entryFiles'
import { ToolError } from './errors'
import { hasComponents, plainMarkdownErrors } from './markdown'
import { normalizeDir, type AnyField } from './schema'

type Path = (string | number)[]
type Leaf = {
  parse: (value: unknown, extra?: unknown) => unknown
  validate: (value: unknown, extra?: unknown) => unknown
  serialize: (
    value: unknown,
    extra?: unknown,
  ) => { value: unknown; asset?: { filename: string; content: Uint8Array } }
  serializeWithSlug?: (value: unknown) => { value: unknown; slug: string }
  filename: (value: unknown, extra: unknown) => string | undefined
  directory?: string
}

export type SerializeOptions = {
  slug?: string
  otherSlugs?: string[]
  previous?: Record<string, unknown> | null
  exists: (path: string) => boolean
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const get = (value: unknown, path: Path) =>
  path.reduce<unknown>(
    (current, key) =>
      isObject(current) || Array.isArray(current)
        ? (current as Record<string, unknown>)[key]
        : undefined,
    value,
  )

const fail = (info: EntryInfo, path: Path, error: unknown): never => {
  const message = error instanceof Error ? error.message : String(error)
  throw new ToolError(`${[info.key, ...path].join('.')}: ${message}`)
}

// Where a stored asset value points to, relative to the site root
export const assetPath = (info: EntryInfo, field: AnyField, stored: string, slug?: string) => {
  const leaf = field as unknown as Leaf
  const filename = leaf.filename(stored, { suggestedFilenamePrefix: '', slug })
  if (!filename) return undefined
  const dir =
    typeof leaf.directory === 'string'
      ? `${normalizeDir(leaf.directory)}/`
      : entryLayout(info, slug).dir
  return `${dir}${leaf.directory && slug ? `${slug}/` : ''}${filename}`
}

// Asset files an entry value refers to
export const referencedAssets = (info: EntryInfo, value: unknown, slug?: string) => {
  const paths = new Set<string>()
  const walk = (field: ComponentSchema, current: unknown) => {
    if (field.kind === 'object') {
      for (const [key, child] of Object.entries(field.fields)) walk(child, get(current, [key]))
    } else if (field.kind === 'array') {
      for (const item of Array.isArray(current) ? current : []) walk(field.element, item)
    } else if (field.kind === 'conditional' && isObject(current)) {
      const inner = field.values[String(current.discriminant)]
      if (inner) walk(inner, current.value)
    } else if (field.kind === 'form' && field.formKind === 'asset' && typeof current === 'string') {
      const path = assetPath(info, field as AnyField, current, slug)
      if (path) paths.add(path)
    }
  }
  for (const [key, field] of Object.entries(info.schema)) walk(field, get(value, [key]))
  return paths
}

// Starting value for a new collection item, like an empty Keystatic form
export const defaultValue = (fields: Record<string, ComponentSchema>): Record<string, unknown> => {
  const of = (field: ComponentSchema): unknown => {
    if (field.kind === 'object') return defaultValue(field.fields)
    if (field.kind === 'array') return []
    if (field.kind === 'conditional') {
      const discriminant = of(field.discriminant)
      const inner = field.values[String(discriminant)]
      return { discriminant, value: inner ? of(inner) : undefined }
    }
    if (field.kind !== 'form' || field.formKind === 'asset') return undefined
    if (field.formKind === 'content') return ''
    try {
      const leaf = field as unknown as Leaf & { defaultValue: () => unknown }
      return leaf.serialize(leaf.defaultValue()).value
    } catch {
      return undefined
    }
  }
  return Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, of(field)]))
}

// Turns an entry value into the files Keystatic's local mode would write
export const serializeEntry = async (
  ctx: Ctx,
  info: EntryInfo,
  value: Record<string, unknown>,
  options: SerializeOptions,
) => {
  const { slug } = options
  const { dir, dataFile } = entryLayout(info, slug)
  const files = new Map<string, string | Uint8Array>()
  const referenced = new Set<string>()
  let body = ''

  const content = (path: Path, text: unknown) => {
    const next = typeof text === 'string' ? text : ''
    const before = get(options.previous, path)
    const previous = typeof before === 'string' ? before : ''
    if (next !== previous) {
      if (hasComponents(previous)) {
        fail(
          info,
          path,
          'this text contains components (images, buttons, videos); edit this text in the CMS',
        )
      }
      const errors = plainMarkdownErrors(next)
      if (errors.length) fail(info, path, errors.join('; '))
    }
    if (path.length === 1 && path[0] === info.contentField) {
      body = next
      return
    }
    const file = `${dir}${path.join('/')}${contentExtension(info)}`
    if (next || options.exists(file)) files.set(file, next)
  }

  const asset = async (field: AnyField, path: Path, input: unknown) => {
    const leaf = field as unknown as Leaf
    if (isNewAsset(input)) {
      const loaded = await loadAsset(input, { allowFile: ctx.allowFile, fetch: ctx.fetch })
      try {
        leaf.validate(loaded)
      } catch (error) {
        fail(info, path, error)
      }
      // Kept items keep their file names, so a new file takes the first free name
      for (let n = 0; n < 100; n++) {
        const prefix = n ? `${path.join('/')}-${n}` : path.join('/')
        const { value: stored, asset: file } = leaf.serialize(loaded, {
          suggestedFilenamePrefix: prefix,
          slug,
        })
        const target = assetPath(info, field, String(stored), slug)
        if (!target || !file) return fail(info, path, 'could not store the file')
        if (kept.has(target) || files.has(target)) continue
        files.set(target, file.content)
        referenced.add(target)
        return stored
      }
      return fail(info, path, 'no free file name')
    }
    if (input === undefined || input === null || input === '') {
      try {
        leaf.validate(null)
      } catch (error) {
        fail(info, path, error)
      }
      return undefined
    }
    if (typeof input !== 'string') {
      return fail(info, path, 'pass the stored value, { "url": "https://…" } or null')
    }
    const target = assetPath(info, field, input, slug)
    if (!target || !(options.exists(target) || files.has(target))) {
      return fail(info, path, `file "${input}" not found`)
    }
    referenced.add(target)
    return input
  }

  const leafValue = (field: AnyField, path: Path, input: unknown) => {
    const leaf = field as unknown as Leaf
    const isSlugField =
      info.kind === 'collection' && path.length === 1 && path[0] === info.slugField
    try {
      // Read values use null where the stored form leaves the key out
      const raw = input === null ? undefined : input
      const parsed = isSlugField ? leaf.parse(raw, { slug }) : leaf.parse(raw)
      const extra = isSlugField
        ? { slugField: { slugs: new Set(options.otherSlugs ?? []), glob: '*' } }
        : undefined
      const valid = leaf.validate(parsed, extra) ?? parsed
      return isSlugField && leaf.serializeWithSlug
        ? leaf.serializeWithSlug(valid).value
        : leaf.serialize(valid).value
    } catch (error) {
      return fail(info, path, error)
    }
  }

  const walk = async (field: ComponentSchema, path: Path, input: unknown): Promise<unknown> => {
    if (field.kind === 'object') {
      if (input !== undefined && !isObject(input)) return fail(info, path, 'expected an object')
      const given = (input ?? {}) as Record<string, unknown>
      const unknown = Object.keys(given).filter((key) => !(key in field.fields))
      if (unknown.length) fail(info, path, `unknown field(s): ${unknown.join(', ')}`)
      return walkFields(field.fields, path, given)
    }
    if (field.kind === 'array') {
      if (input !== undefined && !Array.isArray(input)) return fail(info, path, 'expected a list')
      const items = (input ?? []) as unknown[]
      const out = []
      for (const [index, item] of items.entries()) {
        out.push(await walk(field.element, [...path, index], item))
      }
      return out
    }
    if (field.kind === 'conditional') {
      const given = isObject(input) ? input : {}
      const discriminant = leafValue(
        field.discriminant as AnyField,
        [...path, 'discriminant'],
        given.discriminant,
      )
      const inner = field.values[String(discriminant)]
      if (!inner) return fail(info, path, `unknown option "${String(discriminant)}"`)
      return { discriminant, value: await walk(inner, [...path, 'value'], given.value) }
    }
    if (field.kind !== 'form') return undefined
    if (field.formKind === 'content') {
      content(path, input)
      return undefined
    }
    if (field.formKind === 'asset') return asset(field as AnyField, path, input)
    return leafValue(field as AnyField, path, input)
  }

  const walkFields = async (
    fields: Record<string, ComponentSchema>,
    path: Path,
    given: Record<string, unknown>,
  ) => {
    const out: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(fields)) {
      const result = await walk(child, [...path, key], given[key])
      if (result !== undefined) out[key] = result
    }
    return out
  }

  const kept = referencedAssets(info, value, slug)
  const unknown = Object.keys(value).filter((key) => !(key in info.schema))
  if (unknown.length) fail(info, [], `unknown field(s): ${unknown.join(', ')}`)
  const data = await walkFields(info.schema, [], value)
  const yaml = dump(data)
  files.set(dataFile, info.contentField ? `---\n${yaml}---\n${body}` : yaml)
  return { files, referenced }
}
