// js-yaml ships without types; Keystatic and Astro both depend on it
declare module 'js-yaml' {
  export function load(text: string): unknown
  export function dump(value: unknown, options?: Record<string, unknown>): string
}
