/* ── supabase.ts ───────────────────────────────────────────────────────
   Leitura do acervo real no Supabase. O schema e o seed estão em
   supabase/escala/ e vivem no schema `escala` do projeto do calendário
   (não no `public`), seguindo o mesmo padrão de lib/calendar-supabase.ts:
   variável de ambiente opcional; em preview isolado, usa a URL e a chave
   publishable públicas do mesmo projeto Supabase.

   A leitura é pública (RLS de select para dados de escala). O Supabase é a
   única fonte do acervo: falhas de conexão são exibidas no painel, sem
   substituir o conteúdo por dados empacotados no cliente.
   ──────────────────────────────────────────────────────────────────── */

import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type {
    AcervoEscala,
    Alocacao,
    Cohort,
    EstadoMes,
    EstadoSlotMes,
    EstadoTroca,
    Mes,
    PedidoTroca,
    RegistroAuditoria,
    Requisito,
    Residente,
    ResidenteMes,
    Slot,
    SlotMes,
    StatusResidente,
    TipoServico,
    Turno,
    Variante,
} from "./tipos"

interface LinhaResidente {
    id: string
    codigo: string | null
    full_name: string
    cohort: Cohort
    variant: Variante
    city: string | null
    active: boolean
    source_sheet: string | null
}

interface LinhaMes {
    id: string
    year: number
    month: number
    label_pt: string
    state: EstadoMes
}

interface LinhaSlot {
    id: string
    service_name: string
    kind: TipoServico
    name: string
    weekday: number
    shift: Turno
    start_time: string | null
    location: string | null
    preceptor: string | null
    capacity: number
    mandatory: boolean | null
    active: boolean
}

interface LinhaSlotMes {
    slot_id: string
    month_id: string
    state: EstadoSlotMes
    capacity_override: number | null
}

interface LinhaAlocacao {
    id: string
    resident_id: string | null
    slot_id: string
    month_id: string
    raw_name: string | null
    source: string
    observation: string | null
}

interface LinhaResidenteMes {
    resident_id: string
    month_id: string
    status: StatusResidente
    source_text: string | null
    controle_text: string | null
}

interface LinhaRequisito {
    id: string
    key: string
    label_pt: string
    required_count: number
    sort_order: number
}

interface LinhaRequisitoArea {
    requirement_id: string
    area: string
}

interface LinhaPedido {
    id: string
    resident_id: string
    month_id: string
    current_allocation_id: string | null
    desired_slot_id: string
    justification: string | null
    state: EstadoTroca
    decision_note: string | null
    created_at: string
    decided_at: string | null
}

interface LinhaCatalogo {
    id: string
    name: string
    color: string
    active: boolean
    parent_id: string | null
    mandatory: boolean | null
    counts_for_requirement: boolean
}

interface LinhaAuditoria {
    id: number
    action: string
    entity: string
    entity_id: string | null
    before: unknown
    after: unknown
    created_at: string
}

interface DadosAuditoria {
    detalhe?: string
    ator?: string
}

const ESCALA_SUPABASE_URL =
    (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_ESCALA_SUPABASE_URL) ||
    "https://ncbheiqtybxptfdtikut.supabase.co"
const ESCALA_SUPABASE_PUBLISHABLE_KEY =
    (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_ESCALA_SUPABASE_KEY) ||
    "sb_publishable_zWllddt4rUrbZNQqj2U9aQ_TmOEJu87"

function urlConfigurada(): string {
    return ESCALA_SUPABASE_URL
}

function chaveConfigurada(): string {
    return ESCALA_SUPABASE_PUBLISHABLE_KEY
}

export interface PerfilEscala {
    id: string
    role: string
    nomeExibicao: string | null
}

export interface DadosEscritaResidente {
    nomeCompleto: string
    cohort: string
    variante: string
    cidade: string
}

export interface DadosEscritaSlot {
    servico: string
    serviceId?: string | null
    tipo: string
    nome: string
    diaSemana: number
    turno: string
    horaInicio: string
    local: string
    locationId?: string | null
    preceptor: string
    capacidade: number
}

const DOMINIO_LOGIN = "@aoga.app"

function traduzirErroAuth(mensagem: string): string {
    if (mensagem.includes("Password should be at least 6 characters")) return "A senha deve ter pelo menos 6 caracteres."
    if (mensagem.includes("Invalid login credentials")) return "Usuário ou senha inválidos."
    if (mensagem.includes("User already registered")) return "Usuário já registrado."
    if (mensagem.includes("Email not confirmed")) return "Confirmação de e-mail pendente no projeto."
    return mensagem
}

export function emailDeUsuario(usuario: string): string {
    return `${usuario.trim().toLowerCase()}${DOMINIO_LOGIN}`
}

export async function entrarComUsuario(usuario: string, senha: string): Promise<string | null> {
    const banco = cliente()
    if (!banco) return "Supabase não configurado."
    const nome = usuario.trim().toLowerCase()
    if (!nome) return "Informe o usuário."
    if (senha.length < 6) return "A senha deve ter pelo menos 6 caracteres."
    const email = emailDeUsuario(nome)
    const entrada = await banco.auth.signInWithPassword({ email, password: senha })
    if (!entrada.error) return null
    if (entrada.error.message.includes("Invalid login credentials")) return "Usuário ou senha incorretos."
    return traduzirErroAuth(entrada.error.message)
}

export async function sairEscala(): Promise<void> {
    const banco = cliente()
    if (banco) await banco.auth.signOut()
}

export async function perfilAtual(): Promise<PerfilEscala | null> {
    const banco = cliente()
    if (!banco) return null
    const sessao = await banco.auth.getUser()
    if (!sessao.data.user) return null
    const consulta = await banco.schema("escala").from("profiles").select("id, role, display_name").eq("id", sessao.data.user.id).maybeSingle()
    if (consulta.error || !consulta.data) return null
    return {
        id: consulta.data.id,
        role: consulta.data.role,
        nomeExibicao: consulta.data.display_name || sessao.data.user.email?.split("@")[0] || null,
    }
}

export async function criarResidenteSupabase(id: string, dados: DadosEscritaResidente): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("residents").insert({
        id,
        full_name: dados.nomeCompleto,
        cohort: dados.cohort,
        variant: dados.variante,
        city: dados.cidade || null,
        active: true,
    })
    return !result.error
}

export async function atualizarResidenteSupabase(id: string, dados: DadosEscritaResidente): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("residents").update({
        full_name: dados.nomeCompleto,
        cohort: dados.cohort,
        variant: dados.variante,
        city: dados.cidade || null,
        updated_at: new Date().toISOString(),
    }).eq("id", id)
    return !result.error
}

export async function criarSlotSupabase(id: string, dados: DadosEscritaSlot): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("slots").insert({
        id,
        service_name: dados.servico,
        service_id: dados.serviceId ?? null,
        area: dados.servico,
        kind: dados.tipo,
        name: dados.nome,
        weekday: dados.diaSemana,
        shift: dados.turno,
        start_time: dados.horaInicio || null,
        location: dados.local || null,
        location_id: dados.locationId ?? null,
        preceptor: dados.preceptor || null,
        capacity: dados.capacidade,
        mandatory: dados.tipo === "mandatory",
        active: true,
    })
    return !result.error
}

export async function atualizarSlotSupabase(id: string, dados: DadosEscritaSlot): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("slots").update({
        service_name: dados.servico,
        service_id: dados.serviceId ?? null,
        area: dados.servico,
        kind: dados.tipo,
        name: dados.nome,
        weekday: dados.diaSemana,
        shift: dados.turno,
        start_time: dados.horaInicio || null,
        location: dados.local || null,
        location_id: dados.locationId ?? null,
        preceptor: dados.preceptor || null,
        capacity: dados.capacidade,
        mandatory: dados.tipo === "mandatory",
    }).eq("id", id)
    return !result.error
}

export async function criarAlocacaoSupabase(id: string, residenteId: string, slotId: string, mesId: string, origem: string, observacao: string | null = null): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("allocations").insert({
        id,
        resident_id: residenteId,
        slot_id: slotId,
        month_id: mesId,
        source: origem,
        observation: observacao,
    })
    return !result.error
}

export async function atualizarObservacaoAlocacaoSupabase(id: string, observacao: string | null): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("allocations").update({ observation: observacao }).eq("id", id)
    return !result.error
}

export async function removerAlocacaoSupabase(id: string): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("allocations").delete().eq("id", id)
    return !result.error
}

export async function atribuirAlocacaoSupabase(id: string, residenteId: string): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("allocations").update({
        resident_id: residenteId,
        raw_name: null,
        source: "coordenacao",
    }).eq("id", id)
    return !result.error
}

export async function atribuirNomePlanilhaEmMassaSupabase(nomeBruto: string, residenteId: string): Promise<{ quantidade: number | null; erro: string | null }> {
    const banco = cliente()
    if (!banco) return { quantidade: null, erro: "Supabase indisponível." }
    const resultado = await banco.schema("escala").rpc("atribuir_nome_planilha_em_massa", {
        p_raw_name: nomeBruto,
        p_resident_id: residenteId,
    })
    if (resultado.error) return { quantidade: null, erro: resultado.error.message }
    return { quantidade: typeof resultado.data === "number" ? resultado.data : null, erro: null }
}

export async function atualizarMesSupabase(mesId: string, estado: "open" | "closed"): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("months").update({ state: estado }).eq("id", mesId)
    return !result.error
}

export async function atualizarSlotMesSupabase(slotId: string, mesId: string, estado: "open" | "closed"): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("slot_months").upsert({
        slot_id: slotId,
        month_id: mesId,
        state: estado,
    }, { onConflict: "slot_id,month_id" })
    return !result.error
}

export async function atualizarStatusSupabase(residenteId: string, mesId: string, status: string, texto: string | null): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("resident_months").upsert({
        resident_id: residenteId,
        month_id: mesId,
        status,
        source_text: texto,
    }, { onConflict: "resident_id,month_id" })
    return !result.error
}

export async function criarTrocaSupabase(dados: {
    id: string
    residenteId: string
    mesId: string
    alocacaoAtualId: string | null
    slotDesejadoId: string
    justificativa: string
}): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("swap_requests").insert({
        id: dados.id,
        resident_id: dados.residenteId,
        month_id: dados.mesId,
        current_allocation_id: dados.alocacaoAtualId,
        desired_slot_id: dados.slotDesejadoId,
        justification: dados.justificativa,
        state: "pending",
    })
    return !result.error
}

export async function atualizarTrocaSupabase(id: string, estado: "approved" | "rejected", nota: string): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const { data: { session } } = await banco.auth.getSession()
    const result = await banco.schema("escala").from("swap_requests").update({
        state: estado,
        decision_note: nota,
        decided_by: session?.user?.id ?? null,
        decided_at: new Date().toISOString(),
    }).eq("id", id)
    return !result.error
}

export async function criarServicoCatalogoSupabase(dados: { id: string; nome: string; cor: string; parentId: string | null; obrigatorio: boolean | null; contaRequisito: boolean }): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const resultado = await banco.schema("escala").from("services").insert({
        id: dados.id,
        name: dados.nome,
        color: dados.cor,
        active: true,
        parent_id: dados.parentId,
        mandatory: dados.obrigatorio,
        counts_for_requirement: dados.contaRequisito,
    })
    return !resultado.error
}

export async function editarServicoCatalogoSupabase(id: string, dados: { nome: string; cor: string; parentId: string | null; obrigatorio: boolean | null; contaRequisito: boolean }): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const result = await banco.schema("escala").from("services").update({
        name: dados.nome,
        color: dados.cor,
        parent_id: dados.parentId,
        mandatory: dados.obrigatorio,
        counts_for_requirement: dados.contaRequisito,
    }).eq("id", id)
    return !result.error
}

export async function registrarAuditoriaSupabase(ator: string, acao: string, entidade: string, entidadeId: string, detalhe: string): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const { data: { session } } = await banco.auth.getSession()
    if (!session) return false
    const result = await banco.schema("escala").from("audit_log").insert({
        actor_id: session.user.id,
        action: acao,
        entity: entidade,
        entity_id: entidadeId || null,
        after: { detalhe, ator },
    })
    return !result.error
}

export async function salvarCatalogoSupabase(tipo: "servico" | "local", id: string, nome: string, cor: string, fundirId: string | null): Promise<boolean> {
    const banco = cliente()
    if (!banco) return false
    const resultado = await banco.schema("escala").rpc("merge_catalog_item", {
        p_tipo: tipo,
        p_keep: id,
        p_drop: fundirId,
        p_name: nome,
        p_color: cor,
    })
    return !resultado.error
}


export function temConfiguracaoSupabase(): boolean {
    return Boolean(urlConfigurada() && chaveConfigurada())
}

let clienteCache: SupabaseClient | null = null

function cliente() {
    if (clienteCache) return clienteCache
    const url = urlConfigurada()
    const chave = chaveConfigurada()
    if (!url || !chave) return null
    try {
        clienteCache = createClient(url, chave)
    } catch {
        return null
    }
    return clienteCache
}

function horaCurta(hora: string | null): string | null {
    if (!hora) return null
    return hora.slice(0, 5)
}

function detalheAuditoria(valor: unknown): string {
    if (valor === null || valor === undefined) return ""
    if (typeof valor === "string") return valor
    if (typeof valor === "object" && "detalhe" in valor && typeof (valor as { detalhe: unknown }).detalhe === "string") {
        return (valor as { detalhe: string }).detalhe
    }
    try {
        const texto = JSON.stringify(valor)
        return texto.length > 240 ? `${texto.slice(0, 237)}…` : texto
    } catch {
        return ""
    }
}

function atorAuditoria(valor: unknown): string | null {
    if (!valor || typeof valor !== "object" || !("ator" in valor)) return null
    const ator = (valor as DadosAuditoria).ator
    return typeof ator === "string" && ator.trim() ? ator : null
}

const TAMANHO_PAGINA = 1000

async function buscarTodasPaginas<T>(
    buscarPagina: (inicio: number, fim: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<{ data: T[] | null; error: unknown }> {
    const todas: T[] = []
    let inicio = 0
    while (true) {
        const fim = inicio + TAMANHO_PAGINA - 1
        const resposta = await buscarPagina(inicio, fim)
        if (resposta.error) return { data: null, error: resposta.error }
        const lote = resposta.data || []
        todas.push(...lote)
        if (lote.length < TAMANHO_PAGINA) break
        inicio += TAMANHO_PAGINA
    }
    return { data: todas, error: null }
}

export async function carregarAcervoSupabase(): Promise<AcervoEscala | null> {
    const banco = cliente()
    if (!banco) return null
    const escala = banco.schema("escala")
    try {
        const [residentes, meses, slots, slotsMes, alocacoes, residentesMes, requisitos, areas, pedidos, auditoria, servicos, locais] = await Promise.all([
            escala.from("residents").select("*"),
            escala.from("months").select("*"),
            escala.from("slots").select("*"),
            escala.from("slot_months").select("*"),
            buscarTodasPaginas<LinhaAlocacao>((inicio, fim) => (
                escala.from("allocations").select("*").order("id", { ascending: true }).range(inicio, fim)
            )),
            buscarTodasPaginas<LinhaResidenteMes>((inicio, fim) => (
                escala.from("resident_months").select("*").order("resident_id", { ascending: true }).order("month_id", { ascending: true }).range(inicio, fim)
            )),
            escala.from("requirements").select("*"),
            escala.from("requirement_areas").select("*"),
            escala.from("swap_requests").select("*").order("created_at", { ascending: false }).limit(200),
            escala.from("audit_log").select("*").order("created_at", { ascending: false }).limit(100),
            escala.from("services").select("*"),
            escala.from("locations").select("*"),
        ])
        // Qualquer erro de carga falha fechado (null → aviso + tentar novamente
        // na UI): erro parcial virando lista vazia apresentaria dado incompleto
        // como completo (ex.: slot fechado parecendo aberto sem slot_months).
        if (residentes.error || meses.error || slots.error || slotsMes.error || alocacoes.error || residentesMes.error || requisitos.error || areas.error || pedidos.error || auditoria.error || servicos.error || locais.error) {
            return null
        }

        const areasPorRequisito = new Map<string, string[]>()
        const linhasAreas = (areas.data || []) as unknown as LinhaRequisitoArea[]
        linhasAreas.forEach((linha) => {
            const atuais = areasPorRequisito.get(linha.requirement_id) || []
            atuais.push(linha.area)
            areasPorRequisito.set(linha.requirement_id, atuais)
        })

        const requisitosMapeados: Requisito[] = ((requisitos.data || []) as unknown as LinhaRequisito[]).map((linha) => ({
            id: linha.id,
            chave: linha.key,
            rotulo: linha.label_pt,
            meta: linha.required_count,
            ordem: linha.sort_order,
            areas: areasPorRequisito.get(linha.id) || [],
        }))

        const mesesMapeados: Mes[] = ((meses.data || []) as unknown as LinhaMes[])
            .map((linha) => ({
                id: linha.id,
                ano: linha.year,
                mes: linha.month,
                rotulo: linha.label_pt,
                estado: linha.state,
            }))
            .sort((a, b) => (a.ano * 12 + a.mes) - (b.ano * 12 + b.mes))

        const residentesMapeados: Residente[] = ((residentes.data || []) as unknown as LinhaResidente[]).map((linha) => ({
            id: linha.id,
            codigo: linha.codigo || null,
            nomeCompleto: linha.full_name,
            cohort: linha.cohort,
            variante: linha.variant === "taua"
                ? "taua"
                : linha.variant === "caucaia"
                    ? "caucaia"
                    : linha.variant === "fortaleza"
                        ? "fortaleza"
                        : (linha.city || "").toLowerCase() === "caucaia"
                            ? "caucaia"
                            : (linha.city || "").toLowerCase() === "tauá"
                                ? "taua"
                                : "fortaleza",
            cidade: linha.city,
            ativo: linha.active,
            planilhaOrigem: linha.source_sheet,
        }))

        const slotsMapeados: Slot[] = ((slots.data || []) as unknown as LinhaSlot[]).map((linha) => ({
            id: linha.id,
            servico: linha.service_name,
            tipo: linha.kind === "mandatory" ? "mandatory" : "optional",
            nome: linha.name,
            diaSemana: linha.weekday,
            turno: linha.shift,
            horaInicio: horaCurta(linha.start_time),
            local: linha.location,
            preceptor: linha.preceptor,
            capacidade: linha.capacity,
            obrigatorio: linha.mandatory,
            ativo: linha.active,
        }))

        const slotsMesMapeados: SlotMes[] = ((slotsMes.data || []) as unknown as LinhaSlotMes[]).map((linha) => ({
            slotId: linha.slot_id,
            mesId: linha.month_id,
            estado: linha.state,
            capacidadeSubstituida: linha.capacity_override,
        }))

        const alocacoesMapeadas: Alocacao[] = ((alocacoes.data || []) as unknown as LinhaAlocacao[]).map((linha) => ({
            id: linha.id,
            residenteId: linha.resident_id,
            slotId: linha.slot_id,
            mesId: linha.month_id,
            nomeBruto: linha.raw_name,
            origem: linha.source,
            observacao: linha.observation,
        }))

        const residentesMesMapeados: ResidenteMes[] = ((residentesMes.data || []) as unknown as LinhaResidenteMes[]).map((linha) => ({
            residenteId: linha.resident_id,
            mesId: linha.month_id,
            status: linha.status,
            textoOrigem: linha.source_text,
            textoControle: linha.controle_text,
        }))

        const servicosMapeados = ((servicos.data || []) as unknown as LinhaCatalogo[]).map((linha) => ({
            id: linha.id,
            nome: linha.name,
            cor: linha.color,
            ativo: linha.active,
            parentId: linha.parent_id,
            obrigatorio: linha.mandatory,
            contaRequisito: linha.counts_for_requirement,
        }))
        const locaisMapeados = ((locais.data || []) as unknown as LinhaCatalogo[]).map((linha) => ({
            id: linha.id,
            nome: linha.name,
            cor: linha.color,
            ativo: linha.active,
            parentId: null,
            obrigatorio: null,
            contaRequisito: true,
        }))

        const pedidosMapeados: PedidoTroca[] = ((pedidos.data || []) as unknown as LinhaPedido[]).map((linha) => ({
            id: linha.id,
            residenteId: linha.resident_id,
            mesId: linha.month_id,
            alocacaoAtualId: linha.current_allocation_id,
            slotDesejadoId: linha.desired_slot_id,
            justificativa: linha.justification || "",
            estado: linha.state,
            notaDecisao: linha.decision_note || "",
            criadoEm: linha.created_at,
            decididoEm: linha.decided_at,
        }))

        const auditoriaMapeada: RegistroAuditoria[] = ((auditoria.data || []) as unknown as LinhaAuditoria[]).map((linha) => ({
            id: String(linha.id),
            ator: atorAuditoria(linha.after) || atorAuditoria(linha.before) || "Coordenação",
            acao: linha.action,
            entidade: linha.entity,
            entidadeId: linha.entity_id || "",
            detalhe: detalheAuditoria(linha.after) || detalheAuditoria(linha.before),
            criadoEm: linha.created_at,
        }))

        return {
            fonte: "supabase",
            residentes: residentesMapeados,
            meses: mesesMapeados,
            slots: slotsMapeados,
            slotsMes: slotsMesMapeados,
            servicos: servicosMapeados,
            locais: locaisMapeados,
            alocacoes: alocacoesMapeadas,
            residentesMes: residentesMesMapeados,
            requisitos: requisitosMapeados,
            pedidos: pedidosMapeados,
            auditoria: auditoriaMapeada,
        }
    } catch {
        return null
    }
}
