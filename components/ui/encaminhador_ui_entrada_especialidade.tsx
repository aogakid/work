import * as React from "react"
import { forwardRef, useImperativeHandle } from "react"
import { useEncaminha } from "../contexts/AppContext"

export interface EncaminhaEspecialidadeActions {
    executarEncaminhamento(): void
}

const EncaminhaEspecialidade = forwardRef<EncaminhaEspecialidadeActions>(function EncaminhaEspecialidade(_props, ref) {
    const enc = useEncaminha()
    const [specialty, setSpecialty] = React.useState("")

    React.useEffect(() => {
        enc.especialidade = specialty
        enc.setEspecialidade = setSpecialty

        const lidarComExecutarOuvinte = () => {
            enc.executarEncaminhamento?.()
        }
        window.addEventListener("framerExecutarEncaminhaEspecialidade", lidarComExecutarOuvinte)

        return () => {
            window.removeEventListener("framerExecutarEncaminhaEspecialidade", lidarComExecutarOuvinte)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [specialty, enc])

    // Expose actions via useImperativeHandle
    useImperativeHandle(ref, () => ({
        executarEncaminhamento: () => {
            enc.executarEncaminhamento?.()
        },
    }), [enc])

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault()
            enc.executarEncaminhamento?.()
        }
    }

    return (
        <div className="framer-specialty-row">
            <style>{`
                .framer-specialty-row {
                    --specialty-bg: var(--surface);
                    --specialty-border: var(--border);
                    --specialty-shadow: var(--shadow-md);
                    --specialty-label-bg: var(--surface-sunken);
                    --specialty-label-text: var(--text-muted);
                    --specialty-input-text: var(--text);
                    --specialty-placeholder: var(--text-placeholder);
                    display: flex !important;
                    align-items: stretch !important;
                    width: 100% !important;
                    height: 100% !important;
                    background: var(--specialty-bg) !important;
                    border: 1px solid var(--specialty-border) !important;
                    border-radius: var(--radius-md) !important;
                    box-shadow: var(--specialty-shadow) !important;
                    overflow: hidden !important;
                    box-sizing: border-box !important;
                    transition: var(--transition-colors), box-shadow var(--duration-fast) var(--ease-out);
                }
                .framer-specialty-label {
                    padding: 0 14px !important;
                    font-size: var(--text-2xs) !important;
                    letter-spacing: .08em !important;
                    color: var(--specialty-label-text) !important;
                    text-transform: uppercase !important;
                    background: var(--specialty-label-bg) !important;
                    border-right: 1px solid var(--specialty-border) !important;
                    display: flex !important;
                    align-items: center !important;
                    white-space: nowrap !important;
                    user-select: none !important;
                    font-family: var(--font-sans) !important;
                    transition: var(--transition-colors);
                }
                .framer-specialty-input {
                    flex: 1 !important;
                    padding: 12px 14px !important;
                    border: none !important;
                    outline: none !important;
                    font-family: var(--font-sans) !important;
                    font-size: var(--text-md) !important;
                    color: var(--specialty-input-text) !important;
                    background: transparent !important;
                    transition: color var(--duration-fast) var(--ease-out);
                }
                .framer-specialty-input::placeholder { color: var(--specialty-placeholder) !important; font-style: italic !important; }
            `}</style>
            <span className="framer-specialty-label">Para:</span>
            <input
                className="framer-specialty-input"
                type="text"
                placeholder="psicologia, cardio, tc de crânio…"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                onKeyDown={handleKeyDown}
            />
        </div>
    )
})

export default EncaminhaEspecialidade
