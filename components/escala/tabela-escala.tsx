import * as React from "react"
import { useMemo, useState } from "react"
import type { AcervoEscala, Alocacao, Mes, Residente, Slot, TipoServico } from "../../lib/escala/tipos"
import {
    COHORT_ROTULO,
    STATUS_ROTULO,
    TIPO_ROTULO,
    anoResidencia,
    compararMeses,
    mesNaJanela,
    nomeCurto,
    nomeResidenteLista,
    rotuloDiaSemana,
    rotuloTurno,
} from "../../lib/escala/tipos"
import type { AcoesEscala } from "../../lib/escala/estado"
import {
    areasDisponiveis,
    locaisDisponiveis,
    normalizarBusca,
    ocupacaoDoMes,
    slotCombinaBusca,
    statusDoResidente,
} from "../../lib/escala/consultas"
import { exportarCsv } from "../../lib/escala/csv"
import { descreverSlotCurto, interpretarEntradaRapida } from "../../lib/escala/entrada-rapida"
import { Aviso, Campo, Chip, Dialogo, Icone, SituacaoChip, Vazio } from "./comum"

interface CelulaAberta {
    slotId: string
    mesId: string
    residenteInicialId: string
}

interface PropsTabelaEscala {
    acervo: AcervoEscala
    mesId: string
    editavel?: boolean
    acoes?: AcoesEscala
    onVerResidente?: (residenteId: string) => void
    onEditarSlot?: (slot: Slot, mesId: string) => void
    onMensagem?: (texto: string) => void
}

function mesesDaJanela(acervo: AcervoEscala): Mes[] {
    return acervo.meses.filter((mes) => mesNaJanela(mes) && anoResidencia(mes)).slice().sort(compararMeses)
}

function turnoSigla(turno: "morning" | "afternoon"): string {
    return turno === "morning" ? "M" : "T"
}

function rotuloMesCurto(mes: Mes): string {
    const partes = mes.rotulo.split("/")
    const nome = (partes[0] || "").slice(0, 3)
    const ano = partes[1] || String(mes.ano).slice(2)
    return `${nome}/${ano}`
}

function nomeResidenteCelula(residente: Residente): string {
    return nomeCurto(residente.nomeCompleto)
}

/* ── Modal da célula (slot × mês) ──────────────────────────────────── */

function DialogoCelulaEscala({
    acervo,
    slot,
    mes,
    residenteInicialId,
    acoes,
    onFechar,
    onVerResidente,
    onEditarSlot,
    onConcluir,
}: {
    acervo: AcervoEscala
    slot: Slot
    mes: Mes
    residenteInicialId: string
    acoes: AcoesEscala
    onFechar: () => void
    onVerResidente?: (residenteId: string) => void
    onEditarSlot?: (slot: Slot, mesId: string) => void
    onConcluir: (texto: string) => void
}) {
    const [residenteId, setResidenteId] = useState(residenteInicialId)
    const [buscaResidente, setBuscaResidente] = useState("")
    const [observacaoNova, setObservacaoNova] = useState("")
    const [substituirAlocacaoId, setSubstituirAlocacaoId] = useState("")
    const [moverOrigem, setMoverOrigem] = useState(true)
    const [observacoes, setObservacoes] = useState<Record<string, string>>({})
    const [erro, setErro] = useState("")

    const mesFechado = mes.estado === "closed"
    const ocupacao = ocupacaoDoMes(acervo, mes.id).find((item) => item.slot.id === slot.id)
    const fechado = ocupacao ? ocupacao.estado === "closed" : false
    const capacidade = ocupacao ? ocupacao.capacidade : slot.capacidade
    const alocados = ocupacao ? ocupacao.alocados : []
    const livres = ocupacao ? ocupacao.livres : capacidade
    const situacao = ocupacao ? ocupacao.situacao : "livre"

    const residentesMap = new Map(acervo.residentes.map((item) => [item.id, item]))
    const slotsMap = new Map(acervo.slots.map((item) => [item.id, item]))

    const termoRes = normalizarBusca(buscaResidente)
    const residentesAtivos = acervo.residentes
        .filter((item) => item.ativo && (item.cohort === "R1" || item.cohort === "R2" || item.cohort === "R3"))
        .filter((item) => {
            if (item.id === residenteId) return true
            if (!termoRes) return true
            return normalizarBusca(`${item.nomeCompleto} ${item.cohort} ${item.cidade || ""}`).includes(termoRes)
        })
        .slice()
        .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"))

    const residenteSelecionado = residenteId ? residentesMap.get(residenteId) : undefined
    const statusSelecionado = residenteSelecionado ? statusDoResidente(acervo, residenteSelecionado.id, mes.id) : null
    const alocacoesResidenteNoMes = residenteSelecionado
        ? acervo.alocacoes.filter((item) => item.residenteId === residenteSelecionado.id && item.mesId === mes.id)
        : []
    const jaNesteSlot = residenteSelecionado
        ? alocados.some((item) => item.residenteId === residenteSelecionado.id)
        : false
    const alocacoesForaDesteSlot = alocacoesResidenteNoMes.filter((item) => item.slotId !== slot.id)
    const ehTaua = residenteSelecionado?.variante === "taua"
    const precisaMover = alocacoesForaDesteSlot.length > 0 && (!ehTaua || moverOrigem)
    const precisaSubstituir = livres === 0 && !fechado && alocados.length > 0 && !jaNesteSlot
    const substituirEfetivoId = precisaSubstituir
        ? (alocados.some((a) => a.id === substituirAlocacaoId) ? substituirAlocacaoId : alocados[0].id)
        : ""

    const rotuloAcaoPrincipal = precisaMover && precisaSubstituir
        ? "Mover e substituir"
        : precisaMover
            ? "Mover para cá"
            : precisaSubstituir
                ? "Substituir"
                : "Alocar"

    const aoMudarResidente = (evento: React.ChangeEvent<HTMLSelectElement>) => {
        setResidenteId(evento.target.value)
        setErro("")
    }

    const aoBuscarResidente = (evento: React.ChangeEvent<HTMLInputElement>) => {
        setBuscaResidente(evento.target.value)
    }

    const aoMudarObservacaoNova = (evento: React.ChangeEvent<HTMLInputElement>) => {
        setObservacaoNova(evento.target.value)
    }

    const aoMudarSubstituir = (evento: React.ChangeEvent<HTMLSelectElement>) => {
        setSubstituirAlocacaoId(evento.target.value)
    }

    const aoAlternarMover = (evento: React.ChangeEvent<HTMLInputElement>) => {
        setMoverOrigem(evento.target.checked)
    }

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
                const copia = { ...atuais }
                delete copia[alocacao.id]
                return copia
            })
            evento.currentTarget.blur()
        }
    }

    const alternarFechadoX = () => {
        if (mesFechado) {
            setErro("O mês está fechado.")
            return
        }
        acoes.fecharSlot(slot.id, mes.id, !fechado)
        onConcluir(fechado ? `${slot.servico} reaberto em ${mes.rotulo}.` : `${slot.servico} marcado como X em ${mes.rotulo}.`)
        onFechar()
    }

    const confirmarAcao = () => {
        if (!residenteSelecionado) {
            setErro("Escolha um residente.")
            return
        }
        if (mesFechado) {
            setErro("O mês está fechado.")
            return
        }
        if (fechado) {
            setErro("Reabra o ambulatório antes de alocar.")
            return
        }
        if (jaNesteSlot) {
            setErro("Este residente já está neste ambulatório.")
            return
        }

        const idsRemover: string[] = []
        if (precisaMover) {
            alocacoesForaDesteSlot.forEach((item) => idsRemover.push(item.id))
        }
        if (precisaSubstituir && substituirEfetivoId) {
            idsRemover.push(substituirEfetivoId)
        }

        if (idsRemover.length > 0) {
            const falha = acoes.moverAlocacao({
                residenteId: residenteSelecionado.id,
                slotDestinoId: slot.id,
                mesId: mes.id,
                alocacaoRemoverIds: idsRemover,
                observacao: observacaoNova,
            })
            if (falha) {
                setErro(falha)
                return
            }
            onConcluir(`${nomeCurto(residenteSelecionado.nomeCompleto)} → ${slot.servico} · ${mes.rotulo}.`)
            onFechar()
            return
        }

        const falha = acoes.alocar(residenteSelecionado.id, slot.id, mes.id, observacaoNova)
        if (falha) {
            setErro(falha)
            return
        }
        onConcluir(`${nomeCurto(residenteSelecionado.nomeCompleto)} alocado em ${slot.servico} · ${mes.rotulo}.`)
        onFechar()
    }

    const abrirEditorSlot = () => {
        if (!onEditarSlot) return
        onFechar()
        onEditarSlot(slot, mes.id)
    }

    const abrirFicha = (id: string) => {
        if (!onVerResidente) return
        onFechar()
        onVerResidente(id)
    }

    const removerUma = (alocacaoId: string) => {
        acoes.removerAlocacao(alocacaoId)
    }

    const podeConfirmar = Boolean(residenteSelecionado && !mesFechado && !fechado && !jaNesteSlot)
    const avisoStatusExterno = statusSelecionado
        && statusSelecionado.status !== "rotation"
        && statusSelecionado.status !== "vacation_rotation"
        && statusSelecionado.status !== "unregistered"
        ? STATUS_ROTULO[statusSelecionado.status]
        : ""

    const rodape = (
        <>
            {onEditarSlot ? (
                <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={abrirEditorSlot}>
                    Editar ambulatório
                </button>
            ) : null}
            <button type="button" className="escala-botao" onClick={onFechar}>Fechar</button>
            <button
                type="button"
                className="escala-botao escala-botao-primario"
                onClick={confirmarAcao}
                disabled={!podeConfirmar}
            >
                {rotuloAcaoPrincipal}
            </button>
        </>
    )

    return (
        <Dialogo
            titulo={`${slot.servico} · ${rotuloMesCurto(mes)}`}
            descricao={`${rotuloDiaSemana(slot.diaSemana)}, ${rotuloTurno(slot.turno)}${slot.horaInicio ? ` ${slot.horaInicio}` : ""}${slot.local ? ` · ${slot.local}` : ""}${slot.preceptor ? ` · ${slot.preceptor}` : ""}`}
            largo
            onFechar={onFechar}
            rodape={rodape}
        >
            <div className="escala-linha" style={{ justifyContent: "space-between" }}>
                <div className="escala-linha">
                    <SituacaoChip situacao={situacao} />
                    <Chip tom="neutro">{fechado ? "X" : `${alocados.length}/${capacidade}`}</Chip>
                    <Chip tom={slot.tipo === "mandatory" ? "acento" : "neutro"}>{TIPO_ROTULO[slot.tipo]}</Chip>
                    {mesFechado ? <Chip tom="perigo">mês fechado</Chip> : null}
                </div>
                <button
                    type="button"
                    className={`escala-botao escala-botao-pequeno ${fechado ? "escala-botao-suave" : "escala-botao-perigo"}`}
                    onClick={alternarFechadoX}
                    disabled={mesFechado}
                >
                    <Icone nome={fechado ? "cadeado-aberto" : "fechar-x"} tamanho={14} />
                    {fechado ? "Reabrir" : "Fechar (X)"}
                </button>
            </div>

            {alocados.length > 0 ? (
                <div className="escala-conteudo" style={{ gap: "var(--space-2)" }}>
                    <h4 className="escala-secao-titulo">Alocados</h4>
                    <ul className="escala-lista-limpa">
                        {alocados.map((alocacao) => {
                            const morador = alocacao.residenteId ? residentesMap.get(alocacao.residenteId) : undefined
                            const aoAlterarObs = (evento: React.ChangeEvent<HTMLInputElement>) => {
                                const valor = evento.target.value
                                setObservacoes((atuais) => ({ ...atuais, [alocacao.id]: valor }))
                            }
                            const aoKeyObs = (evento: React.KeyboardEvent<HTMLInputElement>) => aoTeclarObservacao(evento, alocacao)
                            const aoSairObs = () => salvarObservacaoAlocacao(alocacao)
                            const aoRemover = () => removerUma(alocacao.id)
                            const aoAbrirFicha = () => {
                                if (morador) abrirFicha(morador.id)
                            }
                            return (
                                <li key={alocacao.id} className="escala-linha-pessoa" style={{ alignItems: "center" }}>
                                    {morador && onVerResidente ? (
                                        <button type="button" className="escala-link-pessoa" onClick={aoAbrirFicha}>
                                            {nomeResidenteLista(morador, acervo.residentes).replace(/ \([^)]*\)$/, "")}
                                        </button>
                                    ) : (
                                        <span className="escala-pessoa-nome">
                                            {morador ? nomeResidenteLista(morador, acervo.residentes).replace(/ \([^)]*\)$/, "") : `${alocacao.nomeBruto || "Sem correspondência"} (planilha)`}
                                        </span>
                                    )}
                                    {morador ? <Chip tom={morador.cohort === "R1" ? "r1" : morador.cohort === "R2" ? "r2" : morador.cohort === "R3" ? "r3" : "neutro"}>{COHORT_ROTULO[morador.cohort]}</Chip> : null}
                                    <input
                                        className="escala-campo escala-campo-pequeno"
                                        style={{ flex: "1 1 140px", maxWidth: "220px" }}
                                        aria-label={`Observação de ${morador?.nomeCompleto || alocacao.nomeBruto || "residente"}`}
                                        value={observacoes[alocacao.id] ?? alocacao.observacao ?? ""}
                                        onChange={aoAlterarObs}
                                        onKeyDown={aoKeyObs}
                                        onBlur={aoSairObs}
                                        placeholder="Observação"
                                        disabled={mesFechado}
                                    />
                                    <button
                                        type="button"
                                        className="escala-botao escala-botao-fantasma escala-botao-pequeno"
                                        onClick={aoRemover}
                                        disabled={mesFechado}
                                    >
                                        Remover
                                    </button>
                                </li>
                            )
                        })}
                    </ul>
                </div>
            ) : null}

            {!fechado && !mesFechado ? (
                <div className="escala-conteudo" style={{ gap: "var(--space-3)" }}>
                    <div className="escala-grade-2" style={{ gap: "var(--space-3)" }}>
                        <Campo rotulo="Filtrar residente">
                            <input
                                className="escala-campo"
                                type="search"
                                value={buscaResidente}
                                onChange={aoBuscarResidente}
                                placeholder="Nome ou turma"
                            />
                        </Campo>
                        <Campo rotulo="Residente">
                            <select className="escala-campo" value={residenteId} onChange={aoMudarResidente} autoFocus={!residenteInicialId}>
                                <option value="">Selecione</option>
                                {residentesAtivos.map((item) => (
                                    <option key={item.id} value={item.id}>
                                        {nomeResidenteLista(item, acervo.residentes)}{item.variante === "taua" ? " · Tauá" : ""}
                                    </option>
                                ))}
                            </select>
                        </Campo>
                    </div>

                    <Campo rotulo="Observação">
                        <input
                            className="escala-campo"
                            value={observacaoNova}
                            onChange={aoMudarObservacaoNova}
                            placeholder="Ex.: reposição"
                        />
                    </Campo>

                    {residenteSelecionado && avisoStatusExterno ? (
                        <Aviso tom="neutro">
                            Status em {mes.rotulo}: {avisoStatusExterno}
                        </Aviso>
                    ) : null}

                    {residenteSelecionado && jaNesteSlot ? (
                        <Aviso tom="neutro">Já está neste ambulatório em {mes.rotulo}.</Aviso>
                    ) : null}

                    {residenteSelecionado && alocacoesForaDesteSlot.length > 0 ? (
                        <div className="escala-alerta">
                            <p className="escala-alerta-titulo">
                                <Icone nome="trocar" tamanho={15} />
                                {alocacoesForaDesteSlot.length === 1 ? "Alocação atual no mês" : "Alocações atuais no mês"}
                            </p>
                            <ul className="escala-alerta-lista">
                                {alocacoesForaDesteSlot.map((aloc) => {
                                    const s = slotsMap.get(aloc.slotId)
                                    return (
                                        <li key={aloc.id} className="escala-texto-fraco">
                                            {s ? `${s.servico} · ${rotuloDiaSemana(s.diaSemana).slice(0, 3)} ${turnoSigla(s.turno)}${s.local ? ` · ${s.local}` : ""}` : "Ambulatório"}
                                        </li>
                                    )
                                })}
                            </ul>
                            {ehTaua ? (
                                <label className="escala-linha" style={{ cursor: "pointer" }}>
                                    <input type="checkbox" checked={moverOrigem} onChange={aoAlternarMover} />
                                    <span className="escala-texto-fraco">Remover a atual e mover</span>
                                </label>
                            ) : (
                                <span className="escala-texto-mini">Mover substitui a alocação atual em 1 passo.</span>
                            )}
                        </div>
                    ) : null}

                    {precisaSubstituir && residenteSelecionado ? (
                        <Campo rotulo="Substituir residente (slot completo)">
                            <select className="escala-campo" value={substituirEfetivoId} onChange={aoMudarSubstituir}>
                                {alocados.map((aloc) => {
                                    const morador = aloc.residenteId ? residentesMap.get(aloc.residenteId) : undefined
                                    const nome = morador ? nomeResidenteLista(morador, acervo.residentes) : `${aloc.nomeBruto || "Sem correspondência"} (planilha)`
                                    return <option key={aloc.id} value={aloc.id}>{nome}</option>
                                })}
                            </select>
                        </Campo>
                    ) : null}
                </div>
            ) : null}

            {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        </Dialogo>
    )
}

/* ── Tabela principal dinâmica (pública + editável coordenação) ─────── */

export function TabelaEscala({
    acervo,
    mesId,
    editavel = false,
    acoes,
    onVerResidente,
    onEditarSlot,
    onMensagem,
}: PropsTabelaEscala) {
    const meses = useMemo(() => mesesDaJanela(acervo), [acervo])
    const mesIds = useMemo(() => new Set(meses.map((item) => item.id)), [meses])
    const [busca, setBusca] = useState("")
    const [servico, setServico] = useState("")
    const [local, setLocal] = useState("")
    const [tipo, setTipo] = useState<TipoServico | "todos">("todos")
    const [diaTurno, setDiaTurno] = useState("")
    const [somenteVagasMes, setSomenteVagasMes] = useState(false)
    const [celulaAberta, setCelulaAberta] = useState<CelulaAberta | null>(null)
    const [entradaFocada, setEntradaFocada] = useState(false)
    const [avisoLocal, setAvisoLocal] = useState("")

    const servicos = useMemo(() => areasDisponiveis(acervo), [acervo])
    const locais = useMemo(() => locaisDisponiveis(acervo), [acervo])
    const moradores = useMemo(() => new Map(acervo.residentes.map((r) => [r.id, r])), [acervo.residentes])
    const slotsMap = useMemo(() => new Map(acervo.slots.map((s) => [s.id, s])), [acervo.slots])
    const locaisCor = useMemo(() => new Map(acervo.locais.map((l) => [l.nome, l.cor])), [acervo.locais])
    const termoBusca = normalizarBusca(busca)

    const entradaRapida = useMemo(() => {
        if (!editavel || !busca.trim()) return null
        return interpretarEntradaRapida(busca, acervo, mesId)
    }, [editavel, busca, acervo, mesId])

    const alocacoesPorSlot = useMemo(() => {
        const mapa = new Map<string, Alocacao[]>()
        acervo.alocacoes.forEach((alocacao) => {
            if (!mesIds.has(alocacao.mesId)) return
            const lista = mapa.get(alocacao.slotId) || []
            lista.push(alocacao)
            mapa.set(alocacao.slotId, lista)
        })
        return mapa
    }, [acervo.alocacoes, mesIds])

    const alocacoesPorCelula = useMemo(() => {
        const mapa = new Map<string, Alocacao[]>()
        acervo.alocacoes.forEach((alocacao) => {
            if (!mesIds.has(alocacao.mesId)) return
            const chave = `${alocacao.slotId}|${alocacao.mesId}`
            const lista = mapa.get(chave) || []
            lista.push(alocacao)
            mapa.set(chave, lista)
        })
        return mapa
    }, [acervo.alocacoes, mesIds])

    const slotsFechados = useMemo(() => {
        const conjunto = new Set<string>()
        acervo.slotsMes.forEach((item) => {
            if (item.estado === "closed") conjunto.add(`${item.slotId}|${item.mesId}`)
        })
        return conjunto
    }, [acervo.slotsMes])

    const slotsFiltrados = useMemo(() => {
        const lista = acervo.slots.filter((slot) => {
            if (!slot.ativo) return false
            if (servico && slot.servico !== servico) return false
            if (local && slot.local !== local) return false
            if (tipo !== "todos" && slot.tipo !== tipo) return false
            if (diaTurno && `${slot.diaSemana}-${slot.turno}` !== diaTurno) return false
            if (somenteVagasMes && mesId) {
                const chave = `${slot.id}|${mesId}`
                if (slotsFechados.has(chave)) return false
                const alocados = alocacoesPorCelula.get(chave) || []
                if (alocados.length >= slot.capacidade) return false
            }
            if (termoBusca) {
                // Quando é entrada rápida estruturada que encontrou um slot específico, não esconde a tabela toda
                if (entradaRapida && entradaRapida.temIntencaoEdicao && entradaRapida.slot) {
                    return slot.id === entradaRapida.slot.id || entradaRapida.candidatosSlot.some((c) => c.id === slot.id)
                }
                if (!slotCombinaBusca(slot, alocacoesPorSlot.get(slot.id) || [], moradores, termoBusca)) return false
            }
            return true
        })
        return lista.slice().sort((a, b) => (
            a.diaSemana - b.diaSemana
            || a.turno.localeCompare(b.turno)
            || a.servico.localeCompare(b.servico, "pt-BR")
            || (a.local || "").localeCompare(b.local || "", "pt-BR")
        ))
    }, [acervo.slots, servico, local, tipo, diaTurno, somenteVagasMes, mesId, slotsFechados, alocacoesPorCelula, termoBusca, entradaRapida, alocacoesPorSlot, moradores])

    const mostrarMensagem = (texto: string) => {
        setAvisoLocal(texto)
        if (onMensagem) onMensagem(texto)
    }

    const abrirCelula = (slotId: string, celulaMesId: string, residenteInicialId = "") => {
        if (!editavel || !acoes) return
        setAvisoLocal("")
        setCelulaAberta({ slotId, mesId: celulaMesId, residenteInicialId })
    }

    const abrirPorEntradaRapida = (slotAlvo: Slot, mesAlvo: Mes, residenteAlvo: Residente | null) => {
        abrirCelula(slotAlvo.id, mesAlvo.id, residenteAlvo?.id || "")
        setEntradaFocada(false)
    }

    const aoTeclarBusca = (evento: React.KeyboardEvent<HTMLInputElement>) => {
        if (evento.key === "Escape") {
            setEntradaFocada(false)
            if (!busca) evento.currentTarget.blur()
            return
        }
        if (evento.key === "Enter" && editavel && entradaRapida && entradaRapida.slot && entradaRapida.mes) {
            evento.preventDefault()
            abrirPorEntradaRapida(entradaRapida.slot, entradaRapida.mes, entradaRapida.residente)
        }
    }

    const aoMudarBusca = (evento: React.ChangeEvent<HTMLInputElement>) => {
        setBusca(evento.target.value)
        setEntradaFocada(true)
    }

    const aoFocarBusca = () => setEntradaFocada(true)
    const aoDesfocarBusca = () => {
        window.setTimeout(() => setEntradaFocada(false), 160)
    }

    const aoMudarServico = (evento: React.ChangeEvent<HTMLSelectElement>) => setServico(evento.target.value)
    const aoMudarLocal = (evento: React.ChangeEvent<HTMLSelectElement>) => setLocal(evento.target.value)
    const aoMudarTipo = (evento: React.ChangeEvent<HTMLSelectElement>) => setTipo(evento.target.value as TipoServico | "todos")
    const aoMudarDiaTurno = (evento: React.ChangeEvent<HTMLSelectElement>) => setDiaTurno(evento.target.value)
    const aoMudarSomenteVagas = (evento: React.ChangeEvent<HTMLInputElement>) => setSomenteVagasMes(evento.target.checked)

    const limparFiltros = () => {
        setBusca("")
        setServico("")
        setLocal("")
        setTipo("todos")
        setDiaTurno("")
        setSomenteVagasMes(false)
    }

    const aoExportarCsv = () => {
        const cabecalhos = [
            "Ambulatório",
            "Tipo",
            "Dia",
            "Turno",
            "Horário",
            "Local",
            "Preceptor",
            "Cap",
            ...meses.map((mes) => mes.rotulo),
        ]
        const linhas = slotsFiltrados.map((slot) => {
            const celulasMes = meses.map((mes) => {
                const chave = `${slot.id}|${mes.id}`
                if (slotsFechados.has(chave)) return "X"
                const alocados = alocacoesPorCelula.get(chave) || []
                return alocados.map((aloc) => {
                    const res = aloc.residenteId ? moradores.get(aloc.residenteId) : undefined
                    const nome = res ? nomeResidenteCelula(res) : (aloc.nomeBruto || "Sem correspondência")
                    return aloc.observacao ? `${nome} (${aloc.observacao})` : nome
                }).join("; ")
            })
            return [
                slot.servico,
                TIPO_ROTULO[slot.tipo],
                rotuloDiaSemana(slot.diaSemana),
                rotuloTurno(slot.turno),
                slot.horaInicio || "",
                slot.local || "",
                slot.preceptor || "",
                String(slot.capacidade),
                ...celulasMes,
            ]
        })
        exportarCsv("escala-geral.csv", cabecalhos, linhas)
    }

    const aoImprimir = () => {
        if (typeof window !== "undefined") window.print()
    }

    const temFiltro = Boolean(busca || servico || local || tipo !== "todos" || diaTurno || somenteVagasMes)
    const slotModal = celulaAberta ? slotsMap.get(celulaAberta.slotId) || null : null
    const mesModal = celulaAberta ? acervo.meses.find((item) => item.id === celulaAberta.mesId) || null : null

    const mesAtivo = acervo.meses.find((item) => item.id === mesId) || meses[0]

    const mostrarSugestao = Boolean(
        editavel
        && entradaFocada
        && entradaRapida
        && (entradaRapida.slot || entradaRapida.residente)
        && busca.trim().length >= 2,
    )

    const aoClicarSugestaoPrincipal = () => {
        if (!entradaRapida || !entradaRapida.slot || !entradaRapida.mes) return
        abrirPorEntradaRapida(entradaRapida.slot, entradaRapida.mes, entradaRapida.residente)
    }

    const aoMouseDownSugestaoPrincipal = (evento: React.MouseEvent<HTMLButtonElement>) => {
        evento.preventDefault()
        aoClicarSugestaoPrincipal()
    }

    const resumoAtualEntrada = entradaRapida && entradaRapida.alocacoesAtuaisResidente.length > 0
        ? entradaRapida.alocacoesAtuaisResidente
            .map((aloc) => {
                const s = slotsMap.get(aloc.slotId)
                return s ? descreverSlotCurto(s) : ""
            })
            .filter(Boolean)
            .join(", ")
        : ""

    const fecharAviso = () => setAvisoLocal("")

    return (
        <div className="escala-conteudo">
            <section className="escala-secao" style={{ padding: "var(--space-3) var(--space-4)", gap: "var(--space-3)" }}>
                <div className="escala-barra-tabela">
                    <div className="escala-entrada-rapida">
                        <span className="escala-entrada-rapida-icone" aria-hidden="true">
                            <Icone nome="busca" tamanho={15} />
                        </span>
                        <input
                            className="escala-campo escala-entrada-rapida-campo"
                            type="search"
                            data-escala-busca="true"
                            aria-label={editavel ? "Busca e entrada rápida" : "Buscar na escala"}
                            value={busca}
                            onChange={aoMudarBusca}
                            onKeyDown={aoTeclarBusca}
                            onFocus={aoFocarBusca}
                            onBlur={aoDesfocarBusca}
                            placeholder={editavel ? "Ex.: artur dor cronica sexta tarde janeiro" : "Serviço, preceptor, local, residente"}
                        />
                        <span className="escala-entrada-rapida-atalho" aria-hidden="true">/ · ⌘K</span>
                        {mostrarSugestao && entradaRapida ? (
                            <div className="escala-entrada-rapida-painel" role="listbox" aria-label="Sugestão rápida">
                                {entradaRapida.slot && entradaRapida.mes ? (
                                    <button
                                        type="button"
                                        role="option"
                                        aria-selected="true"
                                        data-ativo="true"
                                        className="escala-entrada-rapida-item"
                                        onMouseDown={aoMouseDownSugestaoPrincipal}
                                    >
                                        <span>
                                            <strong>{entradaRapida.residente ? nomeCurto(entradaRapida.residente.nomeCompleto) : "Slot"}</strong>
                                            {" → "}
                                            {descreverSlotCurto(entradaRapida.slot)}
                                            {" · "}
                                            {rotuloMesCurto(entradaRapida.mes)}
                                        </span>
                                        <span className="escala-linha" style={{ gap: "var(--space-1)" }}>
                                            {entradaRapida.situacaoVaga ? <SituacaoChip situacao={entradaRapida.situacaoVaga} /> : null}
                                            {resumoAtualEntrada ? <Chip tom="atencao">Mover de {resumoAtualEntrada}</Chip> : null}
                                            <Chip tom="neutro">Enter</Chip>
                                        </span>
                                    </button>
                                ) : null}
                                {entradaRapida.candidatosSlot
                                    .filter((c) => !entradaRapida.slot || c.id !== entradaRapida.slot.id)
                                    .slice(0, 3)
                                    .map((candidato) => {
                                        const aoEscolherCandidato = (evento: React.MouseEvent<HTMLButtonElement>) => {
                                            evento.preventDefault()
                                            if (entradaRapida.mes) abrirPorEntradaRapida(candidato, entradaRapida.mes, entradaRapida.residente)
                                        }
                                        return (
                                            <button
                                                key={candidato.id}
                                                type="button"
                                                role="option"
                                                aria-selected="false"
                                                className="escala-entrada-rapida-item"
                                                onMouseDown={aoEscolherCandidato}
                                            >
                                                <span>
                                                    {entradaRapida.residente ? `${nomeCurto(entradaRapida.residente.nomeCompleto)} → ` : ""}
                                                    {descreverSlotCurto(candidato)}
                                                    {entradaRapida.mes ? ` · ${rotuloMesCurto(entradaRapida.mes)}` : ""}
                                                </span>
                                                <span className="escala-texto-mini">{candidato.local || ""}</span>
                                            </button>
                                        )
                                    })}
                            </div>
                        ) : null}
                    </div>

                    <div className="escala-filtros-compactos">
                        <select className="escala-campo" aria-label="Filtrar por serviço" value={servico} onChange={aoMudarServico}>
                            <option value="">Serviços</option>
                            {servicos.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                        <select className="escala-campo" aria-label="Filtrar por local" value={local} onChange={aoMudarLocal}>
                            <option value="">Locais</option>
                            {locais.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                        <select className="escala-campo" aria-label="Filtrar por dia e turno" value={diaTurno} onChange={aoMudarDiaTurno}>
                            <option value="">Dia e turno</option>
                            <option value="1-morning">Seg manhã</option>
                            <option value="1-afternoon">Seg tarde</option>
                            <option value="2-morning">Ter manhã</option>
                            <option value="2-afternoon">Ter tarde</option>
                            <option value="3-morning">Qua manhã</option>
                            <option value="3-afternoon">Qua tarde</option>
                            <option value="4-morning">Qui manhã</option>
                            <option value="4-afternoon">Qui tarde</option>
                            <option value="5-morning">Sex manhã</option>
                            <option value="5-afternoon">Sex tarde</option>
                        </select>
                        <select className="escala-campo" aria-label="Filtrar por tipo" value={tipo} onChange={aoMudarTipo}>
                            <option value="todos">Todos</option>
                            <option value="mandatory">Obrigatório</option>
                            <option value="optional">Opcional</option>
                        </select>
                        {mesAtivo ? (
                            <label className="escala-linha" style={{ gap: "var(--space-1)", cursor: "pointer", whiteSpace: "nowrap" }}>
                                <input type="checkbox" checked={somenteVagasMes} onChange={aoMudarSomenteVagas} />
                                <span className="escala-texto-mini">Vagas em {rotuloMesCurto(mesAtivo)}</span>
                            </label>
                        ) : null}
                        {temFiltro ? (
                            <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={limparFiltros}>
                                Limpar
                            </button>
                        ) : null}
                        <button type="button" className="escala-botao escala-botao-pequeno" onClick={aoExportarCsv} title="Exportar CSV">
                            <Icone nome="download" tamanho={14} /> CSV
                        </button>
                        <button type="button" className="escala-botao escala-botao-pequeno" onClick={aoImprimir} title="Imprimir">
                            <Icone nome="imprimir" tamanho={14} /> Imprimir
                        </button>
                    </div>
                </div>

                {avisoLocal ? (
                    <div className="escala-nao-imprimir">
                        <Aviso tom="ok">
                            <div className="escala-linha" style={{ width: "100%", justifyContent: "space-between" }}>
                                <span>{avisoLocal}</span>
                                <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={fecharAviso} aria-label="Fechar aviso">
                                    <Icone nome="fechar" tamanho={13} />
                                </button>
                            </div>
                        </Aviso>
                    </div>
                ) : null}

                {slotsFiltrados.length === 0 ? (
                    <Vazio titulo="Nenhum ambulatório com esses filtros" texto="" />
                ) : (
                    <div className="escala-tabela-rolagem escala-tabela-rolagem-alta">
                        <table className="escala-tabela escala-tabela-visao-geral">
                            <thead>
                                <tr>
                                    <th scope="col" className="escala-col-amb">Ambulatório</th>
                                    <th scope="col" className="escala-col-dia">Dia/Turno</th>
                                    <th scope="col" className="escala-col-local">Local</th>
                                    <th scope="col" className="escala-col-prec">Preceptor</th>
                                    {meses.map((mes) => {
                                        const fechadoMes = mes.estado === "closed"
                                        return (
                                            <th
                                                key={mes.id}
                                                scope="col"
                                                className={`escala-col-mes${fechadoMes ? " escala-col-mes-fechado" : ""}`}
                                                title={fechadoMes ? `${mes.rotulo} (fechado)` : mes.rotulo}
                                            >
                                                <span className="escala-linha" style={{ justifyContent: "center", gap: 4 }}>
                                                    {fechadoMes ? <Icone nome="cadeado" tamanho={11} /> : null}
                                                    {rotuloMesCurto(mes)}
                                                </span>
                                            </th>
                                        )
                                    })}
                                </tr>
                            </thead>
                            <tbody>
                                {slotsFiltrados.map((slot) => {
                                    const corLocal = (slot.local && locaisCor.get(slot.local)) || "var(--border-strong)"
                                    const linhaDestaque = Boolean(termoBusca) && !(entradaRapida && entradaRapida.temIntencaoEdicao)
                                    const aoClicarLinha = () => {
                                        if (editavel && onEditarSlot && mesAtivo) onEditarSlot(slot, mesAtivo.id)
                                    }
                                    return (
                                        <tr
                                            key={slot.id}
                                            className={`escala-linha-local${linhaDestaque ? " escala-linha-destaque" : ""}`}
                                            style={{ "--local-cor": corLocal } as React.CSSProperties}
                                        >
                                            <td className="escala-col-amb">
                                                {editavel && onEditarSlot ? (
                                                    <button type="button" className="escala-linha-acao" onClick={aoClicarLinha} title="Abrir ambulatório">
                                                        <span className="escala-oferta-nome">{slot.servico}</span>
                                                        <span className="escala-oferta-sub">
                                                            {TIPO_ROTULO[slot.tipo]} · {slot.capacidade} {slot.capacidade === 1 ? "vaga" : "vagas"}
                                                        </span>
                                                    </button>
                                                ) : (
                                                    <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                                                        <span className="escala-oferta-nome">{slot.servico}</span>
                                                        <span className="escala-oferta-sub">
                                                            {TIPO_ROTULO[slot.tipo]} · {slot.capacidade} {slot.capacidade === 1 ? "vaga" : "vagas"}
                                                        </span>
                                                    </div>
                                                )}
                                            </td>
                                            <td className="escala-col-dia">
                                                <span>{rotuloDiaSemana(slot.diaSemana).slice(0, 3)} {turnoSigla(slot.turno)}</span>
                                                {slot.horaInicio ? <div className="escala-oferta-sub">{slot.horaInicio}</div> : null}
                                            </td>
                                            <td className="escala-col-local">
                                                <span className="escala-catalogo-tag" style={{ "--catalogo-cor": corLocal } as React.CSSProperties}>
                                                    <span />
                                                    {slot.local || "—"}
                                                </span>
                                            </td>
                                            <td className="escala-col-prec">
                                                <span className="escala-texto-mini">{slot.preceptor || "—"}</span>
                                            </td>
                                            {meses.map((mes) => {
                                                const chave = `${slot.id}|${mes.id}`
                                                const fechado = slotsFechados.has(chave)
                                                const fechadoMes = mes.estado === "closed"
                                                const alocados = alocacoesPorCelula.get(chave) || []
                                                const temVagaExtra = !fechado && alocados.length > 0 && alocados.length < slot.capacidade
                                                const celulaCasaBusca = Boolean(termoBusca) && alocados.some((item) => {
                                                    const residente = item.residenteId ? moradores.get(item.residenteId) : undefined
                                                    return normalizarBusca([
                                                        residente?.nomeCompleto || "",
                                                        residente?.cohort || "",
                                                        item.nomeBruto || "",
                                                        item.observacao || "",
                                                    ].join(" ")).includes(termoBusca)
                                                })
                                                const classes = [
                                                    "escala-celula-slot",
                                                    editavel ? "escala-celula-slot-editavel" : "",
                                                    fechado ? "escala-celula-slot-fechada" : "",
                                                    fechadoMes ? "escala-celula-slot-mes-fechado" : "",
                                                    celulaCasaBusca ? "escala-celula-destaque" : "",
                                                ].filter(Boolean).join(" ")
                                                const aoClicarCelula = () => abrirCelula(slot.id, mes.id, "")
                                                const aoClicarVazio = (evento: React.MouseEvent<HTMLButtonElement>) => {
                                                    evento.stopPropagation()
                                                    abrirCelula(slot.id, mes.id, "")
                                                }

                                                return (
                                                    <td
                                                        key={mes.id}
                                                        className={classes}
                                                        onClick={editavel ? aoClicarCelula : undefined}
                                                        title={fechado ? `${slot.servico} · ${rotuloMesCurto(mes)} (fechado)` : undefined}
                                                    >
                                                        {fechado ? (
                                                            <span className="escala-celula-x" aria-label="Fechado">X</span>
                                                        ) : alocados.length === 0 ? (
                                                            editavel ? (
                                                                <button
                                                                    type="button"
                                                                    className="escala-celula-vazia"
                                                                    aria-label={`Alocar em ${slot.servico} ${rotuloMesCurto(mes)}`}
                                                                    onClick={aoClicarVazio}
                                                                    style={{ border: 0, background: "transparent", cursor: "pointer" }}
                                                                >
                                                                    +
                                                                </button>
                                                            ) : (
                                                                <span className="escala-celula-vazia" aria-hidden="true" />
                                                            )
                                                        ) : (
                                                            <div className="escala-celula-conteudo">
                                                                {alocados.map((aloc) => {
                                                                    const morador = aloc.residenteId ? moradores.get(aloc.residenteId) : undefined
                                                                    const nome = morador ? nomeResidenteCelula(morador) : `${aloc.nomeBruto || "?"}`
                                                                    const aoAbrirNome = (evento: React.MouseEvent<HTMLButtonElement>) => {
                                                                        evento.stopPropagation()
                                                                        if (morador && onVerResidente) onVerResidente(morador.id)
                                                                    }
                                                                    return (
                                                                        <div key={aloc.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "2px 4px" }}>
                                                                            {editavel && morador && onVerResidente ? (
                                                                                <button
                                                                                    type="button"
                                                                                    className="escala-celula-residente"
                                                                                    onClick={aoAbrirNome}
                                                                                    title={`${morador.nomeCompleto} (${COHORT_ROTULO[morador.cohort]})`}
                                                                                >
                                                                                    {nome}
                                                                                </button>
                                                                            ) : (
                                                                                <span
                                                                                    className={morador ? "escala-celula-residente-texto" : "escala-celula-corresp"}
                                                                                    title={morador ? `${morador.nomeCompleto} (${COHORT_ROTULO[morador.cohort]})` : "Sem correspondência"}
                                                                                >
                                                                                    {nome}
                                                                                </span>
                                                                            )}
                                                                            {aloc.observacao ? <span className="escala-celula-obs">({aloc.observacao})</span> : null}
                                                                        </div>
                                                                    )
                                                                })}
                                                                {editavel && temVagaExtra ? (
                                                                    <span className="escala-celula-vaga-extra">+{slot.capacidade - alocados.length}</span>
                                                                ) : null}
                                                            </div>
                                                        )}
                                                    </td>
                                                )
                                            })}
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {editavel && acoes && slotModal && mesModal && celulaAberta ? (
                <DialogoCelulaEscala
                    acervo={acervo}
                    slot={slotModal}
                    mes={mesModal}
                    residenteInicialId={celulaAberta.residenteInicialId}
                    acoes={acoes}
                    onFechar={() => setCelulaAberta(null)}
                    onVerResidente={onVerResidente}
                    onEditarSlot={onEditarSlot}
                    onConcluir={mostrarMensagem}
                />
            ) : null}
        </div>
    )
}
