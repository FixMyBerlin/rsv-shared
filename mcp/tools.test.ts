import { describe, expect, test } from 'bun:test'
import { loadTestSite } from './test/site'
import { buildTools } from './tools'

// Keywords several model providers reject in function schemas
const UNPORTABLE = [
  'anyOf',
  'oneOf',
  'allOf',
  'not',
  'propertyNames',
  'additionalProperties',
  '$ref',
]

const problems = (schema: unknown, path: string): string[] => {
  if (typeof schema !== 'object' || schema === null) return []
  const node = schema as Record<string, unknown>
  const found = Object.keys(node)
    .filter((key) => UNPORTABLE.includes(key))
    .map((key) => `${path}: ${key}`)
  if (!('type' in node)) found.push(`${path}: no type`)
  for (const [key, child] of Object.entries((node.properties ?? {}) as Record<string, unknown>)) {
    found.push(...problems(child, `${path}.${key}`))
  }
  if (node.items) found.push(...problems(node.items, `${path}[]`))
  return found
}

describe('tool schemas', () => {
  test('use only keywords every model provider accepts', async () => {
    const tools = buildTools(await loadTestSite())
    expect(tools.flatMap((tool) => problems(tool.inputSchema, tool.name))).toEqual([])
  })
})
