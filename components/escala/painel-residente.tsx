import * as React from "react"
import { useMemo, useState } from "react"
import type { AcervoEscala, Mes, Slot, TipoServico } from "../../lib/escala/tipos"
import {
    TIPO_ROTULO,
    TROCA_ROTULO,
    STATUS_ROTULO,
    anoResidencia,
    compararMeses,
    mesNaJanela,
    nomeResidenteLista,
    rotuloDiaSemana,
    rotuloTurno,
} from "../../lib/escala/tipos"
import type { AcoesEscala } from "../../lib/escala/estado"
import type { ContadoresResidente, FiltroOpcoes, OcupacaoSlot, TipoMes } from "../../lib/escala/consultas"
import {
    contadoresDoResidente,
    contagensPorTurno,
    agruparOcupacoesPorDiaTurno,
    areasDisponiveis,
    locaisDisponiveis,
    opcoesDoMes,
    statusDoResidente,
    requisitosDoResidente,
    timelineDoResidente,
    alocacoesDoResidenteNoMes,
} from "../../lib/escala/consultas"
import {
    Aviso,
    Campo,
    Chip,
    Dialogo,
    GradeSemana,
    Icone,
    MedidorCapacidade,
    NavegadorMes,
    SituacaoChip,
    Vazio,
} from "./comum"

export type AbaResidente = "minha-escala" | "opcoes" | "visao-geral" | "controle"

interface PropsPainelResidente {
    acervo: AcervoEscala
    residenteId: string
    setResidenteId: (id: string) => void
    mesId: string
    setMesId: (id: string) => void
    aba: AbaResidente
    setAba: (aba: AbaResidente) => void
    acoes: AcoesEscala
    mostrarSeletor?: boolean
}

/* ── Identidade e seleção ──────────────────────────────────────────── */

export function SeletorResidente({ acervo, residenteId, setResidenteId }: {
    acervo: AcervoEscala
    residenteId: string
    setResidenteId: (id: string) => void
}) {
    const residente = acervo.residentes.find((item) => item.id === residenteId)
    const ativos = acervo.residentes
        .filter((item) => item.ativo && item.cohort !== "graduated" && item.cohort !== "inactive")
        .slice()
        .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"))

    const aoMudar = (evento: React.ChangeEvent<HTMLSelectElement>) => {
        setResidenteId(evento.target.value)
    }

    return (
        <div className="escala-identidade">
            <div>
                <h2 className="escala-identidade-nome">{residente ? residente.nomeCompleto : "Selecione seu nome"}</h2>
                {residente ? (
                    <p className="escala-identidade-meta">
                        {[
                            residente.variante === "taua" ? "grupo Tauá" : "",
                            residente.cidade || "",
                        ].filter((parte) => parte.length > 0).join(" · ")}
                    </p>
                ) : null}
            </div>
            <div className="escala-seletor">
                <label className="escala-campo-grupo">
                    <span className="escala-campo-rotulo">Ver a escala de</span>
                    <select className="escala-campo" value={residenteId} onChange={aoMudar}>
                        <option value="">Escolha um residente</option>
                        {ativos.map((item) => (
                        <option key={item.id} value={item.id}>{nomeResidenteLista(item, ativos)}</option>
                        ))}
                    </select>
                </label>
            </div>
        </div>
    )
}

/* ── Minha escala ──────────────────────────────────────────────────── */

const TIPO_TIMELINE_ROTULO: Record<TipoMes, string> = {
    ambulatorio: "ambulatório",
    ferias: "férias",
    eletivo: "eletivo",
    pics: "PICS",
    paliativos: "paliativos",
    imersao: "imersão",
    licenca: "licença",
    divergente: "divergente",
    vazio: "sem registro",
}

function mesesDaJanela(acervo: AcervoEscala): Mes[] {
    return acervo.meses.filter((mes) => mesNaJanela(mes) && anoResidencia(mes)).slice().sort(compararMeses)
}

function MinhaEscala({ acervo, residenteId, mesId, setAba, setMesId }: {
    acervo: AcervoEscala
    residenteId: string
    mesId: string
    setAba: (aba: AbaResidente) => void
    setMesId: (mesId: string) => void
}) {
    const pedidos = acervo.pedidos.filter((pedido) => pedido.residenteId === residenteId)
    const slots = new Map(acervo.slots.map((slot) => [slot.id, slot]))
    const [mostrarMesesAnteriores, setMostrarMesesAnteriores] = useState(false)
    const residente = acervo.residentes.find((item) => item.id === residenteId)
    const todasAlocacoes = acervo.alocacoes
        .filter((alocacao) => alocacao.residenteId === residenteId)
        .slice()
        .sort((a, b) => compararMeses(
            acervo.meses.find((item) => item.id === a.mesId) || acervo.meses[0],
            acervo.meses.find((item) => item.id === b.mesId) || acervo.meses[0],
        ))
    const mesAtual = acervo.meses.find((item) => item.id === mesId) || mesesDaJanela(acervo)[0] || acervo.meses[0]
    const alocacoesVisiveis = todasAlocacoes.filter((alocacao) => {
        if (mostrarMesesAnteriores) return true
        const mesAlocacao = acervo.meses.find((item) => item.id === alocacao.mesId)
            return Boolean(mesAlocacao && anoResidencia(mesAlocacao) && compararMeses(mesAlocacao, mesAtual) >= 0)
    })
    const statusExternos = acervo.residentesMes
        .filter((linha) => linha.residenteId === residenteId && ["vacation", "vacation_rotation", "pics_surgery", "elective", "leave", "palliative_care"].includes(linha.status))
        .filter((linha) => {
            const mesStatus = acervo.meses.find((item) => item.id === linha.mesId)
            return Boolean(mesStatus && anoResidencia(mesStatus))
        })
        .filter((linha) => {
            const mesStatus = acervo.meses.find((item) => item.id === linha.mesId)
            return Boolean(mesStatus && (mostrarMesesAnteriores || compararMeses(mesStatus, mesAtual) >= 0))
        })
        .sort((a, b) => compararMeses(acervo.meses.find((item) => item.id === a.mesId) || mesAtual, acervo.meses.find((item) => item.id === b.mesId) || mesAtual))

    return (
        <div className="escala-conteudo">

            <div className="escala-grade-2">
                <section className="escala-secao" aria-label="Ambulatórios do mês">
                    <div className="escala-secao-topo">
                        <div className="escala-secao-cabecalho">
                            <h3 className="escala-secao-titulo">Minha escala</h3>
                        </div>
                    </div>

                    <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => setMostrarMesesAnteriores(!mostrarMesesAnteriores)}>
                        {mostrarMesesAnteriores ? "Ocultar meses anteriores" : "Mostrar meses anteriores"}
                    </button>
                    {alocacoesVisiveis.length === 0 && statusExternos.length === 0 ? (
                        <Vazio titulo="Nenhum ambulatório escolhido" texto="" />
                    ) : (
                        <div className="escala-linha-topo" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                            {Array.from(new Set([...alocacoesVisiveis.map((item) => item.mesId), ...statusExternos.map((item) => item.mesId)]))
                                .map((id) => acervo.meses.find((item) => item.id === id))
                                .filter((item): item is NonNullable<typeof item> => Boolean(item))
                                .sort(compararMeses)
                                .map((mesAlocacao) => {
                                const alocacoesMes = alocacoesVisiveis.filter((alocacao) => alocacao.mesId === mesAlocacao.id)
                                const externosMes = statusExternos.filter((linha) => linha.mesId === mesAlocacao.id)
                                return (
                                    <div key={mesAlocacao.id} className="escala-escolha-mes">
                                        <div className="escala-linha" style={{ justifyContent: "space-between", gap: "var(--space-2)" }}>
                                            <h4 className="escala-escolha-mes-titulo">{mesAlocacao.rotulo}</h4>
                                            {mesAlocacao.estado === "closed" ? (
                                                <Chip tom="neutro">mês fechado</Chip>
                                            ) : (
                                                <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => { setMesId(mesAlocacao.id); setAba("opcoes") }}>
                                                    <Icone nome="trocar" tamanho={14} /> Pedir troca
                                                </button>
                                            )}
                                        </div>
                                        {externosMes.map((linha) => <article key={linha.status} className="escala-cartao"><h4 className="escala-cartao-titulo">{STATUS_ROTULO[linha.status]}</h4></article>)}
                                        {alocacoesMes.map((alocacao) => {
                                            const slot = slots.get(alocacao.slotId)
                                            if (!slot) return null
                                            return (
                                        <article key={alocacao.id} className="escala-cartao escala-cartao-destaque escala-cartao-local" style={{ "--local-cor": acervo.locais.find((item) => item.nome === slot.local)?.cor || "var(--border-strong)" } as React.CSSProperties}>
                                        <div className="escala-cartao-topo">
                                            <div>
                                                <h4 className="escala-cartao-titulo">{slot.servico}{alocacao.observacao ? ` (${alocacao.observacao})` : ""}</h4>
                                            </div>
                                            <Chip tom={slot.tipo === "mandatory" ? "acento" : "neutro"}>
                                                {TIPO_ROTULO[slot.tipo]}
                                            </Chip>
                                        </div>
                                        <ul className="escala-cartao-meta">
                                            <li><Icone nome="local" tamanho={14} /><span>{slot.local || "Local a confirmar"}</span></li>
                                            <li><Icone nome="calendario" tamanho={14} /><span>{rotuloDiaSemana(slot.diaSemana)}, {rotuloTurno(slot.turno)}{slot.horaInicio ? ` · ${slot.horaInicio}` : ""}</span></li>
                                            {slot.preceptor ? <li><Icone nome="pessoa" tamanho={14} /><span>{slot.preceptor}</span></li> : null}
                                        </ul>
                                        </article>
                                            )
                                        })}
                                    </div>
                                )
                            })}
                        </div>
                    )}

                    <button type="button" className="escala-botao escala-botao-suave" onClick={() => setAba("opcoes")}>
                        <Icone nome="busca" tamanho={15} />
                        Procurar ambulatórios com vaga
                    </button>
                </section>

                <div className="escala-conteudo">
                    <section className="escala-secao" aria-label="Meus pedidos de troca">
                        <div className="escala-secao-topo">
                            <div className="escala-secao-cabecalho">
                                <h3 className="escala-secao-titulo">Meus pedidos de troca</h3>

                            </div>
                        </div>
                        {pedidos.length === 0 ? (
                            <p className="escala-texto-fraco">Nenhum pedido enviado.</p>
                        ) : (
                            <ul className="escala-lista-limpa">
                                {pedidos.map((pedido) => {
                                    const slot = slots.get(pedido.slotDesejadoId)
                                    const mesPedido = acervo.meses.find((item) => item.id === pedido.mesId)
                                    const tom = pedido.estado === "approved" ? "ok" : pedido.estado === "rejected" ? "perigo" : pedido.estado === "cancelled" ? "neutro" : "atencao"
                                    return (
                                        <li key={pedido.id} className="escala-linha-pessoa" style={{ alignItems: "flex-start" }}>
                                            <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                                                <span className="escala-pessoa-nome">{slot?.servico || "Ambulatório"} · {mesPedido?.rotulo || "mês"}</span>
                                                <span className="escala-texto-mini">
                                                    {slot ? `${rotuloDiaSemana(slot.diaSemana)}, ${rotuloTurno(slot.turno)}` : ""}
                                                    {pedido.justificativa ? ` · ${pedido.justificativa}` : ""}
                                                </span>
                                                {pedido.notaDecisao ? <span className="escala-texto-mini">Nota: {pedido.notaDecisao}</span> : null}
                                            </div>
                                            <span className="escala-empurra"><Chip tom={tom}>{TROCA_ROTULO[pedido.estado]}</Chip></span>
                                        </li>
                                    )
                                })}
                            </ul>
                        )}
                    </section>

                    <section className="escala-secao" aria-label="Resumo do residente">
                        <h3 className="escala-secao-titulo">Dados do residente</h3>
                        <ul className="escala-cartao-meta">
                            <li><Icone nome="pessoa" tamanho={14} /><span>{residente?.nomeCompleto || "Residente não selecionado"}</span></li>
                            <li><Icone nome="local" tamanho={14} /><span>{residente?.cidade || "Município não registrado"}</span></li>
                            <li><Icone nome="calendario" tamanho={14} /><Chip tom={residente?.cohort === "R1" ? "r1" : residente?.cohort === "R2" ? "r2" : residente?.cohort === "R3" ? "r3" : "neutro"}>{residente?.cohort || "Turma não registrada"}</Chip></li>
                        </ul>

                    </section>
                </div>
            </div>
        </div>
    )
}

/* ── Opções ────────────────────────────────────────────────────────── */

function Opcoes({ acervo, residenteId, mesId, acoes }: {
    acervo: AcervoEscala
    residenteId: string
    mesId: string
    acoes: AcoesEscala
}) {
    const meses = mesesDaJanela(acervo)
    const mes = acervo.meses.find((item) => item.id === mesId) || meses[0]
    const [servico, setServico] = useState("")
    const [tipo, setTipo] = useState<TipoServico | "todos">("todos")
    const [local, setLocal] = useState("")
    const [somenteVagas, setSomenteVagas] = useState(true)
    const [turnos, setTurnos] = useState<string[]>([])
    const [trocaAberta, setTrocaAberta] = useState<OcupacaoSlot | null>(null)
    const [trocaSemAtual, setTrocaSemAtual] = useState(false)
    const [justificativa, setJustificativa] = useState("")
    const [alocacaoAtualId, setAlocacaoAtualId] = useState("")
    const [erroTroca, setErroTroca] = useState("")
    const [mensagem, setMensagem] = useState("")

    const filtro: FiltroOpcoes = {
        areas: servico ? [servico] : [],
        tipo,
        local,
        somenteVagas,
        turnos,
    }
    const resultados = opcoesDoMes(acervo, mes.id, filtro)
    const grupos = agruparOcupacoesPorDiaTurno(resultados)
    const contagens = contagensPorTurno(acervo, mes.id)
    const servicos = areasDisponiveis(acervo)
    const locais = locaisDisponiveis(acervo)
    const slots = new Map(acervo.slots.map((slot) => [slot.id, slot]))
    const alocacoesAtuais = alocacoesDoResidenteNoMes(acervo, residenteId, mes.id)
    const statusAtual = statusDoResidente(acervo, residenteId, mes.id)
    const semObrigacaoAmbulatorio = statusAtual ? (
        statusAtual.status === "vacation"
        || statusAtual.status === "vacation_rotation"
        || statusAtual.status === "pics_surgery"
        || statusAtual.status === "palliative_care"
        || statusAtual.status === "elective"
    ) : false

    const alternarTurno = (chave: string) => {
        setTurnos((atuais) => (atuais.includes(chave) ? atuais.filter((item) => item !== chave) : [...atuais, chave]))
    }

    const abrirTroca = (opcao: OcupacaoSlot, semAtual = false) => {
        setTrocaAberta(opcao)
        setTrocaSemAtual(semAtual)
        setJustificativa("")
        setErroTroca("")
        setAlocacaoAtualId(semAtual ? "" : (alocacoesAtuais[0]?.id || ""))
    }

    const fecharTroca = () => {
        setTrocaAberta(null)
        setErroTroca("")
    }

    const enviarTroca = () => {
        if (!trocaAberta) return
        const erro = acoes.criarTroca({
            residenteId,
            mesId: mes.id,
            alocacaoAtualId: trocaSemAtual ? null : (alocacaoAtualId || null),
            slotDesejadoId: trocaAberta.slot.id,
            justificativa,
        })
        if (erro) {
            setErroTroca(erro)
            return
        }
        setMensagem(`${trocaSemAtual ? "Pedido de vaga" : "Pedido de troca"} enviado para a coordenação: ${trocaAberta.slot.servico} em ${mes.rotulo}.`)
        fecharTroca()
    }

    const limparFiltros = () => {
        setServico("")
        setTipo("todos")
        setLocal("")
        setSomenteVagas(true)
        setTurnos([])
    }

    const aoMudarServico = (evento: React.ChangeEvent<HTMLSelectElement>) => {
        setServico(evento.target.value)
    }
    const aoMudarTipo = (evento: React.ChangeEvent<HTMLSelectElement>) => {
        setTipo(evento.target.value as TipoServico | "todos")
    }
    const aoMudarLocal = (evento: React.ChangeEvent<HTMLSelectElement>) => {
        setLocal(evento.target.value)
    }
    const aoMudarSomenteVagas = (evento: React.ChangeEvent<HTMLInputElement>) => {
        setSomenteVagas(evento.target.checked)
    }

    const desejado = trocaAberta
    const podePedir = Boolean(desejado && desejado.situacao !== "indisponivel" && desejado.livres > 0 && mes.estado === "open")

    return (
        <div className="escala-conteudo">
            {alocacoesAtuais.length > 0 ? (
                <section className="escala-secao" aria-label="Ambulatório atual">
                    <div className="escala-secao-topo">
                        <div className="escala-secao-cabecalho">
                            <h3 className="escala-secao-titulo">Seu ambulatório em {mes.rotulo.toLowerCase()}</h3>
                        </div>
                    </div>
                    <div className="escala-grade-cartoes">
                        {alocacoesAtuais.map((alocacao) => {
                            const slot = slots.get(alocacao.slotId)
                            if (!slot) return null
                            return (
                                <article key={alocacao.id} className="escala-cartao escala-cartao-local" style={{ "--local-cor": acervo.locais.find((item) => item.nome === slot.local)?.cor || "var(--border-strong)" } as React.CSSProperties}>
                                    <div className="escala-cartao-topo">
                                        <div><h4 className="escala-cartao-titulo">{slot.servico}</h4></div>
                                        <Chip tom="acento">atual</Chip>
                                    </div>
                                    <ul className="escala-cartao-meta">
                                        <li><Icone nome="calendario" tamanho={14} /><span>{rotuloDiaSemana(slot.diaSemana)}, {rotuloTurno(slot.turno)}{slot.horaInicio ? ` · ${slot.horaInicio}` : ""}</span></li>
                                        <li><Icone nome="local" tamanho={14} /><span>{slot.local || "Local a confirmar"}</span></li>
                                        {slot.preceptor ? <li><Icone nome="pessoa" tamanho={14} /><span>{slot.preceptor}</span></li> : null}
                                    </ul>
                                </article>
                            )
                        })}
                    </div>
                </section>
            ) : null}
            <section className="escala-secao" aria-label="Filtros de opções">

                <GradeSemana contagens={contagens} selecionados={turnos} onAlternar={alternarTurno} />
                <div className="escala-filtros">
                    <Campo rotulo="Serviço">
                        <select className="escala-campo" value={servico} onChange={aoMudarServico}>
                            <option value="">Todas as áreas</option>
                            {servicos.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </Campo>
                    <Campo rotulo="Local">
                        <select className="escala-campo" value={local} onChange={aoMudarLocal}>
                            <option value="">Todos os locais</option>
                            {locais.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </Campo>
                    <Campo rotulo="Tipo">
                        <select className="escala-campo" value={tipo} onChange={aoMudarTipo}>
                            <option value="todos">Obrigatórios e opcionais</option>
                            <option value="mandatory">Só obrigatórios</option>
                            <option value="optional">Só opcionais</option>
                        </select>
                    </Campo>
                    <label className="escala-filtros-acao" style={{ gap: "var(--space-2)", minHeight: "var(--control-h)", color: "var(--text)" }}>
                        <input type="checkbox" checked={somenteVagas} onChange={aoMudarSomenteVagas} />
                        <span className="escala-texto-fraco">Só com vaga</span>
                    </label>
                    <button type="button" className="escala-botao escala-botao-fantasma" onClick={limparFiltros}>Limpar filtros</button>
                </div>
                {mensagem ? <Aviso tom="ok">{mensagem}</Aviso> : null}
            </section>

            <section className="escala-secao" aria-label="Ambulatórios encontrados">
                <div className="escala-secao-topo">
                    <div className="escala-secao-cabecalho">
                        <h3 className="escala-secao-titulo">{resultados.length} {resultados.length === 1 ? "opção" : "opções"} em {mes.rotulo.toLowerCase()}</h3>

                    </div>
                </div>
                {resultados.length === 0 ? (
                    <Vazio titulo="Nenhum ambulatório com esses filtros" texto="" />
                ) : (
                    <div className="escala-conteudo">
                        {grupos.map((grupo) => (
                            <section key={`${grupo.diaSemana}-${grupo.turno}`} className="escala-secao escala-secao-plana" aria-label={`${rotuloDiaSemana(grupo.diaSemana)}, ${rotuloTurno(grupo.turno)}`}>
                                <h4 className="escala-secao-titulo escala-grupo-cabecalho-fixo">{rotuloDiaSemana(grupo.diaSemana)} · {rotuloTurno(grupo.turno)}</h4>
                                <div className="escala-grade-cartoes">
                                    {grupo.ocupacoes.map((ocupacao) => {
                                        const slot = ocupacao.slot
                                        const semVaga = ocupacao.situacao === "indisponivel" || ocupacao.livres === 0
                                        return (
                                            <article key={slot.id} className="escala-cartao escala-cartao-local" style={{ "--local-cor": acervo.locais.find((item) => item.nome === slot.local)?.cor || "var(--border-strong)" } as React.CSSProperties}>
                                                <div className="escala-cartao-topo">
                                                    <div><h5 className="escala-cartao-titulo">{slot.servico}</h5></div>
                                                    <Chip tom={slot.tipo === "mandatory" ? "acento" : "neutro"}>{TIPO_ROTULO[slot.tipo]}</Chip>
                                                </div>
                                                <ul className="escala-cartao-meta">
                                                    <li><Icone nome="local" tamanho={14} /><span>{slot.local || "Local a confirmar"}</span></li>
                                                    {slot.preceptor ? <li><Icone nome="pessoa" tamanho={14} /><span>{slot.preceptor}</span></li> : null}
                                                </ul>
                                                <div className="escala-cartao-rodape"><MedidorCapacidade ocupadas={ocupacao.ocupadas} capacidade={ocupacao.capacidade} situacao={ocupacao.situacao} /><span className="escala-empurra"><SituacaoChip situacao={ocupacao.situacao} /></span></div>
                                                <div className="escala-cartao-acoes">
                                                    {semObrigacaoAmbulatorio ? (
                                                        <Chip tom="neutro">Sem obrigatoriedade de ambulatório</Chip>
                                                    ) : alocacoesAtuais.length > 0 ? (
                                                        <button type="button" className="escala-botao escala-botao-pequeno" onClick={() => abrirTroca(ocupacao)} disabled={semVaga || mes.estado === "closed"}><Icone nome="trocar" tamanho={14} />Pedir troca</button>
                                                    ) : (
                                                        <button type="button" className="escala-botao escala-botao-pequeno" onClick={() => abrirTroca(ocupacao, true)} disabled={semVaga || mes.estado === "closed" || !residenteId}>Pedir vaga</button>
                                                    )}
                                                </div>
                                            </article>
                                        )
                                    })}
                                </div>
                            </section>
                        ))}
                    </div>
                )}
            </section>

            {trocaAberta ? (
                <Dialogo
                    titulo={trocaSemAtual ? "Pedir vaga" : "Pedir troca"}
                    onFechar={fecharTroca}
                    rodape={(
                        <>
                            <button type="button" className="escala-botao" onClick={fecharTroca}>Cancelar</button>
                            <button type="button" className="escala-botao escala-botao-primario" onClick={enviarTroca} disabled={!podePedir || !justificativa.trim()}>
                                Enviar pedido
                            </button>
                        </>
                    )}
                >
                    <div className="escala-troca-cards">
                        <div className="escala-troca-lado">
                            <h4 className="escala-troca-titulo">Antes</h4>
                            <div className="escala-cartao">
                            {alocacoesAtuais.length > 1 ? (
                                <Campo rotulo="Ambulatório atual">
                                    <select className="escala-campo" value={alocacaoAtualId} onChange={(evento) => setAlocacaoAtualId(evento.target.value)}>
                                        {alocacoesAtuais.map((alocacao) => {
                                            const slot = slots.get(alocacao.slotId)
                                            return <option key={alocacao.id} value={alocacao.id}>{slot?.servico || "Ambulatório"}</option>
                                        })}
                                    </select>
                                </Campo>
                            ) : null}
                            {(() => {
                                const alocacaoAntes = alocacaoAtualId
                                    ? alocacoesAtuais.find((item) => item.id === alocacaoAtualId)
                                    : alocacoesAtuais[0]
                                const slotAntes = alocacaoAntes ? slots.get(alocacaoAntes.slotId) : undefined
                                if (!slotAntes) return <p className="escala-cartao-subtitulo">{trocaSemAtual ? "Sem ambulatório neste mês" : "Escolher ambulatório"}</p>
                                return (
                                    <>
                                        <p className="escala-pessoa-nome">{slotAntes.servico}</p>
                                        <ul className="escala-cartao-meta">
                                            <li><Icone nome="calendario" tamanho={14} /><span>{rotuloDiaSemana(slotAntes.diaSemana)}, {rotuloTurno(slotAntes.turno)}{slotAntes.horaInicio ? ` · ${slotAntes.horaInicio}` : ""}</span></li>
                                            <li><Icone nome="local" tamanho={14} /><span>{slotAntes.local || "Local a confirmar"}</span></li>
                                            {slotAntes.preceptor ? <li><Icone nome="pessoa" tamanho={14} /><span>{slotAntes.preceptor}</span></li> : null}
                                        </ul>
                                    </>
                                )
                            })()}
                            </div>
                        </div>
                        <div className="escala-troca-seta" aria-hidden="true"><Icone nome="seta-direita" tamanho={18} /></div>
                        <div className="escala-troca-lado">
                            <h4 className="escala-troca-titulo">Depois</h4>
                            <div className="escala-cartao escala-cartao-destaque">
                            <p className="escala-pessoa-nome">{trocaAberta.slot.servico}</p>
                            <ul className="escala-cartao-meta">
                                <li><Icone nome="calendario" tamanho={14} /><span>{rotuloDiaSemana(trocaAberta.slot.diaSemana)}, {rotuloTurno(trocaAberta.slot.turno)}{trocaAberta.slot.horaInicio ? ` · ${trocaAberta.slot.horaInicio}` : ""}</span></li>
                                <li><Icone nome="local" tamanho={14} /><span>{trocaAberta.slot.local || "Local a confirmar"}</span></li>
                                {trocaAberta.slot.preceptor ? <li><Icone nome="pessoa" tamanho={14} /><span>{trocaAberta.slot.preceptor}</span></li> : null}
                            </ul>
                            </div>
                        </div>
                    </div>
                    <Campo rotulo="Justificativa">
                        <textarea className="escala-campo-area" value={justificativa} onChange={(evento) => setJustificativa(evento.target.value)} placeholder={trocaSemAtual ? "Explique por que pede esta vaga" : "Explique por que precisa da troca"} maxLength={400} />
                    </Campo>
                    {erroTroca ? <Aviso tom="erro">{erroTroca}</Aviso> : null}
                </Dialogo>
            ) : null}
        </div>
    )
}

/* ── Meu controle ──────────────────────────────────────────────────── */

const CONTADORES: { chave: keyof ContadoresResidente; rotulo: string }[] = [
    { chave: "obrigatorios", rotulo: "obrigatórios" },
    { chave: "opcionais", rotulo: "opcionais" },
    { chave: "ferias", rotulo: "férias" },
    { chave: "pics", rotulo: "PICS / cirurgia" },
    { chave: "paliativos", rotulo: "paliativos" },
    { chave: "eletivos", rotulo: "eletivos" },
    { chave: "licencas", rotulo: "licenças" },
    { chave: "imersoes", rotulo: "imersões" },
]

function MeuControle({ acervo, residenteId }: { acervo: AcervoEscala; residenteId: string }) {
    const residente = acervo.residentes.find((item) => item.id === residenteId)
    const requisitos = requisitosDoResidente(acervo, residenteId)
    const contadores = contadoresDoResidente(acervo, residenteId)
    const timeline = useMemo(() => timelineDoResidente(acervo, residenteId), [acervo, residenteId])
    const pendentes = requisitos.filter((item) => !item.concluido)
    const feitos = requisitos.filter((item) => item.concluido).length

    if (residente?.cohort === "R3") {
        return (
            <section className="escala-secao" aria-label="Controle de requisitos">
                <h3 className="escala-secao-titulo">Controle de requisitos</h3>
                <Vazio
                    titulo="R3 não entra no controle de pendências"
                    texto=""
                />
            </section>
        )
    }

    return (
        <div className="escala-conteudo">
            <section className="escala-secao" aria-label="Pendências do programa">
                <div className="escala-secao-topo">
                    <div className="escala-secao-cabecalho">
                        <h3 className="escala-secao-titulo">{pendentes.length === 0 ? "Todos os requisitos cumpridos" : `${pendentes.length} ${pendentes.length === 1 ? "requisito pendente" : "requisitos pendentes"}`}</h3>
                    </div>
                    <Chip tom={pendentes.length === 0 ? "ok" : "atencao"}>{feitos}/{requisitos.length}</Chip>
                </div>
                <ul className="escala-contadores">
                    {CONTADORES.map((item) => (
                        <li key={item.chave} className="escala-contador">
                            <span className="escala-contador-valor">{contadores[item.chave]}</span>
                            <span>{item.rotulo}</span>
                        </li>
                    ))}
                </ul>
            </section>

            <div className="escala-grade-2">
                <section className="escala-secao" aria-label="Requisitos obrigatórios">
                    <div className="escala-secao-cabecalho">
                        <h3 className="escala-secao-titulo">Requisitos obrigatórios</h3>

                    </div>
                    <ul className="escala-requisitos">
                        {requisitos.map((item) => (
                            <li
                                key={item.requisito.id}
                                className={`escala-requisito${item.concluido ? " escala-requisito-ok" : ""}`}
                                data-pendente={!item.concluido}
                            >
                                <span className="escala-requisito-icone">
                                    <Icone nome={item.concluido ? "check" : "relogio"} tamanho={13} />
                                </span>
                                <span className="escala-requisito-corpo">
                                    <span className="escala-requisito-nome">{item.requisito.rotulo}</span>
                                    <span className="escala-requisito-meta">
                                        {item.concluido
                                            ? "cumprido"
                                            : `${Math.min(item.feitos, item.requisito.meta)} de ${item.requisito.meta} · ${item.pendentes} ${item.pendentes === 1 ? "pendente" : "pendentes"}`}
                                    </span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>

                <section className="escala-secao" aria-label="Linha do tempo da residência">
                    <div className="escala-secao-cabecalho">
                        <h3 className="escala-secao-titulo">24 meses da residência</h3>

                    </div>
                    <div className="escala-timeline" role="list">
                        {timeline.map((item) => (
                            <div key={item.mes.id} className="escala-timeline-celula" data-tipo={item.tipo} role="listitem" title={`${item.mes.rotulo} · ${TIPO_TIMELINE_ROTULO[item.tipo]}${item.detalhe ? `: ${item.detalhe}` : ""}`}>
                                <span className="escala-timeline-mes">{item.mes.rotulo.split("/")[0].slice(0, 3)}</span>
                                <span className="escala-timeline-tipo">{item.mes.rotulo.split("/")[1]}</span>
                            </div>
                        ))}
                    </div>
                    <ul className="escala-legenda">
                        <li><span className="escala-legenda-marca" data-tipo="ambulatorio" />ambulatório</li>
                        <li><span className="escala-legenda-marca" data-tipo="ferias" />férias</li>
                        <li><span className="escala-legenda-marca" data-tipo="pics" />PICS / cirurgia</li>
                        <li><span className="escala-legenda-marca" data-tipo="vazio" />sem registro</li>
                    </ul>

                </section>
            </div>
        </div>
    )
}

/* ── Visão geral ───────────────────────────────────────────────────── */

export function VisaoGeral({ acervo, mesId }: { acervo: AcervoEscala; mesId: string }) {
    const meses = mesesDaJanela(acervo)
    const mesAtual = acervo.meses.find((item) => item.id === mesId) || meses[0]
    const [servico, setServico] = useState("")
    const [local, setLocal] = useState("")
    const [tipo, setTipo] = useState<TipoServico | "todos">("todos")
    const [turnos, setTurnos] = useState<string[]>([])

    const servicos = areasDisponiveis(acervo)
    const locais = locaisDisponiveis(acervo)
    const contagens = mesAtual ? contagensPorTurno(acervo, mesAtual.id) : []
    const slots = acervo.slots.filter((slot) => {
        if (!slot.ativo) return false
        if (servico && slot.servico !== servico) return false
        if (local && slot.local !== local) return false
        if (tipo !== "todos" && slot.tipo !== tipo) return false
        if (turnos.length > 0 && !turnos.includes(`${slot.diaSemana}-${slot.turno}`)) return false
        return true
    }).slice().sort((a, b) => a.diaSemana - b.diaSemana || a.turno.localeCompare(b.turno) || a.servico.localeCompare(b.servico, "pt-BR"))
    const moradores = new Map(acervo.residentes.map((residente) => [residente.id, residente]))
    const grupos: { diaSemana: number; turno: "morning" | "afternoon"; slots: Slot[] }[] = []
    slots.forEach((slot) => {
        const ultimo = grupos[grupos.length - 1]
        if (ultimo && ultimo.diaSemana === slot.diaSemana && ultimo.turno === slot.turno) ultimo.slots.push(slot)
        else grupos.push({ diaSemana: slot.diaSemana, turno: slot.turno, slots: [slot] })
    })

    const limparFiltros = () => {
        setServico("")
        setLocal("")
        setTipo("todos")
        setTurnos([])
    }
    const alternarTurno = (chave: string) => {
        setTurnos((atuais) => (atuais.includes(chave) ? atuais.filter((item) => item !== chave) : [...atuais, chave]))
    }

    return (
        <div className="escala-conteudo">
            <section className="escala-secao">
                <GradeSemana contagens={contagens} selecionados={turnos} onAlternar={alternarTurno} />
                <div className="escala-filtros">
                    <Campo rotulo="Serviço">
                        <select className="escala-campo" value={servico} onChange={(evento) => setServico(evento.target.value)}>
                            <option value="">Todos os serviços</option>
                            {servicos.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </Campo>
                    <Campo rotulo="Local">
                        <select className="escala-campo" value={local} onChange={(evento) => setLocal(evento.target.value)}>
                            <option value="">Todos os locais</option>
                            {locais.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </Campo>
                    <Campo rotulo="Tipo">
                        <select className="escala-campo" value={tipo} onChange={(evento) => setTipo(evento.target.value as TipoServico | "todos")}>
                            <option value="todos">Obrigatórios e opcionais</option>
                            <option value="mandatory">Obrigatório</option>
                            <option value="optional">Opcional</option>
                        </select>
                    </Campo>
                    <button type="button" className="escala-botao escala-botao-fantasma" onClick={limparFiltros}>Limpar filtros</button>
                </div>
            </section>

            <section className="escala-secao">
                <div className="escala-secao-topo">
                    <div className="escala-secao-cabecalho">
                        <h3 className="escala-secao-titulo">Ambulatórios ao longo da residência</h3>
                    </div>
                </div>
                {slots.length === 0 ? (
                    <Vazio titulo="Nenhum ambulatório com esses filtros" texto="" />
                ) : (
                    <div className="escala-tabela-rolagem">
                        <table className="escala-tabela escala-tabela-visao-geral">
                            <thead>
                                <tr>
                                    <th scope="col">Ambulatório</th>
                                    <th scope="col">Dia e turno</th>
                                    <th scope="col">Local</th>
                                    <th scope="col">Capacidade</th>
                                    {meses.map((item) => <th key={item.id} scope="col">{item.rotulo}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {grupos.map((grupo) => (
                                    <React.Fragment key={`${grupo.diaSemana}-${grupo.turno}`}>
                                        <tr className="escala-tabela-grupo"><td colSpan={4 + meses.length}>{rotuloDiaSemana(grupo.diaSemana)} · {rotuloTurno(grupo.turno)}</td></tr>
                                        {grupo.slots.map((slot) => (
                                            <tr key={slot.id} className="escala-linha-local" style={{ "--local-cor": acervo.locais.find((item) => item.nome === slot.local)?.cor || "var(--border-strong)" } as React.CSSProperties}>
                                                <td className="escala-celula-nome">
                                                    <div className="escala-linha" style={{ gap: "var(--space-2)" }}>
                                                        <span>{slot.servico}</span>
                                                        <Chip tom={slot.tipo === "mandatory" ? "acento" : "neutro"}>{TIPO_ROTULO[slot.tipo]}</Chip>
                                                    </div>
                                                </td>
                                                <td>{rotuloDiaSemana(slot.diaSemana)}, {slot.turno === "morning" ? "M" : "T"}{slot.horaInicio ? ` · ${slot.horaInicio}` : ""}</td>
                                                <td>{slot.local || "a confirmar"}</td>
                                                <td><Chip tom="neutro">{slot.capacidade}</Chip></td>
                                                {meses.map((mes) => {
                                                    const fechado = acervo.slotsMes.some((item) => item.slotId === slot.id && item.mesId === mes.id && item.estado === "closed")
                                                    const alocados = acervo.alocacoes.filter((item) => item.slotId === slot.id && item.mesId === mes.id)
                                                    const nomes = alocados.map((item) => {
                                                        const residente = item.residenteId ? moradores.get(item.residenteId) : undefined
                                                        const nome = residente ? nomeResidenteLista(residente, acervo.residentes).replace(/ \([^)]*\)$/, "") : `${item.nomeBruto || "Sem correspondência"} (planilha)`
                                                        return `${nome}${item.observacao ? ` (${item.observacao})` : ""}`
                                                    })
                                                    return (
                                                        <td key={mes.id}>
                                                            {fechado ? (
                                                                <span className="escala-texto-mini">fechado</span>
                                                            ) : nomes.length === 0 ? (
                                                                <span className="escala-texto-mini">—</span>
                                                            ) : (
                                                                <div className="escala-linha" style={{ gap: "var(--space-1)" }}>
                                                                    {nomes.map((nome, indice) => <span key={`${mes.id}-${slot.id}-${indice}`} className="escala-texto-mini">{nome}</span>)}
                                                                </div>
                                                            )}
                                                        </td>
                                                    )
                                                })}
                                            </tr>
                                        ))}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    )
}

/* ── Painel ────────────────────────────────────────────────────────── */

export default function PainelResidente({ acervo, residenteId, setResidenteId, mesId, setMesId, aba, setAba, acoes, mostrarSeletor = false }: PropsPainelResidente) {
    if (!acervo.residentes.some((item) => item.id === residenteId)) {
        return (
            <div className="escala-conteudo">
                <Vazio titulo="Residente não selecionado" texto="" />
            </div>
        )
    }
    const mes = acervo.meses.find((item) => item.id === mesId) || mesesDaJanela(acervo)[0]
    const meses = mesesDaJanela(acervo)
    const indice = mes ? meses.findIndex((item) => item.id === mes.id) : -1
    const navegar = (delta: number) => {
        const alvo = indice >= 0 ? meses[indice + delta] : undefined
        if (alvo) setMesId(alvo.id)
    }
    return (
        <div className="escala-conteudo">
            {mostrarSeletor ? (
                <section className="escala-secao escala-secao-plana">
                    <SeletorResidente acervo={acervo} residenteId={residenteId} setResidenteId={setResidenteId} />
                </section>
            ) : null}
            {mes && aba !== "minha-escala" && aba !== "visao-geral" ? (
                <section className="escala-secao escala-secao-plana escala-sticky-mes" aria-label="Mês selecionado">
                    <NavegadorMes
                        mes={mes}
                        onAnterior={() => navegar(-1)}
                        onProximo={() => navegar(1)}
                    />
                </section>
            ) : null}
            {aba === "minha-escala" ? (
                <MinhaEscala acervo={acervo} residenteId={residenteId} mesId={mesId} setAba={setAba} setMesId={setMesId} />
            ) : null}
            {aba === "opcoes" ? (
                <Opcoes acervo={acervo} residenteId={residenteId} mesId={mesId} acoes={acoes} />
            ) : null}
            {aba === "visao-geral" ? (
                <VisaoGeral acervo={acervo} mesId={mesId} />
            ) : null}
            {aba === "controle" ? (
                <MeuControle acervo={acervo} residenteId={residenteId} />
            ) : null}
        </div>
    )
}
