import type { Ctx, Site } from './context'
import { ToolError } from './errors'
import type { Storage } from './storage'
import { buildTools, type Tool } from './tools'

type Message = {
  jsonrpc?: unknown
  id?: string | number | null
  method?: unknown
  params?: unknown
}

export type McpOptions = {
  site: Site
  storage: (request: Request) => Promise<Storage>
  serverName: string
  allowFile?: boolean
}

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']

const INSTRUCTIONS =
  'Edits one RSV one-pager website. Call list_blocks first, describe_entry before writing, read_content to see current content. Texts are plain Markdown. Every save is checked before it is stored.'

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })

const failure = (id: Message['id'], code: number, message: string) => ({
  jsonrpc: '2.0',
  id: id ?? null,
  error: { code, message },
})

const callTool = async (tools: Tool[], ctx: Ctx, params: Record<string, unknown>) => {
  const tool = tools.find((candidate) => candidate.name === params.name)
  if (!tool) return undefined
  const args = params.arguments
  try {
    const result = await tool.run(
      ctx,
      typeof args === 'object' && args !== null ? (args as Record<string, unknown>) : {},
    )
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] }
  } catch (error) {
    if (!(error instanceof ToolError)) console.error('rsv-onepager-mcp', error)
    const text =
      error instanceof ToolError ? error.message : 'Internal error; nothing was saved by this call.'
    return { content: [{ type: 'text', text }], isError: true }
  }
}

const answer = async (message: Message, tools: Tool[], ctx: Ctx, serverName: string) => {
  const params = (
    typeof message.params === 'object' && message.params !== null ? message.params : {}
  ) as Record<string, unknown>
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id: message.id, result })
  switch (message.method) {
    case 'initialize': {
      const requested = String(params.protocolVersion ?? '')
      return reply({
        protocolVersion: VERSIONS.includes(requested) ? requested : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: serverName, version: '1.0.0' },
        instructions: INSTRUCTIONS,
      })
    }
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply({
        tools: tools.map(({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
        })),
      })
    case 'tools/call': {
      const result = await callTool(tools, ctx, params)
      return result
        ? reply(result)
        : failure(message.id, -32602, `Unknown tool "${String(params.name)}"`)
    }
    default:
      return failure(message.id, -32601, `Method not found: ${String(message.method)}`)
  }
}

// MCP over HTTP in stateless JSON mode: one POST, one JSON answer
export const handleMcp = async (request: Request, opts: McpOptions) => {
  if (request.method !== 'POST') {
    return json(405, failure(null, -32000, 'Method not allowed.'), { Allow: 'POST' })
  }
  if (!request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return json(415, failure(null, -32000, 'Content-Type must be application/json'))
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json(400, failure(null, -32700, 'Parse error'))
  }

  let storage: Storage
  try {
    storage = await opts.storage(request)
  } catch (error) {
    if (!(error instanceof ToolError)) throw error
    const status = error.status ?? 500
    const headers: Record<string, string> =
      status === 401 ? { 'WWW-Authenticate': 'Bearer realm="rsv-onepager-mcp"' } : {}
    return json(status, failure(null, -32001, error.message), headers)
  }

  const ctx: Ctx = { site: opts.site, storage, allowFile: opts.allowFile }
  const tools = buildTools(opts.site)
  const messages = (Array.isArray(body) ? body : [body]) as Message[]
  const responses = []
  for (const message of messages) {
    if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string') {
      responses.push(failure(message?.id, -32600, 'Invalid request'))
      continue
    }
    if (message.id === undefined) continue
    responses.push(await answer(message, tools, ctx, opts.serverName))
  }
  if (!responses.length) return new Response(null, { status: 202 })
  return json(200, Array.isArray(body) ? responses : responses[0])
}
