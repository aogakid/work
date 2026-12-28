import * as React from "react"
import { createPortal } from "react-dom"
import { executarArrumador, prepararTextoBruto } from "../../lib/arrumador"
import { AVISO_CLIPBOARD_BLOQUEADO, lerClipboard } from "../../lib/clipboard"
import { BotaoCopiar } from "./botao_copiar"
import { AVISO_IA } from "../../lib/anonimizar"

/* Aceite do aviso de ia vale só pra sessão da aba (sessionStorage, mesma
   chave no encaminhar): o próximo usuário do posto não herda o aceite. */
const CHAVE_ACEITE_IA = "bloco-ia-aceito"
const CHAVE_ACEITE_ANTIGA = "arrumador-ia-aceito"

export interface ArrumadorBlocoProps {
    aberto: boolean
    titulo: string
    aoFechar: () => void
    aoInserir: (texto: string) => void
}

/* Paint-brush overlay: shows the clipboard text on open and only sends it
   to the ia when the clinician clicks "Arrumar". Streaming output lands in
   the output box, editable once generation ends, for insertion. */
export function ArrumadorBloco({ aberto, titulo, aoFechar, aoInserir }: ArrumadorBlocoProps) {
    const entradaRef = React.useRef<HTMLTextAreaElement | null>(null)
    const [entrada, setEntrada] = React.useState("")
    const [saida, setSaida] = React.useState("")
    const [rodando, setRodando] = React.useState(false)
    const [erro, setErro] = React.useState("")
    /* Aviso de ia só na primeira vez da sessão: depois do aceite ele some
       e não volta como texto permanente. */
    const [aceito, setAceito] = React.useState<boolean | null>(null)
    const aceitoRef = React.useRef<boolean | null>(null)
    React.useEffect(() => { aceitoRef.current = aceito }, [aceito])
    const controladorRef = React.useRef<AbortController | null>(null)
    const rodandoRef = React.useRef(false)
    const saidaRef = React.useRef("")
    React.useEffect(() => { saidaRef.current = saida }, [saida])

    const parar = React.useCallback(() => {
        if (controladorRef.current) {
            controladorRef.current.abort()
            controladorRef.current = null
        }
        rodandoRef.current = false
        setRodando(false)
        setErro(prev => prev || (saidaRef.current.trim() ? "geração interrompida — o texto ao lado está parcial" : ""))
    }, [])

    const rodar = React.useCallback(async (bruto: string) => {
        if (aceitoRef.current !== true) return
        /* Cleanups also run here so hand-edited text can never reach the worker raw. */
        if (rodandoRef.current) return
        const texto = prepararTextoBruto(bruto || "").trim()
        if (!texto) {
            setErro("cole o prontuário antes de arrumar")
            return
        }
        /* Mark it running synchronously: a second click in the same tick would
           otherwise start a second request before the effect syncs the ref. */
        rodandoRef.current = true
        setRodando(true)
        setErro("")
        setSaida("")
        const controlador = new AbortController()
        controladorRef.current = controlador
        try {
            const final = await executarArrumador({ texto, titulo, aoReceber: setSaida, sinal: controlador.signal })
            setSaida(final)
        } catch (e) {
            if (e instanceof DOMException && e.name === "AbortError") return
            setErro(e instanceof Error ? e.message : "falha ao rodar o arrumador")
        } finally {
            if (controladorRef.current === controlador) controladorRef.current = null
            rodandoRef.current = false
            setRodando(false)
        }
    }, [titulo])

    const entradaValorRef = React.useRef("")
    React.useEffect(() => { entradaValorRef.current = entrada }, [entrada])

    /* Ao abrir só mostra o texto do clipboard na entrada — nada é enviado
       à ia até o clique em "Arrumar". No preview o `readText` não
       existe/é negado: avisamos e o usuário cola com Ctrl/Cmd+V. */
    const lerParaEntrada = React.useCallback(() => {
        let ativo = true
        lerClipboard().then(texto => {
            if (!ativo) return
            if (texto === null) {
                if (!entradaValorRef.current.trim()) setErro(AVISO_CLIPBOARD_BLOQUEADO)
                return
            }
            const limpo = prepararTextoBruto(texto)
            if (limpo.trim()) setEntrada(limpo)
        })
        return () => { ativo = false }
    }, [])

    React.useEffect(() => {
        if (!aberto) return
        setErro("")
        setSaida("")
        let jaAceito = false
        try {
            jaAceito = window.sessionStorage.getItem(CHAVE_ACEITE_IA) === "1"
            window.localStorage.removeItem(CHAVE_ACEITE_ANTIGA)
        } catch { jaAceito = false }
        aceitoRef.current = jaAceito
        setAceito(jaAceito)
        const cancelarLeitura = lerParaEntrada()
        return () => {
            cancelarLeitura()
            parar()
        }
    }, [aberto, lerParaEntrada, parar])

    const aceitarIA = () => {
        try { window.sessionStorage.setItem(CHAVE_ACEITE_IA, "1") } catch { /* sem persistência, vale pra esta abertura */ }
        aceitoRef.current = true
        setAceito(true)
    }

    React.useEffect(() => {
        if (!aberto) return
        const id = window.requestAnimationFrame(() => entradaRef.current?.focus())
        return () => window.cancelAnimationFrame(id)
    }, [aberto])

    React.useEffect(() => {
        if (!aberto) return
        const aoTeclar = (e: KeyboardEvent) => {
            if (e.key === "Escape") aoFechar()
        }
        window.addEventListener("keydown", aoTeclar)
        return () => window.removeEventListener("keydown", aoTeclar)
    }, [aberto, aoFechar])

    const handleEntrada = (e: React.ChangeEvent<HTMLTextAreaElement>) => setEntrada(e.target.value)
    const handleColar = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        e.preventDefault()
        const colado = prepararTextoBruto(e.clipboardData.getData("text/plain"))
        setEntrada(prev => (prev ? prev.replace(/\s*$/, "") + "\n" + colado : colado))
    }
    /* Saída já restaurada (marcadores de anonimização resolvidos na lib):
       editar aqui é só texto local, não reenvia nada. */
    const handleSaida = (e: React.ChangeEvent<HTMLTextAreaElement>) => setSaida(e.target.value)
    const handleRodar = () => rodar(entrada)
    const handleInserir = () => {
        if (!saida.trim()) return
        aoInserir(saida)
    }

    if (!aberto) return null

    const caixa: React.CSSProperties = {
        fontFamily: 'var(--font-sans)',
        background: "var(--editor-bg)",
        color: "var(--editor-text)",
        border: "1px solid var(--editor-border)",
        borderRadius: "var(--radius-sm)",
        padding: "8px 10px",
        fontSize: "var(--text-sm)",
        lineHeight: 1.5,
        flex: "1 1 260px",
        minWidth: 0,
        width: "100%",
        /* Altura flexível: no celular as caixas empilham e quem rola é a
           área do meio do overlay, com o rodapé sempre visível. */
        height: "min(46dvh, 440px)",
        minHeight: "160px",
        boxSizing: "border-box",
        resize: "none",
        overflowY: "auto",
    }

    const botao: React.CSSProperties = {
        display: "flex",
        alignItems: "center",
        gap: "6px",
        padding: "7px 14px",
        borderRadius: "var(--radius-sm)",
        border: "1px solid var(--meta-border)",
        background: "var(--meta-bg)",
        color: "var(--meta-text)",
        fontSize: "var(--text-sm)",
        fontWeight: 600,
        fontFamily: 'var(--font-sans)',
        cursor: "pointer",
        transition: "background-color 0.15s ease, opacity 0.15s ease",
    }

    return createPortal(
        <div>
            <style>{`
                @keyframes bloco-spin { to { transform: rotate(360deg) } }
                .bloco-spinner { animation: bloco-spin 0.7s linear infinite; }
            `}</style>
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 10001, background: "var(--surface-scrim)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", boxSizing: "border-box" }}>
            <div
                style={{
                    width: "100%",
                    maxWidth: "1100px",
                    maxHeight: "100%",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                    padding: "14px",
                    borderRadius: "var(--radius-lg)",
                    background: "var(--meta-bg)",
                    border: "1px solid var(--meta-border)",
                    boxShadow: "var(--shadow-xl)",
                    fontFamily: 'var(--font-sans)',
                    boxSizing: "border-box",
                    overflow: "hidden",
                }}
            >
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: "0 0 auto" }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent)" }}>
                        <path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z" />
                        <path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7" />
                        <path d="M14.5 17.5 4.5 15" />
                    </svg>
                    <span style={{ fontSize: "var(--text-md)", fontWeight: 600, color: "var(--editor-text)" }}>Arrumador</span>
                    <button type="button" onClick={aoFechar} aria-label="Fechar arrumador" style={{ ...botao, marginLeft: "auto", padding: "4px 8px" }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                </div>

                {aceito === false ? (
                    <div role="alert" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px", fontSize: "var(--text-sm)", color: "var(--editor-text)", background: "var(--accent-soft)", border: "1px solid var(--accent-border)", borderRadius: "var(--radius-sm)", padding: "10px 12px", flex: "0 0 auto" }}>
                        <span style={{ flex: "1 1 260px" }}>{AVISO_IA}</span>
                        <button type="button" onClick={aoFechar} style={botao}>cancelar</button>
                        <button type="button" onClick={aceitarIA} style={{ ...botao, background: "var(--accent)", borderColor: "var(--accent)", color: "var(--text-on-accent)" }}>entendi</button>
                    </div>
                ) : null}

                <div style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: "10px" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "stretch" }}>
                    <textarea ref={entradaRef} value={entrada} onChange={handleEntrada} onPaste={handleColar} style={caixa} placeholder="cole aqui o prontuário" aria-label="prontuário de entrada" spellCheck={false} />
                    <div style={{ position: "relative", flex: "1 1 260px", minWidth: 0, display: "flex" }}>
                        <textarea value={saida} onChange={handleSaida} readOnly={rodando} aria-label="texto arrumado" style={{ ...caixa, background: "transparent" }} spellCheck={false} />
                        {rodando ? (
                            <div style={{ position: "absolute", top: "8px", right: "12px", display: "flex", alignItems: "center", gap: "6px", padding: "4px 9px", borderRadius: "var(--radius-pill)", background: "var(--meta-bg)", border: "1px solid var(--meta-border)", pointerEvents: "none" }}>
                                <span className="bloco-spinner" style={{ width: "11px", height: "11px", borderRadius: "50%", border: "2px solid var(--meta-border)", borderTopColor: "var(--accent)", flex: "0 0 auto" }} />
                                <span style={{ fontSize: "var(--text-xs)", fontWeight: 600, color: "var(--accent)" }}>arrumando</span>
                            </div>
                        ) : null}
                    </div>
                </div>

                {erro ? (
                    <div role="alert" style={{ fontSize: "var(--text-xs)", fontWeight: 600, color: "var(--danger)", background: "var(--danger-soft)", border: "1px solid var(--danger-line)", borderRadius: "var(--radius-sm)", padding: "6px 10px" }}>{erro}</div>
                ) : null}
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", flex: "0 0 auto" }}>
                    <button
                        type="button"
                        onClick={rodando ? parar : handleRodar}
                        disabled={!rodando && aceito !== true}
                        style={{ ...botao, color: "var(--accent)", opacity: !rodando && aceito !== true ? 0.5 : 1, cursor: !rodando && aceito !== true ? "default" : "pointer" }}
                    >
                        {rodando ? "Parar" : "Arrumar"}
                    </button>
                    <BotaoCopiar
                        texto={saida}
                        rotulo="copiar"
                        title="copiar texto arrumado"
                        ariaLabel="copiar texto arrumado"
                        style={{ ...botao, marginLeft: "auto" }}
                    />
                    <button
                        type="button"
                        onClick={handleInserir}
                        disabled={rodando || !saida.trim()}
                        style={{
                            ...botao,
                            background: "var(--accent)",
                            borderColor: "var(--accent)",
                            color: "var(--text-on-accent)",
                            opacity: rodando || !saida.trim() ? 0.5 : 1,
                            cursor: rodando || !saida.trim() ? "default" : "pointer",
                        }}
                    >
                        Inserir no bloco
                    </button>
                </div>
            </div>
        </div>
        </div>,
        document.body,
    )
}
