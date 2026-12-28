import * as React from "react"
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react"
import type { CompanionActions } from "../companions/registry"
import { IMPRESSOS, type Impresso, buscarImpressos, diretorioImpresso } from "../../lib/impressos"
import { caminhoMiniatura } from "../../lib/miniaturas"
import { renderizarPrimeiraPagina } from "../../lib/pdf-exames"

const PREFIXO = "impressos"
const SITE_ORIGEM = "https://aoga.com.br"

function resolverUrlPdf(caminho: string): string {
    const origem = typeof window !== "undefined" && /^https?:$/.test(window.location.protocol)
        ? window.location.origin
        : SITE_ORIGEM
    return new URL(caminho, origem).href
}


const ESTILOS = `
.${PREFIXO}-root { color-scheme: light dark; display: flex; flex-direction: column; width: 100%; min-width: 0; box-sizing: border-box; gap: 10px; padding: 12px 0 4px 0; color: var(--editor-text); font: var(--text-md) var(--font-sans); }

.${PREFIXO}-linha { display: flex; align-items: center; gap: 8px; min-height: 36px; }
.${PREFIXO}-input { flex: 1 1 220px; min-width: 0; height: 36px; box-sizing: border-box; padding: 0 10px; border-radius: var(--radius-md); border: 1px solid var(--editor-border); background: var(--editor-bg); color: var(--editor-text); font: var(--text-md) var(--font-sans); outline: none; transition: border-color var(--duration-fast) var(--ease-out), box-shadow var(--duration-fast) var(--ease-out); }
.${PREFIXO}-input::placeholder { color: var(--meta-text); }
.${PREFIXO}-input:focus-visible { border-color: var(--accent-border); box-shadow: 0 0 0 3px var(--accent-soft); }

.${PREFIXO}-navegacao { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; color: var(--meta-text); font: var(--text-md) var(--font-sans); min-height: 30px; }
.${PREFIXO}-trilha { padding: 4px 8px; border: 1px solid transparent; border-radius: var(--radius-sm); background: transparent; color: var(--meta-text); font: var(--fw-medium) var(--text-md) var(--font-sans); cursor: pointer; transition: color var(--duration-fast) var(--ease-out), background-color var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out); }
.${PREFIXO}-trilha:hover { color: var(--accent-strong); background: var(--accent-soft); }
.${PREFIXO}-trilha:focus-visible { outline: 2px solid var(--accent-border); outline-offset: 1px; }
.${PREFIXO}-trilha-atual { color: var(--editor-text); font-weight: var(--fw-semibold); }
.${PREFIXO}-trilha-sep { color: var(--meta-text); opacity: 0.7; padding: 0 2px; }

.${PREFIXO}-secao { display: flex; flex-direction: column; gap: 8px; }
.${PREFIXO}-secao-titulo { font: var(--fw-semibold) var(--text-xs) var(--font-sans); letter-spacing: 0.04em; text-transform: uppercase; color: var(--meta-text); padding: 2px 2px 0 2px; }

.${PREFIXO}-grade { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; padding-top: 2px; align-items: start; }
.${PREFIXO}-grade-pastas { grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); }

.${PREFIXO}-card { position: relative; display: flex; flex-direction: column; align-items: stretch; gap: 8px; box-sizing: border-box; width: 100%; min-width: 0; padding: 8px; border-radius: var(--radius-lg); border: 1px solid var(--editor-border); background: var(--surface-glass); color: var(--editor-text); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); font-family: var(--font-sans); font-size: var(--text-md); text-align: left; cursor: pointer; transform: translateY(0); transform-origin: center center; transition: transform var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out), box-shadow var(--duration-fast) var(--ease-out), background-color var(--duration-fast) var(--ease-out); }
.${PREFIXO}-card:hover { z-index: 2; transform: translateY(-2px); background: var(--surface-glass-hover); border-color: var(--accent-border); box-shadow: var(--shadow-sm); }
.${PREFIXO}-card:focus-visible { outline: 2px solid var(--accent-border); outline-offset: 2px; border-color: var(--accent-border); }
.${PREFIXO}-card:active { transform: translateY(0); }

.${PREFIXO}-thumb { position: relative; box-sizing: border-box; width: 100%; aspect-ratio: 210 / 297; border-radius: max(calc(var(--radius-lg) / 2), calc(var(--radius-lg) - 1px - 8px)); border: 1px solid var(--editor-border); background: var(--editor-bg); overflow: hidden; display: flex; align-items: center; justify-content: center; }
.${PREFIXO}-thumb-horizontal { aspect-ratio: 297 / 210; }

.${PREFIXO}-thumb-canvas { width: 100%; height: 100%; display: block; object-fit: contain; }
@media (prefers-color-scheme: dark) { .${PREFIXO}-thumb-canvas { filter: invert(1) hue-rotate(180deg); } }

.${PREFIXO}-thumb-fallback { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: var(--meta-text); font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; font-size: var(--text-2xs); text-align: center; padding: 8px; width: 100%; height: 100%; box-sizing: border-box; }
.${PREFIXO}-thumb-docx { aspect-ratio: 210 / 297; color: var(--accent-strong); background: linear-gradient(145deg, var(--accent-soft), transparent 70%); }

.${PREFIXO}-card-pasta { border-color: color-mix(in srgb, var(--accent-border) 55%, var(--editor-border)); background: color-mix(in srgb, var(--accent-soft) 45%, var(--surface-glass)); }
.${PREFIXO}-card-pasta:hover { background: color-mix(in srgb, var(--accent-soft) 70%, var(--surface-glass-hover)); border-color: var(--accent-border); }
.${PREFIXO}-pasta-thumb { position: relative; width: 100%; }
.${PREFIXO}-pasta-preview { opacity: 0.92; }
.${PREFIXO}-pasta-preview::after { content: ""; position: absolute; inset: 0; border-radius: inherit; background: linear-gradient(180deg, color-mix(in srgb, var(--accent-soft) 35%, transparent), color-mix(in srgb, var(--accent-soft) 65%, transparent)); pointer-events: none; }
.${PREFIXO}-pasta-badge { position: absolute; left: 8px; bottom: 8px; display: inline-flex; align-items: center; gap: 6px; padding: 5px 8px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--accent-border) 70%, transparent); background: color-mix(in srgb, var(--editor-bg) 72%, var(--accent-soft)); color: var(--accent-strong); font: var(--fw-semibold) var(--text-xs) var(--font-sans); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); box-shadow: var(--shadow-xs, 0 1px 2px rgba(0,0,0,0.06)); pointer-events: none; }
.${PREFIXO}-pasta-badge svg { width: 14px; height: 14px; flex: 0 0 auto; }

.${PREFIXO}-md-preview { width: 100%; height: 100%; box-sizing: border-box; padding: 8px 8px 10px 8px; display: flex; flex-direction: column; gap: 3px; overflow: hidden; background: radial-gradient(ellipse at top, var(--accent-soft), transparent 70%); font-family: var(--font-sans); }

.${PREFIXO}-md-linha { font-family: var(--font-sans); font-size: 7px; line-height: 1.45; color: var(--editor-text); opacity: 0.8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.${PREFIXO}-titulo { display: -webkit-box; width: 100%; min-width: 0; box-sizing: border-box; margin-top: auto; font-size: var(--text-sm); line-height: 1.35; color: var(--editor-text); overflow: hidden; text-overflow: ellipsis; -webkit-line-clamp: 2; -webkit-box-orient: vertical; min-height: calc(1.35em * 2); }
.${PREFIXO}-titulo-pasta { font-weight: var(--fw-semibold); color: var(--accent-strong); }

.${PREFIXO}-erro { font-family: var(--font-sans); font-size: var(--text-md); font-weight: 600; color: var(--danger); }

.${PREFIXO}-overlay { position: fixed; inset: 0; z-index: var(--z-scrim); display: flex; align-items: center; justify-content: center; background: var(--surface-scrim); backdrop-filter: blur(2px); padding: 20px; }

.${PREFIXO}-modal { width: min(640px, 100%); max-height: min(84vh, 720px); display: flex; flex-direction: column; border-radius: var(--radius-lg); border: 1px solid var(--border); background: var(--editor-bg); color: var(--editor-text); box-shadow: var(--shadow-xl); overflow: hidden; font-family: var(--font-sans); }

.${PREFIXO}-modal-cabecalho { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--border-subtle); }
.${PREFIXO}-modal-titulo { font-weight: var(--fw-semibold); font-size: var(--text-md); font-family: var(--font-sans); }
.${PREFIXO}-modal-copiar { margin-left: auto; width: 34px; height: 34px; border-radius: max(calc(var(--radius-lg) / 2), calc(var(--radius-lg) - 1px - 12px)); border: 1px solid var(--accent-border); background: var(--accent-soft); color: var(--accent-strong); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.${PREFIXO}-modal-copiar:hover { background: var(--accent-border); }

.${PREFIXO}-modal-corpo { flex: 1 1 auto; overflow: auto; padding: 16px; }
.${PREFIXO}-modal-texto { margin: 0; color: var(--editor-text); font: var(--text-md)/var(--leading-relaxed) var(--font-sans); white-space: pre-wrap; overflow-wrap: anywhere; }
`

interface Props {
    style?: React.CSSProperties
}

function MiniaturaPdf({ url }: { url: string }) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const [semMiniatura, setSemMiniatura] = useState(false)
    const [falhou, setFalhou] = useState(false)
    const [aspectRatio, setAspectRatio] = useState("210 / 297")
    const [horizontal, setHorizontal] = useState(false)

    // Fallback só se faltar a miniatura pré-gerada (PDF novo sem rodar
    // scripts/gerar-miniaturas.py): renderiza a 1ª página com pdf.js.
    useEffect(() => {
        if (!semMiniatura) return
        const canvas = canvasRef.current
        if (!canvas) return
        let ativo = true
        renderizarPrimeiraPagina(resolverUrlPdf(url), canvas, 186).then(() => {
            if (ativo && canvas.width > 0 && canvas.height > 0) {
                setAspectRatio(`${canvas.width} / ${canvas.height}`)
                setHorizontal(canvas.width > canvas.height)
            }
        }).catch(() => {
            if (ativo) setFalhou(true)
        })

        return () => {
            ativo = false
        }
    }, [semMiniatura, url])

    const aoCarregarMiniatura = (e: React.SyntheticEvent<HTMLImageElement>) => {
        const img = e.currentTarget
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            setAspectRatio(`${img.naturalWidth} / ${img.naturalHeight}`)
            setHorizontal(img.naturalWidth > img.naturalHeight)
        }
    }

    const aoFalharMiniatura = () => setSemMiniatura(true)

    if (falhou) {
        return (
            <div className={`${PREFIXO}-thumb${horizontal ? ` ${PREFIXO}-thumb-horizontal` : ""}`} style={{ aspectRatio }}>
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
        <div className={`${PREFIXO}-thumb${horizontal ? ` ${PREFIXO}-thumb-horizontal` : ""}`} style={{ aspectRatio }}>
            {semMiniatura ? (
                <canvas ref={canvasRef} className={`${PREFIXO}-thumb-canvas`} />
            ) : (
                <>
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura já otimizada (webp 372px); next/image quebraria o preview standalone */}
                <img
                    className={`${PREFIXO}-thumb-canvas`}
                    src={resolverUrlPdf(caminhoMiniatura(url))}
                    alt=""
                    width={372}
                    height={526}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    onLoad={aoCarregarMiniatura}
                    onError={aoFalharMiniatura}
                />
                </>
            )}
        </div>
    )
}

function MiniaturaArquivo({ url }: { url: string }) {
    if (/\.docx$/i.test(url)) {
        return (
            <div className={`${PREFIXO}-thumb ${PREFIXO}-thumb-docx`} aria-hidden="true">
                <svg width="42" height="52" viewBox="0 0 42 52" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M7 1.5h18l10 10v36A3.5 3.5 0 0 1 31.5 51h-24A3.5 3.5 0 0 1 4 47.5v-42A4 4 0 0 1 7 1.5Z" fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="2" />
                    <path d="M25 2v10h10" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                    <path d="M12 23h14M12 29h17M12 35h17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".7" />
                    <path d="m14 41 2.3-5.5 2.2 5.5 2.1-5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </div>
        )
    }
    return <MiniaturaPdf url={url} />
}

const ImpressosUI = forwardRef<CompanionActions, Props>(function ImpressosUI({ style }, ref) {
    const [filtro, setFiltro] = useState("")
    const [pastaAtual, setPastaAtual] = useState<string[]>([])
    const [erro, setErro] = useState("")
    const inputRef = useRef<HTMLInputElement | null>(null)

    useEffect(() => { inputRef.current?.focus() }, [])

    const filtrados = useMemo(() => buscarImpressos(filtro), [filtro])
    const buscaAtiva = filtro.trim().length > 0
    const pastasVisiveis = useMemo(() => {
        if (buscaAtiva) return []
        const nomes = new Map<string, Impresso>()
        IMPRESSOS.forEach((impresso) => {
            const diretorio = diretorioImpresso(impresso)
            const corresponde = pastaAtual.every((nome, indice) => diretorio[indice] === nome)
            const nome = diretorio[pastaAtual.length]
            if (corresponde && nome && diretorio.length > pastaAtual.length && !nomes.has(nome)) nomes.set(nome, impresso)
        })
        return Array.from(nomes, ([nome, primeiro]) => ({ nome, primeiro })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    }, [buscaAtiva, pastaAtual])
    const arquivosVisiveis = useMemo(() => {
        if (buscaAtiva) return filtrados
        return filtrados.filter((impresso) => {
            const diretorio = diretorioImpresso(impresso)
            return diretorio.length === pastaAtual.length && pastaAtual.every((nome, indice) => diretorio[indice] === nome)
        })
    }, [buscaAtiva, filtrados, pastaAtual])

    const reset = () => {
        setFiltro("")
        setPastaAtual([])
        setErro("")
    }

    const abrirImpresso = (impresso: Impresso) => {
        setErro("")
        const janela = window.open(resolverUrlPdf(impresso.arquivo), "_blank", "noopener,noreferrer")
        if (!janela) {
            setErro("o navegador bloqueou a abertura em nova guia — permita pop-ups para este site e tente de novo")
        }
    }

    const aoMudarFiltro = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFiltro(e.target.value)
        setErro("")
    }

    const abrirPasta = (nome: string) => {
        setPastaAtual([...pastaAtual, nome])
    }

    const tituloVisivel = (impresso: Impresso) => {
        if (buscaAtiva || pastaAtual.length === 0) return impresso.titulo
        if (pastaAtual[pastaAtual.length - 1] !== "mapas glicemicos") return impresso.titulo
        return impresso.titulo.replace(/^Mapa glicêmico\s*[\-–—:]\s*/i, "") || impresso.titulo
    }

    const navegarPara = (profundidade: number) => {
        setPastaAtual(pastaAtual.slice(0, profundidade))
    }

    useImperativeHandle(ref, () => ({
        getOutput: () => null,
        reset,
    }), [])

    return (
        <>
        <style dangerouslySetInnerHTML={{ __html: ESTILOS }} />
        <div className={`${PREFIXO}-root`} style={style}>
            <div className={`${PREFIXO}-linha`}>
                <input ref={inputRef} autoFocus className={`${PREFIXO}-input`} value={filtro} onChange={aoMudarFiltro} placeholder="Pesquisar impressos..." aria-label="Pesquisar impressos" />
            </div>
            {erro ? <div className={`${PREFIXO}-erro`} role="alert">{erro}</div> : null}

            {!buscaAtiva ? (
                <div className={`${PREFIXO}-navegacao`} aria-label="Pastas de impressos">
                    <button type="button" className={`${PREFIXO}-trilha${pastaAtual.length === 0 ? ` ${PREFIXO}-trilha-atual` : ""}`} onClick={() => navegarPara(0)} aria-current={pastaAtual.length === 0 ? "page" : undefined}>Ferramentas</button>
                    {pastaAtual.map((pasta, indice) => (
                        <React.Fragment key={`${pasta}-${indice}`}>
                            <span className={`${PREFIXO}-trilha-sep`} aria-hidden="true">/</span>
                            <button type="button" className={`${PREFIXO}-trilha${indice === pastaAtual.length - 1 ? ` ${PREFIXO}-trilha-atual` : ""}`} onClick={() => navegarPara(indice + 1)} aria-current={indice === pastaAtual.length - 1 ? "page" : undefined}>{pasta}</button>
                        </React.Fragment>
                    ))}
                </div>
            ) : null}

            {!buscaAtiva && pastasVisiveis.length > 0 ? (
                <div className={`${PREFIXO}-secao`} aria-label="Pastas">
                    <div className={`${PREFIXO}-secao-titulo`}>Pastas</div>
                    <div className={`${PREFIXO}-grade ${PREFIXO}-grade-pastas`}>
                        {pastasVisiveis.map((pasta) => (
                            <button key={pasta.nome} type="button" className={`${PREFIXO}-card ${PREFIXO}-card-pasta`} onClick={() => abrirPasta(pasta.nome)} aria-label={`Abrir pasta ${pasta.nome}`}>
                                <div className={`${PREFIXO}-pasta-thumb`}>
                                    <div className={`${PREFIXO}-pasta-preview`}>
                                        <MiniaturaArquivo url={pasta.primeiro.arquivo} />
                                    </div>
                                    <span className={`${PREFIXO}-pasta-badge`} aria-hidden="true">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H10l2 2h7.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" /></svg>
                                        <span>Pasta</span>
                                    </span>
                                </div>
                                <div className={`${PREFIXO}-titulo ${PREFIXO}-titulo-pasta`} title={pasta.nome}>{pasta.nome}</div>
                            </button>
                        ))}
                    </div>
                </div>
            ) : null}

            <div className={`${PREFIXO}-secao`} aria-label={buscaAtiva ? "Resultados" : "Arquivos"}>
                {!buscaAtiva && pastasVisiveis.length > 0 ? <div className={`${PREFIXO}-secao-titulo`}>Arquivos</div> : null}
                <div className={`${PREFIXO}-grade`}>
                    {arquivosVisiveis.map((impresso) => (
                        <button
                            key={impresso.id}
                            type="button"
                            className={`${PREFIXO}-card`}
                            onClick={() => abrirImpresso(impresso)}
                            title={`Abrir ${impresso.titulo}`}
                            aria-label={`Abrir arquivo: ${impresso.titulo}`}
                        >
                            <MiniaturaArquivo url={impresso.arquivo} />
                            <div className={`${PREFIXO}-titulo`}>{tituloVisivel(impresso)}</div>
                        </button>
                    ))}
                    {pastasVisiveis.length === 0 && arquivosVisiveis.length === 0 ? (
                        <div style={{ gridColumn: "1 / -1", padding: "12px 0", color: "var(--meta-text)", fontSize: "var(--text-sm)" }}>
                            Nenhum impresso encontrado
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
        </>
    )
})

export default ImpressosUI
