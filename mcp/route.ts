import { onepagerContentCollections } from '@shared/onepager/cms/contentCollections'
import sharedTheme from '@shared/onepager/theme.css?raw'
import type { APIRoute } from 'astro'
import config from 'virtual:keystatic-config'
import { createSite } from './context'
import { ToolError } from './errors'
import { checkWriteAccess, githubStorage } from './githubStorage'
import { localStorage } from './localStorage'
import { handleMcp } from './rpc'

export const prerender = false

const site = createSite(config, onepagerContentCollections, sharedTheme)
const serverName = `rsv-onepager-${(config.ui?.brand?.name ?? 'site').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

// astro dev edits the working tree; deployed sites commit to MCP_BRANCH with the caller's token
const storageFor = async (request: Request) => {
  if (import.meta.env.DEV) return localStorage(process.cwd())
  const branch = process.env.MCP_BRANCH
  if (!branch)
    throw new ToolError('The MCP is not enabled on this site (MCP_BRANCH is not set)', 503)
  if (config.storage.kind !== 'github') throw new ToolError('Keystatic is not in GitHub mode', 503)
  const repo = config.storage.repo
  const [owner, name] = typeof repo === 'string' ? repo.split('/') : [repo.owner, repo.name]
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]
  if (!token) {
    throw new ToolError('Send your GitHub token as the header "Authorization: Bearer <token>"', 401)
  }
  const options = { owner: owner!, repo: name!, branch, token }
  await checkWriteAccess(options)
  return githubStorage(options)
}

export const ALL: APIRoute = ({ request }) =>
  handleMcp(request, { site, storage: storageFor, serverName, allowFile: import.meta.env.DEV })
