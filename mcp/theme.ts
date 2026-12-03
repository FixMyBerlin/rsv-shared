import type { Ctx } from './context'
import { ToolError } from './errors'
import { assertWritable, THEME_PATH } from './storage'

const KEYWORD = /^(#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8}|transparent|white|black)$/i
const FUNCTIONS = ['rgb', 'rgba', 'hsl', 'hsla', 'oklch', 'oklab', 'lab', 'lch', 'color-mix', 'var']

// One colour function with balanced brackets and nothing that could end or escape the CSS value
export const isColor = (value: string) => {
  if (KEYWORD.test(value)) return true
  if (!/^[a-z-]+\([0-9a-z.%#,\s/()+-]*\)$/i.test(value) || value.includes('/*')) return false
  let depth = 0
  for (const [index, char] of [...value].entries()) {
    if (char === '(') depth++
    if (char === ')') depth--
    if (depth < 0 || (depth === 0 && char === ')' && index !== value.length - 1)) return false
  }
  return (
    depth === 0 &&
    [...value.matchAll(/([a-z-]+)\(/gi)].every((match) =>
      FUNCTIONS.includes(match[1]!.toLowerCase()),
    )
  )
}

export const siteColors = (css: string) =>
  Object.fromEntries(
    [...css.matchAll(/(--color-[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]),
  )

const setToken = (css: string, token: string, value: string) => {
  const line = new RegExp(`(${token.replace(/-/g, '\\-')}\\s*:\\s*)[^;]+;`)
  if (line.test(css)) return css.replace(line, (_, prefix: string) => `${prefix}${value};`)
  const start = css.indexOf('@theme')
  const end = start === -1 ? -1 : css.indexOf('\n}', start)
  if (end === -1) throw new ToolError(`${THEME_PATH} has no @theme { … } block`)
  return `${css.slice(0, end)}\n  ${token}: ${value};${css.slice(end)}`
}

// Brand colour tokens in the site's config/theme.css
export const setColors = async (ctx: Ctx, tokens: Record<string, string>) => {
  const known = Object.keys(ctx.site.tokenDefaults)
  const entries = Object.entries(tokens)
  if (!entries.length) throw new ToolError(`Pass tokens, e.g. { "--color-accent": "#e5007d" }`)
  for (const [token, value] of entries) {
    if (!known.includes(token)) {
      throw new ToolError(`Unknown token ${token}. Tokens: ${known.join(', ')}`)
    }
    if (!isColor(value.trim())) {
      throw new ToolError(`${token}: "${value}" is not an allowed colour value`)
    }
  }
  assertWritable(ctx.site, THEME_PATH)
  const snapshot = await ctx.storage.snapshot()
  const css = (await snapshot.readText([THEME_PATH])).get(THEME_PATH)
  if (css === undefined) throw new ToolError(`${THEME_PATH} not found`, 404)
  const next = entries.reduce((text, [token, value]) => setToken(text, token, value.trim()), css)
  if (next !== css) {
    await ctx.storage.commit(
      {
        additions: [{ path: THEME_PATH, contents: new TextEncoder().encode(next) }],
        deletions: [],
      },
      'Theme: colours (MCP)',
      snapshot.head,
    )
  }
  return siteColors(next)
}
