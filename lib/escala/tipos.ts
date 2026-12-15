/* ── tipos.ts ──────────────────────────────────────────────────────────
   Modelo de domínio da escala ambulatorial (MFC-CE), espelhando o schema
   Postgres/Supabase em supabase/escala/schema.sql. O componente nunca fala
   com o banco diretamente: ele consome um AcervoEscala já normalizado.

   Regra de nomenclatura: nomes completos de residentes e de ambulatórios
   são canônicos. Abreviações das planilhas vivem só em `textoOrigem`.
   ──────────────────────────────────────────────────────────────────── */

export type Cohort = "R1" | "R2" | "R3" | "graduated" | "inactive"
export type Variante = "fortaleza" | "caucaia" | "taua"
export type Turno = "morning" | "afternoon"
export type EstadoMes = "open" | "closed"
export type EstadoSlotMes = "open" | "closed"
export type TipoServico = "mandatory" | "optional"
export type EstadoTroca = "pending" | "approved" | "rejected" | "cancelled"

export type StatusResidente =
    | "rotation"
    | "vacation"
    | "vacation_rotation"
    | "elective"
    | "pics_surgery"
    | "immersion"
    | "palliative_care"
    | "leave"
    | "unregistered"

export interface Residente {
    id: string
    codigo: string | null
    nomeCompleto: string
    cohort: Cohort
    variante: Variante
    cidade: string | null
    ativo: boolean
    planilhaOrigem: string | null
}

export interface Mes {
    id: string
    ano: number
    mes: number
    rotulo: string
    estado: EstadoMes
}

export interface Slot {
    id: string
    servico: string
    tipo: TipoServico
    nome: string
    diaSemana: number
    turno: Turno
    horaInicio: string | null
    local: string | null
    preceptor: string | null
    capacidade: number
    obrigatorio: boolean | null
    ativo: boolean
}

export const PALETA_CATALOGO = [
    { claro: "#2563eb", escuro: "#60a5fa" },
    { claro: "#0891b2", escuro: "#22d3ee" },
    { claro: "#0d9488", escuro: "#2dd4bf" },
    { claro: "#16a34a", escuro: "#4ade80" },
    { claro: "#65a30d", escuro: "#a3e635" },
    { claro: "#ca8a04", escuro: "#facc15" },
    { claro: "#ea580c", escuro: "#fb923c" },
    { claro: "#dc2626", escuro: "#f87171" },
    { claro: "#db2777", escuro: "#f472b6" },
    { claro: "#9333ea", escuro: "#c4b5fd" },
    { claro: "#7c3aed", escuro: "#a78bfa" },
    { claro: "#475569", escuro: "#94a3b8" },
] as const

export interface CatalogoItem {
    id: string
    nome: string
    cor: string
    ativo: boolean
    parentId: string | null
    obrigatorio: boolean | null
    contaRequisito: boolean
}

export interface SlotMes {
    slotId: string
    mesId: string
    estado: EstadoSlotMes
    capacidadeSubstituida: number | null
}

export interface Alocacao {
    id: string
    residenteId: string | null
    slotId: string
    mesId: string
    nomeBruto: string | null
    origem: string
    observacao: string | null
}

export interface ResidenteMes {
    residenteId: string
    mesId: string
    status: StatusResidente
    textoOrigem: string | null
    textoControle: string | null
}

export interface Requisito {
    id: string
    chave: string
    rotulo: string
    meta: number
    ordem: number
    areas: string[]
}

export interface PedidoTroca {
    id: string
    residenteId: string
    mesId: string
    alocacaoAtualId: string | null
    slotDesejadoId: string
    justificativa: string
    estado: EstadoTroca
    notaDecisao: string
    criadoEm: string
    decididoEm: string | null
}

export interface OpcaoSalva {
    residenteId: string
    slotId: string
    mesId: string
}

export interface RegistroAuditoria {
    id: string
    ator: string
    acao: string
    entidade: string
    entidadeId: string
    detalhe: string
    criadoEm: string
}

export interface AcervoEscala {
    fonte: "supabase"
    residentes: Residente[]
    meses: Mes[]
    slots: Slot[]
    slotsMes: SlotMes[]
    servicos: CatalogoItem[]
    locais: CatalogoItem[]
    alocacoes: Alocacao[]
    residentesMes: ResidenteMes[]
    requisitos: Requisito[]
    pedidos: PedidoTroca[]
    auditoria: RegistroAuditoria[]
}

/* ── Rótulos ─────────────────────────────────────────────────────────── */

export const DIAS_SEMANA = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"] as const

export const TURNO_ROTULO: Record<Turno, string> = {
    morning: "manhã",
    afternoon: "tarde",
}

export const STATUS_ROTULO: Record<StatusResidente, string> = {
    rotation: "Rotação",
    vacation: "Férias",
    vacation_rotation: "Férias + rotação",
    elective: "Eletivo",
    pics_surgery: "PICS / cirurgia",
    immersion: "Imersão",
    palliative_care: "Cuidados paliativos",
    leave: "Licença",
    unregistered: "Sem registro",
}

export const STATUS_EXPLICACAO: Record<StatusResidente, string> = {
    rotation: "Residente alocado em um ambulatório neste mês.",
    vacation: "Mês de férias, sem ambulatório.",
    vacation_rotation: "Férias combinadas com uma rotação no mesmo mês.",
    elective: "Atividade eletiva fora da escala ambulatorial.",
    pics_surgery: "Programa de imersão em cuidados e cirurgia ambulatorial.",
    immersion: "Imersão em serviço ou pesquisa.",
    palliative_care: "Rotação em cuidados paliativos.",
    leave: "Licença (maternidade ou outro afastamento).",
    unregistered: "Ainda sem registro na planilha de origem.",
}

export const TIPO_ROTULO: Record<TipoServico, string> = {
    mandatory: "Obrigatório",
    optional: "Opcional",
}

export const COHORT_ROTULO: Record<Cohort, string> = {
    R1: "R1",
    R2: "R2",
    R3: "R3",
    graduated: "Formado",
    inactive: "Inativo",
}

export const TROCA_ROTULO: Record<EstadoTroca, string> = {
    pending: "Pendente",
    approved: "Aprovada",
    rejected: "Recusada",
    cancelled: "Cancelada",
}

/* ── Janela de requisitos ────────────────────────────────────────────── */

export const JANELA_INICIO = { ano: 2025, mes: 3 }
export const JANELA_FIM = { ano: 2027, mes: 2 }

function indiceAnoMes(ano: number, mes: number): number {
    return ano * 12 + (mes - 1)
}

export function mesNaJanela(mes: Mes): boolean {
    const indice = indiceAnoMes(mes.ano, mes.mes)
    return indice >= indiceAnoMes(JANELA_INICIO.ano, JANELA_INICIO.mes)
        && indice <= indiceAnoMes(JANELA_FIM.ano, JANELA_FIM.mes)
}

export function chaveMes(mes: Mes): string {
    return `${mes.ano}-${mes.mes}`
}

export function compararMeses(a: Mes, b: Mes): number {
    return indiceAnoMes(a.ano, a.mes) - indiceAnoMes(b.ano, b.mes)
}

export function anoResidencia(mes: Mes): boolean {
    return mes.ano > 2026 || (mes.ano === 2026 && mes.mes >= 3)
}

export function somarMes(mes: Mes, delta: number): Mes {
    const total = indiceAnoMes(mes.ano, mes.mes) + delta
    const ano = Math.floor(total / 12)
    const numero = (total % 12) + 1
    return { ...mes, ano, mes: numero, rotulo: `${MESES_PT[numero - 1]}/${String(ano).slice(2)}` }
}

export const MESES_PT = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
]

export function rotuloDiaSemana(dia: number): string {
    return DIAS_SEMANA[dia - 1] || ""
}

export function rotuloTurno(turno: Turno): string {
    return TURNO_ROTULO[turno]
}

export function nomeCurto(nome: string): string {
    const partes = nome.trim().split(/\s+/).filter(Boolean)
    if (partes.length <= 2) return partes.join(" ")
    return `${partes[0]} ${partes[partes.length - 1]}`
}

export function nomeResidenteLista(residente: Residente, residentes: Residente[]): string {
    const partes = residente.nomeCompleto.trim().split(/\s+/).filter((parte) => Boolean(parte) && parte.toLocaleLowerCase("pt-BR") !== "de")
    const mesmaTurma = residentes.filter((item) => item.cohort === residente.cohort)
    let quantidadePartes = Math.min(2, partes.length)
    while (quantidadePartes < partes.length) {
        const prefixo = partes.slice(0, quantidadePartes).join(" ").toLocaleLowerCase("pt-BR")
        const duplicado = mesmaTurma.some((item) => item.id !== residente.id
            && item.nomeCompleto.trim().split(/\s+/).filter((parte) => Boolean(parte) && parte.toLocaleLowerCase("pt-BR") !== "de").slice(0, quantidadePartes).join(" ").toLocaleLowerCase("pt-BR") === prefixo)
        if (!duplicado) break
        quantidadePartes += 1
    }
    return `${partes.slice(0, quantidadePartes).join(" ")} (${COHORT_ROTULO[residente.cohort]})`
}

export const LIMITE_CARACTERES_JUSTIFICATIVA = 400
