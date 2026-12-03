import { describe, expect, it } from 'vitest'
import { splitIntoInstallmentCents } from '@/lib/utils/installments'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe('splitIntoInstallmentCents', () => {
  it('R$ 100,00 em 3x: soma exatamente 10000 e a última absorve o resto', () => {
    const parts = splitIntoInstallmentCents(10000, 3)
    expect(parts).toEqual([3333, 3333, 3334])
    expect(sum(parts)).toBe(10000)
  })

  it('divisão exata não gera resto', () => {
    expect(splitIntoInstallmentCents(9000, 3)).toEqual([3000, 3000, 3000])
  })

  it('1 parcela devolve o total', () => {
    expect(splitIntoInstallmentCents(1234, 1)).toEqual([1234])
  })

  it('soma fecha o total para qualquer n (sem drift de float)', () => {
    for (let total = 1; total <= 2000; total += 7) {
      for (let n = 1; n <= 24; n++) {
        expect(sum(splitIntoInstallmentCents(total, n))).toBe(total)
      }
    }
  })

  it('n <= 0 devolve lista vazia', () => {
    expect(splitIntoInstallmentCents(100, 0)).toEqual([])
  })
})
