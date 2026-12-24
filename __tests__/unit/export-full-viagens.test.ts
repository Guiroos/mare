import { describe, expect, it } from 'vitest'
import {
  buildViagensRows,
  tripCell,
  tripNamesById,
  VIAGENS_HEADERS,
} from '@/lib/export/full/viagens'

function values(row: unknown[]): unknown[] {
  return row.map((cell) => (cell as { value?: unknown }).value)
}

describe('buildViagensRows', () => {
  it('emite nome, datas e meta; campos ausentes ficam vazios', () => {
    const rows = buildViagensRows([
      {
        id: 't1',
        name: 'Lisboa',
        startDate: '2026-05-01',
        endDate: '2026-05-10',
        goalName: 'Caixinha',
      },
      { id: 't2', name: 'Sem datas', startDate: null, endDate: null, goalName: null },
    ])
    expect(values(rows[0])).toEqual(VIAGENS_HEADERS)
    expect(values(rows[1])[0]).toBe('Lisboa')
    expect(values(rows[1])[1]).toBeInstanceOf(Date)
    expect(values(rows[1])[3]).toBe('Caixinha')
    expect(values(rows[2])).toEqual(['Sem datas', '', '', ''])
  })

  it('lista vazia produz só o cabeçalho', () => {
    expect(buildViagensRows([])).toHaveLength(1)
  })
})

describe('tripCell', () => {
  const names = tripNamesById([{ id: 'u1', name: 'Lisboa' }])
  it('resolve id para nome', () => {
    expect(values([tripCell('u1', names)])[0]).toBe('Lisboa')
  })
  it('sem viagem ou id desconhecido vira vazio, nunca o UUID', () => {
    expect(values([tripCell(null, names)])[0]).toBe('')
    expect(values([tripCell('outro', names)])[0]).toBe('')
  })
})
