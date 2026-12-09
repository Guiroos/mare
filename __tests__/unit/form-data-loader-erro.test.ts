import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, collectFiles } from './helpers/source-files'

// Gate por string (#230). `getRegistrationFormData().then(...)` num efeito de cliente sem
// tratamento de falha deixa o diálogo em "Carregando..." para sempre quando a sessão JWT
// expira (24 h) ou a rede cai. O único carregador permitido é o hook, e o `.catch` dele
// precisa levar o estado a 'error' — um `.catch` que só dá toast deixaria o estado em null.

const HOOK = 'components/forms/useRegistrationFormData.ts'

describe('carregadores de getRegistrationFormData tratam falha (#230)', () => {
  it('nenhum Client Component chama getRegistrationFormData().then fora do hook', () => {
    const files = [
      ...collectFiles(join(ROOT, 'components'), '.tsx'),
      ...collectFiles(join(ROOT, 'app'), '.tsx').filter((f) =>
        readFileSync(f, 'utf-8').trimStart().startsWith("'use client'")
      ),
    ]
    const ofensores = files
      .filter((f) => /getRegistrationFormData\(\)\s*\.then\(/.test(readFileSync(f, 'utf-8')))
      .map((f) => f.replace(ROOT + '/', ''))
    expect(ofensores).toEqual([])
  })

  it("o .catch do hook leva o estado a 'error'", () => {
    const src = readFileSync(join(ROOT, HOOK), 'utf-8')
    const catchBody = src.match(/\.catch\(([\s\S]*?)\n\s*\}\)/)?.[1] ?? ''
    expect(catchBody).toMatch(/setStatus\('error'\)/)
  })
})
