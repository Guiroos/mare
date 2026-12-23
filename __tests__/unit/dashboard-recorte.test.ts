import { describe, expect, it } from 'vitest'
import {
  CYCLE_TIPOS,
  dashboardExportHref,
  dashboardHistoricoHref,
  dashboardRecorte,
} from '@/lib/utils/dashboard-recorte'
import { parseHistoricoParams } from '@/lib/utils/historico-params'

const CARTAO = '11111111-1111-4111-8111-111111111111'
const cycle = { start: '2026-10-08', end: '2026-11-07' }

describe('dashboardRecorte', () => {
  it('visão de mês: mês de calendário, todos os tipos, sem conta', () => {
    const r = dashboardRecorte({
      month: '2026-10',
      lastDay: '2026-10-31',
      cycle: null,
      accountId: null,
    })
    expect(r).toMatchObject({ de: '2026-10-01', ate: '2026-10-31', contas: [] })
    expect(dashboardExportHref(r)).toBe('/api/export/extrato?de=2026-10-01&ate=2026-10-31')
    expect(dashboardExportHref(r, 'csv')).toBe(
      '/api/export/extrato?de=2026-10-01&ate=2026-10-31&format=csv'
    )
  })

  it('visão de ciclo: o link do export leva a conta e só as 3 saídas', () => {
    const r = dashboardRecorte({
      month: '2026-11',
      lastDay: '2026-11-30',
      cycle,
      accountId: CARTAO,
    })
    const href = dashboardExportHref(r, 'csv')
    const parsed = parseHistoricoParams(Object.fromEntries(new URL(href, 'http://x').searchParams))
    expect(parsed.contas).toEqual([CARTAO])
    expect(parsed.tipos).toEqual(CYCLE_TIPOS)
    expect(parsed.de).toBe('2026-10-08')
    expect(parsed.ate).toBe('2026-11-07')
    expect(href).toContain('format=csv')
  })

  it('visão de ciclo: o link do Histórico leva conta e tipos; o de Entradas fica do mês, sem conta', () => {
    const r = dashboardRecorte({
      month: '2026-11',
      lastDay: '2026-11-30',
      cycle,
      accountId: CARTAO,
    })
    expect(dashboardHistoricoHref(r)).toContain(`contas=${CARTAO}`)
    expect(dashboardHistoricoHref(r)).toContain('tipos=saida_avulsa%2Csaida_fixa%2Csaida_parcelada')
    const entradas = dashboardHistoricoHref(r, ['entrada'])
    expect(entradas).toContain('tipos=entrada')
    expect(entradas).not.toContain('contas=')
  })

  it('visão de mês: o link do Histórico não leva conta nem tipos', () => {
    const r = dashboardRecorte({
      month: '2026-10',
      lastDay: '2026-10-31',
      cycle: null,
      accountId: null,
    })
    expect(dashboardHistoricoHref(r)).toBe('/historico?de=2026-10-01&ate=2026-10-31')
  })
})
