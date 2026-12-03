import { compile, createProcessor } from '@mdx-js/mdx'

type Node = {
  type: string
  name?: string | null
  children?: Node[]
  position?: { start: { line: number } }
}

const NOT_ALLOWED: Record<string, (node: Node) => string> = {
  mdxjsEsm: () => 'imports and exports are not allowed',
  mdxFlowExpression: () => '{…} expressions are not allowed (write \\{ for a literal brace)',
  mdxTextExpression: () => '{…} expressions are not allowed (write \\{ for a literal brace)',
  mdxJsxFlowElement: (node) => `the component <${node.name ?? ''}> is not allowed`,
  mdxJsxTextElement: (node) => `the component <${node.name ?? ''}> is not allowed`,
  image: () => 'images in texts are not allowed; use the image fields',
  imageReference: () => 'images in texts are not allowed; use the image fields',
  html: () => 'HTML is not allowed',
}

const processor = createProcessor({ format: 'mdx' })

const parse = (text: string) => processor.parse(text) as unknown as Node

const walk = (node: Node, visit: (node: Node) => void) => {
  visit(node)
  for (const child of node.children ?? []) walk(child, visit)
}

const lineOf = (error: unknown) => {
  const message = error as { line?: number; place?: { line?: number } }
  return message.line ?? message.place?.line
}

// MCP texts are plain Markdown; anything that needs the CMS editor is reported with its line
export const plainMarkdownErrors = (text: string) => {
  let tree: Node
  try {
    tree = parse(text)
  } catch (error) {
    const line = lineOf(error)
    return [`${line ? `line ${line}: ` : ''}${(error as Error).message}`]
  }
  const errors: string[] = []
  walk(tree, (node) => {
    const describe = NOT_ALLOWED[node.type]
    if (describe) errors.push(`line ${node.position?.start.line ?? '?'}: ${describe(node)}`)
  })
  return errors
}

export const hasComponents = (text: string) => {
  try {
    let found = false
    walk(parse(text), (node) => {
      if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') found = true
    })
    return found
  } catch {
    return /<[A-Z]/.test(text)
  }
}

export const compileErrors = async (text: string) => {
  try {
    await compile(text)
    return []
  } catch (error) {
    const line = lineOf(error)
    return [`${line ? `line ${line}: ` : ''}${(error as Error).message}`]
  }
}
