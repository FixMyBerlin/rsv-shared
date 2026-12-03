import { describe, expect, test } from 'bun:test'
import { compileErrors, hasComponents, plainMarkdownErrors } from './markdown'

describe('plainMarkdownErrors', () => {
  test('allows plain markdown', () => {
    const text = [
      '## Titel',
      '',
      'Ein **fetter** und _kursiver_ Text mit [Link](https://example.org).',
      '',
      '- eins',
      '- zwei',
      '',
      '> Zitat',
    ].join('\n')
    expect(plainMarkdownErrors(text)).toEqual([])
  })

  test('rejects components with their line', () => {
    const errors = plainMarkdownErrors('Text\n\n<Button href="/" />')
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('line 3')
    expect(errors[0]).toContain('Button')
  })

  test('rejects expressions, imports and images', () => {
    expect(plainMarkdownErrors('Kosten {x}')).toHaveLength(1)
    expect(plainMarkdownErrors("import X from 'y'\n\nText")).toHaveLength(1)
    expect(plainMarkdownErrors('![Alt](a.png)')).toHaveLength(1)
  })

  test('reports text that is not valid MDX', () => {
    expect(plainMarkdownErrors('a < b {')).not.toEqual([])
  })
})

describe('hasComponents', () => {
  test('finds components', () => {
    expect(hasComponents('Text\n\n<YouTubePreview />')).toBe(true)
    expect(hasComponents('Nur Text')).toBe(false)
  })
})

describe('compileErrors', () => {
  test('reports MDX that does not compile', async () => {
    expect(await compileErrors('<div')).not.toEqual([])
    expect(await compileErrors('## Gut')).toEqual([])
  })
})
