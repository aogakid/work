import * as React from "react"
import { escreverClipboard } from "../../lib/clipboard"

/* Botão de copiar único das ferramentas (auditoria 2026-12-28, item 7):
   usa o fallback de lib/clipboard e mostra sucesso E erro de forma visível,
   pra ninguém colar conteúdo antigo no prontuário achando que copiou. */

type Estado = "idle" | "ok" | "erro"

export interface BotaoCopiarProps {
    /** Texto a copiar, ou função que o monta na hora do clique. */
    texto: string | (() => string)
    rotulo?: string
    style?: React.CSSProperties
    className?: string
    title?: string
    ariaLabel?: string
    /** Chamado após a tentativa, com o resultado. */
    onResultado?: (ok: boolean) => void
}

export function BotaoCopiar({
    texto,
    rotulo = "copiar",
    style,
    className,
    title,
    ariaLabel,
    onResultado,
}: BotaoCopiarProps) {
    const [estado, setEstado] = React.useState<Estado>("idle")
    const timerRef = React.useRef<number | null>(null)

    React.useEffect(
        () => () => {
            if (timerRef.current) window.clearTimeout(timerRef.current)
        },
        []
    )

    const vazio = typeof texto === "string" && !texto.trim()

    const aoClicar = async () => {
        const conteudo = typeof texto === "function" ? texto() : texto
        if (!conteudo.trim()) {
            setEstado("erro")
            onResultado?.(false)
            return
        }
        const ok = await escreverClipboard(conteudo)
        setEstado(ok ? "ok" : "erro")
        onResultado?.(ok)
        if (timerRef.current) window.clearTimeout(timerRef.current)
        timerRef.current = window.setTimeout(() => setEstado("idle"), ok ? 2000 : 4000)
    }

    const rotuloAtual =
        estado === "ok" ? "copiado ✓" : estado === "erro" ? "erro ao copiar" : rotulo

    return (
        <button
            type="button"
            onClick={aoClicar}
            disabled={vazio}
            title={title}
            aria-label={ariaLabel ?? rotulo}
            className={className}
            style={{
                cursor: vazio ? "not-allowed" : "pointer",
                opacity: vazio ? 0.5 : 1,
                ...(estado === "erro"
                    ? { color: "var(--danger, #dc2626)", borderColor: "var(--danger, #dc2626)" }
                    : null),
                ...style,
            }}
        >
            {rotuloAtual}
            <span aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>
                {estado === "ok" ? "copiado" : estado === "erro" ? "erro ao copiar" : ""}
            </span>
        </button>
    )
}
