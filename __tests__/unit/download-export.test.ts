import { describe, it, expect, vi, afterEach } from 'vitest'
import { downloadExport } from '@/lib/utils/download-export'

afterEach(() => vi.unstubAllGlobals())

function stubFetch(res: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res))
}

describe('downloadExport (#177)', () => {
  it('413 devolve a mensagem do servidor, não um texto genérico', async () => {
    const msg = 'Período muito grande para exportar — reduza o intervalo ou os filtros.'
    stubFetch(
      new Response(msg, {
        status: 413,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    )
    expect(await downloadExport('/api/export/extrato')).toEqual({
      ok: false,
      code: '413',
      message: msg,
    })
  })

  it('401 orienta a refazer o login', async () => {
    stubFetch(
      new Response('Unauthorized', { status: 401, headers: { 'Content-Type': 'text/plain' } })
    )
    const r = await downloadExport('/api/export/completo')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toMatch(/sessão/i)
  })

  it('500 com HTML do Next cai na mensagem genérica', async () => {
    stubFetch(
      new Response('<html>erro</html>', { status: 500, headers: { 'Content-Type': 'text/html' } })
    )
    const r = await downloadExport('/api/export/completo')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).not.toContain('<html')
  })

  it('falha de rede devolve ActionResult, não lança', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fail')))
    expect((await downloadExport('/x')).ok).toBe(false)
  })

  it('queda durante a leitura do corpo devolve ActionResult, não rejeita', async () => {
    const body = new ReadableStream({
      start(c) {
        c.enqueue(new Uint8Array([1]))
        c.error(new TypeError('network error'))
      },
    })
    stubFetch(new Response(body, { status: 200 }))
    expect((await downloadExport('/api/export/completo')).ok).toBe(false)
  })

  it('200 baixa o blob com o nome do Content-Disposition', async () => {
    stubFetch(
      new Response('abc', {
        status: 200,
        headers: { 'Content-Disposition': 'attachment; filename="extrato.csv"' },
      })
    )
    const click = vi.fn()
    const a = { click, remove: vi.fn(), href: '', download: '' }
    vi.stubGlobal('document', {
      createElement: vi.fn(() => a),
      body: { appendChild: vi.fn() },
    })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const r = await downloadExport('/api/export/extrato')
    expect(r.ok).toBe(true)
    expect(click).toHaveBeenCalledOnce()
    expect(a.download).toBe('extrato.csv')
    expect(revoke).toHaveBeenCalledWith('blob:x')
  })
})
