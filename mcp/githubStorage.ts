import { ToolError } from './errors'
import { inSnapshot, type Storage } from './storage'

export type GitHubOptions = {
  owner: string
  repo: string
  branch: string
  token: string
  fetch?: typeof fetch
}

const API = 'https://api.github.com'
const BATCH = 100

const request = async (opts: GitHubOptions, url: string, body?: unknown) => {
  const response = await (opts.fetch ?? fetch)(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${opts.token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'rsv-onepager-mcp',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 401) {
    throw new ToolError('The GitHub token is missing, wrong or expired', 401)
  }
  if (response.status === 403 || response.status === 404) {
    throw new ToolError(`The GitHub token has no access to ${opts.owner}/${opts.repo}`, 403)
  }
  if (!response.ok) throw new ToolError(`GitHub answered ${response.status}`, 502)
  return (await response.json()) as Record<string, any>
}

const graphql = async (opts: GitHubOptions, query: string, variables: Record<string, unknown>) => {
  const json = await request(opts, `${API}/graphql`, { query, variables })
  const errors = json.errors as { message: string; type?: string }[] | undefined
  if (errors?.length) {
    const message = errors.map((error) => error.message).join('; ')
    if (message.includes('Expected branch to point to')) {
      throw new ToolError('The branch changed meanwhile. Read the content again and retry.', 409)
    }
    if (errors.some((error) => error.type === 'NOT_FOUND')) {
      throw new ToolError(
        `The GitHub token can't see ${opts.owner}/${opts.repo}: create it with resource owner ${opts.owner} and access to this repository`,
        403,
      )
    }
    if (message.includes('not accessible by')) {
      throw new ToolError(
        'The GitHub token may read but not write: give it Repository permissions → Contents: Read and write',
        403,
      )
    }
    throw new ToolError(`GitHub: ${message.replaceAll(opts.token, '***')}`, 502)
  }
  return json.data as Record<string, any>
}

const repoVars = (opts: GitHubOptions) => ({ owner: opts.owner, name: opts.repo })

export const checkWriteAccess = async (opts: GitHubOptions) => {
  const data = await graphql(
    opts,
    'query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { viewerPermission } }',
    repoVars(opts),
  )
  const permission = data.repository?.viewerPermission
  if (!['WRITE', 'MAINTAIN', 'ADMIN'].includes(permission)) {
    throw new ToolError(`The GitHub token needs write access to ${opts.owner}/${opts.repo}`, 403)
  }
}

// The site's files on one branch, saved as commits under the token owner's name
export const githubStorage = (opts: GitHubOptions): Storage => ({
  kind: 'github',
  async snapshot() {
    const data = await graphql(
      opts,
      'query($owner: String!, $name: String!, $ref: String!) { repository(owner: $owner, name: $name) { ref(qualifiedName: $ref) { target { oid } } } }',
      { ...repoVars(opts), ref: `refs/heads/${opts.branch}` },
    )
    const head = data.repository?.ref?.target?.oid as string | undefined
    if (!head) throw new ToolError(`Branch "${opts.branch}" not found`, 404)

    const tree = await request(
      opts,
      `${API}/repos/${opts.owner}/${opts.repo}/git/trees/${head}?recursive=1`,
    )
    if (tree.truncated) throw new ToolError('The repository is too large to read', 502)
    const shas = new Map<string, string>()
    for (const item of tree.tree as { path: string; type: string; sha: string }[]) {
      if (item.type === 'blob' && inSnapshot(item.path)) shas.set(item.path, item.sha)
    }

    return {
      head,
      paths: [...shas.keys()],
      async readText(wanted) {
        const texts = new Map<string, string>()
        const existing = wanted.filter((path) => shas.has(path))
        for (let start = 0; start < existing.length; start += BATCH) {
          const batch = existing.slice(start, start + BATCH)
          const fields = batch
            .map(
              (path, i) =>
                `f${i}: object(expression: ${JSON.stringify(`${head}:${path}`)}) { ... on Blob { text isTruncated } }`,
            )
            .join(' ')
          const result = await graphql(
            opts,
            `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ${fields} } }`,
            repoVars(opts),
          )
          batch.forEach((path, i) => {
            const blob = result.repository?.[`f${i}`]
            if (typeof blob?.text !== 'string' || blob.isTruncated) {
              throw new ToolError(
                `GitHub could not return the text of ${path}; change it in Keystatic instead`,
                502,
              )
            }
            texts.set(path, blob.text)
          })
        }
        return texts
      },
      async readBytes(path) {
        const sha = shas.get(path)
        if (!sha) return null
        const blob = await request(opts, `${API}/repos/${opts.owner}/${opts.repo}/git/blobs/${sha}`)
        return new Uint8Array(Buffer.from(blob.content as string, 'base64'))
      },
    }
  },
  async commit(change, message, head) {
    await graphql(
      opts,
      'mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }',
      {
        input: {
          branch: {
            repositoryNameWithOwner: `${opts.owner}/${opts.repo}`,
            branchName: opts.branch,
          },
          expectedHeadOid: head,
          message: { headline: message },
          fileChanges: {
            additions: change.additions.map((file) => ({
              path: file.path,
              contents: Buffer.from(file.contents).toString('base64'),
            })),
            deletions: change.deletions.map((path) => ({ path })),
          },
        },
      },
    )
  },
})
