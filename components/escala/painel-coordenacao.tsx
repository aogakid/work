import * as React from "react"
import { useState } from "react"
import { escreverClipboard } from "../../lib/clipboard"
import type { AcervoEscala, CatalogoItem, Cohort, Mes, PedidoTroca, Residente, Slot, StatusResidente, TipoServico } from "../../lib/escala/tipos"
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
import type { AcoesEscala, DadosNovoResidente, DadosNovoSlot } from "../../lib/escala/estado"
import type { InconsistenciaNome, LinhaNaoAlocado, OcupacaoSlot, PendenciaRequisito } from "../../lib/escala/consultas"
import {
    avisosDeAlocacao,
    contagensPorTurno,
    descricaoPedido,
    inconsistenciasGlobais,
    naoAlocadosNoMes,
    ocupacaoDoMes,
    agruparOcupacoesPorDiaTurno,
    podeAprovarTroca,
    requisitosDoResidente,
    resumoControle,
    resumoDoMes,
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

export type AbaCoordenacao = "nao-alocados" | "inconsistencias" | "trocas" | "ambulatorios" | "externos" | "catalogo" | "registro" | "controle" | "auditoria"

interface PropsPainelCoordenacao {
    acervo: AcervoEscala
    mesId: string
    setMesId: (id: string) => void
    aba: AbaCoordenacao
    setAba: (aba: AbaCoordenacao) => void
    acoes: AcoesEscala
}

const PALETA_LOCAL = [
    { claro: "#2563eb", escuro: "#60a5fa" }, { claro: "#0891b2", escuro: "#22d3ee" },
    { claro: "#0d9488", escuro: "#2dd4bf" }, { claro: "#16a34a", escuro: "#4ade80" },
    { claro: "#65a30d", escuro: "#a3e635" }, { claro: "#ca8a04", escuro: "#facc15" },
    { claro: "#ea580c", escuro: "#fb923c" }, { claro: "#dc2626", escuro: "#f87171" },
    { claro: "#db2777", escuro: "#f472b6" }, { claro: "#9333ea", escuro: "#c4b5fd" },
    { claro: "#7c3aed", escuro: "#a78bfa" }, { claro: "#475569", escuro: "#94a3b8" },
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

function avisoBloqueante(aviso: string): boolean {
    return aviso.startsWith("O mês está fechado")
        || aviso.startsWith("O ambulatório está indisponível")
        || aviso === "O ambulatório está inativo."
}

function semFiltro(chave: string): void {
    void chave
}

/* ── Não alocados ────────────────────────────────────────────────────── */

function LinhaPessoa({ linha, residentes, onAlocar }: { linha: LinhaNaoAlocado; residentes: Residente[]; onAlocar: (residente: Residente) => void }) {
    const pedir = () => onAlocar(linha.residente)
    return (
        <li className="escala-linha-pessoa">
            <span className="escala-pessoa-nome">{nomeResidenteSemTurma(linha.residente, residentes)}{linha.residente.variante === "taua" ? " · Tauá" : ""}</span>
            <Chip tom={linha.residente.cohort === "R1" ? "r1" : linha.residente.cohort === "R2" ? "r2" : linha.residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[linha.residente.cohort]}</Chip>
            {linha.textoOrigem ? <span className="escala-texto-origem">{linha.textoOrigem}</span> : null}
            <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno escala-empurra" onClick={pedir}>
                Alocar
            </button>
        </li>
    )
}

function NaoAlocados({ acervo, mesId, setAba, acoes }: {
    acervo: AcervoEscala
    mesId: string
    setAba: (aba: AbaCoordenacao) => void
    acoes: AcoesEscala
}) {
    const mes = acervo.meses.find((item) => item.id === mesId) || mesesDaJanela(acervo)[0]
    const resumo = naoAlocadosNoMes(acervo, mes.id)
    const contagens = contagensPorTurno(acervo, mes.id)
    const pendentes = acervo.pedidos.filter((pedido) => pedido.estado === "pending").length
    const [coorte, setCoorte] = useState("todos")
    const [busca, setBusca] = useState("")
    const [alocar, setAlocar] = useState<Residente | null>(null)
    const [mensagem, setMensagem] = useState("")

    const combina = (linha: LinhaNaoAlocado) => {
        if (coorte !== "todos" && linha.residente.cohort !== coorte) return false
        if (busca.trim()) {
            const alvo = busca.trim().toLowerCase()
            if (!linha.residente.nomeCompleto.toLowerCase().includes(alvo)) return false
        }
        return true
    }

    const grupos = resumo.grupos
        .map((grupo) => ({ ...grupo, linhas: grupo.linhas.filter(combina) }))
        .filter((grupo) => grupo.linhas.length > 0)

    const abrirAlocacao = (residente: Residente) => {
        setMensagem("")
        setAlocar(residente)
    }

    const concluirAlocacao = (texto: string) => {
        setAlocar(null)
        setMensagem(texto)
    }

    const fecharAlocacao = () => setAlocar(null)

    const aoMudarCoorte = (evento: React.ChangeEvent<HTMLSelectElement>) => setCoorte(evento.target.value)
    const aoBuscar = (evento: React.ChangeEvent<HTMLInputElement>) => setBusca(evento.target.value)
    const irParaTrocas = () => setAba("trocas")

    return (
        <div className="escala-conteudo">
            <section className="escala-secao">

                <div className="escala-kpis">
                    <Kpi valor={`${resumo.total} de ${resumo.denominador}`} rotulo="sem ambulatório no mês" tom={resumo.total > 0 ? "atencao" : "ok"} />
                    <Kpi valor={resumo.grupos.reduce((soma, grupo) => soma + grupo.linhas.length, 0)} rotulo="residentes sem registro" />
                </div>
                {mensagem ? <Aviso tom="ok">{mensagem}</Aviso> : null}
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
                            <option value="todos">R1 e R2</option>
                            <option value="R1">Só R1</option>
                            <option value="R2">Só R2</option>
                        </select>
                    </Campo>
                    <Campo rotulo="Buscar por nome">
                        <input className="escala-campo" type="search" value={busca} onChange={aoBuscar} placeholder="Digite o nome completo" />
                    </Campo>
                </div>

                {grupos.length === 0 ? (
                    <Vazio
                        titulo={busca || coorte !== "todos" ? "Nenhum residente com esses filtros" : "Todo mundo alocado"}
                        texto=""
                    />
                ) : (
                    <div className="escala-grupos">
                        {grupos.map((grupo) => (
                            <div key={grupo.status} className="escala-grupo">
                                <div className="escala-grupo-topo">
                                    <h4 className="escala-grupo-titulo">{grupo.rotulo}</h4>
                                    <span className="escala-grupo-contagem">{grupo.linhas.length}</span>
                                </div>
                                <ul className="escala-lista-limpa">
                                    {grupo.linhas.map((linha) => (
                                        <LinhaPessoa key={linha.residente.id} linha={linha} residentes={acervo.residentes} onAlocar={abrirAlocacao} />
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                )}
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

    const abrirDecisao = (pedidoId: string, residente: string, slot: Slot, mes: Mes, aprovado: boolean) => {
        setDecisao({ pedidoId, residente, slot, mes, aprovado })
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
            .filter((linha) => !linha.concluido && slot && linha.requisito.areas.includes(slot.servico))
            .map((linha) => linha.requisito.rotulo)
        return { mes, residente, slot, ocupacao, status, conflito, pendencias }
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
                            const pode = podeAprovarTroca(acervo, pedido)
                            const atual = pedido.alocacaoAtualId
                                ? slots.get(acervo.alocacoes.find((alocacao) => alocacao.id === pedido.alocacaoAtualId)?.slotId || "")
                                : undefined
                            const solicitarAprovacao = () => {
                                if (dados.slot && dados.mes) abrirDecisao(pedido.id, dados.residente?.nomeCompleto || "Residente", dados.slot, dados.mes, true)
                            }
                            const solicitarRecusa = () => {
                                if (dados.slot && dados.mes) abrirDecisao(pedido.id, dados.residente?.nomeCompleto || "Residente", dados.slot, dados.mes, false)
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
                                        {!pode ? <span className="escala-texto-mini">A vaga desejada está sem capacidade neste mês.</span> : null}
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
                            <span className="escala-texto-mini">{decisao.aprovado ? "A alocação muda assim que você confirmar." : "A escala original continua como está."}</span>
                            <button type="button" className="escala-botao" onClick={fecharDecisao}>Cancelar</button>
                            <button type="button" className="escala-botao escala-botao-primario" onClick={confirmar}>
                                {decisao.aprovado ? "Confirmar aprovação" : "Confirmar recusa"}
                            </button>
                        </>
                    )}
                >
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
    onConcluir: (texto: string) => void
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
    const termo = busca.trim().toLowerCase()
    const opcoes = ocupacoes.filter((ocupacao) => {
        if (!termo) return true
        const slot = ocupacao.slot
        return slot.servico.toLowerCase().includes(termo)
            || slot.nome.toLowerCase().includes(termo)
            || (slot.local || "").toLowerCase().includes(termo)
            || slot.servico.toLowerCase().includes(termo)
    })
    const residente = acervo.residentes.find((item) => item.id === residenteId)
    const podeMultiplo = residente?.variante === "taua"
    const slotIdsEfetivos = podeMultiplo ? slotIds : slotIds.slice(0, 1)
    const selecionadas = ocupacoes.filter((ocupacao) => slotIdsEfetivos.includes(ocupacao.slot.id))
    const selecionada = selecionadas[0]
    const avisos = residenteId && slotIdsEfetivos.length === 1 && selecionada
        ? avisosDeAlocacao(acervo, residenteId, selecionada.slot.id, mes.id)
        : []
    const bloqueado = avisos.some(avisoBloqueante)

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
        if (falhas.length > 0) {
            setErro(`${sucesso} alocação(ões) feita(s). Algumas não foram concluídas: ${falhas[0]}`)
            return
        }
        const nomes = selecionadas.map((item) => item.slot.servico).join(", ")
        onConcluir(`${residente?.nomeCompleto || "Residente"} alocado em ${nomes || "ambulatório"} · ${mes.rotulo}.`)
    }

    return (
        <Dialogo
            titulo="Alocar residente"
            descricao={mes.rotulo}
            largo
            onFechar={onFechar}
            rodape={(
                <>
                    <span className="escala-texto-mini">A capacidade e o mesmo-turno são conferidos na hora.</span>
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
            <Campo rotulo="Observação" dica="Opcional; aparece junto ao nome na escala.">
                <input className="escala-campo" value={observacao} onChange={(evento) => setObservacao(evento.target.value)} placeholder="Ex.: reposição" />
            </Campo>
            <Campo rotulo="Buscar ambulatório" dica="Nome do serviço, área ou local.">
                <input className="escala-campo" type="search" value={busca} onChange={aoBuscar} placeholder="Ex.: Geriatria, HUWC, saúde mental" />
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
                    <p className="escala-alerta-titulo"><Icone nome="alerta" tamanho={15} /> Conferir antes de alocar</p>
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
    onFechar: () => void
    onSalvar: (dados: DadosNovoSlot) => void
}

function DialogoNovoSlot({ onFechar, onSalvar, slot }: DialogoSlotProps & { slot?: Slot }) {
    const [servico, setServico] = useState(slot?.servico || "")


    const [tipo, setTipo] = useState<TipoServico>(slot?.tipo || "mandatory")
    const [diaSemana, setDiaSemana] = useState(slot ? String(slot.diaSemana) : "1")
    const [turno, setTurno] = useState<"morning" | "afternoon">(slot?.turno || "morning")
    const [horaInicio, setHoraInicio] = useState(slot?.horaInicio || "")
    const [local, setLocal] = useState(slot?.local || "")
    const [preceptor, setPreceptor] = useState(slot?.preceptor || "")
    const [capacidade, setCapacidade] = useState(slot ? String(slot.capacidade) : "1")
    const [erro, setErro] = useState("")

    const salvar = () => {
        if (!servico.trim()) {
            setErro("Informe o nome do serviço.")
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
                    <input className="escala-campo" value={servico} onChange={(evento) => setServico(evento.target.value)} placeholder="Ex.: Endocrinologia" />
                </Campo>
                <Campo rotulo="Tipo">
                    <select className="escala-campo" value={tipo} onChange={(evento) => setTipo(evento.target.value as TipoServico)}>
                        <option value="mandatory">Obrigatório</option>
                        <option value="optional">Opcional</option>
                    </select>
                </Campo>
                <Campo rotulo="Dia da semana">
                    <select className="escala-campo" value={diaSemana} onChange={(evento) => setDiaSemana(evento.target.value)}>
                        <option value="1">Segunda</option>
                        <option value="2">Terça</option>
                        <option value="3">Quarta</option>
                        <option value="4">Quinta</option>
                        <option value="5">Sexta</option>
                    </select>
                </Campo>
                <Campo rotulo="Turno">
                    <select className="escala-campo" value={turno} onChange={(evento) => setTurno(evento.target.value as "morning" | "afternoon")}>
                        <option value="morning">Manhã</option>
                        <option value="afternoon">Tarde</option>
                    </select>
                </Campo>
                <Campo rotulo="Horário de início">
                    <input className="escala-campo" value={horaInicio} onChange={(evento) => setHoraInicio(evento.target.value)} placeholder="07:30" />
                </Campo>
                <Campo rotulo="Capacidade">
                    <input className="escala-campo" type="number" min="1" step="1" value={capacidade} onChange={(evento) => setCapacidade(evento.target.value)} />
                </Campo>
                <Campo rotulo="Local">
                    <input className="escala-campo" value={local} onChange={(evento) => setLocal(evento.target.value)} placeholder="Ex.: HUWC · Policlínicas" />
                </Campo>
                <Campo rotulo="Preceptor">
                    <input className="escala-campo" value={preceptor} onChange={(evento) => setPreceptor(evento.target.value)} placeholder="Nome completo" />
                </Campo>
            </div>
            {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        </Dialogo>
    )
}

function TabelaCatalogo({ tipo, itens, corAbertaId, editandoId, aoIniciarEdicao, aoEditar, aoAlternarCor, aoEscolherCor, aoFecharCor }: {
    tipo: "servico" | "local"
    itens: CatalogoItem[]
    corAbertaId: string | null
    editandoId: string | null
    aoIniciarEdicao: (tipo: "servico" | "local", id: string) => void
    aoEditar: (tipo: "servico" | "local", id: string, nome: string, cor: string) => void
    aoAlternarCor: (tipo: "servico" | "local", id: string) => void
    aoEscolherCor: (tipo: "servico" | "local", item: CatalogoItem, cor: string) => void
    aoFecharCor: () => void
}) {
    const rotulo = tipo === "servico" ? "Serviço" : "Local"
    return (
        <div className="escala-tabela-rolagem">
            <table className="escala-tabela escala-tabela-catalogo">
                <thead>
                    <tr><th scope="col">{rotulo}</th>{tipo === "local" ? <th scope="col">Cor</th> : null}</tr>
                </thead>
                <tbody>
                    {itens.map((item) => {
                        const aberta = corAbertaId === item.id
                        const editando = editandoId === item.id
                        return (
                            <tr key={item.id}>
                                <td className="escala-celula-nome">
                                    {editando ? (
                                        <input className="escala-campo escala-campo-chip" aria-label={`Nome do ${rotulo.toLowerCase()}`} autoFocus defaultValue={item.nome} onBlur={(evento) => aoEditar(tipo, item.id, evento.target.value, item.cor)} />
                                    ) : (
                                        <button type="button" className="escala-nome-editavel" onClick={() => aoIniciarEdicao(tipo, item.id)}>{item.nome}</button>
                                    )}
                                </td>
                                {tipo === "local" ? <td>
                                    <div className="escala-cor-ancora">
                                        <button type="button" className="escala-paleta-cor-atual" aria-label={`Alterar cor do ${rotulo.toLowerCase()}`} aria-expanded={aberta} style={{ background: item.cor }} onClick={() => aoAlternarCor(tipo, item.id)} />
                                        {aberta ? (
                                            <>
                                                <div className="escala-popover-fundo" onClick={aoFecharCor} />
                                                <div className="escala-paleta-popover" role="dialog" aria-label={`Cor de ${item.nome}`}>
                                                    <div className="escala-paleta">
                                                        {PALETA_LOCAL.map((cor) => (
                                                            <button key={cor.claro} type="button" className="escala-paleta-cor" aria-label={cor.claro} aria-pressed={item.cor === cor.claro || item.cor === cor.escuro} style={{ "--paleta-claro": cor.claro, "--paleta-escuro": cor.escuro, background: "var(--paleta-claro)" } as React.CSSProperties} onClick={() => aoEscolherCor(tipo, item, cor.claro)} />
                                                        ))}
                                                    </div>
                                                </div>
                                            </>
                                        ) : null}
                                    </div>
                                </td> : null}
                            </tr>
                        )
                    })}
                </tbody>
            </table>
        </div>
    )
}

function Catalogo({ acervo, acoes }: { acervo: AcervoEscala; acoes: AcoesEscala }) {
    const [corAberta, setCorAberta] = useState<{ tipo: "servico" | "local"; id: string } | null>(null)
    const [editando, setEditando] = useState<{ tipo: "servico" | "local"; id: string } | null>(null)
    const servicos = acervo.servicos.filter((item) => item.ativo).slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    const locais = acervo.locais.filter((item) => item.ativo).slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    function iniciarEdicao(tipo: "servico" | "local", id: string) {
        setEditando({ tipo, id })
    }
    function editar(tipo: "servico" | "local", id: string, nome: string, cor: string) {
        acoes.editarCatalogo(tipo, id, nome, cor)
        setEditando(null)
    }
    function alternarCor(tipo: "servico" | "local", id: string) {
        setCorAberta((atual) => (atual && atual.tipo === tipo && atual.id === id ? null : { tipo, id }))
    }
    function escolherCor(tipo: "servico" | "local", item: CatalogoItem, cor: string) {
        acoes.editarCatalogo(tipo, item.id, item.nome, cor)
        setCorAberta(null)
    }
    function fecharCor() {
        setCorAberta(null)
    }
    return (
        <div className="escala-conteudo">
            <section className="escala-secao">
                <div className="escala-secao-cabecalho"><h3 className="escala-secao-titulo">Serviços</h3></div>
                <TabelaCatalogo
                    tipo="servico"
                    itens={servicos}
                    corAbertaId={null}
                    editandoId={editando?.tipo === "servico" ? editando.id : null}
                    aoIniciarEdicao={iniciarEdicao}
                    aoEditar={editar}
                    aoAlternarCor={() => undefined}
                    aoEscolherCor={() => undefined}
                    aoFecharCor={fecharCor}
                />
            </section>
            <section className="escala-secao">
                <div className="escala-secao-cabecalho"><h3 className="escala-secao-titulo">Locais</h3></div>
                <TabelaCatalogo
                    tipo="local"
                    itens={locais}
                    corAbertaId={corAberta?.tipo === "local" ? corAberta.id : null}
                    editandoId={editando?.tipo === "local" ? editando.id : null}
                    aoIniciarEdicao={iniciarEdicao}
                    aoEditar={editar}
                    aoAlternarCor={alternarCor}
                    aoEscolherCor={escolherCor}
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
        .filter((item) => item.ativo)
        .slice()
        .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"))

    const salvar = () => {
        if (!servico.trim()) {
            setErro("Informe o serviço.")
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
                <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={alternarFechamento}>
                    {fechado ? `Reabrir em ${mes.rotulo}` : `Fechar em ${mes.rotulo}`}
                </button>
            </div>
            {editandoDados ? (
            <div className="escala-grade-2">
                <Campo rotulo="Serviço">
                    <select className="escala-campo" value={servico} onChange={(evento) => setServico(evento.target.value)}>
                        {servicosAtivos.map((item) => <option key={item.id} value={item.nome}>{item.nome}</option>)}
                    </select>
                </Campo>
                <Campo rotulo="Tipo">
                    <select className="escala-campo" value={tipo} onChange={(evento) => setTipo(evento.target.value as TipoServico)}>
                        <option value="mandatory">Obrigatório</option>
                        <option value="optional">Opcional</option>
                    </select>
                </Campo>
                <Campo rotulo="Dia da semana">
                    <select className="escala-campo" value={diaSemana} onChange={(evento) => setDiaSemana(evento.target.value)}>
                        <option value="1">Segunda</option>
                        <option value="2">Terça</option>
                        <option value="3">Quarta</option>
                        <option value="4">Quinta</option>
                        <option value="5">Sexta</option>
                    </select>
                </Campo>
                <Campo rotulo="Turno">
                    <select className="escala-campo" value={turno} onChange={(evento) => setTurno(evento.target.value as "morning" | "afternoon")}>
                        <option value="morning">Manhã</option>
                        <option value="afternoon">Tarde</option>
                    </select>
                </Campo>
                <Campo rotulo="Horário de início">
                    <input className="escala-campo" value={horaInicio} onChange={(evento) => setHoraInicio(evento.target.value)} placeholder="07:30" />
                </Campo>
                <Campo rotulo="Capacidade">
                    <input className="escala-campo" type="number" min="1" step="1" value={capacidade} onChange={(evento) => setCapacidade(evento.target.value)} />
                </Campo>
                <Campo rotulo="Local">
                    <select className="escala-campo" value={local} onChange={(evento) => setLocal(evento.target.value)}>
                        <option value="">Local não informado</option>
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
                                        <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => acoes.removerAlocacao(alocacao.id)}>
                                            Remover
                                        </button>
                                    </span>
                                    <Campo rotulo="Observação">
                                        <input className="escala-campo escala-campo-pequeno" aria-label={`Observação para ${residente?.nomeCompleto || "residente"}`} value={observacoes[alocacao.id] ?? alocacao.observacao ?? ""} onChange={(evento) => setObservacoes((atuais) => ({ ...atuais, [alocacao.id]: evento.target.value }))} onBlur={() => acoes.atualizarObservacaoAlocacao(alocacao.id, observacoes[alocacao.id] ?? alocacao.observacao ?? "")} placeholder="Ex.: reposição" />
                                    </Campo>
                                </li>
                            )
                        })}
                    </ul>
                )}
                <Campo rotulo="Observação da alocação">
                    <input className="escala-campo" value={observacaoNova} onChange={(evento) => setObservacaoNova(evento.target.value)} placeholder="Ex.: reposição" disabled={fechado} />
                </Campo>
                <div className="escala-linha" style={{ gap: "var(--space-2)" }}>
                    <select className="escala-campo" aria-label="Alocar residente" value={residenteAlocarId} onChange={(evento) => setResidenteAlocarId(evento.target.value)} disabled={fechado}>
                        <option value="">Selecionar residente</option>
                        {residentesDisponiveis.map((item) => (
                            <option key={item.id} value={item.id}>{nomeResidenteLista(item, acervo.residentes)}</option>
                        ))}
                    </select>
                    <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={alocarSelecionado} disabled={fechado || !residenteAlocarId}>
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

function CalendarioAnualServico({ acervo }: { acervo: AcervoEscala }) {
    const servicos = Array.from(new Set(acervo.slots.filter((slot) => slot.ativo).map((slot) => slot.servico)))
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
    const [servicoSelecionado, setServicoSelecionado] = useState("")
    const servico = servicos.includes(servicoSelecionado) ? servicoSelecionado : servicos[0] || ""
    const [slotSelecionado, setSlotSelecionado] = useState("")
    const [copiadoMes, setCopiadoMes] = useState("")
    const slotsDoServico = acervo.slots.filter((slot) => slot.ativo && slot.servico === servico)
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    const slotId = slotsDoServico.some((slot) => slot.id === slotSelecionado) ? slotSelecionado : ""
    const residentes = new Map(acervo.residentes.map((residente) => [residente.id, nomeResidenteLista(residente, acervo.residentes)]))
    const slots = new Map(acervo.slots.map((slot) => [slot.id, slot]))
    const nomesPorMesTurno = new Map<string, string[]>()
    const alocacoesFiltradas = acervo.alocacoes.filter((alocacao) => {
        const slot = slots.get(alocacao.slotId)
        return slot?.servico === servico && (!slotId || slot.id === slotId)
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

    const copiarMes = async (mes: Mes) => {
        const linhas = alocacoesFiltradas
            .filter((alocacao) => alocacao.mesId === mes.id)
            .map((alocacao) => {
                const slot = slots.get(alocacao.slotId)
                if (!slot) return null
                const residente = alocacao.residenteId ? acervo.residentes.find((item) => item.id === alocacao.residenteId) : null
                const nomeBase = residente ? nomeResidenteLista(residente, acervo.residentes) : `${alocacao.nomeBruto || "Sem correspondência"} (planilha)`
                const nome = `${nomeBase}${alocacao.observacao ? ` (${alocacao.observacao})` : ""}`
                return { slot, nome }
            })
            .filter((item): item is { slot: Slot; nome: string } => item !== null)
            .sort((a, b) => a.slot.diaSemana - b.slot.diaSemana || a.slot.turno.localeCompare(b.slot.turno) || a.slot.nome.localeCompare(b.slot.nome, "pt-BR"))
        const texto = [mes.rotulo, ...linhas.map((item) => `${rotuloDiaSemana(item.slot.diaSemana)} ${item.slot.turno === "morning" ? "M" : "T"} · ${item.slot.nome} — ${item.nome}`)].join("\n")
        const sucesso = await escreverClipboard(texto)
        setCopiadoMes(sucesso ? mes.id : "")
    }

    return (
        <section className="escala-secao" aria-label="Calendário anual por serviço">
            <div className="escala-secao-topo">
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Residentes por serviço ao longo do ano</h3>
                    <p className="escala-texto-fraco">Cada linha é um mês; as colunas mostram dia e turno da semana.</p>
                </div>
                <div className="escala-linha">
                    <div className="escala-campo-grupo escala-calendario-filtro">
                        <label className="escala-campo-rotulo" htmlFor="escala-servico-calendario">Serviço</label>
                        <select id="escala-servico-calendario" className="escala-campo" value={servico} onChange={(evento) => { setServicoSelecionado(evento.target.value); setSlotSelecionado("") }}>
                            {servicos.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </div>
                    <div className="escala-campo-grupo escala-calendario-filtro">
                        <label className="escala-campo-rotulo" htmlFor="escala-ambulatorio-calendario">Ambulatório</label>
                        <select id="escala-ambulatorio-calendario" className="escala-campo" value={slotId} onChange={(evento) => setSlotSelecionado(evento.target.value)}>
                            <option value="">Todos do serviço</option>
                            {slotsDoServico.map((slot) => <option key={slot.id} value={slot.id}>{slot.nome}</option>)}
                        </select>
                    </div>
                </div>
            </div>
            {servico ? (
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
                            {mesesDaJanela(acervo).map((mes) => (
                                <tr key={mes.id}>
                                    <th scope="row">{mes.rotulo}</th>
                                    {DIAS_CALENDARIO.flatMap((dia) => TURNOS_CALENDARIO.map((turno) => {
                                        const nomes = nomesPorMesTurno.get(`${mes.id}:${dia}:${turno.chave}`) || []
                                        return <td key={`${mes.id}-${dia}-${turno.chave}`}>{nomes.length ? nomes.join(", ") : <span className="escala-texto-mini">—</span>}</td>
                                    }))}
                                    <td><button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => copiarMes(mes)}><Icone nome="copiar" tamanho={14} />{copiadoMes === mes.id ? "Copiado" : "Copiar"}</button></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : <Vazio titulo="Nenhum serviço cadastrado" texto="Cadastre um serviço para ver as alocações por mês e turno." />}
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
    const [servicoFiltro, setServicoFiltro] = useState("")
    const [localFiltro, setLocalFiltro] = useState("")
    const [tipoFiltro, setTipoFiltro] = useState<TipoServico | "todos">("todos")
    const [somenteVagas, setSomenteVagas] = useState(false)
    const [turnosFiltro, setTurnosFiltro] = useState<string[]>([])
    const todasOcupacoes = ocupacaoDoMes(acervo, mes.id)
    const servicosDisponiveis = Array.from(new Set(acervo.slots.map((slot) => slot.servico))).sort((a, b) => a.localeCompare(b, "pt-BR"))
    const locaisDisponiveis = Array.from(new Set(acervo.slots.map((slot) => slot.local).filter((item): item is string => Boolean(item)))).sort((a, b) => a.localeCompare(b, "pt-BR"))
    const ocupacoes = todasOcupacoes.filter((ocupacao) => {
        if (servicoFiltro && ocupacao.slot.servico !== servicoFiltro) return false
        if (localFiltro && ocupacao.slot.local !== localFiltro) return false
        if (tipoFiltro !== "todos" && ocupacao.slot.tipo !== tipoFiltro) return false
        if (turnosFiltro.length > 0 && !turnosFiltro.includes(`${ocupacao.slot.diaSemana}-${ocupacao.slot.turno}`)) return false
        if (somenteVagas && (ocupacao.situacao === "indisponivel" || ocupacao.livres === 0)) return false
        return true
    })
    const gruposOcupacoes = agruparOcupacoesPorDiaTurno(ocupacoes)
    const residentes = new Map(acervo.residentes.map((residente) => [residente.id, residente]))
    const [alocar, setAlocar] = useState<{ residente: Residente | null; slot: Slot | null } | null>(null)
    const [novoSlot, setNovoSlot] = useState(false)
    const [slotModalId, setSlotModalId] = useState<string | null>(null)
    const [mensagem, setMensagem] = useState("")

    const ocupacaoEditada = slotModalId ? ocupacoes.find((item) => item.slot.id === slotModalId) || null : null

    const abrirAlocacao = (residente: Residente | null, slot: Slot | null) => {
        setMensagem("")
        setAlocar({ residente, slot })
    }

    const fecharAlocacao = () => setAlocar(null)

    const concluirAlocacao = (texto: string) => {
        setAlocar(null)
        setMensagem(texto)
    }

    const salvarSlot = (dados: DadosNovoSlot) => {
        acoes.adicionarSlot(dados)
        setNovoSlot(false)
        setMensagem(`Ambulatório criado: ${dados.servico}.`)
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
                {mensagem ? <Aviso tom="ok">{mensagem}</Aviso> : null}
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
                    <button type="button" className="escala-botao escala-botao-fantasma" onClick={() => { setServicoFiltro(""); setLocalFiltro(""); setTipoFiltro("todos"); setSomenteVagas(false); setTurnosFiltro([]) }}>Limpar filtros</button>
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
                <DialogoNovoSlot onFechar={() => setNovoSlot(false)} onSalvar={salvarSlot} />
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
            descricao="Use o nome completo. O grupo Tauá pode receber mais de uma alocação no mesmo mês."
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

function Registro({ acervo, mesId, acoes }: {
    acervo: AcervoEscala
    mesId: string
    acoes: AcoesEscala
}) {
    const mes = acervo.meses.find((item) => item.id === mesId) || mesesDaJanela(acervo)[0]
    const [busca, setBusca] = useState("")
    const [coorte, setCoorte] = useState("todos")
    const [municipio, setMunicipio] = useState("todos")
    const [novoResidente, setNovoResidente] = useState(false)
    const [nomeEditavelId, setNomeEditavelId] = useState<string | null>(null)
    const [mensagem, setMensagem] = useState("")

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
        setMensagem(`Residente criado: ${dados.nomeCompleto}.`)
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
                {mensagem ? <Aviso tom="ok">{mensagem}</Aviso> : null}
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
                        <input className="escala-campo" type="search" value={busca} onChange={aoBuscar} placeholder="Digite o nome completo" />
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
                            </tr>
                        </thead>
                        <tbody>
                            {gruposTurma.map((grupo) => (
                                <React.Fragment key={grupo.turma}>
                                    <tr className="escala-tabela-grupo"><td colSpan={4}>{COHORT_ROTULO[grupo.turma]}</td></tr>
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
                                                        <input className="escala-campo escala-campo-chip" aria-label="Nome do residente" autoFocus defaultValue={residente.nomeCompleto} onBlur={(evento) => salvarNome(residente, evento.target.value)} />
                                                    ) : (
                                                        <div className="escala-linha"><button type="button" className="escala-nome-editavel" onClick={() => setNomeEditavelId(residente.id)}>{nomeResidenteSemTurma(residente, acervo.residentes)}</button><Chip tom={residente.cohort === "R1" ? "r1" : residente.cohort === "R2" ? "r2" : residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[residente.cohort]}</Chip>{!residente.ativo ? <Chip tom="neutro">inativo</Chip> : null}</div>
                                                    )}
                                                </td>
                                                <td>
                                                    <div className="escala-linha">
                                                        <Chip tom={status?.status === "rotation" ? "ok" : status ? "atencao" : "neutro"}>{statusTexto}</Chip>
                                                    </div>
                                                    {status?.textoOrigem ? <span className="escala-texto-mini">{status.textoOrigem}</span> : null}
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

            {novoResidente ? (
                <DialogoNovoResidente onFechar={() => setNovoResidente(false)} onSalvar={salvarResidente} />
            ) : null}

        </div>
    )
}

/* ── Controle ────────────────────────────────────────────────────────── */

function Controle({ acervo }: { acervo: AcervoEscala }) {
    const resumo = resumoControle(acervo)
    const pendencias = resumo.pendencias
    const [busca, setBusca] = useState("")
    const [coorte, setCoorte] = useState("todos")
    const [mostrarTodosResidentes, setMostrarTodosResidentes] = useState(false)
    const [mostrarTodasPendencias, setMostrarTodasPendencias] = useState<Record<string, boolean>>({})
    const [mostrarTodosServicos, setMostrarTodosServicos] = useState(false)
    const [mostrarMaisPorServico, setMostrarMaisPorServico] = useState<Record<string, boolean>>({})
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
            if (!busca.trim()) return true
            const alvo = busca.trim().toLowerCase()
            if (item.residente.nomeCompleto.toLowerCase().includes(alvo)) return true
            return item.pendentes.some((linha) => linha.requisito.rotulo.toLowerCase().includes(alvo))
        })

    const aoBuscar = (evento: React.ChangeEvent<HTMLInputElement>) => setBusca(evento.target.value)
    const aoMudarCoorte = (evento: React.ChangeEvent<HTMLSelectElement>) => setCoorte(evento.target.value)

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
                    {(mostrarMaisPorServico[grupo.requisito.id] ? grupo.residentes : grupo.residentes.slice(0, 5)).map((residente) => (
                        <li key={residente.id} className="escala-linha-pessoa">
                                            <span className="escala-pessoa-nome">{nomeResidenteLista(residente, acervo.residentes).replace(/ \([^)]*\)$/, "")}</span><Chip tom={residente.cohort === "R1" ? "r1" : residente.cohort === "R2" ? "r2" : residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[residente.cohort]}</Chip>
                        </li>
                    ))}
                </ul>
            )}
            {grupo.residentes.length > 5 ? (
                <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => setMostrarMaisPorServico((atuais) => ({ ...atuais, [grupo.requisito.id]: !atuais[grupo.requisito.id] }))}>
                    {mostrarMaisPorServico[grupo.requisito.id] ? "Mostrar menos" : `Mostrar mais (${grupo.residentes.length - 5})`}
                </button>
            ) : null}
        </div>
    )

    return (
        <div className="escala-conteudo">
            <section className="escala-secao">
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Controle de requisitos</h3>
                </div>
                <div className="escala-kpis">
                    <Kpi valor={resumo.total} rotulo="residentes R1 e R2" />
                    <Kpi valor={resumo.comPendencia} rotulo="com requisito pendente" tom={resumo.comPendencia > 0 ? "atencao" : "ok"} />
                    <Kpi valor={resumo.semPendencia} rotulo="sem pendência" tom="ok" />
                    <Kpi valor={pendencias.reduce((soma, grupo) => soma + grupo.residentes.length, 0)} rotulo="pendências no total" />
                </div>
            </section>

            <section className="escala-secao" style={{ order: 2 }}>
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Por serviço</h3>

                </div>
                <div className="escala-grupos">
                    {(mostrarTodosServicos ? pendencias : pendencias.slice(0, 5)).map(cartao)}
                    {pendencias.length > 5 ? (
                        <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => setMostrarTodosServicos(!mostrarTodosServicos)}>
                            {mostrarTodosServicos ? "Mostrar menos" : `Mostrar mais (${pendencias.length - 5})`}
                        </button>
                    ) : null}
                </div>
            </section>

            <section className="escala-secao" style={{ order: 1 }}>
                <div className="escala-secao-cabecalho">
                    <h3 className="escala-secao-titulo">Pendências por residente</h3>

                </div>
                <div className="escala-filtros">
                    <Campo rotulo="Turma">
                        <select className="escala-campo" value={coorte} onChange={aoMudarCoorte}>
                            <option value="todos">R1 e R2</option>
                            <option value="R1">Só R1</option>
                            <option value="R2">Só R2</option>
                        </select>
                    </Campo>
                    <Campo rotulo="Buscar por nome ou requisito">
                        <input className="escala-campo" type="search" value={busca} onChange={aoBuscar} placeholder="Ex.: Ana, Cardiologia" />
                    </Campo>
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
                            ) : (mostrarTodosResidentes ? residentes : residentes.slice(0, 5)).map((item) => {
                                const cumpridos = item.linhas.filter((linha) => linha.concluido).length
                                return (
                                    <tr key={item.residente.id}>
                                        <td className="escala-celula-nome">{nomeResidenteLista(item.residente, acervo.residentes).replace(/ \([^)]*\)$/, "")}</td>
                                        <td><Chip tom={item.residente.cohort === "R1" ? "r1" : item.residente.cohort === "R2" ? "r2" : item.residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[item.residente.cohort]}</Chip></td>
                                        <td>{cumpridos} de {item.linhas.length}</td>
                                        <td>
                                            {item.pendentes.length === 0 ? (
                                                <Chip tom="ok">em dia</Chip>
                                            ) : (
                                                <div className="escala-linha">
                                                    {(mostrarTodasPendencias[item.residente.id] ? item.pendentes : item.pendentes.slice(0, 5)).map((linha) => (
                                                        <Chip key={linha.requisito.id} tom="atencao">{linha.requisito.rotulo}</Chip>
                                                    ))}
                                                    {item.pendentes.length > 5 ? (
                                                        <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => setMostrarTodasPendencias((atuais) => ({ ...atuais, [item.residente.id]: !atuais[item.residente.id] }))}>
                                                            {mostrarTodasPendencias[item.residente.id] ? "Mostrar menos" : `Mostrar mais (${item.pendentes.length - 5})`}
                                                        </button>
                                                    ) : null}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
                {residentes.length > 5 ? (
                    <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => setMostrarTodosResidentes(!mostrarTodosResidentes)}>
                        {mostrarTodosResidentes ? "Mostrar menos" : `Mostrar mais (${residentes.length - 5})`}
                    </button>
                ) : null}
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
                    <p className="escala-secao-descricao">

                    </p>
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
        setMensagem(`Entrada removida: ${nomeBruto}.`)
    }

    const concluirAlocacao = (texto: string) => {
        setAlocarItem(null)
        setMensagem(texto)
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
                {mensagem ? <Aviso tom="ok">{mensagem}</Aviso> : null}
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

const SERVICOS_EXTERNOS: StatusResidente[] = ["vacation", "pics_surgery", "elective", "leave", "palliative_care"]

function Externos({ acervo, mesId, acoes }: { acervo: AcervoEscala; mesId: string; acoes: AcoesEscala }) {
    const residentes = acervo.residentes.filter((item) => item.ativo).slice().sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"))
    const mes = acervo.meses.find((item) => item.id === mesId)
    const statusDoMes = acervo.residentesMes.filter((item) => item.mesId === mesId && SERVICOS_EXTERNOS.includes(item.status))
    const residentesPorServico = new Map(SERVICOS_EXTERNOS.map((status) => [status, statusDoMes.filter((item) => item.status === status)]))
    const residentesJaExternos = new Set(statusDoMes.map((item) => item.residenteId))
    const [selecionados, setSelecionados] = useState<Record<string, string>>({})
    const [mensagem, setMensagem] = useState("")
    const [erro, setErro] = useState("")

    const adicionar = (status: StatusResidente) => {
        const residenteId = selecionados[status]
        if (!residenteId) return
        const falha = acoes.definirServicoExterno(residenteId, mesId, status)
        if (falha) {
            setErro(falha)
            return
        }
        setSelecionados((atuais) => ({ ...atuais, [status]: "" }))
        setErro("")
        setMensagem(`${STATUS_ROTULO[status]} atualizado.`)
    }

    const remover = (residenteId: string) => {
        const falha = acoes.definirServicoExterno(residenteId, mesId, null)
        if (falha) setErro(falha)
        else setErro("")
    }

    return (
        <section className="escala-secao">
            <div className="escala-secao-cabecalho"><h3 className="escala-secao-titulo">Serviços externos</h3></div>
            {mes && anoResidencia(mes) ? <p className="escala-texto-fraco">Atribua residentes para {mes.rotulo}.</p> : <Aviso tom="neutro">A gestão começa em março de 2026.</Aviso>}
            {mensagem ? <Aviso tom="ok">{mensagem}</Aviso> : null}
            {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
            {mes && anoResidencia(mes) ? <div className="escala-grupos">
                {SERVICOS_EXTERNOS.map((status) => (
                    <section key={status} className="escala-grupo">
                        <div className="escala-grupo-topo"><h4 className="escala-grupo-titulo">{STATUS_ROTULO[status]}</h4><span className="escala-grupo-contagem">{residentesPorServico.get(status)?.length || 0}</span></div>
                        <ul className="escala-lista-limpa">
                            {(residentesPorServico.get(status) || []).map((linha) => {
                                const residente = residentes.find((item) => item.id === linha.residenteId)
                                if (!residente) return null
                                return <li key={linha.residenteId} className="escala-linha-pessoa"><span className="escala-pessoa-nome">{nomeResidenteLista(residente, residentes).replace(/ \([^)]*\)$/, "")}</span><Chip tom={residente.cohort === "R1" ? "r1" : residente.cohort === "R2" ? "r2" : residente.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[residente.cohort]}</Chip><span className="escala-empurra"><button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => remover(residente.id)}>Remover</button></span></li>
                            })}
                        </ul>
                        <div className="escala-linha">
                            <select className="escala-campo" aria-label={`Selecionar residente para ${STATUS_ROTULO[status]}`} value={selecionados[status] || ""} onChange={(evento) => setSelecionados((atuais) => ({ ...atuais, [status]: evento.target.value }))}>
                                <option value="">Adicionar residente</option>
                                {residentes.filter((item) => !residentesJaExternos.has(item.id) || statusDoMes.some((linha) => linha.residenteId === item.id && linha.status === status)).map((item) => <option key={item.id} value={item.id}>{nomeResidenteLista(item, residentes)}</option>)}
                            </select>
                            <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={() => adicionar(status)} disabled={!selecionados[status]}>Adicionar</button>
                        </div>
                    </section>
                ))}
            </div> : null}
        </section>
    )
}

/* ── Painel ──────────────────────────────────────────────────────────── */

export default function PainelCoordenacao({ acervo, mesId, setMesId, aba, setAba, acoes }: PropsPainelCoordenacao) {
    const mes = acervo.meses.find((item) => item.id === mesId) || mesesDaJanela(acervo)[0]
    const meses = mesesDaJanela(acervo)
    const indice = mes ? meses.findIndex((item) => item.id === mes.id) : -1
    const navegar = (delta: number) => {
        const alvo = indice >= 0 ? meses[indice + delta] : undefined
        if (alvo) setMesId(alvo.id)
    }
    return (
        <div className="escala-conteudo">
            {aba !== "inconsistencias" && aba !== "trocas" && aba !== "catalogo" && aba !== "controle" && aba !== "auditoria" && mes ? (
                <section className="escala-secao escala-secao-plana" aria-label="Mês selecionado">
                    <NavegadorMes
                        mes={mes}
                        onAnterior={() => navegar(-1)}
                        onProximo={() => navegar(1)}
                    />
                </section>
            ) : null}
            {aba === "nao-alocados" ? (
                <NaoAlocados acervo={acervo} mesId={mesId} setAba={setAba} acoes={acoes} />
            ) : null}
            {aba === "inconsistencias" ? (
                <Inconsistencias acervo={acervo} acoes={acoes} />
            ) : null}
            {aba === "trocas" ? (
                <FilaTrocas acervo={acervo} acoes={acoes} />
            ) : null}
            {aba === "ambulatorios" ? (
                <Ambulatorios acervo={acervo} mesId={mesId} acoes={acoes} />
            ) : null}
            {aba === "externos" ? <Externos acervo={acervo} mesId={mesId} acoes={acoes} /> : null}
            {aba === "catalogo" ? (
                <Catalogo acervo={acervo} acoes={acoes} />
            ) : null}
            {aba === "registro" ? (
                <Registro acervo={acervo} mesId={mesId} acoes={acoes} />
            ) : null}
            {aba === "controle" ? (
                <Controle acervo={acervo} />
            ) : null}
            {aba === "auditoria" ? (
                <Auditoria acervo={acervo} />
            ) : null}
        </div>
    )
}
