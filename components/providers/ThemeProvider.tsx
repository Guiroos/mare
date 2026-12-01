'use client'

import { useEffect } from 'react'
import { ThemeProvider as NextThemesProvider } from 'next-themes'

/* A `<meta name="theme-color">` do root layout é uma cor só (o azul da marca),
   porque a landing é light-only. No app escuro isso pinta a barra de status e a
   barra de título do PWA de azul vivo sobre um fundo quase preto.

   `viewport.themeColor` com `media: prefers-color-scheme` seguiria o sistema,
   não o toggle Claro/Escuro/Sistema — então a troca é feita aqui, no cliente.
   O sinal é a classe `.dark` no `<html>` (o mesmo que a CSS usa), lido por
   `MutationObserver`: o `next-themes` aplica a classe no próprio `useEffect`,
   que roda depois dos efeitos dos filhos, então `resolvedTheme` chegaria antes
   da classe e o token lido seria o do tema anterior.

   shortcut: o HTML do servidor sempre sai com o azul, então no escuro há um
   flash azul na barra até a hidratação; resolver exige meta por rota com
   `media`, que briga com a sincronização pelo toggle. */
function syncThemeColor() {
  // Re-consulta a cada vez: o Next pode trocar o nó do viewport na navegação.
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) return
  /* O valor do servidor fica guardado na própria meta, não numa closure: com
     o double-mount do StrictMode (e remounts de navegação) a segunda instância
     leria a cor escura que a primeira acabou de escrever. Nó novo do Next já
     chega com o valor do servidor. */
  const light = (meta.dataset.serverColor ??= meta.content)
  const root = document.documentElement
  meta.content = root.classList.contains('dark')
    ? toRgb(getComputedStyle(root).getPropertyValue('--bg-base'))
    : light
}

/* Os tokens são `oklch(...)`; o canvas devolve rgb, que todo navegador aceita
   em `theme-color`. */
function toRgb(color: string) {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!ctx) return color.trim()
  ctx.fillStyle = color.trim()
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return `rgb(${r}, ${g}, ${b})`
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    syncThemeColor()
    const observer = new MutationObserver(syncThemeColor)
    observer.observe(document.documentElement, { attributeFilter: ['class'] })
    observer.observe(document.head, { childList: true })
    return () => {
      observer.disconnect()
      // Saindo do app (ex.: para a landing), a meta volta à cor do servidor.
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      if (meta?.dataset.serverColor) meta.content = meta.dataset.serverColor
    }
  }, [])

  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem>
      {children}
    </NextThemesProvider>
  )
}
