import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, collectFiles } from './helpers/source-files'

// Gate por string sobre o código-fonte: o app só usa os tokens do DS Maré
// (.claude/ds-components.md). Tipografia, `rounded` e paleta nativos do Tailwind
// compilam sem erro e fogem da escala e do tema escuro em silêncio.
// Marketing tem escala própria (`mkt-*`) e fica fora.

const SCAN_DIRS = ['app', 'components']
const MARKETING = /^(?:app\/\(marketing\)|components\/marketing)\//

const PALETA =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'

const PROIBIDAS = new RegExp(
  '(?<![\\w-])(?:' +
    [
      'text-(?:xs|sm|base|lg|xl|\\dxl)',
      // O lookahead descarta `rounded` como identificador JS (`rounded * 2`)
      'rounded(?!\\s*[=;,.()+*/\\-{}\\]?:<>&|])',
      `(?:[a-z]+-)+(?:${PALETA})-\\d{2,3}`,
    ].join('|') +
    ')(?![\\w-])',
  'g'
)

// TEMPORÁRIO: corrigidas em outra branch. Remover na integração.
const EXCECOES = [
  'components/charts/AnnualStackedChart.tsx text-sm',
  'components/investimentos/PatrimonyHero.tsx rounded',
]

function violacoes(source: string): { line: number; classe: string }[] {
  return [...source.matchAll(PROIBIDAS)].map((m) => ({
    line: source.slice(0, m.index).split('\n').length,
    classe: m[0],
  }))
}

describe('classes seguem os tokens do DS Maré', () => {
  it('sem tipografia nativa, `rounded` sem sufixo ou paleta nativa', () => {
    const ofensores = SCAN_DIRS.flatMap((dir) => collectFiles(join(ROOT, dir)))
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => ({ file, path: file.replace(ROOT + '/', '') }))
      .filter(({ path }) => !MARKETING.test(path))
      .flatMap(({ file, path }) =>
        violacoes(readFileSync(file, 'utf-8'))
          .filter((v) => !EXCECOES.includes(`${path} ${v.classe}`))
          .map((v) => `${path}:${v.line} ${v.classe}`)
      )

    expect(ofensores).toEqual([])
  })

  it.each([
    'text-sm',
    'lg:text-2xl',
    'rounded',
    'hover:!rounded',
    'text-red-500',
    'dark:bg-gray-100/50',
    'border-t-slate-50',
  ])('o detector reprova %s', (classe) => {
    expect(violacoes(`<p className="flex ${classe} p-2">`)).toHaveLength(1)
    expect(violacoes(`<p className="${classe}">`)).toHaveLength(1)
  })

  it.each(['text-small', 'text-body-lg', 'rounded-sm', 'bg-white', 'text-black', 'text-negative'])(
    'o detector aceita %s',
    (classe) => {
      expect(violacoes(`<p className="${classe}">`)).toEqual([])
    }
  )

  it('o detector ignora `rounded` como variável', () => {
    expect(violacoes('const rounded = Math.round(x)\nreturn rounded * 2')).toEqual([])
  })
})
