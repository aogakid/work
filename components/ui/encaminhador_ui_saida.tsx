import * as React from "react"
import { forwardRef, useImperativeHandle } from "react"
import { useEncaminha } from "../contexts/AppContext"
import { executarEncaminhamento } from "../../lib/encaminhar"

export interface EncaminhaOutputActions {
    executarEncaminhamento(): void
    copiarOutput(): void
    limparTudo(): void
}

const EncaminhaOutput = forwardRef<EncaminhaOutputActions>(function EncaminhaOutput(_props, ref) {
    const enc = useEncaminha()
    const [rawText, setRawText] = React.useState("")
    const [isStreaming, setIsStreaming] = React.useState(false)

    const dispararRequisicao = React.useCallback(async () => {
        if (isStreaming) return

        const input = enc.textoInput?.trim()
        const specialty = enc.especialidade?.trim()

        if (!input || !specialty) return

        setIsStreaming(true)
        enc.isStreaming = true
        setRawText("")

        try {
            await executarEncaminhamento({
                especialidade: specialty,
                texto: input,
                aoReceber: (acumulado) => { setRawText(acumulado) },
            })
        } catch {
            setRawText("erro ao gerar o encaminhamento.")
        } finally {
            setIsStreaming(false)
            enc.isStreaming = false
        }
    }, [enc, isStreaming])

    React.useEffect(() => {
        enc.executarEncaminhamento = () => dispararRequisicao()
        enc.copiarOutput = () => {
            if (rawText) navigator.clipboard.writeText(rawText)
        }
        enc.limparTudo = () => {
            enc.setTextoInput("")
            enc.setEspecialidade("")
            setRawText("")
        }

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
    }, [enc, rawText, dispararRequisicao])

    // Expose actions via useImperativeHandle
    useImperativeHandle(ref, () => ({
        executarEncaminhamento: () => dispararRequisicao(),
        copiarOutput: () => {
            if (rawText) navigator.clipboard.writeText(rawText)
        },
        limparTudo: () => {
            enc.setTextoInput("")
            enc.setEspecialidade("")
            setRawText("")
        },
    }), [enc, dispararRequisicao, rawText, setRawText])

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

            {totalOutput > 0 && (
                <div className="framer-encaminha-out-counter">
                    {totalOutput.toLocaleString("pt-BR")} caract
                </div>
            )}
        </div>
    )
})

export default EncaminhaOutput
