import * as React from "react"
import { useEffect, useRef, useState } from "react"
import { escreverClipboard } from "../../lib/clipboard"
import { exportarCsv } from "../../lib/escala/csv"
import type { AcervoEscala, Alocacao, CatalogoItem, Cohort, Mes, PedidoTroca, Residente, Slot, StatusResidente, TipoServico } from "../../lib/escala/tipos"
import {
    COHORT_ROTULO,
    STATUS_ROTULO,
    TIPO_ROTULO,
    TROCA_ROTULO,
    anoResidencia,
    compararMeses,
    nomeCurto,
    nomeResidenteLista,
    rotuloDiaSemana,
    rotuloTurno,
} from "../../lib/escala/tipos"
import type { AcoesEscala, DadosNovoResidente, DadosNovoSlot, FalhaGravacao } from "../../lib/escala/estado"
import type { InconsistenciaNome, LinhaNaoAlocado, OcupacaoSlot, PendenciaRequisito, SituacaoSlot } from "../../lib/escala/consultas"
import {
    MOTIVO_NAO_ALOCADO_ROTULO,
    areaCorresponde,
    avisosDeAlocacao,
    contagensPorTurno,
    descricaoPedido,
    inconsistenciasGlobais,
    naoAlocadosNoMes,
    normalizarBusca,
    ocupacaoDoMes,
    agruparOcupacoesPorDiaTurno,
    podeAprovarTroca,
    requisitosDoResidente,
    resumoControle,
    resumoDoMes,
    slotCombinaBusca,
    statusDoResidente,
} from "../../lib/escala/consultas"
import {
    Aviso,
    Campo,
    Chip,
    Dialogo,
    GradeSemana,
    Icone,
    Kpi,
    MedidorCapacidade,
    NavegadorMes,
    SituacaoChip,
    Vazio,
} from "./comum"
import { TabelaEscala } from "./tabela-escala"

export type AbaCoordenacao = "tabela" | "pendencias" | "nao-alocados" | "inconsistencias" | "trocas" | "ambulatorios" | "catalogo" | "registro" | "controle" | "auditoria"

interface PropsPainelCoordenacao {
    acervo: AcervoEscala
    mesId: string
    setMesId: (id: string) => void
    aba: AbaCoordenacao
    setAba: (aba: AbaCoordenacao) => void
    acoes: AcoesEscala
    falhas: FalhaGravacao[]
    onVerResidente: (residenteId: string) => void
}

const PALETA_LOCAL = [
    { claro: "#2563eb", escuro: "#60a5fa" }, { claro: "#0891b2", escuro: "#22d3ee" },
    { claro: "#0d9488", escuro: "#2dd4bf" }, { claro: "#16a34a", escuro: "#4ade80" },
    { claro: "#65a30d", escuro: "#a3e635" }, { claro: "#ca8a04", escuro: "#facc15" },
    { claro: "#ea580c", escuro: "#fb923c" }, { claro: "#dc2626", escuro: "#f87171" },
    { claro: "#db2777", escuro: "#f472b6" }, { claro: "#9333ea", escuro: "#c4b5fd" },
    { claro: "#7c3aed", escuro: "#a78bfa" }, { claro: "#475569", escuro: "#94a3b8" },
]

const SITUACAO_CSV_ROTULO: Record<SituacaoSlot, string> = {
    livre: "Livre",
    parcial: "Com vaga",
    cheio: "Completo",
    indisponivel: "Indisponível",
}

/* Status sem alocação no ambulatório, na ordem do seletor do Registro.
   "vacation_rotation" entra porque já existe nos dados e o seletor
   precisa mostrar o valor atual em vez de fingir "sem status". */
const STATUS_SELETOR: StatusResidente[] = [
    "vacation",
    "vacation_rotation",
    "leave",
    "elective",
    "pics_surgery",
    "palliative_care",
    "immersion",
]

const FORMATO_DATA = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
})

function formatarData(iso: string): string {
    const data = new Date(iso)
    if (Number.isNaN(data.getTime())) return iso
    return FORMATO_DATA.format(data)
}

function mesesDaJanela(acervo: AcervoEscala): Mes[] {
    return acervo.meses.filter(anoResidencia).slice().sort(compararMeses)
}

function nomeResidenteSemTurma(residente: Residente, residentes: Residente[]): string {
    return nomeResidenteLista(residente, residentes).replace(/ \([^)]*\)$/, "")
}

function semFiltro(chave: string): void {
    void chave
}

function CampoInline({ valorInicial, ariaLabel, onSalvar, onCancelar }: {
    valorInicial: string
    ariaLabel: string
    onSalvar: (valor: string) => void
    onCancelar: () => void
}) {
    const [valor, setValor] = useState(valorInicial)
    const finalizado = useRef(false)

    const concluir = (salvar: boolean) => {
        if (finalizado.current) return
        finalizado.current = true
        if (salvar) onSalvar(valor)
        else onCancelar()
    }

    const aoTeclar = (evento: React.KeyboardEvent<HTMLInputElement>) => {
        if (evento.key === "Enter") {
            evento.preventDefault()
            concluir(true)
        } else if (evento.key === "Escape") {
            evento.preventDefault()
            concluir(false)
        }
    }

    return (
        <input
            className="escala-campo escala-campo-chip"
            aria-label={ariaLabel}
            autoFocus
            value={valor}
            onChange={(evento) => setValor(evento.target.value)}
            onKeyDown={aoTeclar}
            onBlur={() => concluir(true)}
        />
    )
}

/* ── Pendências ──────────────────────────────────────────────────────── */

function Pendencias({ acervo, mesId, falhas, setAba, acoes, onVerResidente }: {
    acervo: AcervoEscala
    mesId: string
    falhas: FalhaGravacao[]
    setAba: (aba: AbaCoordenacao) => void
    acoes: AcoesEscala
    onVerResidente: (residenteId: string) => void
}) {
    const [secao, setSecao] = useState<"trocas" | "nao-alocados" | "inconsistencias">("nao-alocados")
    const trocas = acervo.pedidos.filter((pedido) => pedido.estado === "pending").length
    const inconsistencias = inconsistenciasGlobais(acervo).total

    return (
        <div className="escala-conteudo">
            {falhas.length > 0 ? (
                <Aviso tom="erro">{falhas.length} alteraç{falhas.length === 1 ? "ão não foi salva" : "ões não foram salvas"}. Use Recarregar no topo para sincronizar.</Aviso>
            ) : null}
            <nav className="ui-tabs" aria-label="Seções de pendências">
                <button type="button" className="ui-tab" aria-pressed={secao === "nao-alocados"} onClick={() => setSecao("nao-alocados")}>Não alocados</button>
                <button type="button" className="ui-tab" aria-pressed={secao === "trocas"} onClick={() => setSecao("trocas")}>Trocas{ trocas > 0 ? ` (${trocas})` : ""}</button>
                <button type="button" className="ui-tab" aria-pressed={secao === "inconsistencias"} onClick={() => setSecao("inconsistencias")}>Inconsistências{ inconsistencias > 0 ? ` (${inconsistencias})` : ""}</button>
            </nav>
            {secao === "nao-alocados" ? <NaoAlocados acervo={acervo} mesId={mesId} setAba={setAba} onIrParaTrocas={() => setSecao("trocas")} acoes={acoes} onVerResidente={onVerResidente} /> : null}
            {secao === "trocas" ? <FilaTrocas acervo={acervo} acoes={acoes} /> : null}
            {secao === "inconsistencias" ? <Inconsistencias acervo={acervo} acoes={acoes} /> : null}
        </div>
    )
}

/* ── Não alocados ────────────────────────────────────────────────────── */

function LinhaPessoa({ linha, residentes, mostrarMotivo = false, onAlocar, onVerFicha }: {
    linha: LinhaNaoAlocado
    residentes: Residente[]
    mostrarMotivo?: boolean
    onAlocar: (residente: Residente) => void
    onVerFicha: (residente: Residente) => void
}) {
    const pedir = () => onAlocar(linha.residente)
    const verFicha = () => onVerFicha(linha.residente)
    return (
        <li className="escala-linha-pessoa">
            <span className="escala-pessoa-nome">{nomeResidenteSemTurma(linha.residente, residentes)}{linha.residente.variante === "taua" ? " · Tauá" : ""}</span>
            <Chip tom={linha.residente.cohort === "R1" ? "r1" : linha.residente.cohort === "R2" ? "r2" : linha.residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[linha.residente.cohort]}</Chip>
            {mostrarMotivo ? <Chip tom={linha.motivo === "divergente" ? "perigo" : linha.motivo === "unregistered" ? "atencao" : "neutro"}>{MOTIVO_NAO_ALOCADO_ROTULO[linha.motivo]}</Chip> : null}
            {linha.textoOrigem ? <span className="escala-texto-origem">{linha.textoOrigem}</span> : null}
            <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={verFicha}>Ficha</button>
            <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno escala-empurra" onClick={pedir}>
                Alocar
            </button>
        </li>
    )
}

function NaoAlocados({ acervo, mesId, setAba, onIrParaTrocas, acoes, onVerResidente }: {
    acervo: AcervoEscala
    mesId: string
    setAba: (aba: AbaCoordenacao) => void
    onIrParaTrocas?: () => void
    acoes: AcoesEscala
    onVerResidente: (residenteId: string) => void
}) {
    const mes = acervo.meses.find((item) => item.id === mesId) || mesesDaJanela(acervo)[0]
    const resumo = naoAlocadosNoMes(acervo, mes.id)
    const contagens = contagensPorTurno(acervo, mes.id)
    const pendentes = acervo.pedidos.filter((pedido) => pedido.estado === "pending").length
    const [coorte, setCoorte] = useState("todos")
    const [busca, setBusca] = useState("")
    const [alocar, setAlocar] = useState<Residente | null>(null)
    const [mensagem, setMensagem] = useState("")
    const [mensagemComFalhas, setMensagemComFalhas] = useState(false)

    const combina = (linha: LinhaNaoAlocado) => {
        if (coorte !== "todos" && linha.residente.cohort !== coorte) return false
        if (busca.trim()) {
            const alvo = normalizarBusca(busca)
            if (!normalizarBusca(linha.residente.nomeCompleto).includes(alvo)) return false
        }
        return true
    }

    const grupos = resumo.grupos
        .map((grupo) => ({ ...grupo, linhas: grupo.linhas.filter(combina) }))
        .filter((grupo) => grupo.linhas.length > 0)
    const foraDaContagem = resumo.foraDaContagem.filter(combina)

    const abrirAlocacao = (residente: Residente) => {
        setMensagem("")
        setMensagemComFalhas(false)
        setAlocar(residente)
    }

    const concluirAlocacao = (texto: string, comFalhas: boolean) => {
        setAlocar(null)
        setMensagem(texto)
        setMensagemComFalhas(comFalhas)
    }

    const fecharAlocacao = () => setAlocar(null)

    const aoMudarCoorte = (evento: React.ChangeEvent<HTMLSelectElement>) => setCoorte(evento.target.value)
    const aoBuscar = (evento: React.ChangeEvent<HTMLInputElement>) => setBusca(evento.target.value)
    const irParaTrocas = () => {
        if (onIrParaTrocas) {
            onIrParaTrocas()
            return
        }
        setAba("trocas")
    }

    return (
        <div className="escala-conteudo">
            <section className="escala-secao">

                <div className="escala-kpis">
                    <Kpi valor={resumo.exigeAcao} rotulo="exigem ação" tom={resumo.exigeAcao > 0 ? "atencao" : "ok"} />
                    <Kpi valor={`${resumo.total} de ${resumo.denominador}`} rotulo="sem alocação no mês" />
                    <Kpi valor={resumo.divergentes.length} rotulo="divergentes" tom={resumo.divergentes.length > 0 ? "perigo" : "ok"} />
                    <Kpi valor={resumo.foraDaContagem.length} rotulo="R3 e Tauá (separado)" />
                </div>
                {mensagem ? <Aviso tom={mensagemComFalhas ? "erro" : "ok"}>{mensagem}</Aviso> : null}
                {pendentes > 0 ? (
                    <div className="escala-linha">
                        <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={irParaTrocas}>
                            <Icone nome="trocar" tamanho={14} />
                            {pendentes} {pendentes === 1 ? "pedido de troca aguardando" : "pedidos de troca aguardando"} decisão
                        </button>
                    </div>
                ) : null}
            </section>

            <section className="escala-secao">
                <div className="escala-secao-topo">
                    <div className="escala-secao-cabecalho">
                        <h3 className="escala-secao-titulo">Quem está sem ambulatório em {mes.rotulo.toLowerCase()}</h3>
                    </div>
                </div>
                <div className="escala-filtros">
                    <Campo rotulo="Turma">
                        <select className="escala-campo" value={coorte} onChange={aoMudarCoorte}>
                            <option value="todos">Todas</option>
                            <option value="R1">Só R1</option>
                            <option value="R2">Só R2</option>
                            <option value="R3">Só R3</option>
                        </select>
                    </Campo>
                    <Campo rotulo="Buscar por nome">
                        <input className="escala-campo" type="search" data-escala-busca="true" value={busca} onChange={aoBuscar} placeholder="Nome completo" />
                    </Campo>
                </div>

                {grupos.length === 0 && foraDaContagem.length === 0 ? (
                    <Vazio
                        titulo={busca || coorte !== "todos" ? "Nenhum residente com esses filtros" : "Todo mundo alocado"}
                        texto=""
                    />
                ) : null}

                {grupos.length > 0 ? (
                    <div className="escala-grupos">
                        {grupos.map((grupo) => {
                            const classeGrupo = grupo.status === "divergente"
                                ? "escala-grupo escala-grupo-divergente"
                                : grupo.exigeAcao
                                    ? "escala-grupo escala-grupo-acao"
                                    : "escala-grupo"
                            return (
                                <div key={grupo.status} className={classeGrupo}>
                                    <div className="escala-grupo-topo">
                                        <div className="escala-linha">
                                            <h4 className="escala-grupo-titulo">{grupo.rotulo}</h4>
                                            {grupo.exigeAcao ? <Chip tom={grupo.status === "divergente" ? "perigo" : "atencao"}>ação</Chip> : null}
                                        </div>
                                        <span className="escala-grupo-contagem">{grupo.linhas.length}</span>
                                    </div>
                                    <ul className="escala-lista-limpa">
                                        {grupo.linhas.map((linha) => (
                                            <LinhaPessoa key={linha.residente.id} linha={linha} residentes={acervo.residentes} onAlocar={abrirAlocacao} onVerFicha={(residente) => onVerResidente(residente.id)} />
                                        ))}
                                    </ul>
                                </div>
                            )
                        })}
                    </div>
                ) : null}

                {foraDaContagem.length > 0 ? (
                    <div className="escala-grupo">
                        <div className="escala-grupo-topo">
                            <h4 className="escala-grupo-titulo">R3 e Tauá (fora da contagem principal)</h4>
                            <span className="escala-grupo-contagem">{foraDaContagem.length}</span>
                        </div>
                        <ul className="escala-lista-limpa">
                            {foraDaContagem.map((linha) => (
                                <LinhaPessoa key={linha.residente.id} linha={linha} residentes={acervo.residentes} mostrarMotivo onAlocar={abrirAlocacao} onVerFicha={(residente) => onVerResidente(residente.id)} />
                            ))}
                        </ul>
                    </div>
                ) : null}
            </section>

            <section className="escala-secao escala-secao-plana">
                <h3 className="escala-secao-titulo">Vagas por turno</h3>
                <GradeSemana contagens={contagens} selecionados={[]} onAlternar={semFiltro} interativo={false} />
            </section>

            {alocar ? (
                <DialogoAlocar
                    acervo={acervo}
                    mes={mes}
                    residenteInicial={alocar}
                    slotInicial={null}
                    acoes={acoes}
                    onFechar={fecharAlocacao}
                    onConcluir={concluirAlocacao}
                />
            ) : null}
        </div>
    )
}

/* ── Fila de trocas ──────────────────────────────────────────────────── */

interface ContextoTroca {
    pedidoId: string
    residente: string
    slot: Slot
    mes: Mes
    aprovado: boolean
    motivos: string[]
}

function FilaTrocas({ acervo, acoes }: {
    acervo: AcervoEscala
    acoes: AcoesEscala
}) {
    const [decisao, setDecisao] = useState<ContextoTroca | null>(null)
    const [nota, setNota] = useState("")
    const [erro, setErro] = useState("")
    const [mensagem, setMensagem] = useState("")
    const slots = new Map(acervo.slots.map((slot) => [slot.id, slot]))
    const residentes = new Map(acervo.residentes.map((residente) => [residente.id, residente]))
    const meses = new Map(acervo.meses.map((item) => [item.id, item]))
    const pedidos = acervo.pedidos.slice().sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
    const pendentes = pedidos.filter((pedido) => pedido.estado === "pending")
    const decididos = pedidos.filter((pedido) => pedido.estado !== "pending").slice(0, 8)

    const abrirDecisao = (pedidoId: string, residente: string, slot: Slot, mes: Mes, aprovado: boolean, motivos: string[]) => {
        setDecisao({ pedidoId, residente, slot, mes, aprovado, motivos })
        setNota("")
        setErro("")
    }

    const fecharDecisao = () => setDecisao(null)

    const confirmar = () => {
        if (!decisao) return
        const falha = acoes.decidirTroca(decisao.pedidoId, decisao.aprovado, nota)
        if (falha) {
            setErro(falha)
            return
        }
        setMensagem(decisao.aprovado
            ? `Troca aprovada para ${decisao.residente}: ${decisao.slot.servico}.`
            : `Pedido de ${decisao.residente} recusado.`)
        setDecisao(null)
    }

    const contexto = (pedido: PedidoTroca) => {
        const mes = meses.get(pedido.mesId)
        const residente = residentes.get(pedido.residenteId)
        const slot = slots.get(pedido.slotDesejadoId)
        const ocupacao = mes
            ? ocupacaoDoMes(acervo, mes.id).find((item) => item.slot.id === pedido.slotDesejadoId)
            : undefined
        const status = mes ? statusDoResidente(acervo, pedido.residenteId, mes.id) : null
        const alocacoes = mes
            ? acervo.alocacoes.filter((alocacao) => alocacao.residenteId === pedido.residenteId && alocacao.mesId === mes.id)
            : []
        const conflito = alocacoes
            .map((alocacao) => slots.get(alocacao.slotId))
            .find((item) => item && item.id !== pedido.slotDesejadoId && item.diaSemana === slot?.diaSemana && item.turno === slot?.turno)
        const pendencias = requisitosDoResidente(acervo, pedido.residenteId)
            .filter((linha) => !linha.concluido && slot && linha.requisito.areas.some((area) => areaCorresponde(slot.servico, area)))
            .map((linha) => linha.requisito.rotulo)
        const motivos: string[] = []
        if (!mes) motivos.push("Mês do pedido não encontrado.")
        else if (mes.estado === "closed") motivos.push("Mês fechado para alterações.")
        if (!residente) motivos.push("Residente sem cadastro.")
        if (!slot) motivos.push("Ambulatório do pedido não encontrado.")
        if (ocupacao && ocupacao.situacao === "indisponivel") motivos.push("Ambulatório indisponível neste mês.")
        if (conflito) motivos.push(`Já existe alocação em ${conflito.servico} no mesmo turno.`)
        return { mes, residente, slot, ocupacao, status, conflito, pendencias, motivos }
    }

    return (
        <div className="escala-conteudo">
            <section className="escala-secao">
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Fila de trocas</h3>
                </div>
                <div className="escala-kpis">
                    <Kpi valor={pendentes.length} rotulo="pedidos aguardando decisão" tom={pendentes.length > 0 ? "atencao" : "ok"} />
                    <Kpi valor={decididos.length} rotulo="decisões recentes" />
                    <Kpi valor={acervo.pedidos.filter((pedido) => pedido.estado === "approved").length} rotulo="trocas aprovadas no total" tom="ok" />
                </div>
                {mensagem ? <Aviso tom="ok">{mensagem}</Aviso> : null}
            </section>

            <section className="escala-secao">
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Pedidos pendentes</h3>

                </div>
                {pendentes.length === 0 ? (
                    <Vazio titulo="Nenhum pedido pendente" texto="" />
                ) : (
                    <ul className="escala-lista-limpa">
                        {pendentes.map((pedido) => {
                            const dados = contexto(pedido)
                            const pode = podeAprovarTroca(acervo, pedido) && dados.motivos.length === 0
                            const atual = pedido.alocacaoAtualId
                                ? slots.get(acervo.alocacoes.find((alocacao) => alocacao.id === pedido.alocacaoAtualId)?.slotId || "")
                                : undefined
                            const solicitarAprovacao = () => {
                                if (dados.slot && dados.mes) abrirDecisao(pedido.id, dados.residente?.nomeCompleto || "Residente", dados.slot, dados.mes, true, dados.motivos)
                            }
                            const solicitarRecusa = () => {
                                if (dados.slot && dados.mes) abrirDecisao(pedido.id, dados.residente?.nomeCompleto || "Residente", dados.slot, dados.mes, false, dados.motivos)
                            }
                            return (
                                <li key={pedido.id} className="escala-pedido">
                                    <div className="escala-pedido-topo">
                                        <div>
                                            <h4 className="escala-pedido-nome">{dados.residente ? nomeResidenteLista(dados.residente, acervo.residentes).replace(/ \([^)]*\)$/, "") : "Residente sem cadastro"}{dados.residente ? <Chip tom={dados.residente.cohort === "R1" ? "r1" : dados.residente.cohort === "R2" ? "r2" : dados.residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[dados.residente.cohort]}</Chip> : null}</h4>
                                            <p className="escala-texto-mini">{descricaoPedido(acervo, pedido)}</p>
                                        </div>
                                        <div className="escala-linha">
                                            {dados.mes ? <Chip tom="neutro">{dados.mes.rotulo}</Chip> : null}
                                            <Chip tom={pode ? "atencao" : "perigo"}>{pode ? TROCA_ROTULO[pedido.estado] : "Sem vaga"}</Chip>
                                        </div>
                                    </div>
                                    <div className="escala-linha">
                                        <Chip tom="neutro">atual: {atual ? atual.servico : "sem alocação"}</Chip>
                                        <Chip tom="acento">desejado: {dados.slot?.servico || "ambulatório"}</Chip>
                                        {dados.ocupacao ? <Chip tom={dados.ocupacao.livres > 0 ? "ok" : "perigo"}>{dados.ocupacao.livres} de {dados.ocupacao.capacidade} vagas livres</Chip> : null}
                                        {dados.status ? <Chip tom="neutro">status: {STATUS_ROTULO[dados.status.status]}</Chip> : null}
                                    </div>
                                    {dados.slot ? (
                                        <ul className="escala-cartao-meta">
                                            <li><Icone nome="calendario" tamanho={14} /><span>{rotuloDiaSemana(dados.slot.diaSemana)}, {rotuloTurno(dados.slot.turno)}{dados.slot.horaInicio ? ` · ${dados.slot.horaInicio}` : ""}</span></li>
                                            <li><Icone nome="local" tamanho={14} /><span>{dados.slot.local || "Local a confirmar"}</span></li>
                                        </ul>
                                    ) : null}
                                    {pedido.justificativa ? <p className="escala-pedido-motivo">“{pedido.justificativa}”</p> : null}
                                    {dados.conflito ? (
                                        <p className="escala-texto-mini">Atenção: já existe alocação em {dados.conflito.servico} no mesmo turno.</p>
                                    ) : null}
                                    {dados.motivos.length > 0 ? (
                                        <div className="escala-alerta">
                                            <p className="escala-alerta-titulo"><Icone nome="alerta" tamanho={15} /> Não é possível aprovar</p>
                                            <ul className="escala-alerta-lista">
                                                {dados.motivos.map((motivo) => <li key={motivo} className="escala-texto-fraco">{motivo}</li>)}
                                            </ul>
                                        </div>
                                    ) : null}
                                    {dados.pendencias.length > 0 ? (
                                        <div className="escala-linha">
                                            <span className="escala-texto-mini">Cumpre requisito pendente:</span>
                                            {dados.pendencias.map((rotulo) => <Chip key={rotulo} tom="ok">{rotulo}</Chip>)}
                                        </div>
                                    ) : null}
                                    <div className="escala-pedido-acoes">
                                        <button type="button" className="escala-botao escala-botao-primario escala-botao-pequeno" onClick={solicitarAprovacao} disabled={!pode}>
                                            <Icone nome="check" tamanho={14} /> Aprovar
                                        </button>
                                        <button type="button" className="escala-botao escala-botao-perigo escala-botao-pequeno" onClick={solicitarRecusa}>
                                            Recusar
                                        </button>
                                    </div>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </section>

            <section className="escala-secao">
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Decisões recentes</h3>
                </div>
                {decididos.length === 0 ? (
                    <p className="escala-texto-fraco">Nenhuma decisão registrada ainda.</p>
                ) : (
                    <ul className="escala-lista-limpa">
                        {decididos.map((pedido) => {
                            const residente = residentes.get(pedido.residenteId)
                            const slot = slots.get(pedido.slotDesejadoId)
                            const tom = pedido.estado === "approved" ? "ok" : pedido.estado === "rejected" ? "perigo" : "neutro"
                            return (
                                <li key={pedido.id} className="escala-linha-pessoa">
                                    <span className="escala-pessoa-nome">{residente ? nomeResidenteLista(residente, acervo.residentes).replace(/ \([^)]*\)$/, "") : "Residente"}</span>{residente ? <Chip tom={residente.cohort === "R1" ? "r1" : residente.cohort === "R2" ? "r2" : residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[residente.cohort]}</Chip> : null}
                                    <span className="escala-texto-mini">{slot?.servico || "Ambulatório"} · {formatarData(pedido.decididoEm || pedido.criadoEm)}</span>
                                    {pedido.notaDecisao ? <span className="escala-texto-origem">{pedido.notaDecisao}</span> : null}
                                    <span className="escala-empurra"><Chip tom={tom}>{TROCA_ROTULO[pedido.estado]}</Chip></span>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </section>

            {decisao ? (
                <Dialogo
                    titulo={decisao.aprovado ? "Aprovar troca" : "Recusar troca"}
                    descricao={`${decisao.residente} · ${decisao.slot.servico} · ${decisao.mes.rotulo}`}
                    onFechar={fecharDecisao}
                    rodape={(
                        <>
                            <button type="button" className="escala-botao" onClick={fecharDecisao}>Cancelar</button>
                            <button type="button" className="escala-botao escala-botao-primario" onClick={confirmar}>
                                {decisao.aprovado ? "Confirmar aprovação" : "Confirmar recusa"}
                            </button>
                        </>
                    )}
                >
                    {decisao.motivos.length > 0 ? (
                        <Aviso tom="erro">{decisao.motivos.join(" ")}</Aviso>
                    ) : null}
                    <Campo rotulo="Nota da decisão (opcional)">
                        <textarea className="escala-campo-area" value={nota} onChange={(evento) => setNota(evento.target.value)} maxLength={400} placeholder="Ex.: ajustado com a preceptoria do serviço" />
                    </Campo>
                    {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
                </Dialogo>
            ) : null}
        </div>
    )
}

/* ── Ambulatórios ────────────────────────────────────────────────────── */

interface DialogoAlocarProps {
    acervo: AcervoEscala
    mes: Mes
    residenteInicial: Residente | null
    slotInicial: Slot | null
    acoes: AcoesEscala
    onFechar: () => void
    onConcluir: (texto: string, comFalhas: boolean) => void
}

function DialogoAlocar({ acervo, mes, residenteInicial, slotInicial, acoes, onFechar, onConcluir }: DialogoAlocarProps) {
    const [residenteId, setResidenteId] = useState(residenteInicial?.id || "")
    const [slotIds, setSlotIds] = useState(slotInicial ? [slotInicial.id] : ([] as string[]))
    const [busca, setBusca] = useState("")
    const [erro, setErro] = useState("")
    const [observacao, setObservacao] = useState("")
    const residentes = acervo.residentes
        .filter((residente) => residente.ativo && residente.cohort !== "graduated" && residente.cohort !== "inactive")
        .slice()
        .sort((a, b) => a.cohort.localeCompare(b.cohort) || a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"))
    const ocupacoes = ocupacaoDoMes(acervo, mes.id).filter((ocupacao) => ocupacao.slot.ativo)
    const residentesMap = new Map(acervo.residentes.map((item) => [item.id, item]))
    const termo = normalizarBusca(busca)
    const opcoes = ocupacoes.filter((ocupacao) => (
        slotCombinaBusca(ocupacao.slot, ocupacao.alocados, residentesMap, termo)
    ))
    const residente = acervo.residentes.find((item) => item.id === residenteId)
    const podeMultiplo = residente?.variante === "taua"
    const slotIdsEfetivos = podeMultiplo ? slotIds : slotIds.slice(0, 1)
    const selecionadas = ocupacoes.filter((ocupacao) => slotIdsEfetivos.includes(ocupacao.slot.id))
    const slotsSelecionados = slotIdsEfetivos
        .map((id) => acervo.slots.find((item) => item.id === id))
        .filter((item): item is Slot => Boolean(item))
    const avisosBase = residenteId
        ? Array.from(new Set(slotIdsEfetivos.flatMap((id) => avisosDeAlocacao(acervo, residenteId, id, mes.id))))
        : []
    const conflitoTurno = slotsSelecionados.length > 1 && slotsSelecionados.some((slot, indice) => (
        slotsSelecionados.slice(indice + 1).some((outro) => outro.diaSemana === slot.diaSemana && outro.turno === slot.turno)
    ))
    const avisos = conflitoTurno ? [...avisosBase, "Há dois ambulatórios selecionados no mesmo dia e turno."] : avisosBase
    const bloqueado = avisos.length > 0

    const aoMudarResidente = (evento: React.ChangeEvent<HTMLSelectElement>) => {
        setResidenteId(evento.target.value)
        setSlotIds((atuais) => atuais.slice(0, 1))
        setErro("")
    }
    const aoBuscar = (evento: React.ChangeEvent<HTMLInputElement>) => setBusca(evento.target.value)

    const escolherSlot = (id: string) => {
        if (podeMultiplo) {
            setSlotIds((atuais) => (atuais.includes(id) ? atuais.filter((item) => item !== id) : [...atuais, id]))
            return
        }
        setSlotIds([id])
    }

    const enviar = () => {
        if (!residenteId || slotIdsEfetivos.length === 0) {
            setErro("Escolha o residente e o ambulatório.")
            return
        }
        if (bloqueado) {
            setErro("Resolva os impedimentos antes de alocar.")
            return
        }
        const falhas: string[] = []
        let sucesso = 0
        slotIdsEfetivos.forEach((id) => {
            const falha = acoes.alocar(residenteId, id, mes.id, observacao)
            if (falha) {
                falhas.push(falha)
                return
            }
            sucesso += 1
        })
        if (sucesso === 0) {
            setErro(falhas[0] || "Não foi possível alocar.")
            return
        }
        const nomes = selecionadas.map((item) => item.slot.servico).join(", ")
        const residenteNome = residente?.nomeCompleto || "Residente"
        if (falhas.length > 0) {
            onConcluir(
                `${sucesso} ${sucesso === 1 ? "alocação registrada" : "alocações registradas"} para ${residenteNome}; ${falhas.length} ${falhas.length === 1 ? "falhou" : "falharam"}: ${falhas.join("; ")}. Revise a grade e tente novamente se necessário.`,
                true,
            )
            return
        }
        onConcluir(`${residenteNome} alocado em ${nomes || "ambulatório"} · ${mes.rotulo}.`, false)
    }

    return (
        <Dialogo
            titulo="Alocar residente"
            descricao={mes.rotulo}
            largo
            onFechar={onFechar}
            rodape={(
                <>
                    <button type="button" className="escala-botao" onClick={onFechar}>Cancelar</button>
                    <button type="button" className="escala-botao escala-botao-primario" onClick={enviar} disabled={bloqueado || !residenteId || slotIdsEfetivos.length === 0}>
                        Alocar
                    </button>
                </>
            )}
        >
            <Campo rotulo="Residente">
                <select className="escala-campo" value={residenteId} onChange={aoMudarResidente}>
                    <option value="">Escolha o residente</option>
                    {residentes.map((item) => (
                        <option key={item.id} value={item.id}>
                            {nomeResidenteLista(item, acervo.residentes)}{item.variante === "taua" ? " · Tauá" : ""}
                        </option>
                    ))}
                </select>
            </Campo>
            <Campo rotulo="Observação">
                <input className="escala-campo" value={observacao} onChange={(evento) => setObservacao(evento.target.value)} placeholder="Ex.: reposição" />
            </Campo>
            <Campo rotulo="Buscar ambulatório">
                <input className="escala-campo" type="search" value={busca} onChange={aoBuscar} placeholder="Serviço, preceptor, local, dia, residente..." />
            </Campo>
            {podeMultiplo ? <Aviso tom="neutro">Residente Tauá: você pode selecionar mais de um ambulatório neste mês.</Aviso> : null}
            <div className="escala-lista-selecao" role="group" aria-label="Ambulatório">
                {opcoes.length === 0 ? (
                    <p className="escala-texto-fraco">Nenhum ambulatório ativo com essa busca.</p>
                ) : opcoes.map((ocupacao) => {
                    const marcado = slotIdsEfetivos.includes(ocupacao.slot.id)
                    const escolher = () => escolherSlot(ocupacao.slot.id)
                    return (
                        <label key={ocupacao.slot.id} className="escala-opcao" data-selecionado={marcado}>
                            <input type={podeMultiplo ? "checkbox" : "radio"} name="slot-alocar" checked={marcado} onChange={escolher} />
                            <span className="escala-opcao-corpo">
                                <span className="escala-opcao-titulo">{ocupacao.slot.servico}</span>
                                <span className="escala-opcao-meta">
                                    {rotuloDiaSemana(ocupacao.slot.diaSemana)}, {rotuloTurno(ocupacao.slot.turno)}
                                    {ocupacao.slot.horaInicio ? ` · ${ocupacao.slot.horaInicio}` : ""}
                                    {ocupacao.slot.local ? ` · ${ocupacao.slot.local}` : ""}
                                </span>
                            </span>
                            <span className="escala-empurra"><SituacaoChip situacao={ocupacao.situacao} /></span>
                        </label>
                    )
                })}
            </div>
            {selecionadas.length > 0 ? (
                <div className="escala-conteudo">
                    {selecionadas.map((item) => (
                        <div key={item.slot.id} className="escala-cartao">
                            <div className="escala-cartao-topo">
                                <div>
                                    <h4 className="escala-cartao-titulo">{item.slot.servico}</h4>
                                    <p className="escala-cartao-subtitulo">{item.slot.local || "Local a confirmar"}</p>
                                </div>
                                <SituacaoChip situacao={item.situacao} />
                            </div>
                            <MedidorCapacidade ocupadas={item.ocupadas} capacidade={item.capacidade} situacao={item.situacao} />
                        </div>
                    ))}
                </div>
            ) : null}
            {avisos.length > 0 ? (
                <div className="escala-alerta">
                    <p className="escala-alerta-titulo"><Icone nome="alerta" tamanho={15} /> Impedimento para alocar</p>
                    <ul className="escala-alerta-lista">
                        {avisos.map((aviso) => <li key={aviso} className="escala-texto-fraco">{aviso}</li>)}
                    </ul>
                </div>
            ) : null}
            {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        </Dialogo>
    )
}

interface DialogoSlotProps {
    acervo: AcervoEscala
    onFechar: () => void
    onSalvar: (dados: DadosNovoSlot) => void
}

function tipoDoServicoCatalogo(acervo: AcervoEscala, nome: string): TipoServico {
    const item = acervo.servicos.find((s) => s.nome.trim().toLowerCase() === nome.trim().toLowerCase())
    if (!item) return "optional"
    if (item.obrigatorio === true) return "mandatory"
    if (item.obrigatorio === false) return "optional"
    if (item.parentId) {
        const pai = acervo.servicos.find((s) => s.id === item.parentId)
        if (pai?.obrigatorio === true) return "mandatory"
        if (pai?.obrigatorio === false) return "optional"
    }
    return "optional"
}

function ChipSeletor({ opcoes, valor, onChange, ariaLabel }: { opcoes: { valor: string; rotulo: string }[]; valor: string; onChange: (valor: string) => void; ariaLabel: string }) {
    return (
        <div className="escala-linha" role="radiogroup" aria-label={ariaLabel} style={{ gap: "var(--space-2)", flexWrap: "wrap" }}>
            {opcoes.map((opcao) => (
                <button key={opcao.valor} type="button" className={`escala-botao escala-botao-pequeno${valor === opcao.valor ? " escala-botao-primario" : ""}`} aria-pressed={valor === opcao.valor} onClick={() => onChange(opcao.valor)}>
                    {opcao.rotulo}
                </button>
            ))}
        </div>
    )
}

function DialogoNovoSlot({ acervo, onFechar, onSalvar, slot }: DialogoSlotProps & { slot?: Slot }) {
    const servicos = acervo.servicos.filter((s) => s.ativo).slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    const locais = acervo.locais.filter((l) => l.ativo).slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    const [servico, setServico] = useState(slot?.servico || servicos[0]?.nome || "")
    const [tipo, setTipo] = useState<TipoServico>(slot?.tipo || tipoDoServicoCatalogo(acervo, slot?.servico || servicos[0]?.nome || ""))
    const [diaSemana, setDiaSemana] = useState(slot ? String(slot.diaSemana) : "1")
    const [turno, setTurno] = useState<"morning" | "afternoon">(slot?.turno || "morning")
    const [horaInicio, setHoraInicio] = useState(slot?.horaInicio || "")
    const [local, setLocal] = useState(slot?.local || "")
    const [preceptor, setPreceptor] = useState(slot?.preceptor || "")
    const [capacidade, setCapacidade] = useState(slot ? String(slot.capacidade) : "1")
    const [erro, setErro] = useState("")

    const aoMudarServico = (nome: string) => {
        setServico(nome)
        setTipo(tipoDoServicoCatalogo(acervo, nome))
    }

    const salvar = () => {
        if (!servico.trim()) {
            setErro("Informe o serviço.")
            return
        }
        const numero = Number(capacidade)
        onSalvar({
            servico,
            tipo,
            nome: servico.trim(),
            diaSemana: Number(diaSemana),
            turno: turno === "afternoon" ? "afternoon" : "morning",
            horaInicio,
            local,
            preceptor,
            capacidade: Number.isFinite(numero) ? Math.max(1, Math.floor(numero)) : 1,
        })
    }

    return (
        <Dialogo
            titulo={slot ? "Editar ambulatório" : "Novo ambulatório"}
            largo
            onFechar={onFechar}
            rodape={(
                <>
                    <button type="button" className="escala-botao" onClick={onFechar}>Cancelar</button>
                    <button type="button" className="escala-botao escala-botao-primario" onClick={salvar}>{slot ? "Salvar" : "Criar ambulatório"}</button>
                </>
            )}
        >
            <div className="escala-grade-2">
                <Campo rotulo="Serviço">
                    <select className="escala-campo" value={servico} onChange={(evento) => aoMudarServico(evento.target.value)}>
                        <option value="">Selecione</option>
                        {servicos.map((item) => <option key={item.id} value={item.nome}>{item.nome}</option>)}
                    </select>
                </Campo>
                <Campo rotulo="Tipo (do catálogo)">
                    <div className="escala-linha" style={{ gap: "var(--space-2)", minHeight: "var(--control-h)" }}>
                        <Chip tom={tipo === "mandatory" ? "acento" : "neutro"}>{TIPO_ROTULO[tipo]}</Chip>
                    </div>
                </Campo>
                <Campo rotulo="Dia da semana">
                    <ChipSeletor ariaLabel="Dia da semana" valor={diaSemana} onChange={setDiaSemana} opcoes={[{ valor: "1", rotulo: "Seg" }, { valor: "2", rotulo: "Ter" }, { valor: "3", rotulo: "Qua" }, { valor: "4", rotulo: "Qui" }, { valor: "5", rotulo: "Sex" }]} />
                </Campo>
                <Campo rotulo="Turno">
                    <ChipSeletor ariaLabel="Turno" valor={turno} onChange={(v) => setTurno(v === "afternoon" ? "afternoon" : "morning")} opcoes={[{ valor: "morning", rotulo: "Manhã" }, { valor: "afternoon", rotulo: "Tarde" }]} />
                </Campo>
                <Campo rotulo="Horário de início">
                    <input className="escala-campo" value={horaInicio} onChange={(evento) => setHoraInicio(evento.target.value)} placeholder="07:30" />
                </Campo>
                <Campo rotulo="Capacidade">
                    <input className="escala-campo" type="number" min="1" step="1" value={capacidade} onChange={(evento) => setCapacidade(evento.target.value)} />
                </Campo>
                <Campo rotulo="Local">
                    <select className="escala-campo" value={local} onChange={(evento) => setLocal(evento.target.value)}>
                        <option value="">Selecione</option>
                        {locais.map((item) => <option key={item.id} value={item.nome}>{item.nome}</option>)}
                    </select>
                </Campo>
                <Campo rotulo="Preceptor">
                    <input className="escala-campo" value={preceptor} onChange={(evento) => setPreceptor(evento.target.value)} placeholder="Nome completo" />
                </Campo>
            </div>
            {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        </Dialogo>
    )
}

function TabelaLocaisCatalogo({ itens, corAbertaId, editandoId, aoIniciarEdicao, aoEditar, aoCancelarEdicao, aoAlternarCor, aoEscolherCor, aoFecharCor }: {
    itens: CatalogoItem[]
    corAbertaId: string | null
    editandoId: string | null
    aoIniciarEdicao: (id: string) => void
    aoEditar: (id: string, nome: string, cor: string) => void
    aoCancelarEdicao: () => void
    aoAlternarCor: (id: string) => void
    aoEscolherCor: (item: CatalogoItem, cor: string) => void
    aoFecharCor: () => void
}) {
    return (
        <div className="escala-tabela-rolagem">
            <table className="escala-tabela escala-tabela-catalogo">
                <thead>
                    <tr><th scope="col">Local</th><th scope="col">Cor</th></tr>
                </thead>
                <tbody>
                    {itens.map((item) => {
                        const aberta = corAbertaId === item.id
                        const editando = editandoId === item.id
                        return (
                            <tr key={item.id}>
                                <td className="escala-celula-nome">
                                    {editando ? (
                                        <CampoInline
                                            ariaLabel="Nome do local"
                                            valorInicial={item.nome}
                                            onSalvar={(valor) => aoEditar(item.id, valor, item.cor)}
                                            onCancelar={aoCancelarEdicao}
                                        />
                                    ) : (
                                        <button type="button" className="escala-nome-editavel" onClick={() => aoIniciarEdicao(item.id)}>{item.nome}</button>
                                    )}
                                </td>
                                <td>
                                    <div className="escala-cor-ancora">
                                        <button type="button" className="escala-paleta-cor-atual" aria-label="Alterar cor do local" aria-expanded={aberta} style={{ background: item.cor }} onClick={() => aoAlternarCor(item.id)} />
                                        {aberta ? (
                                            <>
                                                <div className="escala-popover-fundo" onClick={aoFecharCor} />
                                                <div className="escala-paleta-popover" role="dialog" aria-label={`Cor de ${item.nome}`}>
                                                    <div className="escala-paleta">
                                                        {PALETA_LOCAL.map((cor) => (
                                                            <button key={cor.claro} type="button" className="escala-paleta-cor" aria-label={cor.claro} aria-pressed={item.cor === cor.claro || item.cor === cor.escuro} style={{ "--paleta-claro": cor.claro, "--paleta-escuro": cor.escuro, background: "var(--paleta-claro)" } as React.CSSProperties} onClick={() => aoEscolherCor(item, cor.claro)} />
                                                        ))}
                                                    </div>
                                                </div>
                                            </>
                                        ) : null}
                                    </div>
                                </td>
                            </tr>
                        )
                    })}
                </tbody>
            </table>
        </div>
    )
}

function obrigatorioServicoTexto(item: CatalogoItem): string {
    if (item.obrigatorio === true) return "mandatory"
    if (item.obrigatorio === false) return "optional"
    return "inherit"
}

function Catalogo({ acervo, acoes }: { acervo: AcervoEscala; acoes: AcoesEscala }) {
    const [corAberta, setCorAberta] = useState<{ tipo: "servico" | "local"; id: string } | null>(null)
    const [editando, setEditando] = useState<{ tipo: "servico" | "local"; id: string } | null>(null)
    const [novoServico, setNovoServico] = useState(false)
    const [novoNome, setNovoNome] = useState("")
    const [novoPai, setNovoPai] = useState("")
    const [novoObrigatorio, setNovoObrigatorio] = useState<boolean | null>(null)
    const servicos = acervo.servicos.filter((item) => item.ativo).slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    const locais = acervo.locais.filter((item) => item.ativo).slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    const pais = servicos.filter((item) => !item.parentId)
    const filhosPorPai = new Map<string, CatalogoItem[]>()
    servicos.forEach((item) => {
        if (!item.parentId) return
        const lista = filhosPorPai.get(item.parentId) || []
        lista.push(item)
        filhosPorPai.set(item.parentId, lista)
    })
    const linhasServicos: CatalogoItem[] = []
    pais.forEach((pai) => {
        linhasServicos.push(pai)
        const filhos = (filhosPorPai.get(pai.id) || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        filhos.forEach((filho) => linhasServicos.push(filho))
    })
    // órfãos (pai inativo/inexistente)
    servicos.forEach((item) => {
        if (item.parentId && !pais.find((p) => p.id === item.parentId)) linhasServicos.push(item)
    })

    function iniciarEdicaoLocal(id: string) {
        setEditando({ tipo: "local", id })
    }
    function editarLocal(id: string, nome: string, cor: string) {
        acoes.editarCatalogo("local", id, nome, cor)
        setEditando(null)
    }
    function alternarCorLocal(id: string) {
        setCorAberta((atual) => (atual && atual.tipo === "local" && atual.id === id ? null : { tipo: "local", id }))
    }
    function escolherCorLocal(item: CatalogoItem, cor: string) {
        acoes.editarCatalogo("local", item.id, item.nome, cor)
        setCorAberta(null)
    }
    function fecharCor() {
        setCorAberta(null)
    }
    function iniciarEdicaoServico(id: string) {
        setEditando({ tipo: "servico", id })
    }
    function salvarNomeServico(item: CatalogoItem, nome: string) {
        const novo = nome.trim()
        if (!novo) { setEditando(null); return }
        acoes.editarServico(item.id, { nome: novo, cor: item.cor, parentId: item.parentId, obrigatorio: item.obrigatorio, contaRequisito: item.contaRequisito })
        setEditando(null)
    }
    function mudarObrigatorioServico(item: CatalogoItem, valor: string) {
        const obrigatorio = valor === "mandatory" ? true : valor === "optional" ? false : null
        acoes.editarServico(item.id, { nome: item.nome, cor: item.cor, parentId: item.parentId, obrigatorio, contaRequisito: item.contaRequisito })
    }
    function mudarPaiServico(item: CatalogoItem, valor: string) {
        const parentId = valor || null
        acoes.editarServico(item.id, { nome: item.nome, cor: item.cor, parentId, obrigatorio: item.obrigatorio, contaRequisito: item.contaRequisito })
    }
    function salvarNovoServico() {
        const nome = novoNome.trim()
        if (!nome) return
        acoes.criarServico({ nome, cor: PALETA_LOCAL[0].claro, parentId: novoPai || null, obrigatorio: novoObrigatorio, contaRequisito: true })
        setNovoServico(false)
        setNovoNome("")
        setNovoPai("")
        setNovoObrigatorio(null)
    }

    return (
        <div className="escala-conteudo">
            <section className="escala-secao">
                <div className="escala-secao-topo">
                    <div className="escala-secao-cabecalho">
                        <h3 className="escala-secao-titulo">Serviços</h3>
                    </div>
                    <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={() => setNovoServico(true)}>
                        <Icone nome="mais" tamanho={14} /> Novo serviço
                    </button>
                </div>
                <div className="escala-tabela-rolagem">
                    <table className="escala-tabela escala-tabela-catalogo">
                        <thead>
                            <tr>
                                <th scope="col">Serviço / subserviço</th>
                                <th scope="col">Obrigatório</th>
                                <th scope="col">Subserviço de</th>
                            </tr>
                        </thead>
                        <tbody>
                            {linhasServicos.map((item) => {
                                const editandoNome = editando?.tipo === "servico" && editando.id === item.id
                                const ehSub = Boolean(item.parentId)
                                return (
                                    <tr key={item.id}>
                                        <td className="escala-celula-nome">
                                            <div className="escala-linha" style={{ gap: "var(--space-2)", paddingLeft: ehSub ? "var(--space-4)" : "0px" }}>
                                                {ehSub ? <span className="escala-texto-mini">↳</span> : null}
                                                {editandoNome ? (
                                                    <CampoInline
                                                        ariaLabel="Nome do serviço"
                                                        valorInicial={item.nome}
                                                        onSalvar={(valor) => salvarNomeServico(item, valor)}
                                                        onCancelar={() => setEditando(null)}
                                                    />
                                                ) : (
                                                    <button type="button" className="escala-nome-editavel" onClick={() => iniciarEdicaoServico(item.id)}>{item.nome}</button>
                                                )}
                                            </div>
                                        </td>
                                        <td>
                                            <select className="escala-campo" aria-label={`Obrigatoriedade de ${item.nome}`} value={obrigatorioServicoTexto(item)} onChange={(evento) => mudarObrigatorioServico(item, evento.target.value)}>
                                                <option value="mandatory">Obrigatório</option>
                                                <option value="optional">Opcional</option>
                                                <option value="inherit">{ehSub ? "Herdar do serviço" : "Não definido"}</option>
                                            </select>
                                        </td>
                                        <td>
                                            <select className="escala-campo" aria-label={`Serviço pai de ${item.nome}`} value={item.parentId || ""} onChange={(evento) => mudarPaiServico(item, evento.target.value)}>
                                                <option value="">{ehSub ? "(sem pai)" : "— (serviço principal)"}</option>
                                                {pais.filter((p) => p.id !== item.id).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                                            </select>
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            </section>
            {novoServico ? (
                <Dialogo
                    titulo="Novo serviço"
                    onFechar={() => setNovoServico(false)}
                    rodape={(
                        <>
                            <button type="button" className="escala-botao" onClick={() => setNovoServico(false)}>Cancelar</button>
                            <button type="button" className="escala-botao escala-botao-primario" onClick={salvarNovoServico} disabled={!novoNome.trim()}>Criar serviço</button>
                        </>
                    )}
                >
                    <div className="escala-grade-2">
                        <Campo rotulo="Nome">
                            <input className="escala-campo" value={novoNome} onChange={(evento) => setNovoNome(evento.target.value)} placeholder="Nome do serviço" autoFocus />
                        </Campo>
                        <Campo rotulo="Serviço pai">
                            <select className="escala-campo" value={novoPai} onChange={(evento) => setNovoPai(evento.target.value)}>
                                <option value="">Serviço principal</option>
                                {pais.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
                            </select>
                        </Campo>
                        <Campo rotulo="Regra">
                            <select className="escala-campo" value={novoObrigatorio === true ? "mandatory" : novoObrigatorio === false ? "optional" : "inherit"} onChange={(evento) => setNovoObrigatorio(evento.target.value === "mandatory" ? true : evento.target.value === "optional" ? false : null)}>
                                <option value="mandatory">Obrigatório</option>
                                <option value="optional">Opcional</option>
                                <option value="inherit">Herdar do serviço</option>
                            </select>
                        </Campo>
                    </div>
                </Dialogo>
            ) : null}
            <section className="escala-secao">
                <div className="escala-secao-cabecalho"><h3 className="escala-secao-titulo">Locais</h3></div>
                <TabelaLocaisCatalogo
                    itens={locais}
                    corAbertaId={corAberta?.tipo === "local" ? corAberta.id : null}
                    editandoId={editando?.tipo === "local" ? editando.id : null}
                    aoIniciarEdicao={iniciarEdicaoLocal}
                    aoEditar={editarLocal}
                    aoCancelarEdicao={() => setEditando(null)}
                    aoAlternarCor={alternarCorLocal}
                    aoEscolherCor={escolherCorLocal}
                    aoFecharCor={fecharCor}
                />
            </section>
        </div>
    )
}

function DialogoEditarAmbulatorio({ acervo, mes, ocupacao, acoes, onFechar, onMensagem }: {
    acervo: AcervoEscala
    mes: Mes
    ocupacao: OcupacaoSlot
    acoes: AcoesEscala
    onFechar: () => void
    onMensagem: (texto: string) => void
}) {
    const slot = ocupacao.slot
    const fechado = ocupacao.estado === "closed"
    const mesFechado = mes.estado === "closed"
    const [servico, setServico] = useState(slot.servico)
    const [tipo, setTipo] = useState<TipoServico>(slot.tipo)
    const [diaSemana, setDiaSemana] = useState(String(slot.diaSemana))
    const [turno, setTurno] = useState<"morning" | "afternoon">(slot.turno)
    const [horaInicio, setHoraInicio] = useState(slot.horaInicio || "")
    const [local, setLocal] = useState(slot.local || "")
    const [preceptor, setPreceptor] = useState(slot.preceptor || "")
    const [capacidade, setCapacidade] = useState(String(slot.capacidade))
    const [residenteAlocarId, setResidenteAlocarId] = useState("")
    const [observacaoNova, setObservacaoNova] = useState("")
    const [observacoes, setObservacoes] = useState<Record<string, string>>({})
    const [erro, setErro] = useState("")
    const [editandoDados, setEditandoDados] = useState(false)

    const servicosAtivos = acervo.servicos.filter((item) => item.ativo).slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    const locaisAtivos = acervo.locais.filter((item) => item.ativo).slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    const residentesMap = new Map(acervo.residentes.map((item) => [item.id, item]))
    const residentesDisponiveis = acervo.residentes
        .filter((item) => item.ativo && item.cohort !== "graduated" && item.cohort !== "inactive")
        .slice()
        .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"))

    const salvarObservacaoAlocacao = (alocacao: Alocacao) => {
        const digitado = observacoes[alocacao.id]
        if (digitado === undefined) return
        const novo = digitado.trim() || null
        const atual = (alocacao.observacao || "").trim() || null
        if (novo === atual) return
        acoes.atualizarObservacaoAlocacao(alocacao.id, novo || "")
    }

    const aoTeclarObservacao = (evento: React.KeyboardEvent<HTMLInputElement>, alocacao: Alocacao) => {
        if (evento.key === "Enter") {
            evento.preventDefault()
            salvarObservacaoAlocacao(alocacao)
            evento.currentTarget.blur()
        } else if (evento.key === "Escape") {
            evento.preventDefault()
            setObservacoes((atuais) => {
                const seguintes = { ...atuais }
                delete seguintes[alocacao.id]
                return seguintes
            })
            evento.currentTarget.blur()
        }
    }

    const aoMudarServico = (nome: string) => {
        setServico(nome)
        setTipo(tipoDoServicoCatalogo(acervo, nome))
    }

    const salvar = () => {
        if (!servico.trim()) {
            setErro("Informe o serviço.")
            return
        }
        if (mesFechado) {
            setErro("O mês está fechado para alterações.")
            return
        }
        const numero = Number(capacidade)
        acoes.editarSlot(slot.id, {
            servico: servico.trim(),
            tipo,
            nome: servico.trim(),
            diaSemana: Number(diaSemana),
            turno: turno === "afternoon" ? "afternoon" : "morning",
            horaInicio,
            local,
            preceptor,
            capacidade: Number.isFinite(numero) ? Math.max(1, Math.floor(numero)) : 1,
        })
        onMensagem(`Ambulatório atualizado: ${servico.trim()}.`)
        onFechar()
    }

    const alocarSelecionado = () => {
        if (!residenteAlocarId) return
        const falha = acoes.alocar(residenteAlocarId, slot.id, mes.id, observacaoNova)
        if (falha) {
            setErro(falha)
            return
        }
        const pessoa = residentesMap.get(residenteAlocarId)
        setErro("")
        setResidenteAlocarId("")
        setObservacaoNova("")
        onMensagem(`${pessoa ? nomeCurto(pessoa.nomeCompleto) : "Residente"} alocado em ${slot.servico}.`)
    }

    const alternarFechamento = () => {
        if (mesFechado) {
            setErro("O mês está fechado para alterações.")
            return
        }
        acoes.fecharSlot(slot.id, mes.id, !fechado)
        onMensagem(fechado ? `${slot.servico} reaberto em ${mes.rotulo}.` : `${slot.servico} fechado em ${mes.rotulo}.`)
        onFechar()
    }

    return (
        <Dialogo
            titulo={slot.servico}
            largo
            onFechar={onFechar}
            rodape={(
                <>
                    <button type="button" className="escala-botao" onClick={onFechar}>Fechar</button>
                    {editandoDados ? <button type="button" className="escala-botao escala-botao-primario" onClick={salvar}>Salvar alterações</button> : null}
                </>
            )}
        >
            <article className="escala-cartao escala-cartao-local" style={{ "--local-cor": acervo.locais.find((item) => item.nome === slot.local)?.cor || "var(--border-strong)" } as React.CSSProperties}>
                <div className="escala-cartao-topo">
                    <div><h4 className="escala-cartao-titulo">{slot.servico}</h4></div>
                    <Chip tom={slot.tipo === "mandatory" ? "acento" : "neutro"}>{TIPO_ROTULO[slot.tipo]}</Chip>
                </div>
                <ul className="escala-cartao-meta">
                    <li><Icone nome="local" tamanho={14} /><span>{slot.local || "Local a confirmar"}</span></li>
                    <li><Icone nome="calendario" tamanho={14} /><span>{rotuloDiaSemana(slot.diaSemana)}, {rotuloTurno(slot.turno)}{slot.horaInicio ? ` · ${slot.horaInicio}` : ""}</span></li>
                    {slot.preceptor ? <li><Icone nome="pessoa" tamanho={14} /><span>{slot.preceptor}</span></li> : null}
                    <li><MedidorCapacidade ocupadas={ocupacao.ocupadas} capacidade={ocupacao.capacidade} situacao={ocupacao.situacao} /><span>{mes.rotulo}</span></li>
                </ul>
            </article>
            <div className="escala-linha">
                <button type="button" className="escala-botao escala-botao-pequeno" onClick={() => setEditandoDados((atual) => !atual)}>
                    {editandoDados ? "Cancelar edição" : "Alterar dados"}
                </button>
                <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={alternarFechamento} disabled={mesFechado}>
                    {fechado ? `Reabrir em ${mes.rotulo}` : `Fechar em ${mes.rotulo}`}
                </button>
            </div>
            {mesFechado ? <Aviso tom="erro">Mês fechado para alterações.</Aviso> : null}
            {editandoDados ? (
            <div className="escala-grade-2">
                <Campo rotulo="Serviço">
                    <select className="escala-campo" value={servico} onChange={(evento) => aoMudarServico(evento.target.value)}>
                        <option value="">Selecione</option>
                        {servicosAtivos.map((item) => <option key={item.id} value={item.nome}>{item.nome}</option>)}
                    </select>
                </Campo>
                <Campo rotulo="Tipo (do catálogo)">
                    <div className="escala-linha" style={{ gap: "var(--space-2)", minHeight: "var(--control-h)" }}>
                        <Chip tom={tipo === "mandatory" ? "acento" : "neutro"}>{TIPO_ROTULO[tipo]}</Chip>
                    </div>
                </Campo>
                <Campo rotulo="Dia da semana">
                    <ChipSeletor ariaLabel="Dia da semana" valor={diaSemana} onChange={setDiaSemana} opcoes={[{ valor: "1", rotulo: "Seg" }, { valor: "2", rotulo: "Ter" }, { valor: "3", rotulo: "Qua" }, { valor: "4", rotulo: "Qui" }, { valor: "5", rotulo: "Sex" }]} />
                </Campo>
                <Campo rotulo="Turno">
                    <ChipSeletor ariaLabel="Turno" valor={turno} onChange={(v) => setTurno(v === "afternoon" ? "afternoon" : "morning")} opcoes={[{ valor: "morning", rotulo: "Manhã" }, { valor: "afternoon", rotulo: "Tarde" }]} />
                </Campo>
                <Campo rotulo="Horário de início">
                    <input className="escala-campo" value={horaInicio} onChange={(evento) => setHoraInicio(evento.target.value)} placeholder="07:30" />
                </Campo>
                <Campo rotulo="Capacidade">
                    <input className="escala-campo" type="number" min="1" step="1" value={capacidade} onChange={(evento) => setCapacidade(evento.target.value)} />
                </Campo>
                <Campo rotulo="Local">
                    <select className="escala-campo" value={local} onChange={(evento) => setLocal(evento.target.value)}>
                        <option value="">Selecione</option>
                        {locaisAtivos.map((item) => <option key={item.id} value={item.nome}>{item.nome}</option>)}
                    </select>
                </Campo>
                <Campo rotulo="Preceptor">
                    <input className="escala-campo" value={preceptor} onChange={(evento) => setPreceptor(evento.target.value)} placeholder="Nome completo" />
                </Campo>
            </div>
            ) : null}

            <div className="escala-conteudo" style={{ gap: "var(--space-2)" }}>
                <h4 className="escala-secao-titulo">Residentes em {mes.rotulo}</h4>
                {ocupacao.alocados.length === 0 ? (
                    <span className="escala-texto-mini">sem alocação</span>
                ) : (
                    <ul className="escala-lista-limpa">
                        {ocupacao.alocados.map((alocacao) => {
                            const residente = alocacao.residenteId ? residentesMap.get(alocacao.residenteId) : undefined
                            return (
                                <li key={alocacao.id} className="escala-linha">
                                    <span className="escala-pessoa-nome">{residente ? nomeResidenteLista(residente, acervo.residentes).replace(/ \([^)]*\)$/, "") : `${alocacao.nomeBruto || "Sem correspondência"} (planilha)`}{alocacao.observacao ? ` (${alocacao.observacao})` : ""}</span>
                                    {residente ? <Chip tom={residente.cohort === "R1" ? "r1" : residente.cohort === "R2" ? "r2" : residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[residente.cohort]}</Chip> : null}
                                    <span className="escala-empurra">
                                        <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => acoes.removerAlocacao(alocacao.id)} disabled={mesFechado}>
                                            Remover
                                        </button>
                                    </span>
                                    <Campo rotulo="Observação">
                                        <input
                                            className="escala-campo escala-campo-pequeno"
                                            aria-label={`Observação para ${residente?.nomeCompleto || "residente"}`}
                                            value={observacoes[alocacao.id] ?? alocacao.observacao ?? ""}
                                            onChange={(evento) => setObservacoes((atuais) => ({ ...atuais, [alocacao.id]: evento.target.value }))}
                                            onKeyDown={(evento) => aoTeclarObservacao(evento, alocacao)}
                                            onBlur={() => salvarObservacaoAlocacao(alocacao)}
                                            placeholder="Ex.: reposição"
                                        />
                                    </Campo>
                                </li>
                            )
                        })}
                    </ul>
                )}
                <Campo rotulo="Observação da alocação">
                    <input className="escala-campo" value={observacaoNova} onChange={(evento) => setObservacaoNova(evento.target.value)} placeholder="Ex.: reposição" disabled={fechado || mesFechado} />
                </Campo>
                <div className="escala-linha" style={{ gap: "var(--space-2)" }}>
                    <select className="escala-campo" aria-label="Alocar residente" value={residenteAlocarId} onChange={(evento) => setResidenteAlocarId(evento.target.value)} disabled={fechado || mesFechado}>
                        <option value="">Selecionar residente</option>
                        {residentesDisponiveis.map((item) => (
                            <option key={item.id} value={item.id}>{nomeResidenteLista(item, acervo.residentes)}</option>
                        ))}
                    </select>
                    <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={alocarSelecionado} disabled={fechado || mesFechado || !residenteAlocarId}>
                        Alocar
                    </button>
                </div>
            </div>
            {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        </Dialogo>
    )
}

const DIAS_CALENDARIO = [1, 2, 3, 4, 5]
const TURNOS_CALENDARIO = [
    { chave: "morning", rotulo: "M" },
    { chave: "afternoon", rotulo: "T" },
] as const

type RecorteCalendario = "servico" | "local" | "disponibilidade"

function CalendarioAnualServico({ acervo }: { acervo: AcervoEscala }) {
    const servicos = Array.from(new Set(acervo.slots.filter((slot) => slot.ativo).map((slot) => slot.servico)))
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
    const [recorte, setRecorte] = useState<RecorteCalendario>("servico")
    const [servicoSelecionado, setServicoSelecionado] = useState("")
    const servico = servicos.includes(servicoSelecionado) ? servicoSelecionado : servicos[0] || ""
    const [localSelecionado, setLocalSelecionado] = useState("")
    const [localAnualSelecionado, setLocalAnualSelecionado] = useState("")
    const [servicoDispSelecionado, setServicoDispSelecionado] = useState("")
    const [copiadoMes, setCopiadoMes] = useState("")
    const locaisDoServico = Array.from(new Set(acervo.slots.filter((slot) => slot.ativo && slot.servico === servico).map((slot) => slot.local).filter((item): item is string => Boolean(item))))
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
    const localFiltro = locaisDoServico.includes(localSelecionado) ? localSelecionado : ""
    const locaisTodos = Array.from(new Set(acervo.slots.filter((slot) => slot.ativo).map((slot) => slot.local).filter((item): item is string => Boolean(item))))
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
    const localAnual = locaisTodos.includes(localAnualSelecionado) ? localAnualSelecionado : locaisTodos[0] || ""
    const servicoDisp = servicos.includes(servicoDispSelecionado) ? servicoDispSelecionado : ""
    const residentes = new Map(acervo.residentes.map((residente) => [residente.id, nomeResidenteLista(residente, acervo.residentes)]))
    const slots = new Map(acervo.slots.map((slot) => [slot.id, slot]))
    const meses = mesesDaJanela(acervo)
    const nomesPorMesTurno = new Map<string, string[]>()
    const alocacoesFiltradas = acervo.alocacoes.filter((alocacao) => {
        const slot = slots.get(alocacao.slotId)
        return slot?.servico === servico && (!localFiltro || slot.local === localFiltro)
    })

    alocacoesFiltradas.forEach((alocacao) => {
        const slot = slots.get(alocacao.slotId)
        if (!slot || slot.servico !== servico) return
        const nomeBase = alocacao.residenteId ? residentes.get(alocacao.residenteId) : `${alocacao.nomeBruto || "Sem correspondência"} (planilha)`
        const nome = `${nomeBase}${alocacao.observacao ? ` (${alocacao.observacao})` : ""}`
        if (!nome) return
        const chave = `${alocacao.mesId}:${slot.diaSemana}:${slot.turno}`
        const nomes = nomesPorMesTurno.get(chave) || []
        if (!nomes.includes(nome)) nomes.push(nome)
        nomesPorMesTurno.set(chave, nomes)
    })

    /* Recortes por local e disponibilidade saem da ocupação de cada mês:
       no local, os slots do local agrupam por serviço dentro da célula;
       na disponibilidade, só entra célula com vaga aberta (slot não
       fechado no mês e livres > 0), somando as vagas do serviço. */
    const linhasLocalPorCelula = new Map<string, string[]>()
    const vagasPorCelula = new Map<string, string[]>()
    if (recorte !== "servico") {
        meses.forEach((mes) => {
            const gruposLocal = new Map<string, Map<string, { nomes: string[]; fechado: boolean }>>()
            const vagas = new Map<string, Map<string, number>>()
            ocupacaoDoMes(acervo, mes.id).forEach((ocupacao) => {
                const slot = ocupacao.slot
                if (!slot.ativo) return
                const chaveCelula = `${mes.id}:${slot.diaSemana}:${slot.turno}`
                if (recorte === "local" && localAnual && slot.local === localAnual) {
                    const porServico = gruposLocal.get(chaveCelula) || new Map<string, { nomes: string[]; fechado: boolean }>()
                    const grupo = porServico.get(slot.servico) || { nomes: [], fechado: true }
                    if (ocupacao.estado !== "closed") grupo.fechado = false
                    ocupacao.alocados.forEach((alocacao) => {
                        const nomeBase = alocacao.residenteId ? residentes.get(alocacao.residenteId) : `${alocacao.nomeBruto || "Sem correspondência"} (planilha)`
                        const nome = `${nomeBase}${alocacao.observacao ? ` (${alocacao.observacao})` : ""}`
                        if (nome && !grupo.nomes.includes(nome)) grupo.nomes.push(nome)
                    })
                    porServico.set(slot.servico, grupo)
                    gruposLocal.set(chaveCelula, porServico)
                }
                if (recorte === "disponibilidade" && ocupacao.situacao !== "indisponivel" && ocupacao.livres > 0 && (!servicoDisp || slot.servico === servicoDisp)) {
                    const porServico = vagas.get(chaveCelula) || new Map<string, number>()
                    porServico.set(slot.servico, (porServico.get(slot.servico) || 0) + ocupacao.livres)
                    vagas.set(chaveCelula, porServico)
                }
            })
            gruposLocal.forEach((porServico, chaveCelula) => {
                const linhas = Array.from(porServico.entries())
                    .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
                    .map((entrada) => {
                        const grupo = entrada[1]
                        if (grupo.nomes.length > 0) return `${entrada[0]}: ${grupo.nomes.join(", ")}`
                        return grupo.fechado ? `${entrada[0]}: fechado` : `${entrada[0]}: —`
                    })
                linhasLocalPorCelula.set(chaveCelula, linhas)
            })
            vagas.forEach((porServico, chaveCelula) => {
                const linhas = Array.from(porServico.entries())
                    .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
                    .map((entrada) => `${entrada[0]} · ${entrada[1]} ${entrada[1] === 1 ? "vaga" : "vagas"}`)
                vagasPorCelula.set(chaveCelula, linhas)
            })
        })
    }

    const linhasDaCelula = (mesId: string, dia: number, turno: string): string[] => {
        const chave = `${mesId}:${dia}:${turno}`
        if (recorte === "local") return linhasLocalPorCelula.get(chave) || []
        if (recorte === "disponibilidade") return vagasPorCelula.get(chave) || []
        return nomesPorMesTurno.get(chave) || []
    }

    const copiarMes = async (mes: Mes) => {
        let texto = ""
        if (recorte === "local" || recorte === "disponibilidade") {
            const linhas: string[] = []
            DIAS_CALENDARIO.forEach((dia) => {
                TURNOS_CALENDARIO.forEach((turno) => {
                    const celula = linhasDaCelula(mes.id, dia, turno.chave)
                    if (celula.length > 0) linhas.push(`${rotuloDiaSemana(dia)} ${turno.rotulo} · ${celula.join("; ")}`)
                })
            })
            const cabecalho = recorte === "local"
                ? `${localAnual} - ${mes.rotulo}`
                : `Vagas abertas - ${mes.rotulo}${servicoDisp ? ` - ${servicoDisp}` : ""}`
            texto = [cabecalho, ...linhas].join("\n")
        } else {
            const grupos = new Map<string, string[]>()
            alocacoesFiltradas
                .filter((alocacao) => alocacao.mesId === mes.id)
                .forEach((alocacao) => {
                    const slot = slots.get(alocacao.slotId)
                    if (!slot) return
                    const residente = alocacao.residenteId ? acervo.residentes.find((item) => item.id === alocacao.residenteId) : null
                    const nomeBase = residente ? nomeResidenteLista(residente, acervo.residentes) : `${alocacao.nomeBruto || "Sem correspondência"} (planilha)`
                    const nome = `${nomeBase}${alocacao.observacao ? ` (${alocacao.observacao})` : ""}`
                    const chave = `${slot.diaSemana}|${slot.turno}`
                    const nomes = grupos.get(chave) || []
                    nomes.push(nome)
                    grupos.set(chave, nomes)
                })
            const linhas = Array.from(grupos.entries()).map((entrada) => {
                const partes = entrada[0].split("|")
                const diaSemana = Number(partes[0])
                const turno = partes[1] === "afternoon" ? "afternoon" : "morning"
                const nomes = entrada[1]
                return { diaSemana, turno, nomes }
            }).sort((a, b) => a.diaSemana - b.diaSemana || a.turno.localeCompare(b.turno))
            const localTexto = localFiltro || Array.from(new Set(alocacoesFiltradas.filter((a) => a.mesId === mes.id).map((a) => slots.get(a.slotId)?.local).filter((v): v is string => Boolean(v)))).join(", ")
            const cabecalho = `${servico} - ${mes.rotulo}${localTexto ? ` - ${localTexto}` : ""}`
            texto = [cabecalho, ...linhas.map((item) => `${rotuloDiaSemana(item.diaSemana)} ${item.turno === "morning" ? "M" : "T"} · ${item.nomes.join("; ")}`)].join("\n")
        }
        const sucesso = await escreverClipboard(texto)
        setCopiadoMes(sucesso ? mes.id : "")
    }

    const selecionarRecorte = (valor: RecorteCalendario) => {
        setRecorte(valor)
        setCopiadoMes("")
    }
    const aoMudarServico = (evento: React.ChangeEvent<HTMLSelectElement>) => {
        setServicoSelecionado(evento.target.value)
        setLocalSelecionado("")
    }
    const aoMudarLocalServico = (evento: React.ChangeEvent<HTMLSelectElement>) => setLocalSelecionado(evento.target.value)
    const aoMudarLocalAnual = (evento: React.ChangeEvent<HTMLSelectElement>) => setLocalAnualSelecionado(evento.target.value)
    const aoMudarServicoDisp = (evento: React.ChangeEvent<HTMLSelectElement>) => setServicoDispSelecionado(evento.target.value)

    const titulo = recorte === "local"
        ? "Residentes por local ao longo do ano"
        : recorte === "disponibilidade"
            ? "Vagas abertas ao longo do ano"
            : "Residentes por serviço ao longo do ano"
    const mostrarTabela = recorte === "servico"
        ? Boolean(servico)
        : recorte === "local"
            ? Boolean(localAnual)
            : vagasPorCelula.size > 0
    const tituloVazio = recorte === "local"
        ? "Nenhum local cadastrado"
        : recorte === "disponibilidade"
            ? "Nenhuma vaga aberta"
            : "Nenhum serviço cadastrado"

    return (
        <section className="escala-secao" aria-label="Calendário anual">
            <div className="escala-secao-topo">
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">{titulo}</h3>
                </div>
                <nav className="ui-tabs" aria-label="Recorte do calendário anual">
                    <button type="button" className="ui-tab" aria-pressed={recorte === "servico"} onClick={() => selecionarRecorte("servico")}>Por serviço</button>
                    <button type="button" className="ui-tab" aria-pressed={recorte === "local"} onClick={() => selecionarRecorte("local")}>Por local</button>
                    <button type="button" className="ui-tab" aria-pressed={recorte === "disponibilidade"} onClick={() => selecionarRecorte("disponibilidade")}>Disponibilidade</button>
                </nav>
            </div>
            <div className="escala-linha">
                {recorte === "servico" ? (
                    <>
                        <div className="escala-campo-grupo escala-calendario-filtro">
                            <label className="escala-campo-rotulo" htmlFor="escala-servico-calendario">Serviço</label>
                            <select id="escala-servico-calendario" className="escala-campo" value={servico} onChange={aoMudarServico}>
                                {servicos.map((item) => <option key={item} value={item}>{item}</option>)}
                            </select>
                        </div>
                        <div className="escala-campo-grupo escala-calendario-filtro">
                            <label className="escala-campo-rotulo" htmlFor="escala-local-calendario">Local</label>
                            <select id="escala-local-calendario" className="escala-campo" value={localFiltro} onChange={aoMudarLocalServico}>
                                <option value="">Todos os locais</option>
                                {locaisDoServico.map((item) => <option key={item} value={item}>{item}</option>)}
                            </select>
                        </div>
                    </>
                ) : null}
                {recorte === "local" ? (
                    <div className="escala-campo-grupo escala-calendario-filtro">
                        <label className="escala-campo-rotulo" htmlFor="escala-local-anual-calendario">Local</label>
                        <select id="escala-local-anual-calendario" className="escala-campo" value={localAnual} onChange={aoMudarLocalAnual}>
                            {locaisTodos.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </div>
                ) : null}
                {recorte === "disponibilidade" ? (
                    <div className="escala-campo-grupo escala-calendario-filtro">
                        <label className="escala-campo-rotulo" htmlFor="escala-servico-disponibilidade-calendario">Serviço</label>
                        <select id="escala-servico-disponibilidade-calendario" className="escala-campo" value={servicoDisp} onChange={aoMudarServicoDisp}>
                            <option value="">Todos os serviços</option>
                            {servicos.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </div>
                ) : null}
            </div>
            {mostrarTabela ? (
                <div className="escala-tabela-rolagem">
                    <table className="escala-tabela escala-calendario-meses">
                        <thead>
                            <tr>
                                <th scope="col" rowSpan={2}>Mês</th>
                                {DIAS_CALENDARIO.map((dia) => <th key={dia} scope="colgroup" colSpan={2}>{rotuloDiaSemana(dia)}</th>)}
                                <th scope="col" rowSpan={2}>Cópia</th>
                            </tr>
                            <tr>
                                {DIAS_CALENDARIO.flatMap((dia) => TURNOS_CALENDARIO.map((turno) => <th className="escala-calendario-dia-fixo" key={`${dia}-${turno.chave}`} scope="col">{turno.rotulo}</th>))}
                            </tr>
                        </thead>
                        <tbody>
                            {meses.map((mes) => (
                                <tr key={mes.id}>
                                    <th scope="row">{mes.rotulo}</th>
                                    {DIAS_CALENDARIO.flatMap((dia) => TURNOS_CALENDARIO.map((turno) => {
                                        const linhas = linhasDaCelula(mes.id, dia, turno.chave)
                                        return (
                                            <td key={`${mes.id}-${dia}-${turno.chave}`}>
                                                {linhas.length === 0 ? <span className="escala-texto-mini">—</span> : recorte === "servico" ? linhas.join(", ") : linhas.map((linha) => <div key={linha}>{linha}</div>)}
                                            </td>
                                        )
                                    }))}
                                    <td><button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => copiarMes(mes)}><Icone nome="copiar" tamanho={14} />{copiadoMes === mes.id ? "Copiado" : "Copiar"}</button></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : <Vazio titulo={tituloVazio} texto="" />}
        </section>
    )
}

function Ambulatorios({ acervo, mesId, acoes }: {
    acervo: AcervoEscala
    mesId: string
    acoes: AcoesEscala
}) {
    const mes = acervo.meses.find((item) => item.id === mesId) || mesesDaJanela(acervo)[0]
    const resumo = resumoDoMes(acervo, mes.id)
    const contagens = contagensPorTurno(acervo, mes.id)
    const [buscaFiltro, setBuscaFiltro] = useState("")
    const [servicoFiltro, setServicoFiltro] = useState("")
    const [localFiltro, setLocalFiltro] = useState("")
    const [tipoFiltro, setTipoFiltro] = useState<TipoServico | "todos">("todos")
    const [somenteVagas, setSomenteVagas] = useState(false)
    const [turnosFiltro, setTurnosFiltro] = useState<string[]>([])
    const todasOcupacoes = ocupacaoDoMes(acervo, mes.id)
    const residentes = new Map(acervo.residentes.map((residente) => [residente.id, residente]))
    const termoBusca = normalizarBusca(buscaFiltro)
    const servicosDisponiveis = Array.from(new Set(acervo.slots.map((slot) => slot.servico))).sort((a, b) => a.localeCompare(b, "pt-BR"))
    const locaisDisponiveis = Array.from(new Set(acervo.slots.map((slot) => slot.local).filter((item): item is string => Boolean(item)))).sort((a, b) => a.localeCompare(b, "pt-BR"))
    const ocupacoes = todasOcupacoes.filter((ocupacao) => {
        if (servicoFiltro && ocupacao.slot.servico !== servicoFiltro) return false
        if (localFiltro && ocupacao.slot.local !== localFiltro) return false
        if (tipoFiltro !== "todos" && ocupacao.slot.tipo !== tipoFiltro) return false
        if (turnosFiltro.length > 0 && !turnosFiltro.includes(`${ocupacao.slot.diaSemana}-${ocupacao.slot.turno}`)) return false
        if (somenteVagas && (ocupacao.situacao === "indisponivel" || ocupacao.livres === 0)) return false
        if (termoBusca && !slotCombinaBusca(ocupacao.slot, ocupacao.alocados, residentes, termoBusca)) return false
        return true
    })
    const gruposOcupacoes = agruparOcupacoesPorDiaTurno(ocupacoes)
    const [alocar, setAlocar] = useState<{ residente: Residente | null; slot: Slot | null } | null>(null)
    const [novoSlot, setNovoSlot] = useState(false)
    const [slotModalId, setSlotModalId] = useState<string | null>(null)
    const [mensagem, setMensagem] = useState("")
    const [mensagemComFalhas, setMensagemComFalhas] = useState(false)

    const ocupacaoEditada = slotModalId ? ocupacoes.find((item) => item.slot.id === slotModalId) || null : null

    const abrirAlocacao = (residente: Residente | null, slot: Slot | null) => {
        setMensagem("")
        setMensagemComFalhas(false)
        setAlocar({ residente, slot })
    }

    const fecharAlocacao = () => setAlocar(null)

    const concluirAlocacao = (texto: string, comFalhas: boolean) => {
        setAlocar(null)
        setMensagem(texto)
        setMensagemComFalhas(comFalhas)
    }

    const salvarSlot = (dados: DadosNovoSlot) => {
        acoes.adicionarSlot(dados)
        setNovoSlot(false)
        setMensagemComFalhas(false)
        setMensagem(`Ambulatório criado: ${dados.servico}.`)
    }

    const exportarAmbulatoriosCsv = () => {
        const linhas = ocupacoes.map((ocupacao) => {
            const alocados = ocupacao.alocados.map((alocacao) => {
                const residente = alocacao.residenteId ? residentes.get(alocacao.residenteId) : undefined
                const nome = residente
                    ? nomeResidenteLista(residente, acervo.residentes).replace(/ \([^)]*\)$/, "")
                    : `${alocacao.nomeBruto || "Sem correspondência"} (planilha)`
                return alocacao.observacao ? `${nome} (${alocacao.observacao})` : nome
            }).join(", ")
            return [
                rotuloDiaSemana(ocupacao.slot.diaSemana),
                rotuloTurno(ocupacao.slot.turno),
                ocupacao.slot.servico,
                ocupacao.slot.preceptor || "",
                ocupacao.slot.local || "",
                String(ocupacao.capacidade),
                alocados,
                String(ocupacao.livres),
                SITUACAO_CSV_ROTULO[ocupacao.situacao],
            ]
        })
        exportarCsv(
            `ambulatorios-${mes.ano}-${String(mes.mes).padStart(2, "0")}.csv`,
            ["Dia", "Turno", "Ambulatório", "Preceptoria", "Local", "Capacidade", "Alocados", "Livres", "Situação"],
            linhas,
        )
    }

    return (
        <div className="escala-conteudo">
            <section className="escala-secao">

                <div className="escala-kpis">
                    <Kpi valor={resumo.livres} rotulo="ambulatórios livres" tom="ok" />
                    <Kpi valor={resumo.parciais} rotulo="com vaga parcial" />
                    <Kpi valor={resumo.cheios} rotulo="completos" tom={resumo.cheios > 0 ? "atencao" : undefined} />
                    <Kpi valor={resumo.indisponiveis} rotulo="indisponíveis no mês" />
                    <Kpi valor={resumo.obrigatoriosLivres} rotulo="obrigatórios ainda com vaga" tom={resumo.obrigatoriosLivres > 0 ? "atencao" : "ok"} />
                    <Kpi valor={`${resumo.ocupadas}/${resumo.vagasTotais}`} rotulo="vagas preenchidas" />
                </div>
                {mensagem ? <Aviso tom={mensagemComFalhas ? "erro" : "ok"}>{mensagem}</Aviso> : null}
            </section>

            <section className="escala-secao">
                <div className="escala-secao-topo">
                    <div className="escala-secao-cabecalho">
                        <h3 className="escala-secao-titulo">Vagas por dia e turno</h3>

                    </div>
                </div>
                <GradeSemana contagens={contagens} selecionados={turnosFiltro} onAlternar={(chave) => setTurnosFiltro((atuais) => atuais.includes(chave) ? atuais.filter((item) => item !== chave) : [...atuais, chave])} />
            </section>

            <section className="escala-secao">
                <div className="escala-secao-topo">
                    <div className="escala-secao-cabecalho">
                        <h3 className="escala-secao-titulo">Ambulatórios de {mes.rotulo.toLowerCase()}</h3>
                    </div>
                    <div className="escala-linha">
                        <>
                            <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={exportarAmbulatoriosCsv}>
                                <Icone nome="download" tamanho={14} /> Exportar CSV
                            </button>
                            <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={() => abrirAlocacao(null, null)}>
                                <Icone nome="pessoa" tamanho={14} /> Alocar residente
                            </button>
                            <button type="button" className="escala-botao escala-botao-pequeno" onClick={() => setNovoSlot(true)}>
                                <Icone nome="mais" tamanho={14} /> Novo ambulatório
                            </button>
                        </>
                    </div>
                </div>
                <div className="escala-filtros">
                    <Campo rotulo="Buscar">
                        <input className="escala-campo" type="search" data-escala-busca="true" value={buscaFiltro} onChange={(evento) => setBuscaFiltro(evento.target.value)} placeholder="Serviço, preceptor, local, residente..." />
                    </Campo>
                    <Campo rotulo="Serviço">
                        <select className="escala-campo" value={servicoFiltro} onChange={(evento) => setServicoFiltro(evento.target.value)}>
                            <option value="">Todos os serviços</option>
                            {servicosDisponiveis.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </Campo>
                    <Campo rotulo="Local">
                        <select className="escala-campo" value={localFiltro} onChange={(evento) => setLocalFiltro(evento.target.value)}>
                            <option value="">Todos os locais</option>
                            {locaisDisponiveis.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </Campo>
                    <Campo rotulo="Tipo">
                        <select className="escala-campo" value={tipoFiltro} onChange={(evento) => setTipoFiltro(evento.target.value as TipoServico | "todos")}>
                            <option value="todos">Obrigatórios e opcionais</option>
                            <option value="mandatory">Obrigatório</option>
                            <option value="optional">Opcional</option>
                        </select>
                    </Campo>
                    <label className="escala-filtros-acao" style={{ gap: "var(--space-2)", minHeight: "var(--control-h)", color: "var(--text)" }}>
                        <input type="checkbox" checked={somenteVagas} onChange={(evento) => setSomenteVagas(evento.target.checked)} />
                        <span className="escala-texto-fraco">Só com vaga</span>
                    </label>
                    <span className="escala-texto-fraco escala-filtros-acao" aria-label="Vagas no filtro atual">
                        {ocupacoes.reduce((soma, item) => soma + Math.max(0, item.livres), 0)}/{ocupacoes.reduce((soma, item) => soma + item.capacidade, 0)} vagas livres
                    </span>
                    <button type="button" className="escala-botao escala-botao-fantasma" onClick={() => { setBuscaFiltro(""); setServicoFiltro(""); setLocalFiltro(""); setTipoFiltro("todos"); setSomenteVagas(false); setTurnosFiltro([]) }}>Limpar filtros</button>
                </div>
                <div className="escala-tabela-rolagem">
                    <table className="escala-tabela escala-tabela-ambulatorios">
                        <thead>
                            <tr>
                                <th scope="col">Ambulatório</th>
                                <th scope="col">Tipo</th>
                                <th scope="col">Dia e turno</th>
                                <th scope="col">Local</th>
                                <th scope="col">Preceptor</th>
                                <th scope="col">Capacidade</th>
                                <th scope="col">Residentes</th>
                                <th scope="col">Ações</th>
                            </tr>
                        </thead>
                        <tbody>
                            {gruposOcupacoes.map((grupo) => (
                                <React.Fragment key={`${grupo.diaSemana}-${grupo.turno}`}>
                                    <tr className="escala-tabela-grupo"><td colSpan={8}>{rotuloDiaSemana(grupo.diaSemana)} · {rotuloTurno(grupo.turno)}</td></tr>
                                    {grupo.ocupacoes.map((ocupacao) => {
                                const slot = ocupacao.slot
                                return (
                                    <tr key={slot.id} className="escala-linha-local" style={{ "--local-cor": acervo.locais.find((item) => item.nome === slot.local)?.cor || "var(--border-strong)" } as React.CSSProperties}>
                                        <td className="escala-celula-nome">
                                            <div className="escala-linha" style={{ gap: "var(--space-2)" }}>
                                                <span>{slot.servico}</span>
                                                {!slot.ativo ? <Chip tom="perigo">inativo</Chip> : null}
                                            </div>
                                        </td>
                                        <td>
                                            <Chip tom={slot.tipo === "mandatory" ? "acento" : "neutro"}>{TIPO_ROTULO[slot.tipo]}</Chip>
                                        </td>
                                        <td>
                                            <div className="escala-texto-fraco">{rotuloDiaSemana(slot.diaSemana)}, {slot.turno === "morning" ? "M" : "T"}</div>
                                            {slot.horaInicio ? <span className="escala-texto-mini">{slot.horaInicio}</span> : null}
                                        </td>
                                        <td>
                                            <div className="escala-texto-fraco escala-catalogo-tag" style={{ "--catalogo-cor": acervo.locais.find((item) => item.nome === slot.local)?.cor || "var(--text-muted)" } as React.CSSProperties}><span />{slot.local || "a confirmar"}</div>
                                        </td>
                                        <td>
                                            <span className="escala-texto-mini">{slot.preceptor || "não registrado"}</span>
                                        </td>
                                        <td>
                                            <MedidorCapacidade ocupadas={ocupacao.ocupadas} capacidade={ocupacao.capacidade} situacao={ocupacao.situacao} /><SituacaoChip situacao={ocupacao.situacao} />
                                        </td>
                                        <td>
                                            {ocupacao.residentes.length === 0 && ocupacao.nomesSemCorrespondencia.length === 0 ? (
                                                <span className="escala-texto-mini">sem alocação</span>
                                            ) : (
                                                <ul className="escala-lista-limpa">
                                                    {ocupacao.alocados.map((alocacao) => {
                                                        const residente = alocacao.residenteId ? residentes.get(alocacao.residenteId) : undefined
                                                        return (
                                                            <li key={alocacao.id} className="escala-linha">
                                                                <span className="escala-pessoa-nome">{residente ? nomeResidenteLista(residente, acervo.residentes).replace(/ \([^)]*\)$/, "") : `${alocacao.nomeBruto || "Sem correspondência"} (planilha)`}{alocacao.observacao ? ` (${alocacao.observacao})` : ""}</span>
                                                                {residente ? <Chip tom={residente.cohort === "R1" ? "r1" : residente.cohort === "R2" ? "r2" : residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[residente.cohort]}</Chip> : null}
                                                            </li>
                                                        )
                                                    })}
                                                </ul>
                                            )}
                                        </td>
                                        <td>
                                            <div className="escala-celula-acoes">
                                                <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => setSlotModalId(slot.id)}>Editar</button>
                                            </div>
                                        </td>
                                    </tr>
                                )
                                    })}
                                </React.Fragment>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <CalendarioAnualServico acervo={acervo} />

            {alocar ? (
                <DialogoAlocar
                    acervo={acervo}
                    mes={mes}
                    residenteInicial={alocar.residente}
                    slotInicial={alocar.slot}
                    acoes={acoes}
                    onFechar={fecharAlocacao}
                    onConcluir={concluirAlocacao}
                />
            ) : null}

            {novoSlot ? (
                <DialogoNovoSlot acervo={acervo} onFechar={() => setNovoSlot(false)} onSalvar={salvarSlot} />
            ) : null}


            {ocupacaoEditada ? (
                <DialogoEditarAmbulatorio
                    acervo={acervo}
                    mes={mes}
                    ocupacao={ocupacaoEditada}
                    acoes={acoes}
                    onFechar={() => setSlotModalId(null)}
                    onMensagem={setMensagem}
                />
            ) : null}
        </div>
    )
}

/* ── Registro de residentes ──────────────────────────────────────────── */

function DialogoNovoResidente({ residente, onFechar, onSalvar }: {
    residente?: Residente
    onFechar: () => void
    onSalvar: (dados: DadosNovoResidente) => void
}) {
    const [nomeCompleto, setNomeCompleto] = useState(residente?.nomeCompleto || "")
    const [cohort, setCohort] = useState<"R1" | "R2" | "R3" | "graduated" | "inactive">(residente?.cohort || "R1")
    const [cidade, setCidade] = useState(residente?.cidade || "")
    const [erro, setErro] = useState("")

    const salvar = () => {
        if (!nomeCompleto.trim()) {
            setErro("Informe o nome completo do residente.")
            return
        }
        onSalvar({
            nomeCompleto,
            cohort: cohort === "R2" ? "R2" : cohort === "R3" ? "R3" : "R1",
            variante: cidade === "Tauá" ? "taua" : cidade === "Caucaia" ? "caucaia" : "fortaleza",
            cidade,
        })
    }

    return (
        <Dialogo
            titulo={residente ? "Editar residente" : "Novo residente"}
            largo
            onFechar={onFechar}
            rodape={(
                <>
                    <button type="button" className="escala-botao" onClick={onFechar}>Cancelar</button>
                    <button type="button" className="escala-botao escala-botao-primario" onClick={salvar}>{residente ? "Salvar" : "Criar residente"}</button>
                </>
            )}
        >
            <div className="escala-grade-2">
                <Campo rotulo="Nome completo">
                    <input className="escala-campo" value={nomeCompleto} onChange={(evento) => setNomeCompleto(evento.target.value)} placeholder="Nome e sobrenomes" />
                </Campo>
                <Campo rotulo="Turma">
                    <select className="escala-campo" value={cohort} onChange={(evento) => setCohort(evento.target.value as "R1" | "R2" | "R3" | "graduated" | "inactive")}>
                        <option value="R1">R1</option>
                        <option value="R2">R2</option>
                        <option value="R3">R3</option>
                    </select>
                </Campo>
                <Campo rotulo="Município">
                    <select className="escala-campo" value={cidade} onChange={(evento) => setCidade(evento.target.value)}>
                        <option value="">Selecione</option>
                        <option value="Fortaleza">Fortaleza</option>
                        <option value="Caucaia">Caucaia</option>
                        <option value="Tauá">Tauá</option>
                    </select>
                </Campo>
            </div>
            {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        </Dialogo>
    )
}

function Registro({ acervo, mesId, acoes, onVerResidente }: {
    acervo: AcervoEscala
    mesId: string
    acoes: AcoesEscala
    onVerResidente: (residenteId: string) => void
}) {
    const mes = acervo.meses.find((item) => item.id === mesId) || mesesDaJanela(acervo)[0]
    const [busca, setBusca] = useState("")
    const [coorte, setCoorte] = useState("todos")
    const [municipio, setMunicipio] = useState("todos")
    const [novoResidente, setNovoResidente] = useState(false)
    const [nomeEditavelId, setNomeEditavelId] = useState<string | null>(null)
    const [mensagem, setMensagem] = useState("")
    const [mensagemComFalhas, setMensagemComFalhas] = useState(false)

    const ordemTurmas: Cohort[] = ["R1", "R2", "R3", "graduated", "inactive"]
    const residentesFiltrados = acervo.residentes
        .filter((residente) => residente.ativo)
        .filter((residente) => coorte === "todos" || residente.cohort === coorte)
        .filter((residente) => municipio === "todos" || (residente.cidade || "") === municipio)
        .filter((residente) => {
            if (!busca.trim()) return true
            return residente.nomeCompleto.toLowerCase().includes(busca.trim().toLowerCase())
        })
    const gruposTurma = ordemTurmas
        .map((turma) => ({
            turma,
            itens: residentesFiltrados
                .filter((residente) => residente.cohort === turma)
                .slice()
                .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR")),
        }))
        .filter((grupo) => grupo.itens.length > 0)
    const cidadesDisponiveis = Array.from(new Set(acervo.residentes.map((residente) => residente.cidade || "").filter(Boolean))).sort((a, b) => a.localeCompare(b, "pt-BR"))

    const aoBuscar = (evento: React.ChangeEvent<HTMLInputElement>) => setBusca(evento.target.value)
    const aoMudarCoorte = (evento: React.ChangeEvent<HTMLSelectElement>) => setCoorte(evento.target.value)

    const salvarResidente = (dados: DadosNovoResidente) => {
        acoes.adicionarResidente(dados)
        setNovoResidente(false)
        setMensagemComFalhas(false)
        setMensagem(`Residente criado: ${dados.nomeCompleto}.`)
    }

    /* Status externo do mês (sem alocação no ambulatório): definirServicoExterno
       valida o status, devolve o erro e, ao limpar (null), volta pra
       "rotation"/"unregistered" conforme exista alocação. */
    const alterarStatus = (residente: Residente, valor: string) => {
        const status = STATUS_SELETOR.find((item) => item === valor) || null
        const falha = acoes.definirServicoExterno(residente.id, mes.id, status)
        if (falha) {
            setMensagemComFalhas(true)
            setMensagem(falha)
            return
        }
        setMensagemComFalhas(false)
        setMensagem(status
            ? `${nomeResidenteSemTurma(residente, acervo.residentes)} · ${STATUS_ROTULO[status]} em ${mes.rotulo}.`
            : `${nomeResidenteSemTurma(residente, acervo.residentes)} sem status externo em ${mes.rotulo}.`)
    }

    const editarResidenteDireto = (residente: Residente, campo: keyof DadosNovoResidente, valor: string) => {
        const cidade = campo === "cidade" ? valor : residente.cidade || ""
        const dados: DadosNovoResidente = {
            nomeCompleto: residente.nomeCompleto,
            cohort: residente.cohort,
            variante: cidade === "Tauá" ? "taua" : cidade === "Caucaia" ? "caucaia" : "fortaleza",
            cidade,
        }
        acoes.editarResidente(residente.id, { ...dados, [campo]: valor })
    }

    const salvarNome = (residente: Residente, valor: string) => {
        editarResidenteDireto(residente, "nomeCompleto", valor)
        setNomeEditavelId(null)
    }

    return (
        <div className="escala-conteudo">
            <section className="escala-secao">

                <div className="escala-secao-topo">
                    <div className="escala-secao-cabecalho">
                        <h3 className="escala-secao-titulo">Registro de residentes</h3>
                    </div>
                    <div className="escala-linha">
                        <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={() => setNovoResidente(true)}>
                            <Icone nome="mais" tamanho={14} /> Novo residente
                        </button>
                    </div>
                </div>
                {mensagem ? <Aviso tom={mensagemComFalhas ? "erro" : "ok"}>{mensagem}</Aviso> : null}
                <div className="escala-filtros">
                    <Campo rotulo="Município">
                        <select className="escala-campo" value={municipio} onChange={(evento) => setMunicipio(evento.target.value)}>
                            <option value="todos">Todos os municípios</option>
                            <option value="Fortaleza">Fortaleza</option>
                            <option value="Caucaia">Caucaia</option>
                            <option value="Tauá">Tauá</option>
                            {cidadesDisponiveis.filter((cidade) => !["Fortaleza", "Caucaia", "Tauá"].includes(cidade)).map((cidade) => <option key={cidade} value={cidade}>{cidade}</option>)}
                            <option value="">Não registrado</option>
                        </select>
                    </Campo>
                    <Campo rotulo="Turma">
                        <select className="escala-campo" value={coorte} onChange={aoMudarCoorte}>
                            <option value="todos">Todas as turmas</option>
                            <option value="R1">R1</option>
                            <option value="R2">R2</option>
                            <option value="R3">R3</option>
                            <option value="graduated">Formados</option>
                            <option value="inactive">Inativos</option>
                        </select>
                    </Campo>
                    <Campo rotulo="Buscar por nome">
                        <input className="escala-campo" type="search" data-escala-busca="true" value={busca} onChange={aoBuscar} placeholder="Nome completo" />
                    </Campo>
                </div>
                <div className="escala-tabela-rolagem">
                    <table className="escala-tabela escala-tabela-residentes">
                        <thead>
                            <tr>
                                <th scope="col">Turma</th>
                                <th scope="col">Município</th>
                                <th scope="col">Residente</th>
                                <th scope="col">Status em {mes.rotulo}</th>
                                <th scope="col">Ficha</th>
                            </tr>
                        </thead>
                        <tbody>
                            {gruposTurma.map((grupo) => (
                                <React.Fragment key={grupo.turma}>
                                    <tr className="escala-tabela-grupo"><td colSpan={5}>{COHORT_ROTULO[grupo.turma]}</td></tr>
                                    {grupo.itens.map((residente) => {
                                        const status = statusDoResidente(acervo, residente.id, mes.id)
                                        const statusTexto = status && status.status !== "rotation"
                                            ? STATUS_ROTULO[status.status]
                                            : status?.status === "rotation"
                                                ? "Rotação"
                                                : "Sem registro"
                                        return (
                                            <tr key={residente.id}>
                                                <td>
                                                    <span className={`escala-chip escala-chip-${residente.cohort === "R1" ? "r1" : residente.cohort === "R2" ? "r2" : residente.cohort === "R3" ? "r3" : "neutro-forte"} escala-chip-seletor`}>
                                                        {COHORT_ROTULO[residente.cohort]}
                                                        <span className="escala-chip-seta"><Icone nome="chevron-baixo" tamanho={12} /></span>
                                                        <select className="escala-chip-select-nativo" aria-label="Turma" value={residente.cohort} onChange={(evento) => editarResidenteDireto(residente, "cohort", evento.target.value)}>
                                                            <option value="R1">R1</option><option value="R2">R2</option><option value="R3">R3</option><option value="graduated">Formado</option><option value="inactive">Inativo</option>
                                                        </select>
                                                    </span>
                                                </td>
                                                <td>
                                                    <span className="escala-chip escala-chip-seletor">
                                                        {residente.cidade || "não registrado"}
                                                        <span className="escala-chip-seta"><Icone nome="chevron-baixo" tamanho={12} /></span>
                                                        <select className="escala-chip-select-nativo" aria-label="Município" value={residente.cidade || ""} onChange={(evento) => editarResidenteDireto(residente, "cidade", evento.target.value)}>
                                                            <option value="">Selecione</option><option value="Fortaleza">Fortaleza</option><option value="Caucaia">Caucaia</option><option value="Tauá">Tauá</option>
                                                        </select>
                                                    </span>
                                                </td>
                                                <td className="escala-celula-nome">
                                                    {nomeEditavelId === residente.id ? (
                                                        <CampoInline
                                                            ariaLabel="Nome do residente"
                                                            valorInicial={residente.nomeCompleto}
                                                            onSalvar={(valor) => salvarNome(residente, valor)}
                                                            onCancelar={() => setNomeEditavelId(null)}
                                                        />
                                                    ) : (
                                                        <div className="escala-linha">
                                                            <button type="button" className="escala-nome-editavel" onClick={() => setNomeEditavelId(residente.id)}>{nomeResidenteSemTurma(residente, acervo.residentes)}</button>
                                                            {!residente.ativo ? <Chip tom="neutro">inativo</Chip> : null}
                                                        </div>
                                                    )}
                                                </td>
                                                <td>
                                                    <div className="escala-linha">
                                                        <span className={`escala-chip${status?.status === "rotation" ? " escala-chip-ok" : status ? " escala-chip-atencao" : ""} escala-chip-seletor`}>
                                                            {statusTexto}
                                                            <span className="escala-chip-seta"><Icone nome="chevron-baixo" tamanho={12} /></span>
                                                            <select
                                                                className="escala-chip-select-nativo"
                                                                aria-label={`Status de ${residente.nomeCompleto} em ${mes.rotulo}`}
                                                                value={status && STATUS_SELETOR.includes(status.status) ? status.status : ""}
                                                                disabled={mes.estado === "closed"}
                                                                onChange={(evento) => alterarStatus(residente, evento.target.value)}
                                                            >
                                                                <option value="">Sem status</option>
                                                                {STATUS_SELETOR.map((item) => <option key={item} value={item}>{STATUS_ROTULO[item]}</option>)}
                                                            </select>
                                                        </span>
                                                    </div>
                                                    {status?.textoOrigem ? <span className="escala-texto-mini">{status.textoOrigem}</span> : null}
                                                </td>
                                                <td><button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => onVerResidente(residente.id)}>Ver ficha</button></td>
                                            </tr>
                                        )
                                    })}
                                </React.Fragment>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            {novoResidente ? (
                <DialogoNovoResidente onFechar={() => setNovoResidente(false)} onSalvar={salvarResidente} />
            ) : null}

        </div>
    )
}

/* ── Controle ────────────────────────────────────────────────────────── */

function Controle({ acervo, onVerResidente }: { acervo: AcervoEscala; onVerResidente: (residenteId: string) => void }) {
    const resumo = resumoControle(acervo)
    const pendencias = resumo.pendencias
    const [busca, setBusca] = useState("")
    const [coorte, setCoorte] = useState("todos")
    const [requisitoFiltro, setRequisitoFiltro] = useState("todos")
    const termoBusca = normalizarBusca(busca)
    const residentes = acervo.residentes
        .filter((residente) => residente.ativo && (residente.cohort === "R1" || residente.cohort === "R2"))
        .filter((residente) => coorte === "todos" || residente.cohort === coorte)
        .slice()
        .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"))
        .map((residente) => {
            const linhas = requisitosDoResidente(acervo, residente.id)
            const pendentes = linhas.filter((linha) => !linha.concluido)
            return { residente, linhas, pendentes }
        })
        .filter((item) => {
            if (requisitoFiltro !== "todos" && !item.pendentes.some((linha) => linha.requisito.id === requisitoFiltro)) return false
            if (!termoBusca) return true
            if (normalizarBusca(item.residente.nomeCompleto).includes(termoBusca)) return true
            return item.pendentes.some((linha) => normalizarBusca(linha.requisito.rotulo).includes(termoBusca))
        })

    const pendenciasFiltradas = pendencias
        .filter((grupo) => requisitoFiltro === "todos" || grupo.requisito.id === requisitoFiltro)
        .map((grupo) => ({
            ...grupo,
            residentes: grupo.residentes.filter((residente) => {
                if (coorte !== "todos" && residente.cohort !== coorte) return false
                if (!termoBusca) return true
                return normalizarBusca(residente.nomeCompleto).includes(termoBusca)
                    || normalizarBusca(grupo.requisito.rotulo).includes(termoBusca)
            }),
        }))

    const aoBuscar = (evento: React.ChangeEvent<HTMLInputElement>) => setBusca(evento.target.value)
    const aoMudarCoorte = (evento: React.ChangeEvent<HTMLSelectElement>) => setCoorte(evento.target.value)
    const aoMudarRequisito = (evento: React.ChangeEvent<HTMLSelectElement>) => setRequisitoFiltro(evento.target.value)

    const exportarControleCsv = () => {
        const linhas = residentes.map((item) => {
            const cumpridos = item.linhas.filter((linha) => linha.concluido).length
            return [
                nomeResidenteLista(item.residente, acervo.residentes).replace(/ \([^)]*\)$/, ""),
                COHORT_ROTULO[item.residente.cohort],
                `${cumpridos} de ${item.linhas.length}`,
                item.pendentes.length === 0 ? "em dia" : item.pendentes.map((linha) => linha.requisito.rotulo).join(", "),
            ]
        })
        exportarCsv(
            "controle-requisitos.csv",
            ["Residente", "Turma", "Requisitos cumpridos", "Requisitos pendentes"],
            linhas,
        )
    }

    const cartao = (grupo: PendenciaRequisito) => (
        <div key={grupo.requisito.id} className="escala-grupo">
            <div className="escala-grupo-topo">
                <h4 className="escala-grupo-titulo">{grupo.requisito.rotulo}</h4>
                <span className="escala-grupo-contagem">{grupo.residentes.length}</span>
            </div>
            {grupo.residentes.length === 0 ? (
                <p className="escala-texto-mini">Ninguém deve este requisito.</p>
            ) : (
                <ul className="escala-lista-limpa">
                    {grupo.residentes.map((residente) => (
                        <li key={residente.id} className="escala-linha-pessoa">
                            <button type="button" className="escala-link-pessoa" onClick={() => onVerResidente(residente.id)}>
                                {nomeResidenteLista(residente, acervo.residentes).replace(/ \([^)]*\)$/, "")}
                            </button>
                            <Chip tom={residente.cohort === "R1" ? "r1" : residente.cohort === "R2" ? "r2" : residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[residente.cohort]}</Chip>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )

    return (
        <div className="escala-conteudo">
            <section className="escala-secao">
                <div className="escala-secao-topo">
                    <div className="escala-secao-cabecalho">
                        <h3 className="escala-secao-titulo">Controle de requisitos</h3>
                    </div>
                    <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={exportarControleCsv}>
                        <Icone nome="download" tamanho={14} /> Exportar CSV
                    </button>
                </div>
                <div className="escala-kpis">
                    <Kpi valor={resumo.total} rotulo="residentes R1 e R2" />
                    <Kpi valor={resumo.comPendencia} rotulo="com requisito pendente" tom={resumo.comPendencia > 0 ? "atencao" : "ok"} />
                    <Kpi valor={resumo.semPendencia} rotulo="sem pendência" tom="ok" />
                    <Kpi valor={pendencias.reduce((soma, grupo) => soma + grupo.residentes.length, 0)} rotulo="pendências no total" />
                </div>
                <div className="escala-filtros">
                    <Campo rotulo="Turma">
                        <select className="escala-campo" value={coorte} onChange={aoMudarCoorte}>
                            <option value="todos">R1 e R2</option>
                            <option value="R1">Só R1</option>
                            <option value="R2">Só R2</option>
                        </select>
                    </Campo>
                    <Campo rotulo="Requisito">
                        <select className="escala-campo" value={requisitoFiltro} onChange={aoMudarRequisito}>
                            <option value="todos">Todos os requisitos</option>
                            {pendencias.map((grupo) => (
                                <option key={grupo.requisito.id} value={grupo.requisito.id}>{grupo.requisito.rotulo}</option>
                            ))}
                        </select>
                    </Campo>
                    <Campo rotulo="Buscar por nome ou requisito">
                        <input className="escala-campo" type="search" data-escala-busca="true" value={busca} onChange={aoBuscar} placeholder="Ex.: Ana, Cardiologia" />
                    </Campo>
                </div>
            </section>

            <section className="escala-secao" style={{ order: 2 }}>
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Por serviço ({pendenciasFiltradas.length})</h3>
                </div>
                <div className="escala-grupos">
                    {pendenciasFiltradas.map(cartao)}
                </div>
            </section>

            <section className="escala-secao" style={{ order: 1 }}>
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Pendências por residente ({residentes.length})</h3>
                </div>
                <div className="escala-tabela-rolagem">
                    <table className="escala-tabela escala-tabela-ambulatorios">
                        <thead>
                            <tr>
                                <th scope="col">Residente</th>
                                <th scope="col">Turma</th>
                                <th scope="col">Cumpridos</th>
                                <th scope="col">Pendentes</th>
                            </tr>
                        </thead>
                        <tbody>
                            {residentes.length === 0 ? (
                                <tr>
                                    <td colSpan={4}>
                                        <p className="escala-texto-fraco">Nenhum residente com esses filtros.</p>
                                    </td>
                                </tr>
                            ) : residentes.map((item) => {
                                const cumpridos = item.linhas.filter((linha) => linha.concluido).length
                                return (
                                    <tr key={item.residente.id}>
                                        <td className="escala-celula-nome">
                                            <button type="button" className="escala-link-pessoa" onClick={() => onVerResidente(item.residente.id)}>
                                                {nomeResidenteLista(item.residente, acervo.residentes).replace(/ \([^)]*\)$/, "")}
                                            </button>
                                        </td>
                                        <td><Chip tom={item.residente.cohort === "R1" ? "r1" : item.residente.cohort === "R2" ? "r2" : item.residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[item.residente.cohort]}</Chip></td>
                                        <td>{cumpridos} de {item.linhas.length}</td>
                                        <td>
                                            {item.pendentes.length === 0 ? (
                                                <Chip tom="ok">em dia</Chip>
                                            ) : (
                                                <div className="escala-linha">
                                                    {item.pendentes.map((linha) => (
                                                        <Chip key={linha.requisito.id} tom="atencao">{linha.requisito.rotulo}</Chip>
                                                    ))}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    )
}

/* ── Auditoria ───────────────────────────────────────────────────────── */

function Auditoria({ acervo }: { acervo: AcervoEscala }) {
    const registros = acervo.auditoria.slice().sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
    return (
        <div className="escala-conteudo">
            <section className="escala-secao">
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Registro de alterações</h3>
                </div>
                {registros.length === 0 ? (
                    <Vazio titulo="Nenhuma alteração registrada" texto="" />
                ) : (
                    <ul className="escala-lista-limpa">
                        {registros.map((registro) => (
                            <li key={registro.id} className="escala-linha-pessoa" style={{ alignItems: "flex-start" }}>
                                <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                                    <span className="escala-pessoa-nome">{registro.acao}</span>
                                    <span className="escala-texto-mini">{registro.detalhe}</span>
                                    <span className="escala-texto-origem">{registro.entidade} · {registro.entidadeId || "sem id"}</span>
                                </div>
                                <span className="escala-empurra">
                                    <span className="escala-texto-mini">{registro.ator} · {formatarData(registro.criadoEm)}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    )
}

/* ── Inconsistências ─────────────────────────────────────────────────── */

function Inconsistencias({ acervo, acoes }: { acervo: AcervoEscala; acoes: AcoesEscala }) {
    const resumo = inconsistenciasGlobais(acervo)
    const [selecionados, setSelecionados] = useState<Record<string, string>>({})
    const [alocarItem, setAlocarItem] = useState<{ residente: Residente; mes: Mes } | null>(null)
    const [mensagem, setMensagem] = useState("")
    const [mensagemComFalhas, setMensagemComFalhas] = useState(false)
    const [erro, setErro] = useState("")

    const residentesOrdenados = acervo.residentes
        .filter((item) => item.ativo)
        .slice()
        .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"))

    const gruposPorNome = new Map<string, InconsistenciaNome[]>()
    const semNome: InconsistenciaNome[] = []
    resumo.nomes.forEach((item) => {
        const nomeBruto = item.alocacao.nomeBruto
        if (nomeBruto === null || nomeBruto === "") {
            semNome.push(item)
            return
        }
        const grupo = gruposPorNome.get(nomeBruto) || []
        grupo.push(item)
        gruposPorNome.set(nomeBruto, grupo)
    })
    const gruposNome = Array.from(gruposPorNome.entries()).sort(([nomeA], [nomeB]) => nomeA.localeCompare(nomeB, "pt-BR"))

    const atribuir = (alocacaoId: string, nomeBruto: string) => {
        const residenteId = selecionados[alocacaoId]
        if (!residenteId) return
        const falha = acoes.atribuirNomeBruto(alocacaoId, residenteId)
        if (falha) {
            setErro(falha)
            return
        }
        const pessoa = acervo.residentes.find((item) => item.id === residenteId)
        setErro("")
        setMensagemComFalhas(false)
        setMensagem(`${nomeBruto} → ${pessoa ? nomeCurto(pessoa.nomeCompleto) : "residente"} atribuído.`)
    }

    const atribuirTodas = async (nomeBruto: string) => {
        const chave = `nome:${nomeBruto}`
        const residenteId = selecionados[chave]
        if (!residenteId) return
        const pessoa = acervo.residentes.find((item) => item.id === residenteId)
        const quantidade = gruposPorNome.get(nomeBruto)?.length || 0
        const falha = await acoes.atribuirNomeBrutoEmMassa(nomeBruto, residenteId)
        if (falha) {
            setErro(falha)
            return
        }
        setErro("")
        setMensagemComFalhas(false)
        setMensagem(`${quantidade} ocorrências de “${nomeBruto}” → ${pessoa ? nomeCurto(pessoa.nomeCompleto) : "residente"}.`)
        setSelecionados((atuais) => {
            const seguintes = { ...atuais }
            delete seguintes[chave]
            return seguintes
        })
    }

    const removerInconsistencia = (alocacaoId: string, nomeBruto: string) => {
        acoes.removerAlocacao(alocacaoId)
        setErro("")
        setMensagemComFalhas(false)
        setMensagem(`Entrada removida: ${nomeBruto}.`)
    }

    const concluirAlocacao = (texto: string, comFalhas: boolean) => {
        setAlocarItem(null)
        setMensagem(texto)
        setMensagemComFalhas(comFalhas)
    }

    return (
        <div className="escala-conteudo">
            <section className="escala-secao">
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Inconsistências</h3>
                </div>
                <div className="escala-kpis">
                    <Kpi valor={resumo.nomes.length} rotulo="nomes sem correspondência" tom={resumo.nomes.length > 0 ? "atencao" : "ok"} />
                    <Kpi valor={resumo.divergentes.length} rotulo="divergências de planilha" tom={resumo.divergentes.length > 0 ? "perigo" : "ok"} />
                </div>
                {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
                {mensagem ? <Aviso tom={mensagemComFalhas ? "erro" : "ok"}>{mensagem}</Aviso> : null}
            </section>

            <section className="escala-secao">
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Nomes sem correspondência</h3>
                </div>
                {resumo.nomes.length === 0 ? (
                    <Vazio titulo="Nenhum nome sem correspondência" texto="" />
                ) : (
                    <div className="escala-tabela-rolagem">
                        <table className="escala-tabela">
                            <thead>
                                <tr>
                                    <th scope="col">Mês</th>
                                    <th scope="col">Ambulatório</th>
                                    <th scope="col">Nome na planilha</th>
                                    <th scope="col">Atribuir residente</th>
                                    <th scope="col">Ações</th>
                                </tr>
                            </thead>
                            <tbody>
                                {gruposNome.map(([nomeBruto, itens]) => {
                                    const escolhido = selecionados[`nome:${nomeBruto}`] || ""
                                    return (
                                        <tr key={nomeBruto}>
                                            <td><span className="escala-texto-fraco">{itens.length} ocorrências</span></td>
                                            <td className="escala-celula-nome">
                                                {itens.slice(0, 3).map((item) => <div key={item.alocacao.id}>{item.slot.servico} · {item.mes.rotulo}</div>)}
                                                {itens.length > 3 ? <span className="escala-texto-mini">+ {itens.length - 3} outras</span> : null}
                                            </td>
                                            <td><Chip tom="atencao">{nomeBruto}</Chip></td>
                                            <td>
                                                <select
                                                    className="escala-campo"
                                                    aria-label={`Atribuir residente para ${nomeBruto}`}
                                                    value={escolhido}
                                                    onChange={(evento) => setSelecionados((atuais) => ({ ...atuais, [`nome:${nomeBruto}`]: evento.target.value }))}
                                                >
                                                    <option value="">Selecionar residente</option>
                                                    {residentesOrdenados.map((residente) => (
                                                        <option key={residente.id} value={residente.id}>{nomeResidenteLista(residente, acervo.residentes)}</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td>
                                                <div className="escala-celula-acoes">
                                                    <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={() => atribuirTodas(nomeBruto)} disabled={!escolhido}>
                                                        Atribuir todas
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })}
                                {semNome.map((item) => {
                                    const escolhido = selecionados[item.alocacao.id] || ""
                                    return (
                                        <tr key={item.alocacao.id}>
                                            <td><span className="escala-texto-fraco">{item.mes.rotulo}</span></td>
                                            <td className="escala-celula-nome">
                                                <div>{item.slot.servico}</div>
                                                <span className="escala-texto-mini">{rotuloDiaSemana(item.slot.diaSemana)}, {item.slot.turno === "morning" ? "M" : "T"}</span>
                                            </td>
                                            <td><Chip tom="atencao">Sem nome</Chip></td>
                                            <td>
                                                <select className="escala-campo" aria-label={`Atribuir residente para ${item.slot.servico} em ${item.mes.rotulo}`} value={escolhido} onChange={(evento) => setSelecionados((atuais) => ({ ...atuais, [item.alocacao.id]: evento.target.value }))}>
                                                    <option value="">Selecionar residente</option>
                                                    {residentesOrdenados.map((residente) => <option key={residente.id} value={residente.id}>{nomeResidenteLista(residente, acervo.residentes)}</option>)}
                                                </select>
                                            </td>
                                            <td><div className="escala-celula-acoes">
                                                <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={() => atribuir(item.alocacao.id, item.nomeBruto)} disabled={!escolhido}>Atribuir</button>
                                                <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => removerInconsistencia(item.alocacao.id, item.nomeBruto)}>Remover</button>
                                            </div></td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <section className="escala-secao">
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Divergências de planilha</h3>
                </div>
                {resumo.divergentes.length === 0 ? (
                    <Vazio titulo="Nenhuma divergência de planilha" texto="" />
                ) : (
                    <div className="escala-tabela-rolagem">
                        <table className="escala-tabela">
                            <thead>
                                <tr>
                                    <th scope="col">Mês</th>
                                    <th scope="col">Residente</th>
                                    <th scope="col">Turma</th>
                                    <th scope="col">Planilha</th>
                                    <th scope="col">Ações</th>
                                </tr>
                            </thead>
                            <tbody>
                                {resumo.divergentes.map((item) => (
                                    <tr key={`${item.mes.id}-${item.linha.residente.id}`}>
                                        <td><span className="escala-texto-fraco">{item.mes.rotulo}</span></td>
                                        <td className="escala-celula-nome">{nomeResidenteLista(item.linha.residente, acervo.residentes).replace(/ \([^)]*\)$/, "")}</td>
                                        <td><Chip tom={item.linha.residente.cohort === "R1" ? "r1" : item.linha.residente.cohort === "R2" ? "r2" : item.linha.residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[item.linha.residente.cohort]}</Chip></td>
                                        <td>{item.linha.textoOrigem ? <span className="escala-texto-origem">{item.linha.textoOrigem}</span> : <span className="escala-texto-mini">—</span>}</td>
                                        <td>
                                            <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={() => setAlocarItem({ residente: item.linha.residente, mes: item.mes })}>
                                                Alocar
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {alocarItem ? (
                <DialogoAlocar
                    acervo={acervo}
                    mes={alocarItem.mes}
                    residenteInicial={alocarItem.residente}
                    slotInicial={null}
                    acoes={acoes}
                    onFechar={() => setAlocarItem(null)}
                    onConcluir={concluirAlocacao}
                />
            ) : null}
        </div>
    )
}

function AmbulatoriosModulo({ acervo, mesId, acoes, inicial }: { acervo: AcervoEscala; mesId: string; acoes: AcoesEscala; inicial: "grade" | "catalogo" }) {
    const [visao, setVisao] = useState<"grade" | "catalogo">(inicial)
    return (
        <div className="escala-conteudo">
            <nav className="ui-tabs" aria-label="Visões de ambulatórios">
                <button type="button" className="ui-tab" aria-pressed={visao === "grade"} onClick={() => setVisao("grade")}>Grade do mês</button>
                <button type="button" className="ui-tab" aria-pressed={visao === "catalogo"} onClick={() => setVisao("catalogo")}>Catálogo de serviços</button>
            </nav>
            {visao === "grade" ? <Ambulatorios acervo={acervo} mesId={mesId} acoes={acoes} /> : <Catalogo acervo={acervo} acoes={acoes} />}
        </div>
    )
}

/* ── Painel ──────────────────────────────────────────────────────────── */

export default function PainelCoordenacao({ acervo, mesId, setMesId, aba, setAba, acoes, falhas, onVerResidente }: PropsPainelCoordenacao) {
    const mes = acervo.meses.find((item) => item.id === mesId) || mesesDaJanela(acervo)[0]
    const meses = mesesDaJanela(acervo)
    const indice = mes ? meses.findIndex((item) => item.id === mes.id) : -1
    const [mensagemTabela, setMensagemTabela] = useState("")
    const [slotEditando, setSlotEditando] = useState<{ slotId: string; mesId: string } | null>(null)

    useEffect(() => {
        if (!mensagemTabela) return
        const temporizador = window.setTimeout(() => setMensagemTabela(""), 6000)
        return () => window.clearTimeout(temporizador)
    }, [mensagemTabela])

    const navegar = (delta: number) => {
        const alvo = indice >= 0 ? meses[indice + delta] : undefined
        if (alvo) setMesId(alvo.id)
    }
    const alternarFechamentoMes = (mesAlvo: Mes) => acoes.fecharMes(mesAlvo.id, mesAlvo.estado !== "closed")
    const editarSlotDaTabela = (slot: Slot, mesIdSlot: string) => setSlotEditando({ slotId: slot.id, mesId: mesIdSlot })
    const fecharEdicaoSlot = () => setSlotEditando(null)

    const mesEditando = slotEditando ? acervo.meses.find((item) => item.id === slotEditando.mesId) || null : null
    const ocupacaoEditada = slotEditando && mesEditando
        ? ocupacaoDoMes(acervo, mesEditando.id).find((item) => item.slot.id === slotEditando.slotId) || null
        : null
    return (
        <div className="escala-conteudo">
            {aba !== "inconsistencias" && aba !== "trocas" && aba !== "catalogo" && aba !== "controle" && aba !== "auditoria" && mes ? (
                <section className="escala-secao escala-secao-plana escala-sticky-mes" aria-label="Mês selecionado">
                    <NavegadorMes
                        mes={mes}
                        meses={meses}
                        onSelecionarMes={setMesId}
                        onAnterior={() => navegar(-1)}
                        onProximo={() => navegar(1)}
                        onAlternarFechamentoMes={alternarFechamentoMes}
                    />
                </section>
            ) : null}
            {aba === "tabela" ? (
                <>
                    {mensagemTabela ? <Aviso tom="ok">{mensagemTabela}</Aviso> : null}
                    <TabelaEscala
                        acervo={acervo}
                        mesId={mesId}
                        editavel
                        acoes={acoes}
                        onVerResidente={onVerResidente}
                        onEditarSlot={editarSlotDaTabela}
                        onMensagem={setMensagemTabela}
                    />
                </>
            ) : null}
            {aba === "pendencias" ? (
                <Pendencias acervo={acervo} mesId={mesId} falhas={falhas} setAba={setAba} acoes={acoes} onVerResidente={onVerResidente} />
            ) : null}
            {aba === "nao-alocados" ? (
                <NaoAlocados acervo={acervo} mesId={mesId} setAba={setAba} acoes={acoes} onVerResidente={onVerResidente} />
            ) : null}
            {aba === "inconsistencias" ? (
                <Inconsistencias acervo={acervo} acoes={acoes} />
            ) : null}
            {aba === "trocas" ? (
                <FilaTrocas acervo={acervo} acoes={acoes} />
            ) : null}
            {aba === "ambulatorios" || aba === "catalogo" ? (
                <AmbulatoriosModulo acervo={acervo} mesId={mesId} acoes={acoes} inicial={aba === "catalogo" ? "catalogo" : "grade"} />
            ) : null}
            {aba === "registro" ? (
                <Registro acervo={acervo} mesId={mesId} acoes={acoes} onVerResidente={onVerResidente} />
            ) : null}
            {aba === "controle" ? (
                <Controle acervo={acervo} onVerResidente={onVerResidente} />
            ) : null}
            {aba === "auditoria" ? (
                <Auditoria acervo={acervo} />
            ) : null}
            {mesEditando && ocupacaoEditada ? (
                <DialogoEditarAmbulatorio
                    acervo={acervo}
                    mes={mesEditando}
                    ocupacao={ocupacaoEditada}
                    acoes={acoes}
                    onFechar={fecharEdicaoSlot}
                    onMensagem={setMensagemTabela}
                />
            ) : null}
        </div>
    )
}
