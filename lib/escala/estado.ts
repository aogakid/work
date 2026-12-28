/* ── estado.ts ─────────────────────────────────────────────────────────
   Estado de sessão da escala: acervo, opções salvas e ações. As mutações
   são aplicadas sobre o acervo em memória e registradas na auditoria.
   A shortlist é persistida em localStorage; as demais mudanças duram a
   sessão até a conexão de escrita com o Supabase existir.
   ──────────────────────────────────────────────────────────────────── */

import { useEffect, useState } from "react"
import {
    atribuirAlocacaoSupabase,
    atribuirNomePlanilhaEmMassaSupabase,
    atualizarMesSupabase,
    atualizarResidenteSupabase,
    atualizarSlotMesSupabase,
    atualizarSlotSupabase,
    atualizarStatusSupabase,
    atualizarObservacaoAlocacaoSupabase,
    atualizarTrocaSupabase,
    carregarAcervoSupabase,
    perfilAtual,
    criarAlocacaoSupabase,
    criarResidenteSupabase,
    criarSlotSupabase,
    criarTrocaSupabase,
    criarServicoCatalogoSupabase,
    editarServicoCatalogoSupabase,
    registrarAuditoriaSupabase,
    removerAlocacaoSupabase,
    salvarCatalogoSupabase,
} from "./supabase"
import { avisosDeAlocacao, ocupacaoDoMes } from "./consultas"
import { STATUS_ROTULO } from "./tipos"
import type {
    AcervoEscala,
    Alocacao,
    CatalogoItem,
    Cohort,
    OpcaoSalva,
    PedidoTroca,
    RegistroAuditoria,
    Residente,
    Slot,
    StatusResidente,
    TipoServico,
    Turno,
} from "./tipos"

const CHAVE_OPCOES = "mfc-escala:opcoes:v2"

function novoId(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID()
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (caractere) => {
        const aleatorio = Math.floor(Math.random() * 16)
        const valor = caractere === "x" ? aleatorio : (aleatorio & 0x3) | 0x8
        return valor.toString(16)
    })
}

function agora(): string {
    return new Date().toISOString()
}

function lerOpcoes(): OpcaoSalva[] {
    if (typeof window === "undefined") return []
    try {
        const bruto = window.localStorage.getItem(CHAVE_OPCOES)
        if (!bruto) return []
        const dados: unknown = JSON.parse(bruto)
        if (!Array.isArray(dados)) return []
        return dados.filter((item): item is OpcaoSalva => {
            if (!item || typeof item !== "object") return false
            const registro = item as Record<string, unknown>
            return typeof registro.residenteId === "string"
                && typeof registro.slotId === "string"
                && typeof registro.mesId === "string"
        })
    } catch {
        return []
    }
}

function gravarOpcoes(opcoes: OpcaoSalva[]): void {
    if (typeof window === "undefined") return
    try {
        window.localStorage.setItem(CHAVE_OPCOES, JSON.stringify(opcoes))
    } catch {
        /* armazenamento indisponível: a shortlist fica só na sessão */
    }
}

export interface DadosNovoSlot {
    servico: string
    tipo: TipoServico
    nome: string
    diaSemana: number
    turno: Turno
    horaInicio: string
    local: string
    preceptor: string
    capacidade: number
}

export interface DadosNovoResidente {
    nomeCompleto: string
    cohort: Cohort
    variante: Residente["variante"]
    cidade: string
}

export interface AcoesEscala {
    alternarOpcao: (residenteId: string, slotId: string, mesId: string) => void
    removerOpcao: (residenteId: string, slotId: string, mesId: string) => void
    criarTroca: (dados: {
        residenteId: string
        mesId: string
        alocacaoAtualId: string | null
        slotDesejadoId: string
        justificativa: string
    }) => string | null
    decidirTroca: (id: string, aprovado: boolean, nota: string) => string | null
    alocar: (residenteId: string, slotId: string, mesId: string, observacao?: string) => string | null
    moverAlocacao: (dados: {
        residenteId: string
        slotDestinoId: string
        mesId: string
        alocacaoRemoverIds: string[]
        observacao?: string
    }) => string | null
    atualizarObservacaoAlocacao: (alocacaoId: string, observacao: string) => void
    definirServicoExterno: (residenteId: string, mesId: string, status: StatusResidente | null) => string | null
    atribuirNomeBruto: (alocacaoId: string, residenteId: string) => string | null
    atribuirNomeBrutoEmMassa: (nomeBruto: string, residenteId: string) => Promise<string | null>
    removerAlocacao: (alocacaoId: string) => void
    fecharMes: (mesId: string, fechar: boolean) => void
    fecharSlot: (slotId: string, mesId: string, fechar: boolean) => void
    adicionarSlot: (dados: DadosNovoSlot) => void
    editarSlot: (slotId: string, dados: DadosNovoSlot) => void
    adicionarResidente: (dados: DadosNovoResidente) => void
    editarResidente: (residenteId: string, dados: DadosNovoResidente) => void
    editarCatalogo: (tipo: "servico" | "local", itemId: string, nome: string, cor: string) => void
    editarServico: (itemId: string, dados: { nome: string; cor: string; parentId: string | null; obrigatorio: boolean | null; contaRequisito: boolean }) => void
    criarServico: (dados: { nome: string; cor: string; parentId: string | null; obrigatorio: boolean | null; contaRequisito: boolean }) => void
    promoverResidente: (residenteId: string) => void
    registrarStatus: (residenteId: string, mesId: string, status: StatusResidente, texto: string) => void
}

export interface FalhaGravacao {
    id: string
    acao: string
    detalhe: string
    criadoEm: string
}

export interface EstadoEscala {
    acervo: AcervoEscala
    opcoes: OpcaoSalva[]
    acoes: AcoesEscala
    carregandoFonte: boolean
    recarregando: boolean
    avisoFonte: string | null
    falhas: FalhaGravacao[]
    dispensarFalha: (id: string) => void
    limparFalhas: () => void
    recarregar: () => void
}

function registro(ator: string, acao: string, entidade: string, entidadeId: string, detalhe: string): RegistroAuditoria {
    return {
        id: novoId(),
        ator,
        acao,
        entidade,
        entidadeId,
        detalhe,
        criadoEm: agora(),
    }
}

function resolverCatalogoIds(acervo: AcervoEscala, servico: string, local: string): { serviceId: string | null; locationId: string | null } {
    const nomeServico = servico.trim().toLowerCase()
    const nomeLocal = local.trim().toLowerCase()
    const serviceId = nomeServico
        ? (acervo.servicos.find((item) => item.nome.trim().toLowerCase() === nomeServico)?.id ?? null)
        : null
    const locationId = nomeLocal
        ? (acervo.locais.find((item) => item.nome.trim().toLowerCase() === nomeLocal)?.id ?? null)
        : null
    return { serviceId, locationId }
}

function substituirStatus(
    residentesMes: AcervoEscala["residentesMes"],
    residenteId: string,
    mesId: string,
    status: StatusResidente,
    texto: string | null,
): AcervoEscala["residentesMes"] {
    const restantes = residentesMes.filter((linha) => !(linha.residenteId === residenteId && linha.mesId === mesId))
    return [...restantes, {
        residenteId,
        mesId,
        status,
        textoOrigem: texto,
        textoControle: null,
    }]
}

const STATUS_EXTERNOS: StatusResidente[] = ["vacation", "vacation_rotation", "pics_surgery", "elective", "leave", "palliative_care", "immersion"]

function statusExternoDoMes(residentesMes: AcervoEscala["residentesMes"], residenteId: string, mesId: string) {
    return residentesMes.find((linha) => linha.residenteId === residenteId && linha.mesId === mesId && STATUS_EXTERNOS.includes(linha.status))
}

export function useEscala(): EstadoEscala {
    const [acervo, setAcervo] = useState<AcervoEscala>({
        fonte: "supabase",
        residentes: [],
        meses: [],
        slots: [],
        slotsMes: [],
        servicos: [],
        locais: [],
        alocacoes: [],
        residentesMes: [],
        requisitos: [],
        pedidos: [],
        auditoria: [],
    })
    const [opcoes, setOpcoes] = useState<OpcaoSalva[]>(lerOpcoes)
    const [carregandoFonte, setCarregandoFonte] = useState(true)
    const [recarregando, setRecarregando] = useState(false)
    const [avisoFonte, setAvisoFonte] = useState<string | null>(null)
    const [falhas, setFalhas] = useState<FalhaGravacao[]>([])
    const [ator, setAtor] = useState("Coordenação")

    useEffect(() => {
        perfilAtual().then((perfil) => {
            if (perfil?.nomeExibicao) setAtor(perfil.nomeExibicao)
        }).catch(() => undefined)
    }, [])

    const registrarFalha = (acao: string, erro: unknown) => {
        const detalhe = erro instanceof Error ? erro.message : String(erro || "")
        const entrada: FalhaGravacao = { id: novoId(), acao, detalhe, criadoEm: agora() }
        setFalhas((atuais) => [entrada, ...atuais].slice(0, 20))
    }
    const dispensarFalha = (id: string) => setFalhas((atuais) => atuais.filter((item) => item.id !== id))
    const limparFalhas = () => setFalhas([])

    const auditar = (ator: string, acao: string, entidade: string, entidadeId: string, detalhe: string): RegistroAuditoria => {
        const entrada = registro(ator, acao, entidade, entidadeId, detalhe)
        registrarAuditoriaSupabase(entrada.ator, entrada.acao, entrada.entidade, entrada.entidadeId, entrada.detalhe).catch((erro) => registrarFalha("Auditoria", erro))
        return entrada
    }

    const recarregar = () => {
        if (recarregando) return
        setRecarregando(true)
        setAvisoFonte(null)
        carregarAcervoSupabase().then((carregado) => {
            if (carregado) {
                setAcervo(carregado)
                setFalhas([])
            } else {
                setAvisoFonte("Não foi possível carregar a escala.")
            }
        }).catch(() => {
            setAvisoFonte("Não foi possível carregar a escala.")
        }).finally(() => setRecarregando(false))
    }

    useEffect(() => {
        let ativo = true
        carregarAcervoSupabase().then((carregado) => {
            if (!ativo) return
            if (carregado) {
                setAcervo(carregado)
                setAvisoFonte(null)
            } else {
                setAvisoFonte("Não foi possível carregar a escala.")
            }
        }).catch(() => {
            if (ativo) setAvisoFonte("Não foi possível carregar a escala.")
        }).finally(() => {
            if (ativo) setCarregandoFonte(false)
        })
        return () => {
            ativo = false
        }
    }, [])

    useEffect(() => {
        gravarOpcoes(opcoes)
    }, [opcoes])

    useEffect(() => {
        if (carregandoFonte || avisoFonte) return
        const residentes = new Set(acervo.residentes.map((residente) => residente.id))
        const slots = new Set(acervo.slots.map((slot) => slot.id))
        const meses = new Set(acervo.meses.map((mes) => mes.id))
        setOpcoes((atuais) => {
            const validas = atuais.filter((opcao) => (
                residentes.has(opcao.residenteId) && slots.has(opcao.slotId) && meses.has(opcao.mesId)
            ))
            return validas.length === atuais.length ? atuais : validas
        })
    }, [acervo, carregandoFonte, avisoFonte])

    const alternarOpcao = (residenteId: string, slotId: string, mesId: string) => {
        setOpcoes((atuais) => {
            const existe = atuais.some((opcao) => (
                opcao.residenteId === residenteId && opcao.slotId === slotId && opcao.mesId === mesId
            ))
            if (existe) {
                return atuais.filter((opcao) => !(opcao.residenteId === residenteId && opcao.slotId === slotId && opcao.mesId === mesId))
            }
            return [...atuais, { residenteId, slotId, mesId }]
        })
    }

    const removerOpcao = (residenteId: string, slotId: string, mesId: string) => {
        setOpcoes((atuais) => atuais.filter((opcao) => !(
            opcao.residenteId === residenteId && opcao.slotId === slotId && opcao.mesId === mesId
        )))
    }

    const criarTroca = (dados: {
        residenteId: string
        mesId: string
        alocacaoAtualId: string | null
        slotDesejadoId: string
        justificativa: string
    }): string | null => {
        if (!dados.residenteId) return "Informe o residente."
        if (!dados.slotDesejadoId) return "Escolha o ambulário desejado."
        if (!dados.justificativa.trim()) return "Informe a justificativa da troca."
        const mes = acervo.meses.find((item) => item.id === dados.mesId)
        if (!mes) return "Mês inválido."
        if (mes.estado === "closed") return "O mês está fechado; não é possível pedir troca."
        const ocupacao = ocupacaoDoMes(acervo, dados.mesId).find((item) => item.slot.id === dados.slotDesejadoId)
        if (!ocupacao) return "Ambulatório inválido."
        if (ocupacao.situacao === "indisponivel") return "Este ambulatório está indisponível no mês."
        if (ocupacao.livres === 0) return "Este ambulatório está sem vaga no mês."
        const duplicado = acervo.pedidos.some((item) => (
            item.estado === "pending"
            && item.residenteId === dados.residenteId
            && item.mesId === dados.mesId
            && item.slotDesejadoId === dados.slotDesejadoId
        ))
        if (duplicado) return "Já existe um pedido pendente para este ambulário neste mês."
        const pedido: PedidoTroca = {
            id: novoId(),
            residenteId: dados.residenteId,
            mesId: dados.mesId,
            alocacaoAtualId: dados.alocacaoAtualId,
            slotDesejadoId: dados.slotDesejadoId,
            justificativa: dados.justificativa.trim(),
            estado: "pending",
            notaDecisao: "",
            criadoEm: agora(),
            decididoEm: null,
        }
        criarTrocaSupabase({
            id: pedido.id,
            residenteId: pedido.residenteId,
            mesId: pedido.mesId,
            alocacaoAtualId: pedido.alocacaoAtualId,
            slotDesejadoId: pedido.slotDesejadoId,
            justificativa: pedido.justificativa,
        }).catch((erro) => registrarFalha("Pedido de troca", erro))
        setAcervo((atual) => ({
            ...atual,
            pedidos: [pedido, ...atual.pedidos],
            auditoria: [
                registro(ator, "Pedido de troca", "swap_request", pedido.id, `${ocupacao.slot.servico} em ${mes.rotulo}`),
                ...atual.auditoria,
            ],
        }))
        return null
    }

    const decidirTroca = (id: string, aprovado: boolean, nota: string): string | null => {
        const pedido = acervo.pedidos.find((item) => item.id === id)
        if (!pedido) return "Pedido não encontrado."
        if (pedido.estado !== "pending") return "Este pedido já foi decidido."
        const mes = acervo.meses.find((item) => item.id === pedido.mesId)
        const slot = acervo.slots.find((item) => item.id === pedido.slotDesejadoId)
        const residente = acervo.residentes.find((item) => item.id === pedido.residenteId)
        if (!mes || !slot || !residente) return "Pedido com dados incompletos."
        if (mes.estado === "closed") return "O mês está fechado; reabra antes de decidir."

        if (aprovado) {
            const ocupacao = ocupacaoDoMes(acervo, pedido.mesId).find((item) => item.slot.id === pedido.slotDesejadoId)
            if (!ocupacao) return "Ambulatório inválido."
            const alocacaoAtual = acervo.alocacoes.find((alocacao) => alocacao.id === pedido.alocacaoAtualId)
            const liberaMesmaVaga = Boolean(alocacaoAtual && alocacaoAtual.slotId === pedido.slotDesejadoId)
            if (ocupacao.situacao === "indisponivel") return "Ambulatório indisponível no mês."
            if (ocupacao.livres === 0 && !liberaMesmaVaga) return "Sem vaga: o ambulatório desejado está completo."
        }

        const jaTem = acervo.alocacoes.some((alocacao) => (
            alocacao.residenteId === pedido.residenteId
            && alocacao.slotId === pedido.slotDesejadoId
            && alocacao.mesId === pedido.mesId
        ))
        const novaAlocacaoId = novoId()

        atualizarTrocaSupabase(pedido.id, aprovado ? "approved" : "rejected", nota.trim()).catch((erro) => registrarFalha("Decisão da troca", erro))
        if (aprovado) {
            if (pedido.alocacaoAtualId) removerAlocacaoSupabase(pedido.alocacaoAtualId).catch((erro) => registrarFalha("Remoção da alocação", erro))
            if (!jaTem) criarAlocacaoSupabase(novaAlocacaoId, pedido.residenteId, pedido.slotDesejadoId, pedido.mesId, "troca_aprovada").catch((erro) => registrarFalha("Alocação aprovada", erro))
            if (!statusExternoDoMes(acervo.residentesMes, pedido.residenteId, pedido.mesId)) atualizarStatusSupabase(pedido.residenteId, pedido.mesId, "rotation", slot.nome).catch((erro) => registrarFalha("Status do residente", erro))
        }

        const entradaAuditoria = auditar(
            ator,
            aprovado ? "Aprovou troca" : "Recusou troca",
            "swap_request",
            pedido.id,
            `${residente.nomeCompleto} · ${slot.servico} · ${mes.rotulo}${nota.trim() ? ` · ${nota.trim()}` : ""}`,
        )

        setAcervo((atual) => {
            let alocacoes = atual.alocacoes
            let residentesMes = atual.residentesMes
            if (aprovado) {
                if (pedido.alocacaoAtualId) {
                    alocacoes = alocacoes.filter((alocacao) => alocacao.id !== pedido.alocacaoAtualId)
                }
                if (!jaTem) {
                    alocacoes = [...alocacoes, {
                        id: novaAlocacaoId,
                        residenteId: pedido.residenteId,
                        slotId: pedido.slotDesejadoId,
                        mesId: pedido.mesId,
                        nomeBruto: null,
                        origem: "troca_aprovada",
                        observacao: null,
                    }]
                }
                if (!statusExternoDoMes(residentesMes, pedido.residenteId, pedido.mesId)) residentesMes = substituirStatus(residentesMes, pedido.residenteId, pedido.mesId, "rotation", slot.nome)
            }
            const pedidos = atual.pedidos.map((item) => (
                item.id === pedido.id
                    ? {
                        ...item,
                        estado: aprovado ? "approved" as const : "rejected" as const,
                        notaDecisao: nota.trim(),
                        decididoEm: agora(),
                    }
                    : item
            ))
            return {
                ...atual,
                alocacoes,
                residentesMes,
                pedidos,
                auditoria: [entradaAuditoria, ...atual.auditoria],
            }
        })
        return null
    }

    const alocar = (residenteId: string, slotId: string, mesId: string, observacao = ""): string | null => {
        const mes = acervo.meses.find((item) => item.id === mesId)
        const slot = acervo.slots.find((item) => item.id === slotId)
        const residente = acervo.residentes.find((item) => item.id === residenteId)
        if (!mes || !slot || !residente) return "Dados incompletos."
        if (mes.estado === "closed") return "O mês está fechado."
        const ocupacao = ocupacaoDoMes(acervo, mesId).find((item) => item.slot.id === slotId)
        if (!ocupacao) return "Ambulatório inválido."
        if (ocupacao.situacao === "indisponivel") return "Ambulatório indisponível no mês."
        const avisos = avisosDeAlocacao(acervo, residenteId, slotId, mesId)
        if (avisos.length > 0) return avisos[0]

        const alocacao: Alocacao = {
            id: novoId(),
            residenteId,
            slotId,
            mesId,
            nomeBruto: null,
            origem: "coordenacao",
            observacao: observacao.trim() || null,
        }
        criarAlocacaoSupabase(alocacao.id, residenteId, slotId, mesId, "coordenacao", alocacao.observacao).catch((erro) => registrarFalha("Alocação", erro))
        if (!statusExternoDoMes(acervo.residentesMes, residenteId, mesId)) atualizarStatusSupabase(residenteId, mesId, "rotation", slot.nome).catch((erro) => registrarFalha("Status do residente", erro))
        const nota = alocacao.observacao ? ` (${alocacao.observacao})` : ""
        setAcervo((atual) => ({
            ...atual,
            alocacoes: [...atual.alocacoes, alocacao],
            residentesMes: statusExternoDoMes(atual.residentesMes, residenteId, mesId) ? atual.residentesMes : substituirStatus(atual.residentesMes, residenteId, mesId, "rotation", slot.nome),
            auditoria: [
                registro(ator, "Alocou residente", "allocation", alocacao.id, `${residente.nomeCompleto}${nota} · ${slot.servico} · ${mes.rotulo}`),
                ...atual.auditoria,
            ],
        }))
        return null
    }

    const moverAlocacao = (dados: {
        residenteId: string
        slotDestinoId: string
        mesId: string
        alocacaoRemoverIds: string[]
        observacao?: string
    }): string | null => {
        const mes = acervo.meses.find((item) => item.id === dados.mesId)
        const slot = acervo.slots.find((item) => item.id === dados.slotDestinoId)
        const residente = acervo.residentes.find((item) => item.id === dados.residenteId)
        if (!mes || !slot || !residente) return "Dados incompletos."
        if (mes.estado === "closed") return "O mês está fechado."
        if (!slot.ativo) return "O ambulatório está inativo."
        const estadoSlot = acervo.slotsMes.find((item) => item.slotId === slot.id && item.mesId === mes.id)?.estado || "open"
        if (estadoSlot === "closed") return "O ambulatório está fechado neste mês."

        const removerSet = new Set(dados.alocacaoRemoverIds)
        const ocupacoesRestantes = acervo.alocacoes.filter((item) => (
            item.mesId === mes.id
            && item.slotId === slot.id
            && !removerSet.has(item.id)
        ))
        const capOverride = acervo.slotsMes.find((item) => item.slotId === slot.id && item.mesId === mes.id)?.capacidadeSubstituida
        const capacidade = capOverride || slot.capacidade
        if (ocupacoesRestantes.length >= capacidade) {
            return "Sem vaga no destino; escolha quem substituir."
        }

        const jaNoMesmoSlot = ocupacoesRestantes.some((item) => item.residenteId === residente.id)
        if (jaNoMesmoSlot) return "Residente já está neste ambulatório neste mês."

        const alocacoesRestantesResidente = acervo.alocacoes.filter((item) => (
            item.mesId === mes.id
            && item.residenteId === residente.id
            && !removerSet.has(item.id)
        ))
        const conflitoTurno = alocacoesRestantesResidente.some((item) => {
            const outro = acervo.slots.find((s) => s.id === item.slotId)
            return Boolean(outro && outro.diaSemana === slot.diaSemana && outro.turno === slot.turno)
        })
        if (conflitoTurno) return "Já existe outra alocação do residente no mesmo turno."
        if (alocacoesRestantesResidente.length > 0 && residente.variante !== "taua") {
            return "Residente já tem outro ambulatório neste mês."
        }

        const removidas = acervo.alocacoes.filter((item) => removerSet.has(item.id))
        const observacaoLimpa = (dados.observacao || "").trim() || null
        const novaAlocacao: Alocacao = {
            id: novoId(),
            residenteId: residente.id,
            slotId: slot.id,
            mesId: mes.id,
            nomeBruto: null,
            origem: "coordenacao",
            observacao: observacaoLimpa,
        }

        removidas.forEach((item) => {
            removerAlocacaoSupabase(item.id).catch((erro) => registrarFalha("Remoção na movimentação", erro))
        })
        criarAlocacaoSupabase(novaAlocacao.id, residente.id, slot.id, mes.id, "coordenacao", novaAlocacao.observacao)
            .catch((erro) => registrarFalha("Nova alocação na movimentação", erro))
        if (!statusExternoDoMes(acervo.residentesMes, residente.id, mes.id)) {
            atualizarStatusSupabase(residente.id, mes.id, "rotation", slot.nome)
                .catch((erro) => registrarFalha("Status do residente", erro))
        }
        const alocacoesPrevistas = [...acervo.alocacoes.filter((item) => !removerSet.has(item.id)), novaAlocacao]
        const deslocadosSemAlocacao: string[] = []
        removidas.forEach((item) => {
            if (!item.residenteId || item.residenteId === residente.id) return
            const aindaTem = alocacoesPrevistas.some((a) => a.residenteId === item.residenteId && a.mesId === mes.id)
            const externo = statusExternoDoMes(acervo.residentesMes, item.residenteId, mes.id)
            if (!aindaTem && !externo && !deslocadosSemAlocacao.includes(item.residenteId)) {
                deslocadosSemAlocacao.push(item.residenteId)
                atualizarStatusSupabase(item.residenteId, mes.id, "unregistered", null)
                    .catch((erro) => registrarFalha("Status do residente", erro))
            }
        })

        const detalheRemovidas = removidas.map((item) => {
            const s = acervo.slots.find((sl) => sl.id === item.slotId)
            const r = item.residenteId ? acervo.residentes.find((re) => re.id === item.residenteId) : undefined
            if (item.residenteId === residente.id) return `saiu de ${s?.servico || "ambulatório"}`
            return `substituiu ${r?.nomeCompleto || item.nomeBruto || "residente"}`
        }).join(" · ")
        const entradaAuditoria = auditar(
            ator,
            removidas.length > 0 ? "Moveu/substituiu residente" : "Alocou residente",
            "allocation",
            novaAlocacao.id,
            `${residente.nomeCompleto} → ${slot.servico} · ${mes.rotulo}${detalheRemovidas ? ` (${detalheRemovidas})` : ""}${observacaoLimpa ? ` [${observacaoLimpa}]` : ""}`,
        )

        setAcervo((atual) => {
            const alocacoes = [...atual.alocacoes.filter((item) => !removerSet.has(item.id)), novaAlocacao]
            let residentesMes = statusExternoDoMes(atual.residentesMes, residente.id, mes.id)
                ? atual.residentesMes
                : substituirStatus(atual.residentesMes, residente.id, mes.id, "rotation", slot.nome)
            deslocadosSemAlocacao.forEach((idDeslocado) => {
                const aindaTem = alocacoes.some((a) => a.residenteId === idDeslocado && a.mesId === mes.id)
                const externo = statusExternoDoMes(residentesMes, idDeslocado, mes.id)
                if (!aindaTem && !externo) {
                    residentesMes = substituirStatus(residentesMes, idDeslocado, mes.id, "unregistered", null)
                }
            })
            return {
                ...atual,
                alocacoes,
                residentesMes,
                auditoria: [entradaAuditoria, ...atual.auditoria],
            }
        })
        return null
    }

    const atribuirNomeBruto = (alocacaoId: string, residenteId: string): string | null => {
        const alocacao = acervo.alocacoes.find((item) => item.id === alocacaoId)
        const residente = acervo.residentes.find((item) => item.id === residenteId)
        if (!alocacao || !residente) return "Dados incompletos."
        const slot = acervo.slots.find((item) => item.id === alocacao.slotId)
        const mes = acervo.meses.find((item) => item.id === alocacao.mesId)
        if (!slot || !mes) return "Dados incompletos."

        const duplicada = acervo.alocacoes.some((item) => (
            item.id !== alocacaoId
            && item.residenteId === residenteId
            && item.slotId === alocacao.slotId
            && item.mesId === alocacao.mesId
        ))
        if (duplicada) {
            removerAlocacaoSupabase(alocacaoId).catch((erro) => registrarFalha("Remoção da alocação", erro))
        } else {
            atribuirAlocacaoSupabase(alocacaoId, residenteId).catch((erro) => registrarFalha("Associação de nome", erro))
            if (!statusExternoDoMes(acervo.residentesMes, residenteId, alocacao.mesId)) atualizarStatusSupabase(residenteId, alocacao.mesId, "rotation", slot.nome).catch((erro) => registrarFalha("Status do residente", erro))
        }
        const entradaAuditoria = auditar(
            ator,
            "Atribuiu nome da planilha",
            "allocation",
            alocacaoId,
            `${alocacao.nomeBruto || "sem nome"} → ${residente.nomeCompleto} · ${slot.servico} · ${mes.rotulo}`,
        )
        setAcervo((atual) => ({
            ...atual,
            alocacoes: duplicada
                ? atual.alocacoes.filter((item) => item.id !== alocacaoId)
                : atual.alocacoes.map((item) => (
                    item.id === alocacaoId
                        ? { ...item, residenteId, nomeBruto: null, origem: "coordenacao" }
                        : item
                )),
            residentesMes: duplicada
                ? atual.residentesMes
                : statusExternoDoMes(atual.residentesMes, residenteId, alocacao.mesId) ? atual.residentesMes : substituirStatus(atual.residentesMes, residenteId, alocacao.mesId, "rotation", slot.nome),
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
        return null
    }

    const atribuirNomeBrutoEmMassa = async (nomeBruto: string, residenteId: string): Promise<string | null> => {
        const residente = acervo.residentes.find((item) => item.id === residenteId)
        if (!residente || !nomeBruto) return "Dados incompletos."
        const ocorrencias = acervo.alocacoes.filter((item) => item.residenteId === null && item.nomeBruto === nomeBruto)
        if (ocorrencias.length === 0) return "Nenhuma ocorrência correspondente foi encontrada."

        const resultado = await atribuirNomePlanilhaEmMassaSupabase(nomeBruto, residenteId)
        if (resultado.erro) return `Não foi possível atribuir o nome: ${resultado.erro}`
        if (resultado.quantidade === null) return "O Supabase não confirmou a quantidade atribuída."

        const duplicadas = new Set<string>()
        const pares = new Set(acervo.alocacoes
            .filter((item) => item.residenteId === residenteId)
            .map((item) => `${item.slotId}|${item.mesId}`))
        const atribuidas: Alocacao[] = []
        ocorrencias.forEach((alocacao) => {
            const chave = `${alocacao.slotId}|${alocacao.mesId}`
            if (pares.has(chave)) {
                duplicadas.add(alocacao.id)
                return
            }
            pares.add(chave)
            atribuidas.push({ ...alocacao, residenteId, nomeBruto: null, origem: "coordenacao" })
        })
        const statusPorMes = new Map<string, string>()
        atribuidas.forEach((alocacao) => {
            const slot = acervo.slots.find((item) => item.id === alocacao.slotId)
            if (slot) statusPorMes.set(alocacao.mesId, slot.nome)
        })
        let residentesMes = acervo.residentesMes
        statusPorMes.forEach((texto, mesId) => {
            if (acervo.residentesMes.some((linha) => linha.residenteId === residenteId && linha.mesId === mesId) && !statusExternoDoMes(acervo.residentesMes, residenteId, mesId)) {
                residentesMes = substituirStatus(residentesMes, residenteId, mesId, "rotation", texto)
            }
        })
        const entradaAuditoria = auditar(
            ator,
            "Atribuiu nome da planilha em massa",
            "allocation",
            nomeBruto,
            `${nomeBruto} → ${residente.nomeCompleto} · ${resultado.quantidade} ocorrências`,
        )
        setAcervo((atual) => ({
            ...atual,
            alocacoes: atual.alocacoes
                .filter((item) => !duplicadas.has(item.id))
                .map((item) => atribuidas.find((atribuida) => atribuida.id === item.id) || item),
            residentesMes,
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
        return null
    }

    const removerAlocacao = (alocacaoId: string) => {
        const alocacao = acervo.alocacoes.find((item) => item.id === alocacaoId)
        if (!alocacao) return
        const residente = acervo.residentes.find((item) => item.id === alocacao.residenteId)
        const slot = acervo.slots.find((item) => item.id === alocacao.slotId)
        const mes = acervo.meses.find((item) => item.id === alocacao.mesId)
        removerAlocacaoSupabase(alocacaoId).catch((erro) => registrarFalha("Remoção da alocação", erro))
        const aindaAlocadoFora = acervo.alocacoes.some((item) => item.id !== alocacaoId && item.residenteId === alocacao.residenteId && item.mesId === alocacao.mesId)
        const statusExterno = alocacao.residenteId ? statusExternoDoMes(acervo.residentesMes, alocacao.residenteId, alocacao.mesId) : undefined
        if (alocacao.residenteId && !aindaAlocadoFora && !statusExterno) {
            atualizarStatusSupabase(alocacao.residenteId, alocacao.mesId, "unregistered", null).catch((erro) => registrarFalha("Status do residente", erro))
        }
        const entradaAuditoria = auditar(
            ator,
            "Removeu alocação",
            "allocation",
            alocacao.id,
            `${residente?.nomeCompleto || "sem correspondência"} · ${slot?.servico || "ambulatório"} · ${mes?.rotulo || "mês"}`,
        )
        setAcervo((atual) => {
            const alocacoes = atual.alocacoes.filter((item) => item.id !== alocacaoId)
            const aindaAlocado = alocacoes.some((item) => item.residenteId === alocacao.residenteId && item.mesId === alocacao.mesId)
            const statusExternoAtual = alocacao.residenteId ? statusExternoDoMes(atual.residentesMes, alocacao.residenteId, alocacao.mesId) : undefined
            const residentesMes = alocacao.residenteId && !aindaAlocado && !statusExternoAtual
                ? substituirStatus(atual.residentesMes, alocacao.residenteId, alocacao.mesId, "unregistered", null)
                : atual.residentesMes
            return {
                ...atual,
                alocacoes,
                residentesMes,
                auditoria: [entradaAuditoria, ...atual.auditoria],
            }
        })
    }

    const atualizarObservacaoAlocacao = (alocacaoId: string, observacao: string) => {
        const valor = observacao.trim() || null
        const alocacao = acervo.alocacoes.find((item) => item.id === alocacaoId)
        if (!alocacao || alocacao.observacao === valor) return
        atualizarObservacaoAlocacaoSupabase(alocacaoId, valor).catch((erro) => registrarFalha("Observação da alocação", erro))
        const residente = alocacao.residenteId ? acervo.residentes.find((item) => item.id === alocacao.residenteId) : undefined
        const entradaAuditoria = auditar(ator, "Atualizou observação da alocação", "allocation", alocacaoId, `${residente?.nomeCompleto || alocacao.nomeBruto || "Residente"}${valor ? ` (${valor})` : ""}`)
        setAcervo((atual) => ({
            ...atual,
        alocacoes: atual.alocacoes.map((item) => item.id === alocacaoId ? { ...item, observacao: valor } : item),
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
    }

    const definirServicoExterno = (residenteId: string, mesId: string, status: StatusResidente | null): string | null => {
        const residente = acervo.residentes.find((item) => item.id === residenteId)
        const mes = acervo.meses.find((item) => item.id === mesId)
        if (!residente || !mes) return "Dados incompletos."
        if (status && !STATUS_EXTERNOS.includes(status)) return "Serviço externo inválido."
        const alocacao = acervo.alocacoes.find((item) => item.residenteId === residenteId && item.mesId === mesId)
        const proximoStatus = status || (alocacao ? "rotation" : "unregistered")
        const texto = status ? STATUS_ROTULO[status] : alocacao ? acervo.slots.find((item) => item.id === alocacao.slotId)?.nome || null : null
        atualizarStatusSupabase(residenteId, mesId, proximoStatus, texto).catch((erro) => registrarFalha("Status do residente", erro))
        const entradaAuditoria = auditar(ator, status ? "Atribuiu serviço externo" : "Removeu serviço externo", "resident_month", `${residenteId}|${mesId}`, `${residente.nomeCompleto} · ${mes.rotulo}${status ? ` · ${STATUS_ROTULO[status]}` : ""}`)
        setAcervo((atual) => ({
            ...atual,
            residentesMes: substituirStatus(atual.residentesMes, residenteId, mesId, proximoStatus, texto),
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
        return null
    }

    const fecharMes = (mesId: string, fechar: boolean) => {
        const mes = acervo.meses.find((item) => item.id === mesId)
        atualizarMesSupabase(mesId, fechar ? "closed" : "open").catch((erro) => registrarFalha("Mês", erro))
        const entradaAuditoria = auditar(ator, fechar ? "Fechou o mês" : "Reabriu o mês", "month", mesId, mes?.rotulo || mesId)
        setAcervo((atual) => ({
            ...atual,
            meses: atual.meses.map((item) => (item.id === mesId ? { ...item, estado: fechar ? "closed" : "open" } : item)),
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
    }

    const fecharSlot = (slotId: string, mesId: string, fechar: boolean) => {
        const slot = acervo.slots.find((item) => item.id === slotId)
        const mes = acervo.meses.find((item) => item.id === mesId)
        atualizarSlotMesSupabase(slotId, mesId, fechar ? "closed" : "open").catch((erro) => registrarFalha("Ambulatório do mês", erro))
        const entradaAuditoria = auditar(
            ator,
            fechar ? "Fechou ambulatório no mês" : "Reabriu ambulatório no mês",
            "slot_month",
            `${slotId}|${mesId}`,
            `${slot?.servico || slotId} · ${mes?.rotulo || mesId}`,
        )
        setAcervo((atual) => {
            const restantes = atual.slotsMes.filter((linha) => !(linha.slotId === slotId && linha.mesId === mesId))
            return {
                ...atual,
                slotsMes: [...restantes, {
                    slotId,
                    mesId,
                    estado: fechar ? "closed" : "open",
                    capacidadeSubstituida: null,
                }],
                auditoria: [entradaAuditoria, ...atual.auditoria],
            }
        })
    }

    const adicionarSlot = (dados: DadosNovoSlot) => {
        const slot: Slot = {
            id: novoId(),
            servico: dados.servico.trim(),
            tipo: dados.tipo,
            nome: dados.nome.trim() || dados.servico.trim(),
            diaSemana: dados.diaSemana,
            turno: dados.turno,
            horaInicio: dados.horaInicio.trim() || null,
            local: dados.local.trim() || null,
            preceptor: dados.preceptor.trim() || null,
            capacidade: Math.max(1, Math.floor(dados.capacidade)),
            obrigatorio: dados.tipo === "mandatory",
            ativo: true,
        }
        const idsCatalogo = resolverCatalogoIds(acervo, dados.servico, dados.local)
        criarSlotSupabase(slot.id, { ...dados, ...idsCatalogo }).catch((erro) => registrarFalha("Novo ambulatório", erro))
        const entradaAuditoria = auditar(ator, "Criou ambulatório", "slot", slot.id, `${slot.servico} · ${slot.nome}`)
        setAcervo((atual) => ({
            ...atual,
            slots: [...atual.slots, slot],
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
    }

    const editarSlot = (slotId: string, dados: DadosNovoSlot) => {
        const anterior = acervo.slots.find((item) => item.id === slotId)
        if (!anterior) return
        const idsCatalogo = resolverCatalogoIds(acervo, dados.servico, dados.local)
        atualizarSlotSupabase(slotId, { ...dados, ...idsCatalogo }).catch((erro) => registrarFalha("Edição do ambulatório", erro))
        const slot: Slot = {
            ...anterior,
            servico: dados.servico.trim(),
            tipo: dados.tipo,
            nome: dados.nome.trim() || dados.servico.trim(),
            diaSemana: dados.diaSemana,
            turno: dados.turno,
            horaInicio: dados.horaInicio.trim() || null,
            local: dados.local.trim() || null,
            preceptor: dados.preceptor.trim() || null,
            capacidade: Math.max(1, Math.floor(dados.capacidade)),
            obrigatorio: dados.tipo === "mandatory",
        }
        const entradaAuditoria = auditar(ator, "Editou ambulatório", "slot", slotId, slot.servico)
        setAcervo((atual) => ({
            ...atual,
            slots: atual.slots.map((item) => item.id === slotId ? slot : item),
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
    }

    const adicionarResidente = (dados: DadosNovoResidente) => {
        const residente: Residente = {
            id: novoId(),
            codigo: null,
            nomeCompleto: dados.nomeCompleto.trim(),
            cohort: dados.cohort,
            variante: dados.variante,
            cidade: dados.cidade.trim() || null,
            ativo: true,
            planilhaOrigem: null,
        }
        criarResidenteSupabase(residente.id, dados).catch((erro) => registrarFalha("Novo residente", erro))
        const entradaAuditoria = auditar(ator, "Criou residente", "resident", residente.id, residente.nomeCompleto)
        setAcervo((atual) => ({
            ...atual,
            residentes: [...atual.residentes, residente],
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
    }

    const editarResidente = (residenteId: string, dados: DadosNovoResidente) => {
        const anterior = acervo.residentes.find((item) => item.id === residenteId)
        if (!anterior) return
        atualizarResidenteSupabase(residenteId, dados).catch((erro) => registrarFalha("Edição do residente", erro))
        const residente: Residente = {
            ...anterior,
            nomeCompleto: dados.nomeCompleto.trim(),
            cohort: dados.cohort,
            variante: dados.variante,
            cidade: dados.cidade.trim() || null,
        }
        const entradaAuditoria = auditar(ator, "Editou residente", "resident", residenteId, residente.nomeCompleto)
        setAcervo((atual) => ({
            ...atual,
            residentes: atual.residentes.map((item) => item.id === residenteId ? residente : item),
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
    }

    const editarCatalogo = (tipo: "servico" | "local", itemId: string, nome: string, cor: string) => {
        const novoNome = nome.trim()
        if (!novoNome) return
        const listaAtual = tipo === "servico" ? acervo.servicos : acervo.locais
        const duplicado = listaAtual.find((item) => item.id !== itemId && item.nome.trim().toLowerCase() === novoNome.toLowerCase())
        salvarCatalogoSupabase(tipo, itemId, novoNome, cor, duplicado ? duplicado.id : null).catch((erro) => registrarFalha("Catálogo", erro))
        const entradaAuditoria = auditar(ator, duplicado ? "Mesclou catálogo" : "Editou catálogo", tipo, itemId, novoNome)
        setAcervo((atual) => {
            const lista = tipo === "servico" ? atual.servicos : atual.locais
            const existente = lista.find((item) => item.id !== itemId && item.nome.trim().toLowerCase() === novoNome.toLowerCase())
            const listaAtualizada = lista
                .filter((item) => !existente || item.id !== existente.id)
                .map((item) => item.id === itemId ? { ...item, nome: novoNome, cor } : item)
            const antigo = lista.find((item) => item.id === itemId)
            const slots = antigo && novoNome !== antigo.nome
                ? atual.slots.map((slot) => tipo === "servico" ? (slot.servico === antigo.nome ? { ...slot, servico: novoNome } : slot) : (slot.local === antigo.nome ? { ...slot, local: novoNome } : slot))
                : atual.slots
            return {
                ...atual,
                servicos: tipo === "servico" ? listaAtualizada : atual.servicos,
                locais: tipo === "local" ? listaAtualizada : atual.locais,
                slots,
                auditoria: [entradaAuditoria, ...atual.auditoria],
            }
        })
    }

    const editarServico = (itemId: string, dados: { nome: string; cor: string; parentId: string | null; obrigatorio: boolean | null; contaRequisito: boolean }) => {
        const novoNome = dados.nome.trim()
        if (!novoNome) return
        editarServicoCatalogoSupabase(itemId, { ...dados, nome: novoNome }).catch((erro) => registrarFalha("Serviço do catálogo", erro))
        const entradaAuditoria = auditar(ator, "Editou serviço", "servico", itemId, `${novoNome} · ${dados.obrigatorio === true ? "obrigatório" : dados.obrigatorio === false ? "opcional" : "indefinido"}`)
        setAcervo((atual) => {
            const antigo = atual.servicos.find((item) => item.id === itemId)
            const slots = antigo && novoNome !== antigo.nome
                ? atual.slots.map((slot) => (slot.servico === antigo.nome ? { ...slot, servico: novoNome } : slot))
                : atual.slots
            return {
                ...atual,
                servicos: atual.servicos.map((item) => item.id === itemId ? { ...item, nome: novoNome, cor: dados.cor, parentId: dados.parentId, obrigatorio: dados.obrigatorio, contaRequisito: dados.contaRequisito } : item),
                slots,
                auditoria: [entradaAuditoria, ...atual.auditoria],
            }
        })
    }

    const promoverResidente = (residenteId: string) => {
        const residente = acervo.residentes.find((item) => item.id === residenteId)
        if (!residente) return
        const proximo: Cohort = residente.cohort === "R1" ? "R2" : residente.cohort === "R2" ? "R3" : residente.cohort
        if (proximo === residente.cohort) return
        atualizarResidenteSupabase(residenteId, {
            nomeCompleto: residente.nomeCompleto,
            cohort: proximo,
            variante: residente.variante,
            cidade: residente.cidade || "",
        }).catch((erro) => registrarFalha("Promoção do residente", erro))
        const entradaAuditoria = auditar(ator, "Promoveu residente", "resident", residenteId, `${residente.nomeCompleto} · ${residente.cohort} → ${proximo}`)
        setAcervo((atual) => ({
            ...atual,
            residentes: atual.residentes.map((item) => (item.id === residenteId ? { ...item, cohort: proximo } : item)),
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
    }

    const criarServico = (dados: { nome: string; cor: string; parentId: string | null; obrigatorio: boolean | null; contaRequisito: boolean }) => {
        const nome = dados.nome.trim()
        if (!nome) return
        if (acervo.servicos.some((item) => item.nome.trim().toLowerCase() === nome.toLowerCase())) return
        const item: CatalogoItem = {
            id: novoId(),
            nome,
            cor: dados.cor,
            ativo: true,
            parentId: dados.parentId,
            obrigatorio: dados.obrigatorio,
            contaRequisito: dados.contaRequisito,
        }
        criarServicoCatalogoSupabase({ ...dados, nome, id: item.id }).catch((erro) => registrarFalha("Novo serviço", erro))
        const entradaAuditoria = auditar(ator, "Criou serviço", "servico", item.id, nome)
        setAcervo((atual) => ({
            ...atual,
            servicos: [...atual.servicos, item],
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
    }

    const registrarStatus = (residenteId: string, mesId: string, status: StatusResidente, texto: string) => {
        const residente = acervo.residentes.find((item) => item.id === residenteId)
        const mes = acervo.meses.find((item) => item.id === mesId)
        atualizarStatusSupabase(residenteId, mesId, status, texto.trim() || null).catch((erro) => registrarFalha("Status do residente", erro))
        const entradaAuditoria = auditar(
            ator,
            "Registrou status do mês",
            "resident_month",
            `${residenteId}|${mesId}`,
            `${residente?.nomeCompleto || residenteId} · ${mes?.rotulo || mesId} · ${status}`,
        )
        setAcervo((atual) => ({
            ...atual,
            residentesMes: substituirStatus(atual.residentesMes, residenteId, mesId, status, texto.trim() || null),
            auditoria: [entradaAuditoria, ...atual.auditoria],
        }))
    }

    return {
        acervo,
        opcoes,
        carregandoFonte,
        recarregando,
        avisoFonte,
        falhas,
        dispensarFalha,
        limparFalhas,
        recarregar,
        acoes: {
            alternarOpcao,
            removerOpcao,
            criarTroca,
            decidirTroca,
            alocar,
            moverAlocacao,
            atualizarObservacaoAlocacao,
            definirServicoExterno,
            atribuirNomeBruto,
            atribuirNomeBrutoEmMassa,
            removerAlocacao,
            fecharMes,
            fecharSlot,
            adicionarSlot,
            editarSlot,
            adicionarResidente,
            editarResidente,
            editarCatalogo,
            editarServico,
            criarServico,
            promoverResidente,
            registrarStatus,
        },
    }
}
