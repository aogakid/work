import * as React from "react"
import type { ComponentType, ForwardRefExoticComponent, RefAttributes } from "react"

/* ── Types ────────────────────────────────────────────────────────── */

export interface CompanionActions {
    getOutput(groupId: string): string | null
    reset(): void
}

export type CompanionRef = CompanionActions

export interface OutputGroup {
    id: string
    label: string
    targetSection: "subjetivo" | "objetivo" | "avaliacao" | "plano"
}

export interface CompanionConfig {
    id: string
    label: string
    component: ForwardRefExoticComponent<RefAttributes<CompanionActions>>
    outputGroups: OutputGroup[]
    placement?: "after-subjetivo" | "after-objetivo" | "after-plano" | "none"
    when?: (ctx: ContextoPaciente) => boolean
}

/* ── Registry ─────────────────────────────────────────────────────── */
/*
 * Ferramentas como companions só montam quando o painel abre, então o
 * código delas é baixado sob demanda (chunk próprio por ferramenta).
 * Antes o import estático daqui colocava TODAS no bundle inicial de
 * qualquer página do site — inclusive a home, que não usa nenhuma.
 * O wrapper repassa a ref (getOutput/reset) pro componente real assim
 * que ele carrega; falha de download cai no CompanionErrorBoundary.
 */
type CompanionComponent = ForwardRefExoticComponent<RefAttributes<CompanionActions>>

function preguicoso(
    loader: () => Promise<{ default: ComponentType<RefAttributes<CompanionActions>> }>
): CompanionComponent {
    const Lazy = React.lazy(loader)
    const Wrapper = React.forwardRef<CompanionActions>(function CompanionPreguicoso(_props, ref) {
        return React.createElement(
            React.Suspense,
            {
                fallback: React.createElement(
                    "div",
                    { "aria-busy": true, style: { padding: 16, fontSize: 13, color: "var(--text-muted)" } },
                    "Carregando…"
                ),
            },
            React.createElement(Lazy, { ref })
        )
    })
    return Wrapper
}

const CalculadoraPREVENT = preguicoso(() => import("../ui/escores_ui"))
const PuericulturaUI = preguicoso(() => import("../ui/puericultura_ui"))
const CalculadoraGestacional = preguicoso(() => import("../ui/prenatal_ui"))
const ExamesUI = preguicoso(() => import("../ui/exames_ui"))
const RastreiosPreventivos = preguicoso(() => import("../ui/rastreios_ui"))
const GeriatriaUI = preguicoso(() => import("../ui/geriatria_ui"))
const PsiquiatriaUI = preguicoso(() => import("../ui/psiquiatria_ui"))
const EncaminhaUI = preguicoso(() => import("../ui/encaminha_ui"))
import EncaminharBlocoUI from "../ui/encaminhar_bloco_ui"
const AgendaCompanion = preguicoso(() => import("./agenda-companion"))
const OrientacoesUI = preguicoso(() => import("../ui/orientacoes_ui"))
const ImpressosUI = preguicoso(() => import("../ui/impressos_ui"))
import { CONTEXTO_VAZIO, type ContextoPaciente } from "../../lib/contexto-paciente"

/* ── Visibility rules driven by the Identificação form ────────────── */
const ctxSeguro = (ctx: ContextoPaciente | undefined) => ctx || CONTEXTO_VAZIO
const idadeMinima = (ctx: ContextoPaciente | undefined, min: number) => {
    const c = ctxSeguro(ctx)
    return c.idade === null || c.idade >= min
}
const idadeMaxima = (ctx: ContextoPaciente | undefined, max: number) => {
    const c = ctxSeguro(ctx)
    return c.idade === null || c.idade < max
}
const idadeAcima = (ctx: ContextoPaciente | undefined, min: number) => {
    const idade = ctxSeguro(ctx).idade
    return idade === null || idade > min
}
const somenteFeminino = (ctx: ContextoPaciente | undefined) => {
    const sexo = ctxSeguro(ctx).sexo
    return sexo === "" || sexo === "F"
}

export const COMPANIONS: CompanionConfig[] = [
    {
        id: "escores",
        label: "Escores",
        component: CalculadoraPREVENT,
        outputGroups: [
            { id: "risco", label: "PREVENT", targetSection: "objetivo" },
            { id: "ipss", label: "IPSS", targetSection: "objetivo" },
            { id: "gad7", label: "GAD-7", targetSection: "objetivo" },
            { id: "phq9", label: "PHQ-9", targetSection: "objetivo" },
            { id: "audit", label: "AUDIT", targetSection: "objetivo" },
            { id: "fagerstrom", label: "Fagerström", targetSection: "objetivo" },
            { id: "tabagismo", label: "Tabagismo", targetSection: "avaliacao" },
            { id: "carga", label: "Carga tabágica", targetSection: "subjetivo" },
        ],
        placement: "after-objetivo",
    },
    {
        id: "exames",
        label: "Exames",
        component: ExamesUI,
        outputGroups: [
            { id: "todos", label: "lab", targetSection: "objetivo" },
            { id: "ampa", label: "AMPA", targetSection: "objetivo" },
            { id: "glicemia", label: "Glicemia", targetSection: "objetivo" },
        ],
        placement: "after-objetivo",
    },
    {
        id: "geriatria",
        label: "Geriatria",
        component: GeriatriaUI,
        outputGroups: [
            { id: "tudo", label: "avaliação", targetSection: "subjetivo" },
            { id: "ivcf20", label: "IVCF-20", targetSection: "objetivo" },
            { id: "katzlawton", label: "Katz/Lawton", targetSection: "objetivo" },
            { id: "cage", label: "CAGE", targetSection: "objetivo" },
            { id: "gds15", label: "GDS-15", targetSection: "objetivo" },
            { id: "cfs", label: "CFS", targetSection: "objetivo" },
            { id: "cdr", label: "CDR", targetSection: "objetivo" },
        ],
        placement: "after-objetivo",
        when: (ctx) => idadeMinima(ctx, 60),
    },
    {
        id: "psiquiatria",
        label: "Exame mental",
        component: PsiquiatriaUI,
        outputGroups: [
            { id: "tudo", label: "exame do estado mental", targetSection: "objetivo" },
        ],
        placement: "after-objetivo",
    },
    {
        id: "puericultura",
        label: "Puericultura",
        component: PuericulturaUI,
        outputGroups: [
            { id: "resultado", label: "resultado", targetSection: "objetivo" },
            { id: "mchat", label: "M-CHAT-R", targetSection: "objetivo" },
        ],
        placement: "after-objetivo",
        when: (ctx) => idadeMaxima(ctx, 20),
    },
    {
        id: "prenatal",
        label: "Pré-natal",
        component: CalculadoraGestacional,
        outputGroups: [
            { id: "ig_dpp", label: "IG + DPP", targetSection: "avaliacao" },
            { id: "risco", label: "Risco gestacional (MS)", targetSection: "avaliacao" },
        ],
        placement: "after-objetivo",
        when: (ctx) => somenteFeminino(ctx) && idadeAcima(ctx, 14),
    },
    {
        id: "rastreios",
        label: "Rastreios",
        component: RastreiosPreventivos,
        outputGroups: [],
        placement: "after-objetivo",
    },
    {
        id: "encaminha",
        label: "Encaminha",
        component: EncaminhaUI,
        outputGroups: [
            { id: "texto", label: "encaminhamento", targetSection: "plano" },
        ],
        placement: "after-plano",
        when: () => false,
    },
    {
        id: "encaminhar",
        label: "Encaminhar",
        component: EncaminharBlocoUI,
        /* Sem outputGroup de propósito: o encaminhamento gerado é copiado,
           nunca inserido no bloco. */
        outputGroups: [],
        placement: "after-plano",
    },
    {
        id: "agenda",
        label: "Agendar",
        component: AgendaCompanion,
        outputGroups: [],
        placement: "after-plano",
    },
    {
        id: "orientacoes",
        label: "Orientações",
        component: OrientacoesUI,
        /* Só impressão (PDF) e cópia (md) — nada vai para o bloco. */
        outputGroups: [],
        placement: "after-plano",
    },
    {
        id: "impressos",
        label: "Impressos",
        component: ImpressosUI,
        outputGroups: [],
        placement: "after-plano",
    },
]
