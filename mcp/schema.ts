import type { ComponentSchema } from '@keystatic/core'

export type AnyField = ComponentSchema & Record<string, unknown>

// Calls visit for every field in the tree, depth first
export const eachField = (
  fields: Record<string, ComponentSchema>,
  visit: (field: AnyField, key: string) => void,
) => {
  const walk = (field: ComponentSchema, key: string) => {
    visit(field as AnyField, key)
    if (field.kind === 'object') eachField(field.fields, visit)
    if (field.kind === 'array') walk(field.element, key)
    if (field.kind === 'conditional') {
      walk(field.discriminant, key)
      for (const [value, schema] of Object.entries(field.values)) walk(schema, value)
    }
  }
  for (const [key, field] of Object.entries(fields)) walk(field, key)
}

export const normalizeDir = (dir: string) => dir.replace(/^\.\//, '').replace(/\/+$/, '')

// Directories asset fields of the given schemas store files in
export const assetDirectories = (schemas: Record<string, ComponentSchema>[]) => {
  const dirs = new Set<string>()
  for (const schema of schemas) {
    eachField(schema, (field) => {
      if (
        field.kind === 'form' &&
        field.formKind === 'asset' &&
        typeof field.directory === 'string'
      )
        dirs.add(normalizeDir(field.directory))
    })
  }
  return [...dirs]
}
