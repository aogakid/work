import * as React from "react"
import { forwardRef, useImperativeHandle } from "react"
import { useEncaminha } from "../contexts/AppContext"
import { AVISO_CLIPBOARD_BLOQUEADO, lerClipboard } from "../../lib/clipboard"
import { AVISO_IA } from "../../lib/anonimizar"

export interface EncaminhaInputActions {
    colarNoInput(): void
    executarEncaminhamento(): void
}

const EncaminhaInput = forwardRef<EncaminhaInputActions>(function EncaminhaInput(_props, ref) {
    const enc = useEncaminha()
    const [input, setInput] = React.useState("")
    const [isStreaming, setIsStreaming] = React.useState(false)
    const [avisoColar, setAvisoColar] = React.useState("")

    /* Sem anonimizar no colar: a anonimização roda na borda do envio
       (lib/encaminhar.ts), com restauração na resposta. */
    const colarDoClipboard = React.useCallback(async () => {
        const textoClp = await lerClipboard()
        if (textoClp === null) {
            setAvisoColar(AVISO_CLIPBOARD_BLOQUEADO)
            return
        }
        setAvisoColar("")
        setInput(textoClp)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])


    React.useEffect(() => {
        enc.textoInput = input
        enc.setTextoInput = setInput

        enc.colarNoInput = colarDoClipboard

        const lidarComColarOuvinte = () => {
            enc.colarNoInput?.()
        }
        window.addEventListener("framerColarEncaminhaProntuario", lidarComColarOuvinte)

        const lidarComExecutarOuvinte = () => {
            enc.executarEncaminhamento?.()
        }
        window.addEventListener("framerExecutarEncaminhaProntuario", lidarComExecutarOuvinte)

        return () => {
            window.removeEventListener("framerColarEncaminhaProntuario", lidarComColarOuvinte)
            window.removeEventListener("framerExecutarEncaminhaProntuario", lidarComExecutarOuvinte)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [input, isStreaming, enc])

    React.useEffect(() => {
        const interval = setInterval(() => {
            if (enc.isStreaming !== isStreaming) {
                setIsStreaming(enc.isStreaming)
            }
        }, 100)
        return () => clearInterval(interval)
    }, [isStreaming, enc.isStreaming])

    // Expose actions via useImperativeHandle
    useImperativeHandle(ref, () => ({
        colarNoInput: colarDoClipboard,
        executarEncaminhamento: () => {
            enc.executarEncaminhamento?.()
        },
    }), [enc, colarDoClipboard])

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault()
            enc.executarEncaminhamento?.()
        }
    }
    const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        e.preventDefault()
        const texto = e.clipboardData.getData("text/plain")
        document.execCommand("insertText", false, texto)
    }

    const totalInput = input.length

    return (
        <div
            className="framer-encaminha-root"
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                boxSizing: "border-box",
            }}
        >
            <style>{`
                .framer-encaminha-root {
                    --encaminha-bg: var(--surface);
                    --encaminha-border: var(--border);
                    --encaminha-shadow: var(--shadow-md);
                    --encaminha-text: var(--text);
                    --encaminha-focus: var(--accent);
                    --encaminha-placeholder: var(--text-placeholder);
                    --encaminha-counter-bg: var(--overlay-strong);
                    --encaminha-counter-text: var(--text-muted);
                    --encaminha-counter-warn: var(--danger);
                }

                .framer-encaminha-textarea {
                    width: 100% !important;
                    height: 100% !important;
                    background: var(--encaminha-bg) !important;
                    border: 1px solid var(--encaminha-border) !important;
                    border-radius: var(--radius-lg) !important;
                    padding: 16px !important;
                    font-size: var(--text-md) !important;
                    line-height: var(--leading-relaxed) !important;
                    color: var(--encaminha-text) !important;
                    outline: none !important;
                    box-sizing: border-box !important;
                    font-family: var(--font-sans) !important;
                    resize: none !important;
                    overflow-y: auto !important;
                    transition: var(--transition-colors);
                    box-shadow: var(--encaminha-shadow) !important;
                }
                .framer-encaminha-textarea:focus { border-color: var(--text-strong) !important; }
                .framer-encaminha-textarea::placeholder { color: var(--encaminha-placeholder) !important; font-style: italic !important; }
                
                .framer-encaminha-root .framer-encaminha-counter {
                    position: absolute !important;
                    bottom: 12px !important;
                    right: 14px !important;
                    font-size: var(--text-2xs) !important;
                    color: var(--encaminha-counter-text) !important;
                    background: var(--encaminha-counter-bg) !important;
                    padding: 2px 6px !important;
                    border-radius: var(--radius-sm) !important;
                    pointer-events: none !important;
                    z-index: var(--z-sticky) !important;
                    font-family: var(--font-sans) !important;
                    transition: var(--transition-colors);
                }
                .framer-encaminha-root .framer-encaminha-counter.warn { color: var(--encaminha-counter-warn) !important; font-weight: var(--fw-semibold) !important; }
            `}</style>
            <textarea
                className="framer-encaminha-textarea"
                placeholder="cole aqui o prontuário do paciente"
                aria-label="prontuário do paciente"
                value={input}
                onChange={(e) => { setInput(e.target.value); if (avisoColar) setAvisoColar("") }}
                onPaste={handlePaste}
                onKeyDown={handleKeyDown}
                disabled={isStreaming}
            />
            {!avisoColar && (
                <div style={{ position: "absolute", bottom: "12px", left: "14px", maxWidth: "calc(100% - 120px)", fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-sans)", pointerEvents: "none" }}>
                    {AVISO_IA}
                </div>
            )}
            {avisoColar && (
                <div role="alert" style={{ position: "absolute", bottom: "12px", left: "14px", maxWidth: "calc(100% - 120px)", fontSize: "11px", fontWeight: 600, color: "var(--danger)", background: "var(--danger-soft)", border: "1px solid var(--danger-line)", borderRadius: "6px", padding: "6px 10px", zIndex: 2, fontFamily: "var(--font-sans)" }}>
                    {avisoColar}
                </div>
            )}
            <div
                className={`framer-encaminha-counter ${totalInput > 4000 ? "warn" : ""}`}
            >
                {totalInput.toLocaleString("pt-BR")} caract
            </div>
        </div>
    )
})

export default EncaminhaInput
