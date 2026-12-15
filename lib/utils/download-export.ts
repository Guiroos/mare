import type { ActionResult } from '@/lib/actions/types'

const FALLBACK_MESSAGE = 'Não foi possível exportar. Tente novamente.'
const SESSION_MESSAGE = 'Sua sessão expirou. Recarregue a página e entre de novo para exportar.'

/**
 * Baixa uma rota de exportação via `fetch`. Um `<a download>` descarta o corpo
 * de todo não-2xx (o navegador cancela o download), então a mensagem que a rota
 * escreve para o usuário nunca chegaria. Aqui o corpo é lido e devolvido.
 */
export async function downloadExport(href: string): Promise<ActionResult> {
  let res: Response
  try {
    res = await fetch(href)
  } catch {
    return { ok: false, code: 'network', message: FALLBACK_MESSAGE }
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    const isPlain = (res.headers.get('Content-Type') ?? '').startsWith('text/plain')
    const body = isPlain ? text.trim() : ''
    const message = res.status === 401 ? SESSION_MESSAGE : body || FALLBACK_MESSAGE
    return { ok: false, code: String(res.status), message }
  }

  let blob: Blob
  try {
    blob = await res.blob()
  } catch {
    // Conexão caiu durante a transferência do corpo (rota grande).
    return { ok: false, code: 'network', message: FALLBACK_MESSAGE }
  }
  const disposition = res.headers.get('Content-Disposition') ?? ''
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'exportacao'
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  return { ok: true, data: undefined }
}

const emAndamento = new Set<string>()

/**
 * Dispara o download e mostra a falha, se houver, no canal padrão do app.
 * Um segundo clique na mesma rota durante a espera é ignorado (sem isso baixaria dois arquivos).
 */
export async function runExport(
  href: string,
  notifyError: (message: string) => void
): Promise<void> {
  if (emAndamento.has(href)) return
  emAndamento.add(href)
  try {
    const result = await downloadExport(href)
    if (!result.ok) notifyError(result.message)
  } finally {
    emAndamento.delete(href)
  }
}
