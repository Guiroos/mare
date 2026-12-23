import { ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'

type Variant = 'blue' | 'navy'

/* Texto branco nos dois temas (exceção da Regra 3): o azul parte do --accent do tema CLARO (50%),
   não de var(--accent), que no escuro sobe para 58% e derruba o branco abaixo de 4,5:1. Toda parada
   fica entre 0% e 100% para o gate de focus-ring-contrast.test.ts medir a cor que aparece na tela.
   Piso de opacidade do texto com a decoração por cima: 100% em `blue`, 90% em `navy`. */
const background: Record<Variant, string> = {
  blue: 'linear-gradient(135deg, oklch(50% 0.14 230) 0%, oklch(45% 0.12 210) 100%)',
  navy: 'linear-gradient(135deg, oklch(20% 0.04 230) 0%, oklch(28% 0.07 220) 50%, oklch(46.3% 0.128 229) 100%)',
}

const decoration: Record<Variant, ReactNode> = {
  blue: (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10"
      style={{
        background: 'radial-gradient(ellipse at 12% 0%, oklch(100% 0 0 / 0.08), transparent 55%)',
      }}
    />
  ),
  navy: (
    <svg
      className="pointer-events-none absolute right-0 top-0 -z-10 opacity-10"
      width="280"
      height="220"
      viewBox="0 0 280 220"
      fill="none"
      stroke="white"
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M-10 130 C40 80, 90 70, 140 110 C190 150, 230 130, 290 80" strokeWidth="14" />
      <path
        d="M-10 170 C50 130, 100 120, 150 140 C200 160, 240 150, 290 120"
        strokeWidth="9"
        opacity=".55"
      />
      <path
        d="M-10 200 C60 175, 110 165, 160 175 C210 185, 250 180, 290 165"
        strokeWidth="5"
        opacity=".3"
      />
    </svg>
  ),
}

interface HeroPanelProps {
  variant: Variant
  className?: string
  children: ReactNode
}

/** Só o casco; padding e conteúdo são da tela. `isolate` mantém a decoração (-z-10) atrás do texto. */
export function HeroPanel({ variant, className, children }: HeroPanelProps) {
  return (
    <div
      className={cn('relative isolate overflow-hidden rounded-xl text-white shadow-md', className)}
      style={{ background: background[variant] }}
    >
      {decoration[variant]}
      {children}
    </div>
  )
}
