import type { AstroIntegration } from 'astro'

// Adds the /mcp endpoint; use it next to keystatic() in server builds only
export default function onepagerMcp(): AstroIntegration {
  return {
    name: 'rsv-onepager-mcp',
    hooks: {
      'astro:config:setup': ({ injectRoute }) => {
        injectRoute({
          pattern: '/mcp',
          entrypoint: new URL('./route.ts', import.meta.url),
          prerender: false,
        })
      },
    },
  }
}
