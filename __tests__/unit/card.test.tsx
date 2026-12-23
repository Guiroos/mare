import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Card } from '@/components/ui/card'

describe('Card', () => {
  it('className do chamador vence as classes do casco', () => {
    const html = renderToStaticMarkup(
      <Card
        padding="md"
        bar="warning"
        className="border-warning bg-warning-subtle p-3 shadow-none"
      />
    )
    expect(html).toContain('before:bg-warning')
    for (const vencida of ['border-border', 'bg-bg-surface', 'p-5', 'shadow-sm']) {
      expect(html).not.toMatch(new RegExp(`[" ]${vencida}[" ]`))
    }
  })

  it('preserva a semântica pedida em `as` e só desenha a barra com `bar`', () => {
    const html = renderToStaticMarkup(<Card as="section" id="x" />)
    expect(html).toMatch(/^<section [^>]*id="x"/)
    expect(html).not.toContain('before:')
  })
})
