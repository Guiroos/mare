// lib/export/full/viagens.ts
import type { Cell, Row, SheetData } from 'write-excel-file/node'
import type { TripExportRow } from '@/lib/queries/trips'
import { dateCell, headerRow, textCell } from '../xlsx'

export const VIAGENS_HEADERS = ['Nome', 'Início', 'Fim', 'Meta vinculada']
export const VIAGENS_WIDTHS = [28, 14, 14, 28]

/**
 * O vínculo `tripId` é um UUID que não diz nada fora do banco: as planilhas
 * exportam o NOME da viagem, resolvido por este mapa id → nome.
 */
export function tripNamesById(trips: { id: string; name: string }[]): Map<string, string> {
  return new Map(trips.map((t) => [t.id, t.name]))
}

export function tripCell(tripId: string | null, names: Map<string, string>): Cell {
  return textCell(tripId ? (names.get(tripId) ?? null) : null)
}

function viagemRow(trip: TripExportRow): Row {
  return [
    textCell(trip.name),
    trip.startDate ? dateCell(trip.startDate) : textCell(null),
    trip.endDate ? dateCell(trip.endDate) : textCell(null),
    textCell(trip.goalName),
  ]
}

export function buildViagensRows(trips: TripExportRow[]): SheetData {
  return [headerRow(VIAGENS_HEADERS), ...trips.map(viagemRow)]
}
