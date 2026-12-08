import * as React from "react"
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react"
import type { CompanionActions } from "../companions/registry"
import { escreverClipboard } from "../../lib/clipboard"
import { type Orientacao, buscarOrientacoes } from "../../lib/orientacoes"
import { renderizarPrimeiraPagina } from "../../lib/pdf-exames"
import { useDialogAccessibility } from "../../lib/use-dialog-accessibility"

const PREFIXO = "orientacoes"
const SITE_ORIGEM = "https://aoga.com.br"

function resolverUrlPdf(caminho: string): string {
    const origem = typeof window !== "undefined" && /^https?:$/.test(window.location.protocol)
        ? window.location.origin
        : SITE_ORIGEM
    return new URL(caminho, origem).href
}

function resolverUrlPublica(caminho: string): string {
    const origem = typeof window !== "undefined" && /^https?:$/.test(window.location.protocol)
        ? window.location.origin
        : SITE_ORIGEM
    return new URL(caminho, origem).href
}

function definirOrigemCrescimento(elemento: HTMLButtonElement) {
    const preview = elemento.querySelector<HTMLElement>(`.${PREFIXO}-thumb`)
    if (!preview) return
    const rect = preview.getBoundingClientRect()
    const centroX = rect.left + rect.width / 2
    const centroY = rect.top + rect.height / 2
    const escalaX = preview.offsetWidth / rect.width
    const escalaY = preview.offsetHeight / rect.height
    preview.style.setProperty("--origem-crescimento-x", `${(2 * centroX - window.innerWidth / 2 - rect.left) * escalaX}px`)
    preview.style.setProperty("--origem-crescimento-y", `${(2 * centroY - window.innerHeight / 2 - rect.top) * escalaY}px`)
}

const ESTILOS = `
.${PREFIXO}-root { color-scheme: light dark; display: flex; flex-direction: column; width: 100%; min-width: 0; box-sizing: border-box; gap: 10px; padding: 12px 0 4px 0; color: var(--editor-text); font: var(--text-md) var(--font-sans); }

.${PREFIXO}-linha { display: flex; align-items: center; gap: 8px; min-height: 36px; }
.${PREFIXO}-input { flex: 1 1 220px; min-width: 0; height: 36px; box-sizing: border-box; padding: 0 10px; border-radius: var(--radius-md); border: 1px solid var(--editor-border); background: var(--editor-bg); color: var(--editor-text); font: var(--text-md) var(--font-sans); outline: none; }
.${PREFIXO}-input::placeholder { color: var(--meta-text); }
.${PREFIXO}-input:focus { border-color: var(--text-strong); }

.${PREFIXO}-grade { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 12px; padding-top: 2px; }

.${PREFIXO}-card { position: relative; display: flex; flex-direction: column; align-items: stretch; gap: 8px; padding: 8px; border-radius: var(--radius-lg); border: 1px solid var(--editor-border); background: var(--surface-glass); color: var(--editor-text); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); font-family: var(--font-sans); font-size: var(--text-md); text-align: left; cursor: pointer; transform: scale(1); transform-origin: center center; transition: transform var(--duration-base) var(--ease-out), border-color var(--duration-fast) var(--ease-out), box-shadow var(--duration-fast) var(--ease-out), background-color var(--duration-fast) var(--ease-out); }

.${PREFIXO}-card:focus { border-color: var(--text-strong); }
.${PREFIXO}-card:hover { z-index: 2; transform: scale(1.08); background: var(--surface-glass-hover); border-color: var(--accent-border); }

.${PREFIXO}-card .${PREFIXO}-thumb { transform: scale(1); transform-origin: var(--origem-crescimento-x, center) var(--origem-crescimento-y, top); transition: transform var(--duration-base) var(--ease-out), box-shadow var(--duration-base) var(--ease-out); }
.${PREFIXO}-card:hover .${PREFIXO}-thumb { position: relative; z-index: 3; transform: scale(1.64); box-shadow: var(--shadow-lg); transition-delay: 2s; }

.${PREFIXO}-thumb { position: relative; width: 100%; aspect-ratio: 210 / 148.5; border-radius: var(--radius-md); border: 1px solid var(--editor-border); background: var(--editor-bg); overflow: hidden; display: flex; align-items: center; justify-content: center; }

.${PREFIXO}-thumb-canvas { position: absolute; top: 0; left: 0; width: 100%; height: auto; display: block; object-fit: contain; }
@media (prefers-color-scheme: dark) { .${PREFIXO}-thumb-canvas { filter: invert(1) hue-rotate(180deg); } }

.${PREFIXO}-thumb-fallback { display: flex; flex-direction: column; align-items: center; gap: 4px; color: var(--meta-text); font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; font-size: var(--text-2xs); text-align: center; padding: 0 6px; }

.${PREFIXO}-md-preview { width: 100%; height: 100%; box-sizing: border-box; padding: 8px 8px 10px 8px; display: flex; flex-direction: column; gap: 3px; overflow: hidden; background: radial-gradient(ellipse at top, var(--accent-soft), transparent 70%); font-family: var(--font-sans); }

.${PREFIXO}-md-linha { font-family: var(--font-sans); font-size: 7px; line-height: 1.45; color: var(--editor-text); opacity: 0.8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.${PREFIXO}-titulo { margin-top: auto; font-size: var(--text-md); line-height: 1.4; color: var(--editor-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.${PREFIXO}-erro { font-family: var(--font-sans); font-size: var(--text-md); font-weight: 600; color: var(--danger); }

.${PREFIXO}-overlay { position: fixed; inset: 0; z-index: var(--z-scrim); display: flex; align-items: center; justify-content: center; background: var(--surface-scrim); backdrop-filter: blur(2px); padding: 20px; }

.${PREFIXO}-modal { width: min(640px, 100%); max-height: min(84vh, 720px); display: flex; flex-direction: column; border-radius: var(--radius-lg); border: 1px solid var(--border); background: var(--editor-bg); color: var(--editor-text); box-shadow: var(--shadow-xl); overflow: hidden; font-family: var(--font-sans); }

.${PREFIXO}-modal-cabecalho { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--border-subtle); }
.${PREFIXO}-modal-titulo { font-weight: var(--fw-semibold); font-size: var(--text-md); font-family: var(--font-sans); }
.${PREFIXO}-modal-copiar { margin-left: auto; width: 34px; height: 34px; border-radius: var(--radius-md); border: 1px solid var(--accent-border); background: var(--accent-soft); color: var(--accent-strong); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.${PREFIXO}-modal-copiar:hover { background: var(--accent-border); }
.${PREFIXO}-modal-fechar { width: 34px; height: 34px; border-radius: var(--radius-md); border: 1px solid var(--border-subtle); background: var(--surface-sunken); color: var(--text); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }

.${PREFIXO}-modal-corpo { flex: 1 1 auto; overflow: auto; padding: 16px; }
.${PREFIXO}-modal-texto { margin: 0; color: var(--editor-text); font: var(--text-md)/var(--leading-relaxed) var(--font-sans); white-space: pre-wrap; overflow-wrap: anywhere; }
`

interface Props {
    style?: React.CSSProperties
}

function MiniaturaPdf({ url }: { url: string }) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const [falhou, setFalhou] = useState(false)

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        let ativo = true
        const desenhar = () => {
            renderizarPrimeiraPagina(resolverUrlPdf(url), canvas, 132).catch(() => {
                if (ativo) setFalhou(true)
            })
        }

        // Start rendering as soon as the card list mounts so thumbnails are
        // ready when the user reaches them.
        desenhar()

        return () => {
            ativo = false
        }
    }, [url])

    if (falhou) {
        return (
            <div className={`${PREFIXO}-thumb`}>
                <div className={`${PREFIXO}-thumb-fallback`}>
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <path d="M9 13v5" />
                        <path d="M12 18h3" />
                    </svg>
                </div>
            </div>
        )
    }

    return (
        <div className={`${PREFIXO}-thumb`}>
            <canvas ref={canvasRef} className={`${PREFIXO}-thumb-canvas`} />
        </div>
    )
}

function MiniaturaMd({ texto }: { texto: string }) {
    const linhas = useMemo(() => {
        const partes = (texto || "").split("\n")
        const limpas: string[] = []
        for (const p of partes) {
            const t = p.trim()
            if (t) limpas.push(t)
        }
        return limpas.slice(0, 7)
    }, [texto])

    return (
        <div className={`${PREFIXO}-thumb`}>
            <div className={`${PREFIXO}-md-preview`}>
                {linhas.map((linha, i) => (
                    <div key={i} className={`${PREFIXO}-md-linha`}>
                        {linha}
                    </div>
                ))}
            </div>
        </div>
    )
}

function nomeSemExt(titulo: string): string {
    if (titulo.endsWith(".pdf")) return titulo.slice(0, -4)
    if (titulo.endsWith(".md")) return titulo.slice(0, -3)
    return titulo
}

const OrientacoesUI = forwardRef<CompanionActions, Props>(function OrientacoesUI({ style }, ref) {
    const [filtro, setFiltro] = useState("")
    const [aberta, setAberta] = useState<Orientacao | null>(null)
    const [copiado, setCopiado] = useState(false)
    const [erro, setErro] = useState("")

    const copiadoTimerRef = useRef<number | null>(null)
    const inputRef = useRef<HTMLInputElement | null>(null)

    useEffect(() => { inputRef.current?.focus() }, [])

    const filtrados = useMemo(() => buscarOrientacoes(filtro), [filtro])

    const fecharModal = () => {
        setAberta(null)
        setCopiado(false)
    }
    const modalRef = useDialogAccessibility<HTMLDivElement>(Boolean(aberta), fecharModal)

    const aoMudarFiltro = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFiltro(e.target.value)
        setErro("")
    }

    const abrirPdf = (o: Orientacao) => {
        if (!o.arquivo) return
        setErro("")
        window.open(resolverUrlPublica(o.arquivo), "_blank", "noopener,noreferrer")
    }

    const abrir = (o: Orientacao) => {
        if (o.tipo === "md") {
            setAberta(o)
            setCopiado(false)
            setErro("")
            return
        }
        abrirPdf(o)
    }

    const aoClicarCard = (o: Orientacao) => {
        abrir(o)
    }

    const aoTeclarCard = (o: Orientacao) => (e: React.KeyboardEvent<HTMLButtonElement>) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            abrir(o)
        }
    }

    const copiarMd = async (texto?: string) => {
        const ok = await escreverClipboard(texto || "")
        if (!ok) {
            setErro("não foi possível copiar — tente novamente")
            return
        }
        setErro("")
        setCopiado(true)
        if (copiadoTimerRef.current) window.clearTimeout(copiadoTimerRef.current)
        copiadoTimerRef.current = window.setTimeout(() => {
            setCopiado(false)
        }, 2000)
    }

    useEffect(() => {
        const tecla = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                fecharModal()
            }
        }
        if (aberta) {
            document.addEventListener("keydown", tecla)
        }
        return () => {
            document.removeEventListener("keydown", tecla)
        }
    }, [aberta])

    useEffect(() => {
        return () => {
            if (copiadoTimerRef.current) window.clearTimeout(copiadoTimerRef.current)
        }
    }, [])

    useImperativeHandle(ref, () => ({
        getOutput: () => null,
        reset: () => {
            setFiltro("")
            setAberta(null)
            setCopiado(false)
            setErro("")
        },
    }), [])

    const temErro = erro.length > 0
    const textoModal = aberta && aberta.texto ? aberta.texto : ""

    return (
        <>
            <style dangerouslySetInnerHTML={{ __html: ESTILOS }} />
            <div className={`${PREFIXO}-root`} style={style}>
                <div className={`${PREFIXO}-linha`}>
                    <input ref={inputRef} autoFocus className={`${PREFIXO}-input`} value={filtro} onChange={aoMudarFiltro} placeholder="Pesquisar orientações..." aria-label="Pesquisar orientações" />
                </div>

                <div className={`${PREFIXO}-grade`}>
                    {filtrados.map((o) => (
                        <button
                            key={o.id}
                            type="button"
                            className={`${PREFIXO}-card`}
                            onPointerEnter={(event) => definirOrigemCrescimento(event.currentTarget)}
                            onClick={() => aoClicarCard(o)}
                            onKeyDown={aoTeclarCard(o)}
                            title={o.titulo}
                            aria-label={`${o.tipo === "pdf" ? "Abrir PDF" : "Ver texto"}: ${o.titulo}`}
                        >
                            {o.tipo === "pdf" && o.arquivo ? <MiniaturaPdf url={o.arquivo} /> : null}
                            {o.tipo === "md" && o.texto ? <MiniaturaMd texto={o.texto} /> : null}
                            {o.tipo === "md" && !o.texto && (
                                <div className={`${PREFIXO}-thumb`}>
                                    <div className={`${PREFIXO}-thumb-fallback`}>
                                        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                            <polyline points="14 2 14 8 20 8" />
                                        </svg>
                                    </div>
                                </div>
                            )}
                            <div className={`${PREFIXO}-titulo`}>{nomeSemExt(o.titulo)}</div>
                        </button>
                    ))}
                    {filtrados.length === 0 ? (
                        <div style={{ gridColumn: "1 / -1", padding: "12px 0", color: "var(--meta-text)", fontSize: "var(--text-sm)" }}>
                            Nenhuma orientação encontrada
                        </div>
                    ) : null}
                </div>

                {temErro ? <div className={`${PREFIXO}-erro`}>{erro}</div> : null}
            </div>

            {aberta ? (
                <div className={`${PREFIXO}-overlay`} onClick={fecharModal} role="presentation">
                    <div ref={modalRef} tabIndex={-1} className={`${PREFIXO}-modal`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="orientacoes-modal-titulo">
                        <div className={`${PREFIXO}-modal-cabecalho`}>
                            <div id="orientacoes-modal-titulo" className={`${PREFIXO}-modal-titulo`}>
                                {nomeSemExt(aberta.titulo)}
                            </div>
                            <button
                                type="button"
                                className={`${PREFIXO}-modal-fechar`}
                                onClick={fecharModal}
                                aria-label="Fechar orientação"
                                title="Fechar orientação"
                            >
                                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
                            </button>
                            <button
                                type="button"
                                className={`${PREFIXO}-modal-copiar`}
                                onClick={() => copiarMd(aberta.texto)}
                                aria-label={copiado ? "Texto copiado" : "Copiar texto"}
                                title={copiado ? "Copiado" : "Copiar texto"}
                            >
                                {copiado ? (
                                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                                ) : (
                                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
                                )}
                            </button>
                        </div>
                        <div className={`${PREFIXO}-modal-corpo`}>
                            <div className={`${PREFIXO}-modal-texto`} aria-label="Texto da orientação">{textoModal}</div>
                        </div>
                    </div>
                </div>
            ) : null}
        </>
    )
})

export default OrientacoesUI
