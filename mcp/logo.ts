import type { AssetInput } from './assets'
import type { Ctx } from './context'
import { ToolError } from './errors'
import { writeEntries, type WriteItem } from './write'

// Logo image and alt text, and whether the hero shows the logo instead of the site name
export const setLogo = async (
  ctx: Ctx,
  input: { image?: AssetInput; alt?: string; showLogo?: boolean },
) => {
  const items: WriteItem[] = []
  const logo: Record<string, unknown> = {}
  if (input.image !== undefined) logo.image = input.image
  if (input.alt !== undefined) logo.imageAlt = input.alt
  if (Object.keys(logo).length) items.push({ key: 'logoWebsite', patch: logo })
  if (input.showLogo !== undefined) {
    items.push({ key: 'homepageHero', patch: { showLogo: input.showLogo } })
  }
  if (!items.length) throw new ToolError('Pass image, alt or showLogo')
  return writeEntries(ctx, items, 'Logo (MCP)')
}
