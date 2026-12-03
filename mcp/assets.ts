import { readFile, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { ToolError } from './errors'

export type AssetInput = string | null | { url: string } | { file: string }
export type LoadedAsset = { data: Uint8Array; extension: string; filename: string }

export const MAX_ASSET_BYTES = 5 * 1024 * 1024
const EXTENSIONS = [
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'svg',
  'pdf',
  'xlsx',
  'xls',
  'docx',
  'doc',
  'pptx',
  'csv',
]
const BY_TYPE: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
}

export const isNewAsset = (value: unknown): value is { url: string } | { file: string } =>
  typeof value === 'object' &&
  value !== null &&
  (typeof (value as { url?: unknown }).url === 'string' ||
    typeof (value as { file?: unknown }).file === 'string')

const extensionOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase()

const head = (data: Uint8Array, length: number) =>
  new TextDecoder().decode(data.slice(0, length)).trimStart().toLowerCase()

const bytes = (data: Uint8Array, ...expected: number[]) =>
  expected.every((byte, index) => data[index] === byte)

const zip = (data: Uint8Array) => bytes(data, 0x50, 0x4b, 0x03, 0x04)
const ole = (data: Uint8Array) => bytes(data, 0xd0, 0xcf, 0x11, 0xe0)

// File signatures, so a renamed or broken download is caught before it is saved
const SIGNATURES: Record<string, (data: Uint8Array) => boolean> = {
  png: (data) => bytes(data, 0x89, 0x50, 0x4e, 0x47),
  jpg: (data) => bytes(data, 0xff, 0xd8, 0xff),
  jpeg: (data) => bytes(data, 0xff, 0xd8, 0xff),
  gif: (data) => head(data, 4) === 'gif8',
  webp: (data) => head(data, 4) === 'riff' && head(data.slice(8), 4) === 'webp',
  svg: (data) => /<svg[\s>]/.test(head(data, 4096)),
  pdf: (data) => head(data, 5) === '%pdf-',
  xlsx: zip,
  docx: zip,
  pptx: zip,
  xls: ole,
  doc: ole,
  csv: () => true,
}

const looksLikeHtml = (data: Uint8Array) => /^<(!doctype html|html)/.test(head(data, 64))

const checked = (data: Uint8Array, name: string, type?: string): LoadedAsset => {
  if (data.byteLength > MAX_ASSET_BYTES) throw new ToolError(`"${name}" is larger than 5 MB`)
  const extension = extensionOf(name) ?? (type ? BY_TYPE[type] : undefined)
  if (!extension || !EXTENSIONS.includes(extension)) {
    throw new ToolError(`"${name}" is not an allowed file type (${EXTENSIONS.join(', ')})`)
  }
  if (looksLikeHtml(data)) {
    throw new ToolError(`"${name}" is a web page, not an image or file; use a direct link`)
  }
  if (!SIGNATURES[extension]?.(data)) {
    throw new ToolError(`"${name}" is not a valid .${extension} file`)
  }
  return { data, extension: extension === 'jpeg' ? 'jpg' : extension, filename: name }
}

const readCapped = async (response: Response, name: string) => {
  const length = Number(response.headers.get('content-length') ?? 0)
  if (length > MAX_ASSET_BYTES) throw new ToolError(`"${name}" is larger than 5 MB`)
  const data = new Uint8Array(await response.arrayBuffer())
  if (data.byteLength > MAX_ASSET_BYTES) throw new ToolError(`"${name}" is larger than 5 MB`)
  return data
}

// Bytes for a new image or file, from an https URL or (in astro dev) a local path
export const loadAsset = async (
  input: { url: string } | { file: string },
  opts: { allowFile?: boolean; fetch?: typeof fetch },
): Promise<LoadedAsset> => {
  if ('file' in input) {
    if (!opts.allowFile) {
      throw new ToolError('Local files only work in astro dev; pass { "url": "https://…" }')
    }
    if ((await stat(input.file)).size > MAX_ASSET_BYTES) {
      throw new ToolError(`"${basename(input.file)}" is larger than 5 MB`)
    }
    return checked(new Uint8Array(await readFile(input.file)), basename(input.file))
  }
  let url: URL
  try {
    url = new URL(input.url)
  } catch {
    throw new ToolError(`"${input.url}" is not a URL`)
  }
  if (url.protocol !== 'https:') throw new ToolError('Images and files need an https:// URL')
  const response = await (opts.fetch ?? fetch)(url, { redirect: 'follow' })
  if (!response.ok) throw new ToolError(`${url.href} answered ${response.status}`)
  const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()
  if (type === 'text/html') {
    throw new ToolError(`${url.href} is a web page, not an image or file; use a direct link`)
  }
  const name = decodeURIComponent(basename(url.pathname)) || 'download'
  return checked(await readCapped(response, name), name, type)
}
