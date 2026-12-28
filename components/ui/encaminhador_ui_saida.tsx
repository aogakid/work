import * as React from "react"
import { forwardRef, useImperativeHandle } from "react"
import { useEncaminha } from "../contexts/AppContext"
import { executarEncaminhamento } from "../../lib/encaminhar"
import { escreverClipboard } from "../../lib/clipboard"

export interface EncaminhaOutputActions {
    executarEncaminhamento(): void
    copiarOutput(): void
    limparTudo(): void
}

const EncaminhaOutput = forwardRef<EncaminhaOutputActions>(function EncaminhaOutput(_props, ref) {
    const enc = useEncaminha()
    const [rawText, setRawText] = React.useState("")
    const [isStreaming, setIsStreaming] = React.useState(false)
    /* Erro fora da caixa copiável (item 9). */
    const [erro, setErro] = React.useState("")
    const [copiado, setCopiado] = React.useState(false)
    const controladorRef = React.useRef<AbortController | null>(null)
    const rawTextRef = React.useRef("")
    const copiadoTimerRef = React.useRef<number | null>(null)
    React.useEffect(() => { rawTextRef.current = rawText }, [rawText])

    const parar = React.useCallback(() => {
        controladorRef.current?.abort()
        controladorRef.current = null
    }, [])

    const dispararRequisicao = React.useCallback(async () => {
        if (isStreaming) return

        const input = enc.textoInput?.trim()
        const specialty = enc.especialidade?.trim()

        if (!specialty) {
            setErro("escreva para qual especialidade é o encaminhamento")
            return
        }
        if (!input) {
            setErro("cole o prontuário antes de gerar o encaminhamento")
            return
        }

        setErro("")
        setCopiado(false)
        setIsStreaming(true)
        enc.isStreaming = true
        setRawText("")
        const controlador = new AbortController()
        controladorRef.current = controlador

        try {
            await executarEncaminhamento({
                especialidade: specialty,
                texto: input,
                aoReceber: (acumulado) => { setRawText(acumulado) },
                signal: controlador.signal,
            })
        } catch {
            if (!controlador.signal.aborted) {
                setErro("não foi possível gerar o encaminhamento agora — tente de novo")
            } else if (rawTextRef.current.trim()) {
                setErro("geração interrompida — o texto abaixo está parcial")
            }
        } finally {
            if (controladorRef.current === controlador) controladorRef.current = null
            setIsStreaming(false)
            enc.isStreaming = false
        }
    }, [enc, isStreaming])

    const copiarOutput = React.useCallback(async () => {
        if (!rawTextRef.current.trim()) {
            setErro("nada para copiar ainda")
            return
        }
        const ok = await escreverClipboard(rawTextRef.current)
        if (!ok) {
            setErro("erro ao copiar — o conteúdo antigo continua na área de transferência")
            return
        }
        setErro("")
        setCopiado(true)
        if (copiadoTimerRef.current) window.clearTimeout(copiadoTimerRef.current)
        copiadoTimerRef.current = window.setTimeout(() => setCopiado(false), 2000)
    }, [])

    const limparTudo = React.useCallback(() => {
        /* Apaga prontuário, especialidade E saída (item 8): confirma quando
           há conteúdo relevante. */
        const temConteudo = !!(enc.textoInput?.trim() || enc.especialidade?.trim() || rawTextRef.current.trim())
        if (temConteudo && !window.confirm("limpar o prontuário, a especialidade e o encaminhamento gerado?")) return
        parar()
        enc.setTextoInput("")
        enc.setEspecialidade("")
        setRawText("")
        setErro("")
        setCopiado(false)
    }, [enc, parar])

    React.useEffect(() => {
        enc.executarEncaminhamento = () => dispararRequisicao()
        enc.copiarOutput = () => { void copiarOutput() }
        enc.limparTudo = limparTudo

        const lidarComExecutarOuvinte = () => {
            enc.executarEncaminhamento?.()
        }
        window.addEventListener("framerExecutarEncaminhaSaida", lidarComExecutarOuvinte)

        const lidarComCopiarOuvinte = () => {
            enc.copiarOutput?.()
        }
        window.addEventListener("framerCopiarEncaminhaSaida", lidarComCopiarOuvinte)

        const lidarComLimparOuvinte = () => {
            enc.limparTudo?.()
        }
        window.addEventListener("framerLimparEncaminhaSaida", lidarComLimparOuvinte)

        return () => {
            enc.executarEncaminhamento = undefined
            enc.copiarOutput = undefined
            enc.limparTudo = undefined
            window.removeEventListener("framerExecutarEncaminhaSaida", lidarComExecutarOuvinte)
            window.removeEventListener("framerCopiarEncaminhaSaida", lidarComCopiarOuvinte)
            window.removeEventListener("framerLimparEncaminhaSaida", lidarComLimparOuvinte)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enc, dispararRequisicao, copiarOutput, limparTudo])

    // Expose actions via useImperativeHandle
    useImperativeHandle(ref, () => ({
        executarEncaminhamento: () => dispararRequisicao(),
        copiarOutput: () => { void copiarOutput() },
        limparTudo,
    }), [dispararRequisicao, copiarOutput, limparTudo])

    const totalOutput = rawText.length

    return (
        <div
            className="framer-encaminha-out-root"
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                boxSizing: "border-box",
            }}
        >
            <style>{`
                .framer-encaminha-out-root {
                    --encaminha-out-bg: var(--surface);
                    --encaminha-out-border: var(--border);
                    --encaminha-out-shadow: var(--shadow-md);
                    --encaminha-out-text: var(--text);
                    --encaminha-out-placeholder: var(--text-placeholder);
                    --encaminha-out-streaming: var(--accent);
                    --encaminha-out-counter-bg: var(--overlay-strong);
                    --encaminha-out-counter-text: var(--text-muted);
                }

                .framer-encaminha-plain-output {
                    width: 100% !important;
                    height: 100% !important;
                    background: var(--encaminha-out-bg) !important;
                    border: 1px solid var(--encaminha-out-border) !important;
                    border-radius: var(--radius-lg) !important;
                    padding: 16px !important;
                    font-size: var(--text-md) !important;
                    line-height: var(--leading-relaxed) !important;
                    color: var(--encaminha-out-text) !important;
                    box-sizing: border-box !important;
                    font-family: var(--font-sans) !important;
                    white-space: pre-wrap !important;
                    overflow-y: auto !important;
                    box-shadow: var(--encaminha-out-shadow) !important;
                    transition: var(--transition-colors), box-shadow var(--duration-fast) var(--ease-out);
                }
                .framer-encaminha-out-root .framer-encaminha-out-counter {
                    position: absolute !important;
                    bottom: 12px !important;
                    right: 14px !important;
                    font-size: var(--text-2xs) !important;
                    color: var(--encaminha-out-counter-text) !important;
                    background: var(--encaminha-out-counter-bg) !important;
                    padding: 2px 6px !important;
                    border-radius: var(--radius-sm) !important;
                    pointer-events: none !important;
                    z-index: var(--z-sticky) !important;
                    font-family: var(--font-sans) !important;
                    transition: var(--transition-colors);
                }
                .framer-encaminha-out-root .streaming-border { border-color: var(--encaminha-out-streaming) !important; }
            `}</style>

            <div
                className={`framer-encaminha-plain-output ${isStreaming ? "streaming-border" : ""}`}
                role="region"
                aria-label="encaminhamento gerado"
            >
                {rawText ? (
                    rawText
                ) : (
                    <span
                        style={{
                            color: "var(--encaminha-out-placeholder)",
                            fontStyle: "italic",
                        }}
                    >
                        {isStreaming
                            ? "gerando encaminhamento..."
                            : "veja a mágica acontecer clicando no aviãozinho!"}
                    </span>
                )}
            </div>

            {isStreaming && (
                <button type="button" onClick={parar} style={{ position: "absolute", top: "12px", right: "14px", fontSize: "11px", fontWeight: 700, color: "var(--danger)", background: "var(--danger-soft)", border: "1px solid var(--danger-line)", borderRadius: "999px", padding: "5px 12px", cursor: "pointer", zIndex: 2, fontFamily: "var(--font-sans)" }}>
                    parar
                </button>
            )}
            {erro ? (
                <div role="alert" style={{ position: "absolute", bottom: "12px", left: "14px", maxWidth: "calc(100% - 120px)", fontSize: "11px", fontWeight: 600, color: "var(--danger)", background: "var(--danger-soft)", border: "1px solid var(--danger-line)", borderRadius: "6px", padding: "6px 10px", zIndex: 2, fontFamily: "var(--font-sans)" }}>
                    {erro}
                </div>
            ) : copiado ? (
                <div aria-live="polite" style={{ position: "absolute", bottom: "12px", left: "14px", fontSize: "11px", fontWeight: 700, color: "var(--ok)", background: "var(--ok-soft)", border: "1px solid var(--ok-line)", borderRadius: "6px", padding: "6px 10px", zIndex: 2, fontFamily: "var(--font-sans)" }}>
                    copiado ✓
                </div>
            ) : null}
            {totalOutput > 0 && (
                <div className="framer-encaminha-out-counter">
                    {totalOutput.toLocaleString("pt-BR")} caract
                </div>
            )}
        </div>
    )
})

export default EncaminhaOutput
