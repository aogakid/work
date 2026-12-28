import * as React from "react"
import { useEffect, useId, useState } from "react"
import type { Mes } from "../../lib/escala/tipos"
import { DIAS_SEMANA, rotuloDiaSemana } from "../../lib/escala/tipos"
import type { ContagemTurno, SituacaoSlot } from "../../lib/escala/consultas"
import { useDialogAccessibility } from "../../lib/use-dialog-accessibility"

/* ── Ícones ────────────────────────────────────────────────────────── */

export type NomeIcone =
    | "calendario"
    | "local"
    | "relogio"
    | "pessoa"
    | "check"
    | "alerta"
    | "copiar"
    | "fechar"
    | "salvar"
    | "trocar"
    | "mais"
    | "seta-esquerda"
    | "seta-direita"
    | "chevron-baixo"
    | "busca"
    | "predio"
    | "lista"
    | "sincronizar"
    | "download"
    | "imprimir"
    | "cadeado"
    | "cadeado-aberto"
    | "mais-vertical"
    | "fechar-x"

interface PropsIcone {
    nome: NomeIcone
    tamanho?: number
}

export function Icone({ nome, tamanho = 16 }: PropsIcone) {
    const comum = {
        width: tamanho,
        height: tamanho,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.8,
        strokeLinecap: "round" as const,
        strokeLinejoin: "round" as const,
        "aria-hidden": true,
    }
    if (nome === "calendario") {
        return <svg {...comum}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>
    }
    if (nome === "chevron-baixo") {
        return <svg {...comum}><path d="m6 9 6 6 6-6" /></svg>
    }
    if (nome === "local") {
        return <svg {...comum}><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>
    }
    if (nome === "relogio") {
        return <svg {...comum}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
    }
    if (nome === "pessoa") {
        return <svg {...comum}><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></svg>
    }
    if (nome === "check") {
        return <svg {...comum}><path d="m4.5 12.5 5 5 10-11" /></svg>
    }
    if (nome === "alerta") {
        return <svg {...comum}><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 9v5" /><circle cx="12" cy="17" r="0.6" fill="currentColor" /></svg>
    }
    if (nome === "copiar") {
        return <svg {...comum}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
    }
    if (nome === "fechar") {
        return <svg {...comum}><path d="m5 5 14 14M19 5 5 19" /></svg>
    }
    if (nome === "salvar") {
        return <svg {...comum}><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" /></svg>
    }
    if (nome === "trocar") {
        return <svg {...comum}><path d="M4 8h13m0 0-3-3m3 3-3 3M20 16H7m0 0 3-3m-3 3 3 3" /></svg>
    }
    if (nome === "mais") {
        return <svg {...comum}><path d="M12 5v14M5 12h14" /></svg>
    }
    if (nome === "seta-esquerda") {
        return <svg {...comum}><path d="m15 5-7 7 7 7" /></svg>
    }
    if (nome === "seta-direita") {
        return <svg {...comum}><path d="m9 5 7 7-7 7" /></svg>
    }
    if (nome === "busca") {
        return <svg {...comum}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
    }
    if (nome === "predio") {
        return <svg {...comum}><path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M2 21h20M8 8h3M8 12h3M8 16h3" /></svg>
    }
    if (nome === "lista") {
        return <svg {...comum}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" fill="currentColor" /><circle cx="4.5" cy="12" r="1" fill="currentColor" /><circle cx="4.5" cy="18" r="1" fill="currentColor" /></svg>
    }
    if (nome === "download") {
        return <svg {...comum}><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
    }
    if (nome === "imprimir") {
        return <svg {...comum}><path d="M7 9V4h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" /><rect x="7" y="14" width="10" height="6" rx="1" /></svg>
    }
    if (nome === "cadeado") {
        return <svg {...comum}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
    }
    if (nome === "cadeado-aberto") {
        return <svg {...comum}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.6-1.7" /></svg>
    }
    if (nome === "mais-vertical") {
        return <svg {...comum}><circle cx="12" cy="5" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="19" r="1.2" fill="currentColor" /></svg>
    }
    if (nome === "fechar-x") {
        return <svg {...comum}><path d="M6 6 18 18M18 6 6 18" /></svg>
    }
    return <svg {...comum}><path d="M20 11a8 8 0 1 0-2.3 6.3" /><path d="M20 5v6h-6" /></svg>
}

/* ── Chip e situações ──────────────────────────────────────────────── */

export type TomChip = "neutro" | "acento" | "ok" | "atencao" | "perigo" | "roxo" | "forte" | "r1" | "r2" | "r3"

interface PropsChip {
    children: React.ReactNode
    tom?: TomChip
    longo?: boolean
    titulo?: string
}

export function Chip({ children, tom = "neutro", longo = false, titulo }: PropsChip) {
    const classeTom = tom === "neutro" ? "" : ` escala-chip-${tom}`
    const classeLongo = longo ? " escala-chip-longo" : ""
    return <span className={`escala-chip${classeTom}${classeLongo}`} title={titulo}>{children}</span>
}

const SITUACAO_ROTULO: Record<SituacaoSlot, string> = {
    livre: "Livre",
    parcial: "Com vaga",
    cheio: "Completo",
    indisponivel: "Indisponível",
}

export function SituacaoChip({ situacao }: { situacao: SituacaoSlot }) {
    return <span className="escala-situacao" data-situacao={situacao}>{SITUACAO_ROTULO[situacao]}</span>
}

/* ── Medidor de capacidade ─────────────────────────────────────────── */

export function MedidorCapacidade({ ocupadas, capacidade, situacao }: {
    ocupadas: number
    capacidade: number
    situacao: SituacaoSlot
}) {
    const preenchido = capacidade > 0 ? Math.min(100, Math.round((ocupadas / capacidade) * 100)) : 0
    return (
        <div className="escala-medidor" data-situacao={situacao}>
            {situacao !== "indisponivel" ? (
                <div className="escala-medidor-trilha" role="img" aria-label={`${ocupadas} de ${capacidade} vagas preenchidas`}>
                    <div className="escala-medidor-preenchimento" style={{ width: `${preenchido}%` }} />
                </div>
            ) : null}
            <span className="escala-medidor-texto">
                {situacao === "indisponivel" ? "fechado" : `${ocupadas}/${capacidade}`}
            </span>
        </div>
    )
}

/* ── Navegação de mês ──────────────────────────────────────────────── */

function rotuloCurtoMes(mes: Mes): string {
    const partes = mes.rotulo.split("/")
    const nome = (partes[0] || "").slice(0, 3)
    const ano = partes[1] || String(mes.ano).slice(2)
    return `${nome}/${ano}`
}

export function NavegadorMes({ mes, meses, onSelecionarMes, onAnterior, onProximo, extra, onAlternarFechamentoMes }: {
    mes: Mes
    meses?: Mes[]
    onSelecionarMes?: (mesId: string) => void
    onAnterior: () => void
    onProximo: () => void
    extra?: React.ReactNode
    onAlternarFechamentoMes?: (mes: Mes) => void
}) {
    const temFaixa = Boolean(meses && meses.length > 0 && onSelecionarMes)
    const [menuAberto, setMenuAberto] = useState(false)
    const [confirmando, setConfirmando] = useState(false)
    const mesFechado = mes.estado === "closed"

    useEffect(() => {
        if (!menuAberto) return
        const aoTeclar = (evento: KeyboardEvent) => {
            if (evento.key === "Escape") {
                setMenuAberto(false)
                setConfirmando(false)
            }
        }
        window.addEventListener("keydown", aoTeclar)
        return () => window.removeEventListener("keydown", aoTeclar)
    }, [menuAberto])

    const fecharMenu = () => {
        setMenuAberto(false)
        setConfirmando(false)
    }
    const alternarMenu = () => {
        setMenuAberto((atual) => !atual)
        setConfirmando(false)
    }
    const confirmarFechamento = () => {
        if (!onAlternarFechamentoMes) return
        onAlternarFechamentoMes(mes)
        fecharMenu()
    }
    const pedirConfirmacao = () => setConfirmando(true)

    return (
        <div className="escala-navegacao-mes">
            <div className={`escala-navegacao-setas${temFaixa ? " escala-navegacao-so-mobile" : ""}`}>
                <button type="button" className="escala-botao escala-botao-icone escala-botao-pequeno" onClick={onAnterior} aria-label="Mês anterior" title="Mês anterior">
                    <Icone nome="seta-esquerda" tamanho={15} />
                </button>
                <div className="escala-navegacao-titulo">
                    <h3 className="escala-navegacao-mes-nome">
                        {mes.rotulo}{mesFechado ? " (fechado)" : ""}
                    </h3>
                </div>
                <button type="button" className="escala-botao escala-botao-icone escala-botao-pequeno" onClick={onProximo} aria-label="Próximo mês" title="Próximo mês">
                    <Icone nome="seta-direita" tamanho={15} />
                </button>
            </div>
            {temFaixa && meses && onSelecionarMes ? (
                <nav className="escala-faixa-meses" aria-label="Selecionar mês">
                    {meses.map((item) => {
                        const ativo = item.id === mes.id
                        const fechadoItem = item.estado === "closed"
                        return (
                            <button
                                key={item.id}
                                type="button"
                                className={`escala-mes-botao${fechadoItem ? " escala-mes-botao-fechado" : ""}`}
                                aria-current={ativo ? "true" : undefined}
                                title={fechadoItem ? `${item.rotulo} (fechado)` : item.rotulo}
                                onClick={() => onSelecionarMes(item.id)}
                            >
                                {fechadoItem ? <Icone nome="cadeado" tamanho={11} /> : null}
                                {rotuloCurtoMes(item)}
                            </button>
                        )
                    })}
                </nav>
            ) : null}
            {extra || onAlternarFechamentoMes ? (
                <div className="escala-linha">
                    {extra}
                    {onAlternarFechamentoMes ? (
                        <div className="escala-menu-mes">
                            <button
                                type="button"
                                className="escala-botao escala-botao-icone escala-botao-pequeno"
                                aria-label={`Opções de ${mes.rotulo}`}
                                aria-expanded={menuAberto}
                                title={`Opções de ${mes.rotulo}`}
                                onClick={alternarMenu}
                            >
                                <Icone nome="mais-vertical" tamanho={15} />
                            </button>
                            {menuAberto ? (
                                <>
                                    <div className="escala-popover-fundo" onClick={fecharMenu} />
                                    <div className="escala-menu-mes-popover" role="menu" aria-label={`Ações para ${mes.rotulo}`}>
                                        <span className="escala-menu-mes-cabecalho">
                                            {mes.rotulo}{mesFechado ? " · fechado" : " · aberto"}
                                        </span>
                                        {!confirmando ? (
                                            <button
                                                type="button"
                                                role="menuitem"
                                                className={`escala-menu-mes-item${mesFechado ? "" : " escala-menu-mes-item-perigo"}`}
                                                onClick={pedirConfirmacao}
                                            >
                                                <Icone nome={mesFechado ? "cadeado-aberto" : "cadeado"} tamanho={14} />
                                                {mesFechado ? `Reabrir ${mes.rotulo}` : `Fechar ${mes.rotulo}`}
                                            </button>
                                        ) : (
                                            <div className="escala-menu-mes-confirmar">
                                                <span className="escala-texto-mini">
                                                    {mesFechado ? `Reabrir ${mes.rotulo}?` : `Fechar ${mes.rotulo}?`}
                                                </span>
                                                <div className="escala-linha">
                                                    <button type="button" className="escala-botao escala-botao-pequeno" onClick={fecharMenu}>Cancelar</button>
                                                    <button
                                                        type="button"
                                                        className={`escala-botao escala-botao-pequeno ${mesFechado ? "escala-botao-primario" : "escala-botao-perigo"}`}
                                                        onClick={confirmarFechamento}
                                                    >
                                                        {mesFechado ? "Reabrir" : "Fechar"}
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            ) : null}
        </div>
    )
}

/* ── Grade dia × turno ─────────────────────────────────────────────── */

export function GradeSemana({ contagens, selecionados, onAlternar, interativo = true }: {
    contagens: ContagemTurno[]
    selecionados: string[]
    onAlternar: (chave: string) => void
    interativo?: boolean
}) {
    const porChave = new Map(contagens.map((item) => [item.chave, item]))
    const manha = DIAS_SEMANA.map((_, indice) => porChave.get(`${indice + 1}-morning`))
    const tarde = DIAS_SEMANA.map((_, indice) => porChave.get(`${indice + 1}-afternoon`))

    const celula = (item: ContagemTurno | undefined) => {
        if (!item) return <div />
        const ativo = selecionados.includes(item.chave)
        const rotulo = `${rotuloDiaSemana(item.dia)}, ${item.turno === "morning" ? "manhã" : "tarde"}: ${item.livres} ambulatório(s) com vaga`
        if (!interativo) {
            return (
                <div className="escala-celula-turno" title={rotulo} aria-label={rotulo}>
                    <span className="escala-celula-turno-numero">{item.livres}</span>
                    <span className="escala-celula-turno-rotulo">{item.livres === 1 ? "vaga" : "vagas"}</span>
                </div>
            )
        }
        return (
            <button
                type="button"
                className="escala-celula-turno"
                aria-pressed={ativo}
                aria-label={rotulo}
                title={rotulo}
                onClick={() => onAlternar(item.chave)}
            >
                <span className="escala-celula-turno-numero">{item.livres}</span>
                <span className="escala-celula-turno-rotulo">{item.livres === 1 ? "vaga" : "vagas"}</span>
            </button>
        )
    }

    return (
        <div>
            <div className="escala-grade-semana" role="group" aria-label="Filtrar por dia da semana e turno">
                <div className="escala-grade-semana-canto" />
                {DIAS_SEMANA.map((dia) => (
                    <div key={dia} className="escala-grade-semana-cabecalho">{dia.slice(0, 3)}</div>
                ))}
                <div className="escala-grade-semana-lateral">manhã</div>
                {manha.map((item, indice) => <React.Fragment key={`m-${indice}`}>{celula(item)}</React.Fragment>)}
                <div className="escala-grade-semana-lateral">tarde</div>
                {tarde.map((item, indice) => <React.Fragment key={`t-${indice}`}>{celula(item)}</React.Fragment>)}
            </div>
        </div>
    )
}

/* ── Diálogo ───────────────────────────────────────────────────────── */

export function Dialogo({ titulo, descricao, children, rodape, largo = false, onFechar }: {
    titulo: string
    descricao?: string
    children: React.ReactNode
    rodape?: React.ReactNode
    largo?: boolean
    onFechar: () => void
}) {
    const id = useId()
    const referencia = useDialogAccessibility<HTMLDivElement>(true, onFechar)

    const fecharNoFundo = (evento: React.MouseEvent<HTMLDivElement>) => {
        if (evento.target === evento.currentTarget) onFechar()
    }

    return (
        <div className="escala-scrim" onMouseDown={fecharNoFundo}>
            <div
                ref={referencia}
                className={`escala-modal${largo ? " escala-modal-largo" : ""}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby={id}
                tabIndex={-1}
            >
                <div className="escala-modal-cabecalho">
                    <div className="escala-modal-titulo">
                        <h2 id={id}>{titulo}</h2>
                        {descricao ? <p>{descricao}</p> : null}
                    </div>
                    <button type="button" className="escala-botao escala-botao-fantasma escala-botao-icone escala-botao-pequeno" onClick={onFechar} aria-label="Fechar">
                        <Icone nome="fechar" tamanho={16} />
                    </button>
                </div>
                <div className="escala-modal-corpo">{children}</div>
                {rodape ? <div className="escala-modal-rodape">{rodape}</div> : null}
            </div>
        </div>
    )
}

/* ── Estados vazios e avisos ───────────────────────────────────────── */

export function Vazio({ titulo, texto }: { titulo: string; texto: string }) {
    return (
        <div className="escala-vazio">
            <Icone nome="calendario" tamanho={22} />
            <p className="escala-vazio-titulo">{titulo}</p>
            <p className="escala-vazio-texto">{texto}</p>
        </div>
    )
}

export function Aviso({ tom, children }: { tom: "erro" | "ok" | "neutro"; children: React.ReactNode }) {
    return <div className={`escala-aviso escala-aviso-${tom}`} role={tom === "erro" ? "alert" : "status"}>{children}</div>
}

export function Kpi({ valor, rotulo, ajuda, tom }: {
    valor: React.ReactNode
    rotulo: string
    ajuda?: string
    tom?: "ok" | "atencao" | "perigo"
}) {
    return (
        <div className="escala-kpi" data-tom={tom}>
            <span className="escala-kpi-valor">{valor}</span>
            <span className="escala-kpi-rotulo">{rotulo}</span>
            {ajuda ? <span className="escala-kpi-ajuda">{ajuda}</span> : null}
        </div>
    )
}

/* ── Campo rotulado ────────────────────────────────────────────────── */

export function Campo({ rotulo, children, dica }: { rotulo: string; children: React.ReactNode; dica?: string }) {
    return (
        <label className="escala-campo-grupo">
            <span className="escala-campo-rotulo">{rotulo}</span>
            {children}
            {dica ? <span className="escala-campo-dica">{dica}</span> : null}
        </label>
    )
}
