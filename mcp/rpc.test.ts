import { describe, expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ToolError } from './errors'
import { localStorage } from './localStorage'
import { handleMcp } from './rpc'
import { tempContent } from './test/fixtures'
import { loadTestSite } from './test/site'

const setup = async () => {
  const root = await tempContent()
  const site = await loadTestSite()
  const call = (body: unknown, init: RequestInit = {}) =>
    handleMcp(
      new Request('https://cms.example.org/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        ...init,
      }),
      { site, storage: async () => localStorage(root), serverName: 'rsv-test' },
    )
  return { root, site, call }
}

const rpc = (id: number, method: string, params?: unknown) => ({
  jsonrpc: '2.0',
  id,
  method,
  params,
})

const toolResult = async (response: Response) => {
  const json = (await response.json()) as {
    result: { content: { text: string }[]; isError?: boolean }
  }
  return { isError: Boolean(json.result.isError), text: json.result.content[0]!.text }
}

describe('handleMcp', () => {
  test('initializes with the client protocol version', async () => {
    const { call } = await setup()
    const response = await call(rpc(1, 'initialize', { protocolVersion: '2025-03-26' }))
    const json = (await response.json()) as { result: Record<string, any> }
    expect(json.result.protocolVersion).toBe('2025-03-26')
    expect(json.result.capabilities.tools).toBeDefined()
    expect(json.result.serverInfo.name).toBe('rsv-test')
    const unknownVersion = await call(rpc(2, 'initialize', { protocolVersion: '1999-01-01' }))
    expect(((await unknownVersion.json()) as any).result.protocolVersion).toBe('2025-06-18')
  })

  test('lists the tools', async () => {
    const { call } = await setup()
    const json = (await (await call(rpc(1, 'tools/list'))).json()) as any
    expect(json.result.tools.map((tool: { name: string }) => tool.name).sort()).toEqual(
      [
        'check_site',
        'delete_content',
        'describe_entry',
        'list_blocks',
        'read_content',
        'set_colors',
        'set_logo',
        'set_section',
        'write_content',
      ].sort(),
    )
    for (const tool of json.result.tools) expect(tool.inputSchema.type).toBe('object')
  })

  test('calls tools', async () => {
    const { root, call } = await setup()
    const blocks = await toolResult(
      await call(rpc(1, 'tools/call', { name: 'list_blocks', arguments: {} })),
    )
    expect((JSON.parse(blocks.text) as any).sections[0].id).toBe('overview')

    const written = await toolResult(
      await call(
        rpc(2, 'tools/call', {
          name: 'write_content',
          arguments: { items: [{ entry: 'homepage', patch: { faq: { title: 'Fragen' } } }] },
        }),
      ),
    )
    expect(written.isError).toBe(false)
    expect(await readFile(join(root, 'src/content/homepage/index.mdx'), 'utf8')).toContain(
      'title: Fragen',
    )

    const faqs = await toolResult(
      await call(rpc(3, 'tools/call', { name: 'read_content', arguments: { entry: 'faqs' } })),
    )
    expect((JSON.parse(faqs.text) as any).items.length).toBeGreaterThan(0)
  })

  test('reports tool errors as results', async () => {
    const { call } = await setup()
    const result = await toolResult(
      await call(
        rpc(1, 'tools/call', { name: 'describe_entry', arguments: { entry: 'routegeometries' } }),
      ),
    )
    expect(result.isError).toBe(true)
    expect(result.text).toContain('not editable')
  })

  test('answers protocol errors', async () => {
    const { call } = await setup()
    expect(((await (await call(rpc(1, 'nope'))).json()) as any).error.code).toBe(-32601)
    const unknownTool = await call(rpc(2, 'tools/call', { name: 'nope', arguments: {} }))
    expect(((await unknownTool.json()) as any).error.code).toBe(-32602)
    const notification = await call({ jsonrpc: '2.0', method: 'notifications/initialized' })
    expect(notification.status).toBe(202)
    const get = await handleMcp(new Request('https://cms.example.org/mcp'), {
      site: await loadTestSite(),
      storage: async () => localStorage('.'),
      serverName: 'rsv-test',
    })
    expect(get.status).toBe(405)
    const broken = await call(undefined, { body: '{' })
    expect(((await broken.json()) as any).error.code).toBe(-32700)
  })

  test('accepts only JSON requests', async () => {
    const { call } = await setup()
    const plain = await call(rpc(1, 'tools/list'), { headers: { 'content-type': 'text/plain' } })
    expect(plain.status).toBe(415)
    const none = await call(rpc(1, 'tools/list'), { headers: {} })
    expect(none.status).toBe(415)
  })

  test('turns auth failures into HTTP errors', async () => {
    const response = await handleMcp(
      new Request('https://cms.example.org/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(rpc(1, 'tools/list')),
      }),
      {
        site: await loadTestSite(),
        storage: async () => {
          throw new ToolError('Send your GitHub token', 401)
        },
        serverName: 'rsv-test',
      },
    )
    expect(response.status).toBe(401)
    expect(response.headers.get('www-authenticate')).toStartWith('Bearer')
    expect(((await response.json()) as any).error.message).toContain('GitHub token')
  })
})
