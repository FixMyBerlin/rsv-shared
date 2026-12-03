import type { ComponentSchema } from '@keystatic/core'
import { entryInfo, type EntryInfo, type Site } from './context'
import type { AnyField } from './schema'

export type FieldInfo = {
  kind:
    | 'text'
    | 'number'
    | 'checkbox'
    | 'select'
    | 'multiselect'
    | 'url'
    | 'date'
    | 'asset'
    | 'mdx'
    | 'array'
    | 'object'
    | 'conditional'
    | 'relationship'
  label?: string
  description?: string
  required?: boolean
  options?: string[]
  min?: number
  max?: number
  fields?: Record<string, FieldInfo>
  element?: FieldInfo
  values?: Record<string, FieldInfo>
}

const succeeds = (run: () => unknown) => {
  try {
    run()
    return true
  } catch {
    return false
  }
}

type Leaf = {
  parse: (value: unknown, extra?: unknown) => unknown
  validate: (value: unknown, extra?: unknown) => unknown
  defaultValue: () => unknown
}

// Keystatic fields don't carry their type name, so leaves are recognised by how they behave
const leafKind = (field: AnyField): FieldInfo['kind'] => {
  if (field.formKind === 'content') return 'mdx'
  if (field.formKind === 'asset' || field.formKind === 'assets') return 'asset'
  if (field.formKind === 'slug') return 'text'
  const leaf = field as unknown as Leaf
  const options = field.options as unknown[] | undefined
  if (options) return Array.isArray(leaf.defaultValue()) ? 'multiselect' : 'select'
  if (typeof leaf.defaultValue() === 'boolean') return 'checkbox'
  if (succeeds(() => leaf.parse(1))) return 'number'
  // url and date turn an empty string into null, a relationship keeps it
  if (succeeds(() => leaf.parse('')) && leaf.parse('') === null) {
    return succeeds(() => leaf.parse('x')) ? 'url' : 'date'
  }
  return 'relationship'
}

const isRequired = (field: AnyField) => {
  const leaf = field as unknown as Leaf
  if (field.formKind === 'slug') return !succeeds(() => leaf.validate(leaf.parse('')))
  return !succeeds(() => leaf.validate(leaf.defaultValue()))
}

const describeField = (field: ComponentSchema): FieldInfo => {
  const any = field as AnyField
  const common = {
    label: typeof any.label === 'string' && any.label ? any.label : undefined,
    description: typeof any.description === 'string' ? any.description : undefined,
  }
  if (field.kind === 'object') {
    return { kind: 'object', ...common, fields: describeFields(field.fields) }
  }
  if (field.kind === 'array') {
    const length = (any.validation as { length?: { min?: number; max?: number } } | undefined)
      ?.length
    return {
      kind: 'array',
      ...common,
      min: length?.min,
      max: length?.max === Infinity ? undefined : length?.max,
      element: describeField(field.element),
    }
  }
  if (field.kind === 'conditional') {
    return {
      kind: 'conditional',
      ...common,
      fields: { discriminant: describeField(field.discriminant) },
      values: describeFields(field.values),
    }
  }
  const kind = leafKind(any)
  const options = (any.options as { value: string }[] | undefined)?.map((option) => option.value)
  return {
    kind,
    ...common,
    options,
    required: kind === 'mdx' || kind === 'checkbox' ? undefined : isRequired(any) || undefined,
  }
}

const describeFields = (fields: Record<string, ComponentSchema>) =>
  Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, describeField(field)]))

export const describeEntry = (site: Site, key: string) => {
  const info: EntryInfo = entryInfo(site, key)
  return {
    key,
    kind: info.kind,
    label: info.label,
    slugField: info.slugField,
    contentField: info.contentField,
    fields: describeFields(info.schema),
  }
}
