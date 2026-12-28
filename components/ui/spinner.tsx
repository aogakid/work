import * as React from "react"

/* Spinner único de carregamento (chunk de ferramenta lazy e fetch de
   dados). Mesmo desenho dos que já existiam soltos na escala e no
   calendar: anel de 28px, borda sutil, topo na cor de acento.
   Sem texto visível — o rótulo vai só no aria-label. */

export interface SpinnerProps {
    rotulo?: string
    style?: React.CSSProperties
}

export function Spinner(props: SpinnerProps) {
    return (
        <div
            className="spinner-area"
            role="status"
            aria-busy="true"
            aria-label={props.rotulo || "Carregando"}
            style={props.style}
        >
            <span className="spinner-anel" aria-hidden="true" />
        </div>
    )
}

export default Spinner
