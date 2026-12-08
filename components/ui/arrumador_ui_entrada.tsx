import * as React from "react"
import { forwardRef, useImperativeHandle } from "react"
import { useApp } from "../contexts/AppContext"

export interface FormularioInputActions {
    colarNoInput(): void
    executarPrompt(): void
}

const FormularioInput = forwardRef<FormularioInputActions>(function FormularioInput(_props, ref) {
    const app = useApp()
    const [input, setInput] = React.useState("")
    const [isStreaming, setIsStreaming] = React.useState(false)

    React.useEffect(() => {
        app.textoInput = input
        app.setTextoInput = setInput
        app.colarNoInput = async () => {
            try {
                const textoClp = await navigator.clipboard.readText()
                setInput(textoClp)
            } catch (e) {
                console.error("Erro ao ler a área de transferência:", e)
            }
        }

        const lidarComColarOuvinte = () => {
            app.colarNoInput?.()
        }
        window.addEventListener("framerColarArrumador", lidarComColarOuvinte)

        const lidarComExecutarOuvinte = () => {
            app.executarPrompt?.()
        }
        window.addEventListener("framerExecutarArrumador", lidarComExecutarOuvinte)

        return () => {
            window.removeEventListener("framerColarArrumador", lidarComColarOuvinte)
            window.removeEventListener("framerExecutarArrumador", lidarComExecutarOuvinte)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [input, app, isStreaming])

    React.useEffect(() => {
        const interval = setInterval(() => {
            if (app.isStreaming !== isStreaming) {
                setIsStreaming(app.isStreaming)
            }
        }, 100)
        return () => clearInterval(interval)
    }, [app.isStreaming, isStreaming])

    // Expose actions via useImperativeHandle
    useImperativeHandle(ref, () => ({
        colarNoInput: async () => {
            try {
                const textoClp = await navigator.clipboard.readText()
                setInput(textoClp)
            } catch (e) {
                console.error("Erro ao ler a área de transferência:", e)
            }
        },
        executarPrompt: () => {
            app.executarPrompt?.()
        },
    }), [app, setInput])

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault()
            app.executarPrompt?.()
        }
    }
    const anonimizar = (texto: string): string => {
        const match = texto.match(/Id:\s+([^,]+),\s*\d+\s*(?:anos?|mes(?:es)?|m[eê]s|dias?)/i)
        if (!match) return texto
        const nome = match[1].trim()
        if (!nome || nome.length < 3) return texto
        const escaped = nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        return texto.replace(new RegExp(escaped, "gi"), "[Nome do Paciente]")
    }

    const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        e.preventDefault()
        const texto = e.clipboardData.getData("text/plain")
        const anonimizado = anonimizar(texto)
        document.execCommand("insertText", false, anonimizado)
    }
    const totalInput = input.length

    return (
        <div
            className="framer-arrumador-entrada"
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                boxSizing: "border-box",
            }}
        >
            <style>{`
                .framer-arrumador-entrada {
                    --textarea-bg: var(--surface);
                    --textarea-border: var(--border);
                    --textarea-text: var(--text);
                    --textarea-focus: var(--accent);
                    --textarea-placeholder: var(--text-placeholder);
                    --counter-bg: var(--overlay-strong);
                    --counter-text: var(--text-muted);
                    --counter-warn: var(--danger);
                }

                .framer-custom-textarea {
                    width: 100% !important;
                    height: 100% !important;
                    background: var(--textarea-bg) !important;
                    border: 1px solid var(--textarea-border) !important;
                    border-radius: var(--radius-lg) !important;
                    padding: 16px !important;
                    font-size: var(--text-md) !important;
                    line-height: var(--leading-relaxed) !important;
                    color: var(--textarea-text) !important;
                    outline: none !important;
                    box-sizing: border-box !important;
                    font-family: var(--font-sans) !important;
                    resize: none !important;
                    overflow-y: auto !important;
                    transition: var(--transition-colors);
                }
                .framer-custom-textarea:focus { border-color: var(--text-strong) !important; }
                .framer-custom-textarea::placeholder { color: var(--textarea-placeholder) !important; font-style: italic !important; }
                
                .framer-arrumador-entrada .framer-counter-tag {
                    position: absolute !important;
                    bottom: 12px !important;
                    right: 14px !important;
                    font-size: var(--text-2xs) !important;
                    color: var(--counter-text) !important;
                    background: var(--counter-bg) !important;
                    padding: 2px 6px !important;
                    border-radius: var(--radius-sm) !important;
                    pointer-events: none !important;
                    z-index: var(--z-sticky) !important;
                    font-family: var(--font-sans) !important;
                    transition: var(--transition-colors);
                }
                .framer-arrumador-entrada .framer-counter-tag.warn { color: var(--counter-warn) !important; font-weight: var(--fw-semibold) !important; }
            `}</style>
            <textarea
                className="framer-custom-textarea"
                placeholder="cole aqui o prontuário feio"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPaste={handlePaste}
                onKeyDown={handleKeyDown}
                disabled={isStreaming}
            />
            <div
                className={`framer-counter-tag ${totalInput > 4000 ? "warn" : ""}`}
            >
                {totalInput.toLocaleString("pt-BR")} caract
            </div>
        </div>
    )
})

export default FormularioInput
