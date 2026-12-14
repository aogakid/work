import * as React from "react"
import { useState } from "react"
import type { AcervoEscala, CatalogoItem, Cohort, Mes, PedidoTroca, Residente, Slot, StatusResidente, TipoServico } from "../../lib/escala/tipos"
import {
    COHORT_ROTULO,
    STATUS_ROTULO,
    TIPO_ROTULO,
    PALETA_CATALOGO,
    TROCA_ROTULO,
    compararMeses,
    nomeCurto,
    rotuloDiaSemana,
    rotuloTurno,
} from "../../lib/escala/tipos"
import type { AcoesEscala, DadosNovoResidente, DadosNovoSlot } from "../../lib/escala/estado"
import type { LinhaNaoAlocado, OcupacaoSlot, PendenciaRequisito } from "../../lib/escala/consultas"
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

export type AbaCoordenacao = "nao-alocados" | "inconsistencias" | "trocas" | "ambulatorios" | "catalogo" | "registro" | "controle" | "auditoria"

interface PropsPainelCoordenacao {
    acervo: AcervoEscala
    mesId: string
    setMesId: (id: string) => void
    aba: AbaCoordenacao
    setAba: (aba: AbaCoordenacao) => void
    acoes: AcoesEscala
}

const MOTIVOS_NAO_ALOCADO: StatusResidente[] = [
    "vacation",
    "vacation_rotation",
    "elective",
    "pics_surgery",
    "immersion",
    "palliative_care",
    "leave",
    "unregistered",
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
    return acervo.meses.slice().sort(compararMeses)
}

function semFiltro(chave: string): void {
    void chave
}

function avisoBloqueante(aviso: string): boolean {
    return aviso.startsWith("O mês está fechado")
        || aviso.startsWith("O ambulatório está indisponível")
        || aviso === "O ambulatório está inativo."
}

/* ── Não alocados ────────────────────────────────────────────────────── */

function LinhaPessoa({ linha, onAlocar }: { linha: LinhaNaoAlocado; onAlocar: (residente: Residente) => void }) {
    const pedir = () => onAlocar(linha.residente)
    return (
        <li className="escala-linha-pessoa">
            <span className="escala-pessoa-nome">{linha.residente.nomeCompleto}</span>
            <Chip tom={linha.residente.variante === "taua" ? "roxo" : "neutro"}>
                {COHORT_ROTULO[linha.residente.cohort]}{linha.residente.variante === "taua" ? " · Tauá" : ""}
            </Chip>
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
    const [motivo, setMotivo] = useState("todos")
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
        .filter((grupo) => motivo === "todos" || motivo === "divergente" || motivo === grupo.status)
        .map((grupo) => ({ ...grupo, linhas: grupo.linhas.filter(combina) }))
        .filter((grupo) => grupo.linhas.length > 0)

    const divergentes = motivo === "todos" || motivo === "divergente"
        ? resumo.divergentes.filter(combina)
        : []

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
    const aoMudarMotivo = (evento: React.ChangeEvent<HTMLSelectElement>) => setMotivo(evento.target.value)
    const aoBuscar = (evento: React.ChangeEvent<HTMLInputElement>) => setBusca(evento.target.value)
    const irParaTrocas = () => setAba("trocas")

    return (
        <div className="escala-conteudo">
            <section className="escala-secao">

                <div className="escala-kpis">
                    <Kpi valor={`${resumo.total} de ${resumo.denominador}`} rotulo="sem ambulatório no mês" tom={resumo.total > 0 ? "atencao" : "ok"} />
                    <Kpi valor={resumo.divergentes.length} rotulo="divergências de planilha" tom={resumo.divergentes.length > 0 ? "perigo" : "ok"} />
                    <Kpi valor={resumo.grupos.reduce((soma, grupo) => soma + grupo.linhas.length, 0)} rotulo="afastados ou sem vaga" />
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
                    <Campo rotulo="Motivo">
                        <select className="escala-campo" value={motivo} onChange={aoMudarMotivo}>
                            <option value="todos">Todos os motivos</option>
                            <option value="divergente">Divergência de planilha</option>
                            {MOTIVOS_NAO_ALOCADO.map((status) => (
                                <option key={status} value={status}>{STATUS_ROTULO[status]}</option>
                            ))}
                        </select>
                    </Campo>
                    <Campo rotulo="Buscar por nome">
                        <input className="escala-campo" type="search" value={busca} onChange={aoBuscar} placeholder="Digite o nome completo" />
                    </Campo>
                </div>

                {divergentes.length > 0 ? (
                    <div className="escala-alerta escala-alerta-perigo">
                        <p className="escala-alerta-titulo"><Icone nome="alerta" tamanho={15} /> Divergência de planilha</p>
                        <p className="escala-alerta-texto">
                            Estas pessoas aparecem como “rotação” na planilha de origem, mas não têm alocação na escala geral do mês.
                        </p>
                        <ul className="escala-alerta-lista">
                            {divergentes.map((linha) => (
                                <LinhaPessoa key={linha.residente.id} linha={linha} onAlocar={abrirAlocacao} />
                            ))}
                        </ul>
                    </div>
                ) : null}

                {grupos.length === 0 && divergentes.length === 0 ? (
                    <Vazio
                        titulo={busca || motivo !== "todos" || coorte !== "todos" ? "Nenhum residente com esses filtros" : "Todo mundo alocado"}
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
                                        <LinhaPessoa key={linha.residente.id} linha={linha} onAlocar={abrirAlocacao} />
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
                                            <h4 className="escala-pedido-nome">{dados.residente?.nomeCompleto || "Residente sem cadastro"}</h4>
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
                                    <span className="escala-pessoa-nome">{residente?.nomeCompleto || "Residente"}</span>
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
    const [slotId, setSlotId] = useState(slotInicial?.id || "")
    const [busca, setBusca] = useState("")
    const [erro, setErro] = useState("")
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
    const selecionada = ocupacoes.find((ocupacao) => ocupacao.slot.id === slotId)
    const avisos = residenteId && slotId ? avisosDeAlocacao(acervo, residenteId, slotId, mes.id) : []
    const bloqueado = avisos.some(avisoBloqueante)

    const aoMudarResidente = (evento: React.ChangeEvent<HTMLSelectElement>) => setResidenteId(evento.target.value)
    const aoBuscar = (evento: React.ChangeEvent<HTMLInputElement>) => setBusca(evento.target.value)

    const escolherSlot = (id: string) => setSlotId(id)

    const enviar = () => {
        if (!residenteId || !slotId) {
            setErro("Escolha o residente e o ambulatório.")
            return
        }
        if (bloqueado) {
            setErro("Resolva os impedimentos antes de alocar.")
            return
        }
        const falha = acoes.alocar(residenteId, slotId, mes.id)
        if (falha) {
            setErro(falha)
            return
        }
        onConcluir(`${residente?.nomeCompleto || "Residente"} alocado em ${selecionada?.slot.servico || "ambulatório"} · ${mes.rotulo}.`)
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
                    <button type="button" className="escala-botao escala-botao-primario" onClick={enviar} disabled={bloqueado || !residenteId || !slotId}>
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
                            {item.nomeCompleto} · {COHORT_ROTULO[item.cohort]}{item.variante === "taua" ? " · Tauá" : ""}
                        </option>
                    ))}
                </select>
            </Campo>
            <Campo rotulo="Buscar ambulatório" dica="Nome do serviço, área ou local.">
                <input className="escala-campo" type="search" value={busca} onChange={aoBuscar} placeholder="Ex.: Geriatria, HUWC, saúde mental" />
            </Campo>
            <div className="escala-lista-selecao" role="radiogroup" aria-label="Ambulatório">
                {opcoes.length === 0 ? (
                    <p className="escala-texto-fraco">Nenhum ambulatório ativo com essa busca.</p>
                ) : opcoes.map((ocupacao) => {
                    const marcado = ocupacao.slot.id === slotId
                    const escolher = () => escolherSlot(ocupacao.slot.id)
                    return (
                        <label key={ocupacao.slot.id} className="escala-opcao" data-selecionado={marcado}>
                            <input type="radio" name="slot-alocar" checked={marcado} onChange={escolher} />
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
            {selecionada ? (
                <div className="escala-cartao">
                    <div className="escala-cartao-topo">
                        <div>
                            <h4 className="escala-cartao-titulo">{selecionada.slot.servico}</h4>
                            <p className="escala-cartao-subtitulo">{selecionada.slot.local || "Local a confirmar"}</p>
                        </div>
                        <SituacaoChip situacao={selecionada.situacao} />
                    </div>
                    <MedidorCapacidade ocupadas={selecionada.ocupadas} capacidade={selecionada.capacidade} situacao={selecionada.situacao} />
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
                        <option value="special">Especial</option>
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
                    <tr>
                        <th scope="col">{rotulo}</th>
                        <th scope="col">Cor</th>
                    </tr>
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
                                <td>
                                    <div className="escala-cor-ancora">
                                        <button type="button" className="escala-paleta-cor-atual" aria-label={`Alterar cor do ${rotulo.toLowerCase()}`} aria-expanded={aberta} style={{ background: item.cor }} onClick={() => aoAlternarCor(tipo, item.id)} />
                                        {aberta ? (
                                            <>
                                                <div className="escala-popover-fundo" onClick={aoFecharCor} />
                                                <div className="escala-paleta-popover" role="dialog" aria-label={`Cor de ${item.nome}`}>
                                                    <div className="escala-paleta">
                                                        {PALETA_CATALOGO.map((cor) => (
                                                            <button key={cor.claro} type="button" className="escala-paleta-cor" aria-label={cor.claro} aria-pressed={item.cor === cor.claro || item.cor === cor.escuro} style={{ "--paleta-claro": cor.claro, "--paleta-escuro": cor.escuro, background: "var(--paleta-claro)" } as React.CSSProperties} onClick={() => aoEscolherCor(tipo, item, cor.claro)} />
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
                    corAbertaId={corAberta?.tipo === "servico" ? corAberta.id : null}
                    editandoId={editando?.tipo === "servico" ? editando.id : null}
                    aoIniciarEdicao={iniciarEdicao}
                    aoEditar={editar}
                    aoAlternarCor={alternarCor}
                    aoEscolherCor={escolherCor}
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
    const [erro, setErro] = useState("")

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
        const falha = acoes.alocar(residenteAlocarId, slot.id, mes.id)
        if (falha) {
            setErro(falha)
            return
        }
        const pessoa = residentesMap.get(residenteAlocarId)
        setErro("")
        setResidenteAlocarId("")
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
                    <button type="button" className="escala-botao escala-botao-fantasma" onClick={alternarFechamento}>
                        {fechado ? `Reabrir em ${mes.rotulo}` : `Fechar em ${mes.rotulo}`}
                    </button>
                    <button type="button" className="escala-botao" onClick={onFechar}>Fechar</button>
                    <button type="button" className="escala-botao escala-botao-primario" onClick={salvar}>Salvar alterações</button>
                </>
            )}
        >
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
                        <option value="special">Especial</option>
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
                                    <span className="escala-pessoa-nome">{residente ? nomeCurto(residente.nomeCompleto) : (alocacao.nomeBruto || "Sem correspondência")}</span>
                                    {residente ? <Chip tom="neutro">{COHORT_ROTULO[residente.cohort]}</Chip> : <Chip tom="atencao">planilha</Chip>}
                                    <span className="escala-empurra">
                                        <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => acoes.removerAlocacao(alocacao.id)}>
                                            Remover
                                        </button>
                                    </span>
                                </li>
                            )
                        })}
                    </ul>
                )}
                <div className="escala-linha" style={{ gap: "var(--space-2)" }}>
                    <select className="escala-campo" aria-label="Alocar residente" value={residenteAlocarId} onChange={(evento) => setResidenteAlocarId(evento.target.value)} disabled={fechado}>
                        <option value="">Selecionar residente</option>
                        {residentesDisponiveis.map((item) => (
                            <option key={item.id} value={item.id}>{item.nomeCompleto} ({COHORT_ROTULO[item.cohort]})</option>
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

function Ambulatorios({ acervo, mesId, acoes }: {
    acervo: AcervoEscala
    mesId: string
    acoes: AcoesEscala
}) {
    const mes = acervo.meses.find((item) => item.id === mesId) || mesesDaJanela(acervo)[0]
    const resumo = resumoDoMes(acervo, mes.id)
    const contagens = contagensPorTurno(acervo, mes.id)
    const ocupacoes = ocupacaoDoMes(acervo, mes.id)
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
                <GradeSemana contagens={contagens} selecionados={[]} onAlternar={semFiltro} interativo={false} />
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
                                    <tr className="escala-tabela-grupo"><td colSpan={8}>{rotuloDiaSemana(grupo.diaSemana)} · {grupo.turno === "morning" ? "M" : "T"}</td></tr>
                                    {grupo.ocupacoes.map((ocupacao) => {
                                const slot = ocupacao.slot
                                return (
                                    <tr key={slot.id}>
                                        <td className="escala-celula-nome">
                                            <div className="escala-linha" style={{ gap: "var(--space-2)" }}>
                                                <span className="escala-catalogo-tag" style={{ "--catalogo-cor": acervo.servicos.find((item) => item.nome === slot.servico)?.cor || "var(--accent)" } as React.CSSProperties}><span />{slot.servico}</span>
                                                {!slot.ativo ? <Chip tom="perigo">inativo</Chip> : null}
                                            </div>
                                        </td>
                                        <td>
                                            <Chip tom={slot.tipo === "mandatory" ? "acento" : slot.tipo === "special" ? "roxo" : "neutro"}>{TIPO_ROTULO[slot.tipo]}</Chip>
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
                                                                <span className="escala-pessoa-nome">{residente ? nomeCurto(residente.nomeCompleto) : (alocacao.nomeBruto || "Sem correspondência")}</span>
                                                                {residente ? <Chip tom="neutro">{COHORT_ROTULO[residente.cohort]}</Chip> : <Chip tom="atencao">planilha</Chip>}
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
    const [novoResidente, setNovoResidente] = useState(false)
    const [nomeEditavelId, setNomeEditavelId] = useState<string | null>(null)
    const [mensagem, setMensagem] = useState("")

    const ordemTurmas: Cohort[] = ["R1", "R2", "R3", "graduated", "inactive"]
    const residentesFiltrados = acervo.residentes
        .filter((residente) => coorte === "todos" || residente.cohort === coorte)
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
                                                    <span className="escala-chip escala-chip-neutro-forte escala-chip-seletor">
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
                                                        <div className="escala-linha"><button type="button" className="escala-nome-editavel" onClick={() => setNomeEditavelId(residente.id)}>{residente.nomeCompleto}</button>{!residente.ativo ? <Chip tom="neutro">inativo</Chip> : null}</div>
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
                            <span className="escala-pessoa-nome">{residente.nomeCompleto}</span>
                            <Chip tom={residente.variante === "taua" ? "roxo" : "neutro"}>{COHORT_ROTULO[residente.cohort]}</Chip>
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
                                        <td className="escala-celula-nome">{item.residente.nomeCompleto}</td>
                                        <td><Chip tom="neutro">{COHORT_ROTULO[item.residente.cohort]}</Chip></td>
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
                                {resumo.nomes.map((item) => {
                                    const escolhido = selecionados[item.alocacao.id] || ""
                                    return (
                                        <tr key={item.alocacao.id}>
                                            <td><span className="escala-texto-fraco">{item.mes.rotulo}</span></td>
                                            <td className="escala-celula-nome">
                                                <div>{item.slot.servico}</div>
                                                <span className="escala-texto-mini">{rotuloDiaSemana(item.slot.diaSemana)}, {item.slot.turno === "morning" ? "M" : "T"}</span>
                                            </td>
                                            <td><Chip tom="atencao">{item.nomeBruto}</Chip></td>
                                            <td>
                                                <select
                                                    className="escala-campo"
                                                    aria-label={`Atribuir residente para ${item.nomeBruto}`}
                                                    value={escolhido}
                                                    onChange={(evento) => setSelecionados((atuais) => ({ ...atuais, [item.alocacao.id]: evento.target.value }))}
                                                >
                                                    <option value="">Selecionar residente</option>
                                                    {residentesOrdenados.map((residente) => (
                                                        <option key={residente.id} value={residente.id}>{residente.nomeCompleto} ({COHORT_ROTULO[residente.cohort]})</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td>
                                                <div className="escala-celula-acoes">
                                                    <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={() => atribuir(item.alocacao.id, item.nomeBruto)} disabled={!escolhido}>
                                                        Atribuir
                                                    </button>
                                                    <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => removerInconsistencia(item.alocacao.id, item.nomeBruto)}>
                                                        Remover
                                                    </button>
                                                </div>
                                            </td>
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
                                        <td className="escala-celula-nome">{item.linha.residente.nomeCompleto}</td>
                                        <td><Chip tom="neutro">{COHORT_ROTULO[item.linha.residente.cohort]}</Chip></td>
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
