/* O Recharts traz cores próprias (tooltip branco, eixo #666, cursor #ccc) que ignoram o tema.
   Toda cor aqui é var() para acompanhar o claro/escuro. Classe `stroke-*` em <Line> não serve:
   cai no <g>, e o `stroke` do <path> interno vence. */
export const AXIS_TICK = { fontSize: 12, fill: 'var(--text-tertiary)' }

export const TOOLTIP_THEME = {
  contentStyle: {
    fontSize: 12,
    borderRadius: '10px',
    border: '1px solid var(--border)',
    background: 'var(--bg-surface)',
    color: 'var(--text-primary)',
  },
  itemStyle: { color: 'var(--text-primary)' },
}

export const BAR_CURSOR = { fill: 'var(--bg-subtle)' }
