import { describe, expect, test } from 'bun:test'
import { checkWriteAccess, githubStorage } from './githubStorage'

type Call = { url: string; headers: Record<string, string>; body?: any }

const fakeGitHub = (handle: (call: Call) => { status?: number; json: unknown }) => {
  const calls: Call[] = []
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    }
    calls.push(call)
    const { status = 200, json } = handle(call)
    return new Response(JSON.stringify(json), { status })
  }) as typeof globalThis.fetch
  return { calls, fetch }
}

const HEAD = 'a'.repeat(40)

const caught = async (promise: Promise<unknown>) => {
  try {
    await promise
  } catch (error) {
    return error as { status?: number; message: string }
  }
  throw new Error('expected a failure')
}
const paths = Array.from({ length: 150 }, (_, i) => `src/content/faqs/f${i}.mdx`)

const standard = (call: Call) => {
  if (call.url.includes('/git/trees/'))
    return {
      json: {
        truncated: false,
        tree: [
          ...paths.map((path) => ({ path, type: 'blob', sha: `s-${path}` })),
          { path: 'src/content/faqs', type: 'tree', sha: 't' },
          { path: 'README.md', type: 'blob', sha: 'r' },
        ],
      },
    }
  if (call.url.includes('/git/blobs/'))
    return { json: { content: Buffer.from('bytes').toString('base64'), encoding: 'base64' } }
  const query: string = call.body?.query ?? ''
  if (query.includes('createCommitOnBranch'))
    return { json: { data: { createCommitOnBranch: { commit: { oid: 'b'.repeat(40) } } } } }
  if (query.includes('viewerPermission'))
    return { json: { data: { repository: { viewerPermission: 'WRITE' } } } }
  if (query.includes('ref('))
    return { json: { data: { repository: { ref: { target: { oid: HEAD } } } } } }
  const aliases = [...query.matchAll(/(f\d+): object/g)].map((m) => m[1]!)
  return {
    json: {
      data: {
        repository: Object.fromEntries(aliases.map((alias) => [alias, { text: `text ${alias}` }])),
      },
    },
  }
}

const options = (fetch: typeof globalThis.fetch) => ({
  owner: 'FixMyBerlin',
  repo: 'site',
  branch: 'onepager',
  token: 'secret-token',
  fetch,
})

describe('githubStorage', () => {
  test('sends the bearer token and reads the tree at the head commit', async () => {
    const github = fakeGitHub(standard)
    const snapshot = await githubStorage(options(github.fetch)).snapshot()
    expect(snapshot.head).toBe(HEAD)
    expect(snapshot.paths).toHaveLength(150)
    expect(github.calls.some((call) => call.url.includes(`/git/trees/${HEAD}?recursive=1`))).toBe(
      true,
    )
    for (const call of github.calls) expect(call.headers.authorization).toBe('Bearer secret-token')
  })

  test('batches text reads', async () => {
    const github = fakeGitHub(standard)
    const snapshot = await githubStorage(options(github.fetch)).snapshot()
    const before = github.calls.length
    const texts = await snapshot.readText(paths)
    expect(github.calls.length - before).toBe(2)
    expect(texts.size).toBe(150)
    expect(texts.get(paths[0]!)).toStartWith('text ')
    expect(await snapshot.readBytes(paths[0]!)).toEqual(new TextEncoder().encode('bytes'))
  })

  test('fails when GitHub returns no text for a file', async () => {
    for (const blob of [{ text: null }, { text: 'cut', isTruncated: true }]) {
      const github = fakeGitHub((call) => {
        const query: string = call.body?.query ?? ''
        if (query.includes('f0: object')) return { json: { data: { repository: { f0: blob } } } }
        return standard(call)
      })
      const snapshot = await githubStorage(options(github.fetch)).snapshot()
      const error = await caught(snapshot.readText([paths[0]!]))
      expect(error.message).toContain(paths[0]!)
    }
  })

  test('commits with expectedHeadOid and base64', async () => {
    const github = fakeGitHub(standard)
    await githubStorage(options(github.fetch)).commit(
      {
        additions: [{ path: 'src/content/a.yaml', contents: new TextEncoder().encode('a: 1') }],
        deletions: ['src/content/b.yaml'],
      },
      'Content: a (MCP)',
      HEAD,
    )
    const input = github.calls.at(-1)!.body.variables.input
    expect(input.expectedHeadOid).toBe(HEAD)
    expect(input.branch).toEqual({
      repositoryNameWithOwner: 'FixMyBerlin/site',
      branchName: 'onepager',
    })
    expect(input.message.headline).toBe('Content: a (MCP)')
    expect(input.fileChanges.additions[0]).toEqual({
      path: 'src/content/a.yaml',
      contents: Buffer.from('a: 1').toString('base64'),
    })
    expect(input.fileChanges.deletions).toEqual([{ path: 'src/content/b.yaml' }])
  })

  test('maps a stale head to 409', async () => {
    const github = fakeGitHub(() => ({
      json: {
        errors: [
          { message: `Expected branch to point to "${HEAD}" but it did not. Pull and try again.` },
        ],
      },
    }))
    const error = await caught(
      githubStorage(options(github.fetch)).commit(
        { additions: [], deletions: ['src/content/b.yaml'] },
        'x',
        HEAD,
      ),
    )
    expect(error.status).toBe(409)
    expect(error.message).toContain('changed meanwhile')
  })

  test('rejects read-only tokens', async () => {
    const github = fakeGitHub(() => ({
      json: { data: { repository: { viewerPermission: 'READ' } } },
    }))
    const error = await caught(checkWriteAccess(options(github.fetch)))
    expect(error.status).toBe(403)
  })

  test('explains tokens that cannot see or write the repository', async () => {
    const hidden = fakeGitHub(() => ({
      json: { errors: [{ type: 'NOT_FOUND', message: 'Could not resolve to a Repository' }] },
    }))
    const notFound = await caught(checkWriteAccess(options(hidden.fetch)))
    expect(notFound.status).toBe(403)
    expect(notFound.message).toContain('FixMyBerlin/site')
    const readOnly = fakeGitHub(() => ({
      json: { errors: [{ message: 'Resource not accessible by personal access token' }] },
    }))
    const denied = await caught(
      githubStorage(options(readOnly.fetch)).commit({ additions: [], deletions: [] }, 'x', HEAD),
    )
    expect(denied.status).toBe(403)
    expect(denied.message).toContain('Contents')
  })

  test('never puts the token in error messages', async () => {
    const github = fakeGitHub(() => ({
      status: 401,
      json: { message: 'Bad credentials secret-token' },
    }))
    const error = await caught(checkWriteAccess(options(github.fetch)))
    expect(error.status).toBe(401)
    expect(error.message).not.toContain('secret-token')
  })
})
