/* ── consultas.ts ──────────────────────────────────────────────────────
   Leituras derivadas do acervo. Nada aqui é persistido: ocupação de vaga,
   quem está sem ambulatório, pendências de requisito, contadores e opções
   são sempre calculados a partir de alocações + status do mês.

   Espelha as views do Postgres (v_slot_month_occupancy, v_unallocated) e
   a lógica da planilha Controle — inclusive grupos de equivalência como
   Ortopedia OU Reumatologia.
   ──────────────────────────────────────────────────────────────────── */

import type {
    AcervoEscala,
    Alocacao,
    Mes,
    OpcaoSalva,
    PedidoTroca,
    Requisito,
    Residente,
    ResidenteMes,
    Slot,
    StatusResidente,
    TipoServico,
} from "./tipos"
import {
    STATUS_ROTULO,
    anoResidencia,
    TIPO_ROTULO,
    compararMeses,
    mesNaJanela,
    rotuloDiaSemana,
    rotuloTurno,
} from "./tipos"

export type SituacaoSlot = "livre" | "parcial" | "cheio" | "indisponivel"
export type TipoMes = "ambulatorio" | "ferias" | "eletivo" | "pics" | "paliativos" | "imersao" | "licenca" | "divergente" | "vazio"

export interface OcupacaoSlot {
    slot: Slot
    mesId: string
    estado: "open" | "closed"
    capacidade: number
    ocupadas: number
    livres: number
    situacao: SituacaoSlot
    alocados: Alocacao[]
    residentes: Residente[]
    nomesSemCorrespondencia: string[]
}

export type MotivoNaoAlocado =
    | "unregistered"
    | "divergente"
    | "vacation"
    | "leave"
    | "elective"
    | "pics_surgery"
    | "palliative_care"
    | "immersion"

export interface LinhaNaoAlocado {
    residente: Residente
    status: StatusResidente
    motivo: MotivoNaoAlocado
    textoOrigem: string | null
}

export interface GrupoNaoAlocado {
    status: MotivoNaoAlocado
    rotulo: string
    exigeAcao: boolean
    linhas: LinhaNaoAlocado[]
}

export interface ResumoNaoAlocados {
    total: number
    exigeAcao: number
    denominador: number
    grupos: GrupoNaoAlocado[]
    divergentes: LinhaNaoAlocado[]
    foraDaContagem: LinhaNaoAlocado[]
}

export interface RequisitoDoResidente {
    requisito: Requisito
    feitos: number
    pendentes: number
    concluido: boolean
}

export interface ContadoresResidente {
    obrigatorios: number
    opcionais: number
    ferias: number
    pics: number
    paliativos: number
    eletivos: number
    licencas: number
    imersoes: number
}

export interface ItemTimeline {
    mes: Mes
    tipo: TipoMes
    detalhe: string
    alocacoes: Alocacao[]
    status: ResidenteMes | null
}

export interface PendenciaRequisito {
    requisito: Requisito
    residentes: Residente[]
}

export interface ResumoControle {
    total: number
    comPendencia: number
    semPendencia: number
    pendencias: PendenciaRequisito[]
}

export interface FiltroOpcoes {
    areas: string[]
    tipo: TipoServico | "todos"
    local: string
    somenteVagas: boolean
    turnos: string[]
}

export interface GrupoDiaTurno {
    diaSemana: number
    turno: "morning" | "afternoon"
    ocupacoes: OcupacaoSlot[]
}

export interface ContagemTurno {
    chave: string
    dia: number
    turno: "morning" | "afternoon"
    livres: number
    total: number
}

/* ── Índices auxiliares ──────────────────────────────────────────────── */

function residentePorId(acervo: AcervoEscala): Map<string, Residente> {
    return new Map(acervo.residentes.map((residente) => [residente.id, residente]))
}

function slotPorId(acervo: AcervoEscala): Map<string, Slot> {
    return new Map(acervo.slots.map((slot) => [slot.id, slot]))
}

function alocacoesPorMes(acervo: AcervoEscala, mesId: string): Alocacao[] {
    return acervo.alocacoes.filter((alocacao) => alocacao.mesId === mesId)
}

function statusDoResidenteNoMes(acervo: AcervoEscala, residenteId: string, mesId: string): ResidenteMes | null {
    return acervo.residentesMes.find((linha) => linha.residenteId === residenteId && linha.mesId === mesId) || null
}

function capacidadeDoSlot(acervo: AcervoEscala, slot: Slot, mesId: string): number {
    const override = acervo.slotsMes.find((linha) => linha.slotId === slot.id && linha.mesId === mesId)
    return override?.capacidadeSubstituida || slot.capacidade
}

function estadoDoSlotNoMes(acervo: AcervoEscala, slotId: string, mesId: string): "open" | "closed" {
    const linha = acervo.slotsMes.find((registro) => registro.slotId === slotId && registro.mesId === mesId)
    return linha?.estado || "open"
}

/* ── Ocupação ────────────────────────────────────────────────────────── */

export function ocupacaoDoMes(acervo: AcervoEscala, mesId: string): OcupacaoSlot[] {
    const alocacoes = alocacoesPorMes(acervo, mesId)
    const residentes = residentePorId(acervo)
    return acervo.slots
        .slice()
        .sort((a, b) => a.diaSemana - b.diaSemana || a.turno.localeCompare(b.turno) || (a.horaInicio || "").localeCompare(b.horaInicio || "") || a.servico.localeCompare(b.servico, "pt-BR"))
        .map((slot) => {
            const doSlot = alocacoes.filter((alocacao) => alocacao.slotId === slot.id)
            const capacidade = capacidadeDoSlot(acervo, slot, mesId)
            const estado = estadoDoSlotNoMes(acervo, slot.id, mesId)
            const ocupadas = doSlot.length
            const livres = Math.max(capacidade - ocupadas, 0)
            const situacao: SituacaoSlot = estado === "closed"
                ? "indisponivel"
                : livres === 0
                    ? "cheio"
                    : ocupadas > 0
                        ? "parcial"
                        : "livre"
            const nomesSemCorrespondencia: string[] = []
            const residentesDoSlot: Residente[] = []
            doSlot.forEach((alocacao) => {
                const residente = alocacao.residenteId ? residentes.get(alocacao.residenteId) : undefined
                if (residente) residentesDoSlot.push(residente)
                else if (alocacao.nomeBruto) nomesSemCorrespondencia.push(alocacao.nomeBruto)
            })
            return {
                slot,
                mesId,
                estado,
                capacidade,
                ocupadas,
                livres,
                situacao,
                alocados: doSlot,
                residentes: residentesDoSlot,
                nomesSemCorrespondencia,
            }
        })
}

export function alocacoesDoResidenteNoMes(acervo: AcervoEscala, residenteId: string, mesId: string): Alocacao[] {
    return acervo.alocacoes.filter((alocacao) => alocacao.residenteId === residenteId && alocacao.mesId === mesId)
}

export function statusDoResidente(acervo: AcervoEscala, residenteId: string, mesId: string): ResidenteMes | null {
    return statusDoResidenteNoMes(acervo, residenteId, mesId)
}

/* ── Não alocados ────────────────────────────────────────────────────── */

const ORDEM_MOTIVOS: MotivoNaoAlocado[] = [
    "unregistered",
    "divergente",
    "vacation",
    "leave",
    "elective",
    "pics_surgery",
    "palliative_care",
    "immersion",
]

export const MOTIVO_NAO_ALOCADO_ROTULO: Record<MotivoNaoAlocado, string> = {
    unregistered: "Sem registro",
    divergente: "Divergente",
    vacation: "Férias",
    leave: "Licença",
    elective: "Eletivo",
    pics_surgery: "PICS+Cx",
    palliative_care: "Paliativos",
    immersion: "Imersão",
}

const MOTIVOS_EXIGEM_ACAO: Set<MotivoNaoAlocado> = new Set(["unregistered", "divergente"])

function motivoDoStatusSemAlocacao(status: ResidenteMes | null): { status: StatusResidente; motivo: MotivoNaoAlocado } {
    if (!status || status.status === "unregistered") return { status: "unregistered", motivo: "unregistered" }
    if (status.status === "rotation") return { status: "rotation", motivo: "divergente" }
    if (status.status === "vacation" || status.status === "vacation_rotation") return { status: status.status, motivo: "vacation" }
    if (status.status === "leave") return { status: "leave", motivo: "leave" }
    if (status.status === "elective") return { status: "elective", motivo: "elective" }
    if (status.status === "pics_surgery") return { status: "pics_surgery", motivo: "pics_surgery" }
    if (status.status === "palliative_care") return { status: "palliative_care", motivo: "palliative_care" }
    return { status: "immersion", motivo: "immersion" }
}

export function naoAlocadosNoMes(acervo: AcervoEscala, mesId: string): ResumoNaoAlocados {
    const mesSelecionado = acervo.meses.find((mes) => mes.id === mesId)
    if (!mesSelecionado || !anoResidencia(mesSelecionado)) {
        return { total: 0, exigeAcao: 0, denominador: 0, grupos: [], divergentes: [], foraDaContagem: [] }
    }
    const elegiveis = acervo.residentes.filter((residente) => (
        residente.ativo && (residente.cohort === "R1" || residente.cohort === "R2") && residente.variante !== "taua"
    ))
    const extras = acervo.residentes.filter((residente) => (
        residente.ativo
        && residente.cohort !== "graduated"
        && residente.cohort !== "inactive"
        && (residente.cohort === "R3" || residente.variante === "taua")
    ))
    const comAlocacao = new Set(
        acervo.alocacoes.filter((alocacao) => alocacao.mesId === mesId && alocacao.residenteId)
            .map((alocacao) => alocacao.residenteId as string),
    )
    const grupos = new Map<MotivoNaoAlocado, LinhaNaoAlocado[]>()
    const divergentes: LinhaNaoAlocado[] = []

    elegiveis.forEach((residente) => {
        if (comAlocacao.has(residente.id)) return
        const registro = statusDoResidenteNoMes(acervo, residente.id, mesId)
        const { status, motivo } = motivoDoStatusSemAlocacao(registro)
        const linha: LinhaNaoAlocado = {
            residente,
            status,
            motivo,
            textoOrigem: registro?.textoOrigem || null,
        }
        const atuais = grupos.get(motivo) || []
        atuais.push(linha)
        grupos.set(motivo, atuais)
        if (motivo === "divergente") divergentes.push(linha)
    })

    const foraDaContagem: LinhaNaoAlocado[] = []
    extras.forEach((residente) => {
        if (comAlocacao.has(residente.id)) return
        const registro = statusDoResidenteNoMes(acervo, residente.id, mesId)
        const { status, motivo } = motivoDoStatusSemAlocacao(registro)
        foraDaContagem.push({
            residente,
            status,
            motivo,
            textoOrigem: registro?.textoOrigem || null,
        })
    })
    foraDaContagem.sort((a, b) => a.residente.cohort.localeCompare(b.residente.cohort) || a.residente.nomeCompleto.localeCompare(b.residente.nomeCompleto, "pt-BR"))

    const ordenados: GrupoNaoAlocado[] = []
    ORDEM_MOTIVOS.forEach((motivo) => {
        const linhas = grupos.get(motivo)
        if (!linhas || linhas.length === 0) return
        ordenados.push({
            status: motivo,
            rotulo: MOTIVO_NAO_ALOCADO_ROTULO[motivo],
            exigeAcao: MOTIVOS_EXIGEM_ACAO.has(motivo),
            linhas: linhas.sort((a, b) => a.residente.nomeCompleto.localeCompare(b.residente.nomeCompleto, "pt-BR")),
        })
    })

    const total = ordenados.reduce((soma, grupo) => soma + grupo.linhas.length, 0)
    const exigeAcao = ordenados
        .filter((grupo) => grupo.exigeAcao)
        .reduce((soma, grupo) => soma + grupo.linhas.length, 0)
    return {
        total,
        exigeAcao,
        denominador: elegiveis.length,
        grupos: ordenados,
        divergentes: divergentes.sort((a, b) => a.residente.nomeCompleto.localeCompare(b.residente.nomeCompleto, "pt-BR")),
        foraDaContagem,
    }
}

export interface InconsistenciaNome {
    alocacao: Alocacao
    mes: Mes
    slot: Slot
    nomeBruto: string
}

export interface DivergenciaGlobal {
    mes: Mes
    linha: LinhaNaoAlocado
}

export interface ResumoInconsistencias {
    nomes: InconsistenciaNome[]
    divergentes: DivergenciaGlobal[]
    total: number
}

export function inconsistenciasGlobais(acervo: AcervoEscala): ResumoInconsistencias {
    const mesesMap = new Map(acervo.meses.map((mes) => [mes.id, mes]))
    const slotsMap = slotPorId(acervo)

    const nomes: InconsistenciaNome[] = []
    acervo.alocacoes.forEach((alocacao) => {
        if (alocacao.residenteId) return
        const mes = mesesMap.get(alocacao.mesId)
        const slot = slotsMap.get(alocacao.slotId)
        if (!mes || !slot) return
        nomes.push({
            alocacao,
            mes,
            slot,
            nomeBruto: alocacao.nomeBruto || "Sem nome",
        })
    })
    nomes.sort((a, b) => compararMeses(a.mes, b.mes) || a.nomeBruto.localeCompare(b.nomeBruto, "pt-BR"))

    const divergentes: DivergenciaGlobal[] = []
    acervo.meses
        .filter(mesNaJanela)
        .slice()
        .sort(compararMeses)
        .forEach((mes) => {
            const resumo = naoAlocadosNoMes(acervo, mes.id)
            resumo.divergentes.forEach((linha) => {
                divergentes.push({ mes, linha })
            })
        })

    return {
        nomes,
        divergentes,
        total: nomes.length + divergentes.length,
    }
}

/* ── Resumo do mês e da semana ───────────────────────────────────────── */

export interface ResumoMes {
    livres: number
    parciais: number
    cheios: number
    indisponiveis: number
    obrigatoriosLivres: number
    vagasTotais: number
    ocupadas: number
}

export function resumoDoMes(acervo: AcervoEscala, mesId: string): ResumoMes {
    const ocupacoes = ocupacaoDoMes(acervo, mesId).filter((ocupacao) => ocupacao.slot.ativo)
    const resumo: ResumoMes = {
        livres: 0,
        parciais: 0,
        cheios: 0,
        indisponiveis: 0,
        obrigatoriosLivres: 0,
        vagasTotais: 0,
        ocupadas: 0,
    }
    ocupacoes.forEach((ocupacao) => {
        if (ocupacao.situacao === "livre") resumo.livres += 1
        if (ocupacao.situacao === "parcial") resumo.parciais += 1
        if (ocupacao.situacao === "cheio") resumo.cheios += 1
        if (ocupacao.situacao === "indisponivel") resumo.indisponiveis += 1
        if (ocupacao.situacao !== "indisponivel") {
            resumo.vagasTotais += ocupacao.capacidade
            resumo.ocupadas += ocupacao.ocupadas
            if (ocupacao.slot.tipo === "mandatory" && ocupacao.livres > 0) resumo.obrigatoriosLivres += 1
        }
    })
    return resumo
}

const CHAVES_TURNO: { chave: string; dia: number; turno: "morning" | "afternoon" }[] = []
for (let dia = 1; dia <= 5; dia += 1) {
    CHAVES_TURNO.push({ chave: `${dia}-morning`, dia, turno: "morning" })
    CHAVES_TURNO.push({ chave: `${dia}-afternoon`, dia, turno: "afternoon" })
}

export function contagensPorTurno(acervo: AcervoEscala, mesId: string): ContagemTurno[] {
    const ocupacoes = ocupacaoDoMes(acervo, mesId)
    return CHAVES_TURNO.map((item) => {
        const doTurno = ocupacoes.filter((ocupacao) => (
            ocupacao.slot.ativo
            && ocupacao.slot.diaSemana === item.dia
            && ocupacao.slot.turno === item.turno
        ))
        const disponiveis = doTurno.filter((ocupacao) => ocupacao.situacao !== "indisponivel")
        const livres = disponiveis.filter((ocupacao) => ocupacao.livres > 0).length
        return { ...item, livres, total: disponiveis.length }
    })
}

export function areasDisponiveis(acervo: AcervoEscala): string[] {
    return Array.from(new Set(acervo.slots.filter((slot) => slot.ativo).map((slot) => slot.servico)))
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
}

export function locaisDisponiveis(acervo: AcervoEscala): string[] {
    return Array.from(new Set(acervo.slots.filter((slot) => slot.ativo).map((slot) => slot.local || "")))
        .filter((local) => local.length > 0)
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
}

/* ── Opções de ambulatório ───────────────────────────────────────────── */

export function opcoesDoMes(acervo: AcervoEscala, mesId: string, filtro: FiltroOpcoes): OcupacaoSlot[] {
    return ocupacaoDoMes(acervo, mesId).filter((ocupacao) => {
        if (!ocupacao.slot.ativo) return false
        if (filtro.tipo !== "todos" && ocupacao.slot.tipo !== filtro.tipo) return false
        if (filtro.areas.length > 0 && !filtro.areas.includes(ocupacao.slot.servico)) return false
        if (filtro.local && ocupacao.slot.local !== filtro.local) return false
        if (filtro.somenteVagas && (ocupacao.situacao === "indisponivel" || ocupacao.livres === 0)) return false
        if (filtro.turnos.length > 0 && !filtro.turnos.includes(`${ocupacao.slot.diaSemana}-${ocupacao.slot.turno}`)) return false
        return true
    })
}

export function agruparOcupacoesPorDiaTurno(ocupacoes: OcupacaoSlot[]): GrupoDiaTurno[] {
    const grupos = new Map<string, GrupoDiaTurno>()
    ocupacoes.forEach((ocupacao) => {
        const chave = `${ocupacao.slot.diaSemana}-${ocupacao.slot.turno}`
        const atual = grupos.get(chave)
        if (atual) {
            atual.ocupacoes.push(ocupacao)
            return
        }
        grupos.set(chave, {
            diaSemana: ocupacao.slot.diaSemana,
            turno: ocupacao.slot.turno,
            ocupacoes: [ocupacao],
        })
    })
    return Array.from(grupos.values())
        .map((grupo) => ({
            ...grupo,
            ocupacoes: grupo.ocupacoes.slice().sort((a, b) => (
                (a.situacao === "indisponivel" ? 1 : 0) - (b.situacao === "indisponivel" ? 1 : 0)
                || b.livres - a.livres
                || a.slot.servico.localeCompare(b.slot.servico, "pt-BR")
            )),
        }))
        .sort((a, b) => (
            a.diaSemana - b.diaSemana
            || (a.turno === "morning" ? 0 : 1) - (b.turno === "morning" ? 0 : 1)
        ))
}

export function textoResumoOpcoes(acervo: AcervoEscala, opcoes: OpcaoSalva[], residenteId: string): string {
    const residente = acervo.residentes.find((item) => item.id === residenteId)
    const slots = slotPorId(acervo)
    const linhas = opcoes.map((opcao) => {
        const slot = slots.get(opcao.slotId)
        const mes = acervo.meses.find((item) => item.id === opcao.mesId)
        if (!slot || !mes) return null
        const ocupacao = ocupacaoDoMes(acervo, mes.id).find((item) => item.slot.id === slot.id)
        const vaga = ocupacao ? `${ocupacao.livres} de ${ocupacao.capacidade} vagas livres` : "vaga não conferida"
        const horario = slot.horaInicio ? ` · ${slot.horaInicio}` : ""
        return `${mes.rotulo} · ${slot.servico}${slot.nome !== slot.servico ? ` (${slot.nome})` : ""} — ${rotuloDiaSemana(slot.diaSemana)}, ${rotuloTurno(slot.turno)}${horario} · ${slot.local || "local a confirmar"} · ${vaga}`
    }).filter((linha): linha is string => linha !== null)
    const cabecalho = `Opções de ambulatório${residente ? ` · ${residente.nomeCompleto}` : ""}`
    return [cabecalho, ...linhas.map((linha) => `• ${linha}`)].join("\n")
}

/* ── Requisitos e contadores ─────────────────────────────────────────── */

const AREA_CANONICA: Record<string, string> = {
    "cardio": "Cardiologia",
    "dermato": "Dermatologia",
    "endocrino": "Endocrinologia",
    "gineco": "Ginecologia",
    "hansen": "Hanseníase",
    "orto": "Ortopedia",
    "reumato": "Reumatologia",
    "sm g": "Saúde Mental Geral",
    "sm geral": "Saúde Mental Geral",
    "tele": "Telessaúde",
    "telessaude": "Telessaúde",
    "sm inf": "Saúde Mental Infantil",
    "sm infantil": "Saúde Mental Infantil",
    "sm ad": "Saúde Mental AD",
    "paliativos": "Cuidados Paliativos",
    "cuidados paliativos": "Cuidados Paliativos",
    "pics+cx": "PICS+Cx",
    "pics e cirurgia": "PICS+Cx",
    "ferias": "FÉRIAS",
    "férias": "FÉRIAS",
    "psiqui": "Psiquiatria",
    "psiquiatria": "Psiquiatria",
    "regu": "Regulação",
    "regulacao": "Regulação",
    "geri": "Geriatria",
    "geriatria": "Geriatria",
    "dor": "Dor Crônica",
    "dor cronica": "Dor Crônica",
}

function normalizarTextoArea(valor: string): string {
    return valor
        .trim()
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
}

function chaveArea(valor: string): string {
    const normalizada = normalizarTextoArea(valor)
    const canonica = AREA_CANONICA[normalizada]
    return normalizarTextoArea(canonica || valor)
}

export function normalizarBusca(valor: string): string {
    return valor
        .trim()
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
}

export function slotCombinaBusca(
    slot: Slot,
    alocacoes: Alocacao[],
    residentes: Map<string, Residente>,
    termoNormalizado: string,
): boolean {
    if (!termoNormalizado) return true
    const dia = rotuloDiaSemana(slot.diaSemana)
    const turno = rotuloTurno(slot.turno)
    const partes: string[] = [
        slot.servico,
        slot.nome,
        slot.preceptor || "",
        slot.local || "",
        dia,
        `${dia} ${turno}`,
        turno,
        slot.turno === "morning" ? "m" : "t",
        slot.horaInicio || "",
    ]
    alocacoes.forEach((alocacao) => {
        if (alocacao.observacao) partes.push(alocacao.observacao)
        if (alocacao.nomeBruto) partes.push(alocacao.nomeBruto)
        const residente = alocacao.residenteId ? residentes.get(alocacao.residenteId) : undefined
        if (residente) {
            partes.push(residente.nomeCompleto)
            partes.push(residente.cohort)
        }
    })
    return normalizarBusca(partes.join(" ")).includes(termoNormalizado)
}

export function areaCorresponde(areaDoMes: string, areaRequisito: string): boolean {
    const mes = chaveArea(areaDoMes)
    const req = chaveArea(areaRequisito)
    if (mes === req) return true
    // Conta subtipos do mesmo serviço (ex.: "Endocrinologia - DM1" para requisito Endocrinologia).
    const reqCanonica = normalizarTextoArea(AREA_CANONICA[normalizarTextoArea(areaRequisito)] || areaRequisito)
    const mesNormalizada = normalizarTextoArea(areaDoMes)
    return reqCanonica.length > 0 && (mesNormalizada === reqCanonica || mesNormalizada.startsWith(`${reqCanonica} -`))
}

function servicoEhElegivel(acervo: AcervoEscala, servicoNome: string): boolean {
    const catalogo = acervo.servicos.find((item) => item.nome.trim().toLowerCase() === servicoNome.trim().toLowerCase())
    if (!catalogo) return true
    if (catalogo.obrigatorio === false) return false
    if (catalogo.obrigatorio === true) return true
    // Subserviço sem marcação explícita herda do serviço pai.
    if (catalogo.parentId) {
        const pai = acervo.servicos.find((item) => item.id === catalogo.parentId)
        if (pai?.obrigatorio === false) return false
        if (pai?.obrigatorio === true) return true
    }
    return true
}

function requisitosParaResidente(acervo: AcervoEscala, residente: Residente): Requisito[] {
    return acervo.requisitos
        .slice()
        .sort((a, b) => a.ordem - b.ordem)
        .map((requisito) => {
            if (requisito.chave === "regulation_tele") {
                const area = residente.variante === "caucaia" ? "Telessaúde" : "Regulação"
                return { ...requisito, rotulo: residente.variante === "caucaia" ? "Telessaúde" : "Regulação", areas: [area] }
            }
            return requisito
        })
        .filter((requisito) => requisito.chave !== "pics_surgery" && requisito.chave !== "vacation" && requisito.chave !== "palliative")
}

function areasDoMes(acervo: AcervoEscala, residenteId: string, mesId: string, slots: Map<string, Slot>): string[] {
    const areas: string[] = []
    acervo.alocacoes.forEach((alocacao) => {
        if (alocacao.residenteId !== residenteId || alocacao.mesId !== mesId) return
        const slot = slots.get(alocacao.slotId)
        if (slot && servicoEhElegivel(acervo, slot.servico)) areas.push(slot.servico)
    })
    const status = statusDoResidenteNoMes(acervo, residenteId, mesId)
    if (status) {
        if (status.status === "vacation" || status.status === "vacation_rotation") areas.push("FÉRIAS")
        if (status.status === "pics_surgery") areas.push("PICS+Cx")
        if (status.status === "palliative_care") areas.push("Paliativos")
    }
    return areas
}

export function requisitosDoResidente(acervo: AcervoEscala, residenteId: string): RequisitoDoResidente[] {
    const slots = slotPorId(acervo)
    const meses = acervo.meses.filter(mesNaJanela)
    const residente = acervo.residentes.find((item) => item.id === residenteId)
    const requisitos = residente ? requisitosParaResidente(acervo, residente) : acervo.requisitos.slice().sort((a, b) => a.ordem - b.ordem)
    return requisitos
        .map((requisito) => {
            let feitos = 0
            meses.forEach((mes) => {
                const areas = areasDoMes(acervo, residenteId, mes.id, slots)
                if (areas.some((area) => requisito.areas.some((areaRequisito) => areaCorresponde(area, areaRequisito)))) feitos += 1
            })
            const pendentes = Math.max(requisito.meta - feitos, 0)
            return {
                requisito,
                feitos,
                pendentes,
                concluido: pendentes === 0,
            }
        })
}

export function contadoresDoResidente(acervo: AcervoEscala, residenteId: string): ContadoresResidente {
    const slots = slotPorId(acervo)
    const mesesJanela = new Set(acervo.meses.filter(mesNaJanela).map((mes) => mes.id))
    const contadores: ContadoresResidente = {
        obrigatorios: 0,
        opcionais: 0,
        ferias: 0,
        pics: 0,
        paliativos: 0,
        eletivos: 0,
        licencas: 0,
        imersoes: 0,
    }
    acervo.alocacoes.forEach((alocacao) => {
        if (alocacao.residenteId !== residenteId || !mesesJanela.has(alocacao.mesId)) return
        const slot = slots.get(alocacao.slotId)
        if (!slot) return
        if (slot.tipo === "mandatory") contadores.obrigatorios += 1
        if (slot.tipo === "optional") contadores.opcionais += 1
    })
    acervo.residentesMes.forEach((linha) => {
        if (linha.residenteId !== residenteId || !mesesJanela.has(linha.mesId)) return
        if (linha.status === "vacation" || linha.status === "vacation_rotation") contadores.ferias += 1
        if (linha.status === "pics_surgery") contadores.pics += 1
        if (linha.status === "palliative_care") contadores.paliativos += 1
        if (linha.status === "elective") contadores.eletivos += 1
        if (linha.status === "leave") contadores.licencas += 1
        if (linha.status === "immersion") contadores.imersoes += 1
    })
    return contadores
}

function tipoDoMes(acervo: AcervoEscala, residenteId: string, mes: Mes): TipoMes {
    const alocacoes = alocacoesDoResidenteNoMes(acervo, residenteId, mes.id)
    if (alocacoes.length > 0) return "ambulatorio"
    const status = statusDoResidenteNoMes(acervo, residenteId, mes.id)
    if (!status) return "vazio"
    if (status.status === "rotation") return "divergente"
    if (status.status === "vacation" || status.status === "vacation_rotation") return "ferias"
    if (status.status === "elective") return "eletivo"
    if (status.status === "pics_surgery") return "pics"
    if (status.status === "palliative_care") return "paliativos"
    if (status.status === "immersion") return "imersao"
    if (status.status === "leave") return "licenca"
    return "vazio"
}

export function timelineDoResidente(acervo: AcervoEscala, residenteId: string): ItemTimeline[] {
    const slots = slotPorId(acervo)
    return acervo.meses
        .filter(mesNaJanela)
        .sort(compararMeses)
        .map((mes) => {
            const alocacoes = alocacoesDoResidenteNoMes(acervo, residenteId, mes.id)
            const status = statusDoResidenteNoMes(acervo, residenteId, mes.id)
            const tipo = tipoDoMes(acervo, residenteId, mes)
            let detalhe = ""
            if (alocacoes.length > 0) {
                detalhe = alocacoes
                    .map((alocacao) => slots.get(alocacao.slotId)?.servico || "")
                    .filter((nome) => nome.length > 0)
                    .join(" + ")
            } else if (status) {
                detalhe = status.textoOrigem || STATUS_ROTULO[status.status]
            }
            return { mes, tipo, detalhe, alocacoes, status }
        })
}

export function pendenciasPorRequisito(acervo: AcervoEscala): PendenciaRequisito[] {
    const elegiveis = acervo.residentes.filter((residente) => (
        residente.ativo && (residente.cohort === "R1" || residente.cohort === "R2")
    ))
    const porRequisito = new Map<string, Residente[]>()
    acervo.requisitos.forEach((requisito) => porRequisito.set(requisito.id, []))
    elegiveis.forEach((residente) => {
        requisitosDoResidente(acervo, residente.id).forEach((linha) => {
            if (linha.concluido) return
            const atuais = porRequisito.get(linha.requisito.id)
            if (atuais) atuais.push(residente)
        })
    })
    return acervo.requisitos
        .slice()
        .sort((a, b) => a.ordem - b.ordem)
        .map((requisito) => ({
            requisito,
            residentes: (porRequisito.get(requisito.id) || []).sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR")),
        }))
}

export function resumoControle(acervo: AcervoEscala): ResumoControle {
    const elegiveis = acervo.residentes.filter((residente) => (
        residente.ativo && (residente.cohort === "R1" || residente.cohort === "R2")
    ))
    const pendencias = pendenciasPorRequisito(acervo)
    const comPendencia = new Set<string>()
    pendencias.forEach((grupo) => grupo.residentes.forEach((residente) => comPendencia.add(residente.id)))
    return {
        total: elegiveis.length,
        comPendencia: comPendencia.size,
        semPendencia: elegiveis.length - comPendencia.size,
        pendencias,
    }
}

export function pendenciasDoResidente(acervo: AcervoEscala, residenteId: string): string[] {
    return requisitosDoResidente(acervo, residenteId)
        .filter((linha) => !linha.concluido)
        .map((linha) => linha.requisito.rotulo)
}

/* ── Avisos de alocação (coordenação) ────────────────────────────────── */

export function avisosDeAlocacao(acervo: AcervoEscala, residenteId: string, slotId: string, mesId: string): string[] {
    const avisos: string[] = []
    const mes = acervo.meses.find((item) => item.id === mesId)
    const slot = acervo.slots.find((item) => item.id === slotId)
    const residente = acervo.residentes.find((item) => item.id === residenteId)
    if (!mes || !slot || !residente) return avisos
    if (mes.estado === "closed") avisos.push("O mês está fechado para alterações.")
    if (!slot.ativo) avisos.push("O ambulatório está inativo.")
    const estadoSlot = estadoDoSlotNoMes(acervo, slotId, mesId)
    if (estadoSlot === "closed") avisos.push("O ambulatório está indisponível neste mês.")
    const ocupacao = ocupacaoDoMes(acervo, mesId).find((item) => item.slot.id === slotId)
    if (ocupacao && ocupacao.livres === 0) avisos.push("A capacidade do ambulatório já está completa.")
    const status = statusDoResidenteNoMes(acervo, residenteId, mesId)
    if (status && status.status !== "rotation" && status.status !== "vacation_rotation" && status.status !== "unregistered") {
        avisos.push(`Residente está com status "${STATUS_ROTULO[status.status]}" neste mês.`)
    }
    const doMes = alocacoesDoResidenteNoMes(acervo, residenteId, mesId)
    const mesmoTurno = doMes
        .map((alocacao) => acervo.slots.find((item) => item.id === alocacao.slotId))
        .find((item) => item && item.diaSemana === slot.diaSemana && item.turno === slot.turno)
    if (mesmoTurno) avisos.push(`Já existe alocação no mesmo turno: ${mesmoTurno.servico}.`)
    if (doMes.length > 0 && residente.variante !== "taua") {
        avisos.push("Residente já tem ambulatório neste mês; a exceção de duas alocações é só para o grupo Tauá.")
    }
    return avisos
}

export function podeAprovarTroca(acervo: AcervoEscala, pedido: PedidoTroca): boolean {
    if (pedido.estado !== "pending") return false
    const ocupacao = ocupacaoDoMes(acervo, pedido.mesId).find((item) => item.slot.id === pedido.slotDesejadoId)
    if (!ocupacao) return false
    if (ocupacao.situacao === "indisponivel") return false
    if (ocupacao.livres > 0) return true
    const atual = acervo.alocacoes.find((alocacao) => alocacao.id === pedido.alocacaoAtualId)
    return Boolean(atual && atual.slotId === pedido.slotDesejadoId)
}

export function rotuloTipo(tipo: TipoServico): string {
    return TIPO_ROTULO[tipo]
}

export function rotuloStatus(status: StatusResidente): string {
    return STATUS_ROTULO[status]
}

export function descricaoPedido(acervo: AcervoEscala, pedido: PedidoTroca): string {
    const slot = acervo.slots.find((item) => item.id === pedido.slotDesejadoId)
    const mes = acervo.meses.find((item) => item.id === pedido.mesId)
    if (!slot || !mes) return ""
    return `${mes.rotulo} · ${slot.servico} · ${rotuloDiaSemana(slot.diaSemana)}, ${rotuloTurno(slot.turno)}`
}
