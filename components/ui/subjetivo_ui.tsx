import * as React from "react"
import { MOTIVO_VAZIO, SUBJETIVO_VAZIO, compositarSubjetivo, parseSubjetivo, type Subjetivo } from "../../lib/subjetivo"
import { CaixaParagrafos } from "./caixa_paragrafos"

const estiloRotuloCampo: React.CSSProperties = {
    fontSize: "var(--text-2xs)",
    fontWeight: 600,
    color: "var(--editor-text)",
    fontFamily: 'var(--font-sans)',
}

const estiloCampo = {
    fontSize: "15px",
    fontFamily: 'var(--font-sans)',
    color: "var(--editor-text)",
    background: "var(--editor-bg)",
    border: "1px solid var(--editor-border)",
    borderRadius: "var(--radius-sm)",
    padding: "6px 8px",
    width: "100%",
    boxSizing: "border-box",
} as React.CSSProperties

const estiloBotao: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    minHeight: "40px",
    padding: "8px 12px",
    borderRadius: "var(--radius-sm)",
    border: "1px dashed var(--editor-border)",
    background: "transparent",
    color: "var(--meta-text)",
    fontSize: "var(--text-xs)",
    fontWeight: 600,
    fontFamily: 'var(--font-sans)',
    cursor: "pointer",
}

export interface SubjetivoFormProps {
    value: string
    onChange: (v: string) => void
    onMotivoBlur?: () => void
}

/* Each motivo is a numbered first-level item of Subjetivo: a single-line title
   plus the text box on the second level. "Adicionar motivo" appends another
   pair, and numbering is re-derived on every compose. */
export function SubjetivoForm({ value, onChange, onMotivoBlur }: SubjetivoFormProps) {
    const [campos, setCampos] = React.useState<Subjetivo>(SUBJETIVO_VAZIO)
    const [hoverMotivo, setHoverMotivo] = React.useState<number | null>(null)
    const emitidoRef = React.useRef<string | null>(null)
    const motivoSaiuRef = React.useRef(false)

    React.useEffect(() => {
        if (emitidoRef.current === value) return
        emitidoRef.current = value
        setCampos(parseSubjetivo(value))
    }, [value])

    const aplicar = React.useCallback((proximo: Subjetivo) => {
        setCampos(proximo)
        const texto = compositarSubjetivo(proximo)
        emitidoRef.current = texto
        onChange(texto)
    }, [onChange])

    const alterarAcompanhante = React.useCallback((novo: string) => {
        aplicar({ ...campos, acompanhante: novo })
    }, [aplicar, campos])

    const alterarMotivo = React.useCallback((indice: number, chave: "motivo" | "texto", novo: string) => {
        const motivos = campos.motivos.map((m, i) => (i === indice ? { ...m, [chave]: novo } : m))
        aplicar({ ...campos, motivos })
    }, [aplicar, campos])

    const adicionarMotivo = React.useCallback(() => {
        aplicar({ ...campos, motivos: [...campos.motivos, { ...MOTIVO_VAZIO }] })
    }, [aplicar, campos])

    const removerMotivo = React.useCallback((indice: number) => {
        const motivos = campos.motivos.filter((_, i) => i !== indice)
        setHoverMotivo(null)
        aplicar({ ...campos, motivos: motivos.length ? motivos : [{ ...MOTIVO_VAZIO }] })
    }, [aplicar, campos])

    const handleAcompanhante = (e: React.ChangeEvent<HTMLInputElement>) => alterarAcompanhante(e.target.value)
    const handleMotivo = (indice: number) => (e: React.ChangeEvent<HTMLInputElement>) => alterarMotivo(indice, "motivo", e.target.value)
    const handleTexto = (indice: number) => (valor: string) => alterarMotivo(indice, "texto", valor)

    const aoSairDoMotivo = () => {
        if (motivoSaiuRef.current) return
        motivoSaiuRef.current = true
        if (onMotivoBlur) onMotivoBlur()
    }

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "10px 0 12px 0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ ...estiloRotuloCampo, color: "var(--meta-text)", flexShrink: 0 }}>Acompanhante</span>
                <input
                    data-acompanhante="acompanhante"
                    value={campos.acompanhante}
                    onChange={handleAcompanhante}
                    style={{ ...estiloCampo, width: "auto", flex: "1 1 0", minWidth: 0 }}
                />
            </div>

            {campos.motivos.map((motivo, i) => {
                const deletavel = campos.motivos.length > 1 || motivo.motivo.trim() !== "" || motivo.texto.trim() !== ""
                const hovering = deletavel && hoverMotivo === i
                return (
                    <div key={i} style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            <div style={{ position: "relative", flex: "1 1 0", minWidth: 0 }}>
                                <button
                                    type="button"
                                    disabled={!deletavel}
                                    onMouseEnter={() => deletavel && setHoverMotivo(i)}
                                    onMouseLeave={() => setHoverMotivo(prev => (prev === i ? null : prev))}
                                    onFocus={() => setHoverMotivo(i)}
                                    onBlur={() => setHoverMotivo(prev => (prev === i ? null : prev))}
                                    onClick={() => removerMotivo(i)}
                                    title={deletavel ? "Clique para excluir motivo" : undefined}
                                    aria-label={deletavel ? `Excluir motivo ${i + 1}` : undefined}
                                    style={{
                                        position: "absolute", left: "-10px", top: "50%", transform: "translateY(-50%)",
                                        width: "40px", height: "40px", display: "flex", alignItems: "center", justifyContent: "center",
                                        padding: 0, border: "none", borderRadius: "var(--radius-sm)", background: "transparent", opacity: 1,
                                        fontSize: "var(--text-xs)", fontWeight: 600,
                                        color: hovering ? "var(--danger)" : "var(--meta-text)",
                                        fontFamily: 'var(--font-sans)',
                                        cursor: deletavel ? "pointer" : "default", userSelect: "none",
                                        transition: "var(--transition-colors)", zIndex: 1,
                                    }}
                                >
                                    {hovering ? (
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
                                    ) : `${i + 1}.`}
                                </button>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ position: "absolute", left: "27px", top: "50%", transform: "translateY(-50%)", color: "var(--accent)", pointerEvents: "none" }}><path d="M10 7C7 7 5 9.2 5 12v4h5v-5H7.6C7.8 9.7 8.8 8.9 10 8.9V7zm9 0c-3 0-5 2.2-5 5v4h5v-5h-2.4c.2-1.3 1.2-2.1 2.4-2.1V7z" /></svg>
                                <input
                                    data-motivo={i}
                                    value={motivo.motivo}
                                    onChange={handleMotivo(i)}
                                    onBlur={i === 0 ? aoSairDoMotivo : undefined}
                                    placeholder="motivo da consulta"
                                    style={{ ...estiloCampo, paddingLeft: "46px", paddingRight: "27px", outline: "none" }}
                                />
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ position: "absolute", right: "9px", top: "50%", transform: "translateY(-50%) rotate(180deg)", color: "var(--accent)", pointerEvents: "none" }}><path d="M10 7C7 7 5 9.2 5 12v4h5v-5H7.6C7.8 9.7 8.8 8.9 10 8.9V7zm9 0c-3 0-5 2.2-5 5v4h5v-5h-2.4c.2-1.3 1.2-2.1 2.4-2.1V7z" /></svg>
                            </div>
                        </div>
                        <div>
                            <CaixaParagrafos
                                dados={{ "data-texto": String(i) }}
                                value={motivo.texto}
                                onChange={handleTexto(i)}
                            />
                        </div>
                    </div>
                )
            })}

            <button type="button" onClick={adicionarMotivo} style={estiloBotao}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14" /><path d="M5 12h14" /></svg>
                Adicionar motivo
            </button>
        </div>
    )
}
