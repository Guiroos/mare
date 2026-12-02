import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, collectFiles } from './helpers/source-files'

// Gate (#177): `<a download>` descarta o corpo de todo não-2xx, então a falha
// de uma rota de exportação não chega ao usuário. Exportar passa por
// `downloadExport` (fetch + toast).
describe('nenhum <a download> aponta para /api/export (#177)', () => {
  it('varre app/ e components/', () => {
    const files = ['app', 'components'].flatMap((d) => collectFiles(join(ROOT, d), '.tsx'))
    const ofensores = files
      .filter((f) => {
        const src = readFileSync(f, 'utf-8')
        return /<a\b[^<]*\bdownload\b/.test(src) && src.includes('/api/export')
      })
      .map((f) => f.replace(ROOT + '/', ''))
    expect(ofensores).toEqual([])
  })
})
