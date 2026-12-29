import * as React from "react"
import supabase from "../../lib/calendar-supabase"
import { ESCALA_NIVEL, alfa } from "../../lib/paletas"
import { useDialogAccessibility } from "../../lib/use-dialog-accessibility"
import { Spinner } from "./spinner"

const FASTMEDIC_AGENDA_BOOKMARKLET_HREF =
    "javascript:(function(){var U='https://raw.githubusercontent.com/aogakid/work/main/public/fastmedic-agenda.js',K='fastmedic_agenda:sessao',G='FastMedicAgenda';var j=window[G];if(j&&j.rodando){if(j.executar)j.executar();return;}function r(c){var s=document.createElement('script');s.textContent=c;document.documentElement.appendChild(s);s.parentNode.removeChild(s);}function g(c){try{sessionStorage.setItem(K,JSON.stringify({url:U,codigo:c,em:Date.now()}));}catch(e){}}var v=null;try{v=JSON.parse(sessionStorage.getItem(K)||'null');}catch(e){}fetch(U+'?t='+Date.now(),{credentials:'omit'}).then(function(x){if(!x.ok)throw new Error('HTTP '+x.status);return x.text();}).then(function(t){if(!t.trim())throw new Error('o arquivo veio vazio');g(t);r(t);}).catch(function(e){if(v&&v.codigo){g(v.codigo);r(v.codigo);}else{alert('FastMedic Agenda: nao consegui carregar o script. '+e.message);}});})();"

function IconeBookmarkAgenda() {
    return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2z" />
    </svg>
}

function IconeCadeado({ aberto }: { aberto: boolean }) {
    return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {aberto ? <path d="M8 11V7a4 4 0 0 1 7.7-1.5" /> : <path d="M8 11V7a4 4 0 0 1 8 0v4" />}
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <circle cx="12" cy="15.5" r="1" fill="currentColor" stroke="none" />
    </svg>
}

function IconeProfissionais() {
    return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="9" cy="8" r="3.5" />
        <path d="M3.5 19.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5" />
        <path d="M15.5 5.2a3.5 3.5 0 0 1 0 5.9M17.8 15.3c1.6.7 2.5 2 2.9 4.2" />
    </svg>
}

interface CalendarRecord {
    id: string
    team: number
    name: string
    description: string | null
    color: string
    default_duration_minutes: number | null
}

interface CalendarField {
    id: string
    calendar_id: string
    field_key: string
    label: string
    field_type: string
    is_required: boolean
    is_active: boolean
    options: string[]
    display_order: number
}

interface StaffRecord {
    id: string
    calendar_id: string
    name: string
    color: string
    is_active: boolean
}

interface AppointmentRecord {
    id: string
    calendar_id: string
    appointment_date: string
    start_time: string | null
    patient_name: string
    staff_id: string | null
    custom_values: Record<string, unknown>
    status: string
    created_at: string
}

interface TimeBlockRecord {
    id: string
    calendar_id: string
    label: string
    starts_at: string
    ends_at: string
}

interface CalendarHour {
    id?: string
    calendar_id?: string
    weekday: number
    period: number
    starts_at: string
    ends_at: string
}

interface CalendarMetadata {
    fields: CalendarField[]
    staff: StaffRecord[]
    hours: CalendarHour[]
    loadedAt: number
}

interface CalendarScheduleDay {
    weekday: number
    enabled: boolean
    morningStart: string
    morningEnd: string
    afternoonEnabled: boolean
    afternoonStart: string
    afternoonEnd: string
}

type CalendarView = "month" | "week"

const PALETA_CORES = [
    { nome: "Azul", valor: "var(--info)" },
    { nome: "Índigo", valor: "#6366f1" },
    { nome: "Violeta", valor: "#8b5cf6" },
    { nome: "Rosa", valor: "#ec4899" },
    { nome: "Vermelho", valor: "var(--danger)" },
    { nome: "Laranja", valor: "#f97316" },
    { nome: "Âmbar", valor: "#f59e0b" },
    { nome: "Verde", valor: "var(--ok)" },
    { nome: "Turquesa", valor: "#14b8a6" },
    { nome: "Ciano", valor: "#06b6d4" },
    { nome: "Ardósia", valor: "#64748b" },
    { nome: "Pedra", valor: "#78716c" },
]

const DIAS_SEMANA = [
    { weekday: 1, name: "Segunda-feira" },
    { weekday: 2, name: "Terça-feira" },
    { weekday: 3, name: "Quarta-feira" },
    { weekday: 4, name: "Quinta-feira" },
    { weekday: 5, name: "Sexta-feira" },
    { weekday: 6, name: "Sábado" },
    { weekday: 0, name: "Domingo" },
]

const horarioPadrao = (): CalendarScheduleDay[] => DIAS_SEMANA.map(day => ({
    weekday: day.weekday,
    enabled: day.weekday >= 1 && day.weekday <= 5,
    morningStart: "08:00",
    morningEnd: "12:00",
    afternoonEnabled: day.weekday >= 1 && day.weekday <= 5,
    afternoonStart: "13:00",
    afternoonEnd: "17:00",
}))

const hojeIso = (): string => {
    const agora = new Date()
    const local = new Date(agora.getTime() - agora.getTimezoneOffset() * 60000)
    return local.toISOString().slice(0, 10)
}

const limitesDoDia = (valor: string): { inicio: string; fim: string } => {
    const [ano, mes, dia] = valor.split("-").map(Number)
    return {
        inicio: new Date(ano, mes - 1, dia).toISOString(),
        fim: new Date(ano, mes - 1, dia + 1).toISOString(),
    }
}

const rotuloData = (valor: string): string => {
    if (!valor) return ""
    return new Intl.DateTimeFormat("pt-BR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(new Date(valor + "T12:00:00"))
}

const isoLocal = (data: Date): string => {
    const ano = data.getFullYear()
    const mes = String(data.getMonth() + 1).padStart(2, "0")
    const dia = String(data.getDate()).padStart(2, "0")
    return `${ano}-${mes}-${dia}`
}

const deslocarData = (valor: string, dias: number): string => {
    const [ano, mes, dia] = valor.split("-").map(Number)
    return isoLocal(new Date(ano, mes - 1, dia + dias, 12))
}

const datasVisiveis = (valor: string, visualizacao: CalendarView): string[] => {
    const [ano, mes, dia] = valor.split("-").map(Number)
    const selecionada = new Date(ano, mes - 1, dia, 12)
    const deslocamentoSegunda = (selecionada.getDay() + 6) % 7
    const inicio = visualizacao === "week"
        ? new Date(ano, mes - 1, dia - deslocamentoSegunda, 12)
        : new Date(ano, mes - 1, 1 - (new Date(ano, mes - 1, 1, 12).getDay() + 6) % 7, 12)
    const total = visualizacao === "week" ? 7 : 42
    return Array.from({ length: total }, (_, index) => isoLocal(new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + index, 12)))
}

const datasDeMesesEmSequencia = (valor: string, quantidade: number): string[] => {
    const [ano, mes] = valor.split("-").map(Number)
    return Array.from({ length: quantidade }, (_, mesIndex) => {
        const inicio = new Date(ano, mes - 1 + mesIndex, 1, 12)
        const totalDias = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 0, 12).getDate()
        return Array.from({ length: totalDias }, (_, diaIndex) => isoLocal(new Date(inicio.getFullYear(), inicio.getMonth(), diaIndex + 1, 12)))
    }).flat()
}

const moverDataVisao = (valor: string, visualizacao: CalendarView, direcao: number): string => {
    if (visualizacao === "week") return deslocarData(valor, direcao * 7)
    const [ano, mes, dia] = valor.split("-").map(Number)
    const novoMes = new Date(ano, mes - 1 + direcao, 1, 12)
    const ultimoDia = new Date(novoMes.getFullYear(), novoMes.getMonth() + 1, 0, 12).getDate()
    return isoLocal(new Date(novoMes.getFullYear(), novoMes.getMonth(), Math.min(dia, ultimoDia), 12))
}

const rotuloMes = (valor: string): string => new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date(valor + "T12:00:00"))

const dataIsoLocal = (valor: string): Date => {
    const [ano, mes, dia] = valor.split("-").map(Number)
    return new Date(ano, mes - 1, dia, 12)
}

/* Semana de segunda a domingo: é a referência pra dizer se dois dias
   agendados estão "juntos" ou se houve um salto entre eles. */
const inicioDaSemanaIso = (valor: string): string => {
    const data = dataIsoLocal(valor)
    const deslocamentoSegunda = (data.getDay() + 6) % 7
    return isoLocal(new Date(data.getFullYear(), data.getMonth(), data.getDate() - deslocamentoSegunda, 12))
}

const feriadoNacional = (valor: string): string | null => {
    const feriadosFixos: Record<string, string> = {
        "01-01": "Confraternização Universal",
        "04-21": "Tiradentes",
        "05-01": "Dia do Trabalho",
        "09-07": "Independência do Brasil",
        "10-12": "Nossa Senhora Aparecida",
        "11-02": "Finados",
        "11-15": "Proclamação da República",
        "11-20": "Dia da Consciência Negra",
        "12-25": "Natal",
    }
    const feriadoFixo = feriadosFixos[valor.slice(5)]
    if (feriadoFixo) return feriadoFixo

    const ano = Number(valor.slice(0, 4))
    const a = ano % 19
    const b = Math.floor(ano / 100)
    const c = ano % 100
    const d = Math.floor(b / 4)
    const e = b % 4
    const f = Math.floor((b + 8) / 25)
    const g = Math.floor((b - f + 1) / 3)
    const h = (19 * a + b - d - g + 15) % 30
    const i = Math.floor(c / 4)
    const k = c % 4
    const l = (32 + 2 * e + 2 * i - h - k) % 7
    const m = Math.floor((a + 11 * h + 22 * l) / 451)
    const pascoaMes = Math.floor((h + l - 7 * m + 114) / 31)
    const pascoaDia = (h + l - 7 * m + 114) % 31 + 1
    const pascoa = `${ano}-${String(pascoaMes).padStart(2, "0")}-${String(pascoaDia).padStart(2, "0")}`
    return deslocarData(pascoa, -2) === valor ? "Paixão de Cristo" : null
}

const rotuloDiaAcessivel = (date: string, count: number, holiday: string | null, isToday: boolean, isCurrentWeek: boolean): string => {
    const data = dataIsoLocal(date)
    const diaSemana = (DIAS_SEMANA.find(item => item.weekday === data.getDay())?.name || "").replace("-feira", "").toLowerCase()
    const mes = new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(data)
    const partes = [`${diaSemana}, ${data.getDate()} de ${mes}`, `${count} agendamento${count === 1 ? "" : "s"}`]
    if (isToday) partes.push("hoje")
    else if (isCurrentWeek) partes.push("semana atual")
    if (holiday) partes.push(`feriado nacional: ${holiday}`)
    return partes.join(", ")
}

const rotuloHora = (valor: string | null): string => valor ? valor.slice(0, 5) : "Sem horário"

const rotuloHoraCompacto = (valor: string): string => {
    const [hora, minuto] = valor.slice(0, 5).split(":")
    return `${Number(hora)}h${minuto === "00" ? "" : minuto}`
}

const rotuloDiaComHorario = (weekday: number, nome: string, hours: CalendarHour[]): string => {
    const primeiroHorario = hours.filter(item => item.weekday === weekday).map(item => item.starts_at.slice(0, 5)).sort()[0]
    return `${nome.slice(0, 3)}${primeiroHorario ? ` - ${rotuloHoraCompacto(primeiroHorario)}` : ""}`
}

const stringArray = (valor: unknown): string[] => Array.isArray(valor) ? valor.map(item => String(item)) : []

const textoDoCampo = (valor: unknown): string => Array.isArray(valor) ? valor.map(item => String(item)).join(", ") : String(valor)

const erroDeInvoke = async (error: unknown, fallback: string): Promise<string> => {
    if (error && typeof error === "object") {
        const context = (error as { context?: unknown }).context
        if (context instanceof Response) {
            const body = await context.clone().json().catch(() => null) as { error?: unknown } | null
            if (body && typeof body.error === "string" && body.error) return body.error
        }
        const message = (error as { message?: unknown }).message
        if (typeof message === "string" && message && message !== "Edge Function returned a non-2xx status code") return message
    }
    return fallback
}

const capitalizarSeTudoMaiusculo = (valor: string): string => {
    const letras = valor.match(/\p{L}/gu) || []
    if (!letras.length || valor !== valor.toLocaleUpperCase("pt-BR")) return valor
    return valor.toLocaleLowerCase("pt-BR").replace(/(^|[\s-])(\p{L})/gu, (_, separador: string, letra: string) => separador + letra.toLocaleUpperCase("pt-BR"))
}

/* Cor do dia = vagas livres, pra chamar atenção ao clique:
   0 agendamentos = verde, 1 = verde-limão, 2 = amarelo, 3+ = neutro. */
interface CorDoDia {
    background: string
    border: string
    badge: string
    badgeText: string
}

const escalaDia = (indice: number, fundo: number, borda: number): CorDoDia => {
    const n = ESCALA_NIVEL[indice]
    return {
        background: alfa(n.cor, fundo),
        border: alfa(n.cor, borda),
        badge: n.cor,
        badgeText: n.texto,
    }
}

/* Verde, verde-limão, amarelo (níveis 0, 1, 2 da rampa). */
const ESCALA_DIAS: CorDoDia[] = [
    escalaDia(0, 50, 85),
    escalaDia(1, 50, 85),
    escalaDia(2, 50, 85),
]

const COR_DIA_NEUTRO: CorDoDia = {
    background: "var(--surface)",
    border: "var(--border-subtle)",
    badge: "var(--fill-muted)",
    badgeText: "var(--text-muted)",
}

const corDoDia = (count: number): CorDoDia => {
    if (count <= 0) return ESCALA_DIAS[0]
    if (count === 1) return ESCALA_DIAS[1]
    if (count === 2) return ESCALA_DIAS[2]
    return COR_DIA_NEUTRO
}

/* Busca e duplicado comparam sem acento/caixa, como impressos/orientações. */
const normalizarTexto = (valor: string): string => valor.trim().replace(/\s+/g, " ")
    .toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")

const chaveDoCampo = (rotulo: string): string => {
    const base = rotulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")
    return base || "campo"
}

const carregarCalendarios = async (team: number): Promise<CalendarRecord[]> => {
    const { data, error } = await supabase.from("calendars").select("*").eq("is_active", true).eq("team", team).order("created_at")
    if (error) throw error
    return (data || []) as unknown as CalendarRecord[]
}

const carregarEquipes = async (): Promise<number[]> => {
    const { data, error } = await supabase.from("calendars").select("team").eq("is_active", true)
    if (error) throw error
    const teams = Array.from(new Set((data || []).map(row => Number((row as { team: number }).team)).filter(value => Number.isInteger(value) && value > 0)))
    teams.sort((a, b) => a - b)
    return teams
}

const carregarMetadadosCalendario = async (calendarId: string) => {
    const [fieldsResult, staffResult, hoursResult] = await Promise.all([
        supabase.from("calendar_fields").select("*").eq("calendar_id", calendarId).order("display_order"),
        supabase.from("staff").select("*").eq("calendar_id", calendarId).order("name"),
        supabase.from("calendar_hours").select("*").eq("calendar_id", calendarId).order("weekday").order("period"),
    ])
    const error = fieldsResult.error || staffResult.error || hoursResult.error
    if (error) throw error
    return {
        fields: (fieldsResult.data || []) as unknown as CalendarField[],
        staff: (staffResult.data || []) as unknown as StaffRecord[],
        hours: (hoursResult.data || []) as unknown as CalendarHour[],
    }
}

const carregarDetalhesDoDia = async (calendarId: string, data: string) => {
    const limite = limitesDoDia(data)
    const [appointmentsResult, blocksResult] = await Promise.all([
        supabase.from("appointments").select("*").eq("calendar_id", calendarId).eq("appointment_date", data).eq("status", "scheduled").order("start_time").order("created_at"),
        supabase.from("time_blocks").select("*").eq("calendar_id", calendarId).lt("starts_at", limite.fim).gte("ends_at", limite.inicio).order("starts_at"),
    ])
    const error = appointmentsResult.error || blocksResult.error
    if (error) throw error
    return {
        appointments: (appointmentsResult.data || []) as unknown as AppointmentRecord[],
        blocks: (blocksResult.data || []) as unknown as TimeBlockRecord[],
    }
}

const carregarDetalhes = async (calendarId: string, data: string, cachedMetadata?: CalendarMetadata) => {
    const [metadata, dayDetails] = await Promise.all([
        cachedMetadata ? Promise.resolve(cachedMetadata) : carregarMetadadosCalendario(calendarId).then(details => ({ ...details, loadedAt: Date.now() })),
        carregarDetalhesDoDia(calendarId, data),
    ])
    return { ...metadata, ...dayDetails }
}

/* Export completo pra impressão: tudo que está agendado de hoje em diante,
   em ordem cronológica, paginando a leitura como nas contagens. */
const carregarAgendamentosFuturos = async (calendarId: string): Promise<AppointmentRecord[]> => {
    const pageSize = 1000
    const rows: AppointmentRecord[] = []
    let offset = 0
    while (true) {
        const { data, error } = await supabase.from("appointments").select("*")
            .eq("calendar_id", calendarId).eq("status", "scheduled")
            .gte("appointment_date", hojeIso())
            .order("appointment_date").order("start_time").order("created_at")
            .range(offset, offset + pageSize - 1)
        if (error) throw error
        const page = (data || []) as unknown as AppointmentRecord[]
        rows.push(...page)
        if (page.length < pageSize) break
        offset += pageSize
    }
    return rows
}

interface PrintDayGroup {
    date: string
    lista: AppointmentRecord[]
    salto: boolean
}

interface PrintMonthGroup {
    key: string
    label: string
    dias: PrintDayGroup[]
    total: number
}

const escaparHtml = (texto: string): string => texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")

const agruparAgendamentosParaImpressao = (appointments: AppointmentRecord[]): PrintMonthGroup[] => {
    const porDia = new Map<string, AppointmentRecord[]>()
    appointments.forEach(appointment => {
        const lista = porDia.get(appointment.appointment_date) || []
        lista.push(appointment)
        porDia.set(appointment.appointment_date, lista)
    })
    const dias: PrintDayGroup[] = Array.from(porDia.entries()).map(([date, lista], index, todas) => {
        const anterior = index > 0 ? todas[index - 1][0] : null
        const salto = Boolean(anterior && inicioDaSemanaIso(anterior) !== inicioDaSemanaIso(date))
        return { date, lista, salto }
    })
    const porMes = new Map<string, PrintDayGroup[]>()
    dias.forEach(dia => {
        const chave = dia.date.slice(0, 7)
        const lista = porMes.get(chave) || []
        lista.push(dia)
        porMes.set(chave, lista)
    })
    return Array.from(porMes.entries()).map(([key, diasDoMes]) => ({
        key,
        label: rotuloMes(`${key}-01`),
        dias: diasDoMes,
        total: diasDoMes.reduce((soma, dia) => soma + dia.lista.length, 0),
    }))
}

const gerarHtmlImpressaoAgenda = (
    calendarName: string,
    teamId: number | null,
    appointments: AppointmentRecord[],
    staff: StaffRecord[],
    fields: CalendarField[]
): string => {
    const months = agruparAgendamentosParaImpressao(appointments)
    const firstDate = appointments[0]?.appointment_date
    const lastDate = appointments[appointments.length - 1]?.appointment_date
    const totalDays = months.reduce((soma, mes) => soma + mes.dias.length, 0)
    const printedAt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date())
    const formatDateShort = (iso: string) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(dataIsoLocal(iso))

    const bodyContent = months.length ? [
        `<div class="calendar-print-summary">`
        + `<span><strong>${appointments.length}</strong> agendamento${appointments.length === 1 ? "" : "s"} em <strong>${totalDays}</strong> dia${totalDays === 1 ? "" : "s"}</span>`
        + (firstDate && lastDate ? `<span>${escaparHtml(formatDateShort(firstDate))} a ${escaparHtml(formatDateShort(lastDate))}</span>` : "")
        + `</div>`,
        ...months.map((mes, mesIndex) => {
            const gapBeforeMonth = mesIndex > 0 && mes.dias[0]?.salto ? `<div class="calendar-print-gap"></div>` : ""
            const daysHtml = mes.dias.map((day, dayIndex) => {
                const gapBeforeDay = dayIndex > 0 && day.salto ? `<div class="calendar-print-gap"></div>` : ""
                const rowsHtml = day.lista.map((appointment, appointmentIndex) => {
                    const assigned = staff.find(person => person.id === appointment.staff_id)
                    const linhas = fields
                        .filter(field => appointment.custom_values[field.field_key] !== undefined && appointment.custom_values[field.field_key] !== "" && appointment.custom_values[field.field_key] !== null)
                        .map(field => `<div class="calendar-print-meta"><span class="calendar-print-field-label">${escaparHtml(field.label)}:</span> ${escaparHtml(textoDoCampo(appointment.custom_values[field.field_key]))}</div>`)
                        .join("")
                    const rowClass = appointmentIndex % 2 === 1 ? "calendar-print-appointment calendar-print-appointment-alt" : "calendar-print-appointment"
                    const timeClass = appointment.start_time ? "calendar-print-time" : "calendar-print-time calendar-print-time-empty"
                    const timeLabel = appointment.start_time ? escaparHtml(rotuloHora(appointment.start_time)) : "—"
                    const staffHtml = assigned ? `<div class="calendar-print-meta"><span class="calendar-print-field-label">Profissional:</span> ${escaparHtml(assigned.name)}</div>` : ""
                    return `<div class="${rowClass}">`
                        + `<div class="${timeClass}">${timeLabel}</div>`
                        + `<div><div class="calendar-print-patient">${escaparHtml(appointment.patient_name)}</div>${staffHtml}${linhas}</div>`
                        + `</div>`
                }).join("")
                return `${gapBeforeDay}<section class="calendar-print-day">`
                    + `<div class="calendar-print-day-head">`
                    + `<div class="calendar-print-day-number">${Number(day.date.slice(8, 10))}</div>`
                    + `<div class="calendar-print-day-title">${escaparHtml(rotuloData(day.date))}</div>`
                    + `<div class="calendar-print-day-count">${day.lista.length} agendamento${day.lista.length === 1 ? "" : "s"}</div>`
                    + `</div>`
                    + rowsHtml
                    + `</section>`
            }).join("")
            return `${gapBeforeMonth}<section class="calendar-print-month">`
                + `<div class="calendar-print-month-head">`
                + `<div class="calendar-print-month-title">${escaparHtml(mes.label)}</div>`
                + `<div class="calendar-print-month-meta">${mes.total} agendamento${mes.total === 1 ? "" : "s"}</div>`
                + `</div>`
                + daysHtml
                + `</section>`
        }),
    ].join("") : `<p style="font-size:9.5pt;margin-top:10pt;">Nenhum agendamento futuro neste calendário.</p>`

    return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8" /><title>${escaparHtml(calendarName)} — Equipe ${escaparHtml(String(teamId ?? ""))}</title><style>`
        + `@page { size: A4 portrait; margin: 2cm; @bottom-right { content: "página " counter(page) " de " counter(pages); font-size: 8pt; color: #777; } }`
        + `html, body { margin: 0; padding: 0; background: #fff; color: #111; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 9.5pt; line-height: 1.25; }`
        + `@media screen { body { max-width: 170mm; margin: 20px auto; padding: 0 12px; } }`
        + `@media print { html, body { margin: 0 !important; padding: 0 !important; max-width: none !important; background: #fff !important; } }`
        + `.calendar-print-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 14pt; border-bottom: 2.5pt solid #111; padding-bottom: 6pt; }`
        + `.calendar-print-title { font-size: 17pt; font-weight: 850; line-height: 1.05; }`
        + `.calendar-print-team { font-size: 10pt; margin-top: 2pt; }`
        + `.calendar-print-printed { flex: 0 0 auto; text-align: right; font-size: 8pt; color: #555; padding-top: 2pt; }`
        + `.calendar-print-printed strong { display: block; font-size: 9pt; color: #111; margin-top: 1pt; }`
        + `.calendar-print-summary { display: flex; justify-content: space-between; gap: 12pt; margin: 6pt 0 10pt; padding: 5pt 7pt; background: #f2f2f2; border-left: 3pt solid #111; font-size: 8.5pt; print-color-adjust: exact; -webkit-print-color-adjust: exact; }`
        + `.calendar-print-month { margin-bottom: 12pt; }`
        + `.calendar-print-month:last-child, .calendar-print-day:last-child { margin-bottom: 0; }`
        + `.calendar-print-month-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12pt; background: #111; color: #fff; padding: 5pt 8pt; margin-bottom: 7pt; break-after: avoid; page-break-after: avoid; print-color-adjust: exact; -webkit-print-color-adjust: exact; }`
        + `.calendar-print-month-title { font-size: 11.5pt; font-weight: 850; letter-spacing: .08em; text-transform: uppercase; }`
        + `.calendar-print-month-meta { flex: 0 0 auto; font-size: 8pt; color: #ddd; text-align: right; }`
        + `.calendar-print-day { border: 1pt solid #c9c9c9; border-radius: 4pt; margin-bottom: 7pt; }`
        + `.calendar-print-day-head { display: flex; align-items: center; gap: 8pt; background: #ececec; border-bottom: 1pt solid #c9c9c9; padding: 4pt 7pt; break-after: avoid; page-break-after: avoid; print-color-adjust: exact; -webkit-print-color-adjust: exact; }`
        + `.calendar-print-day-number { flex: 0 0 auto; min-width: 24pt; text-align: center; background: #fff; border: 1pt solid #aaa; border-radius: 3pt; padding: 1pt 0; font-size: 14pt; font-weight: 850; line-height: 1.1; font-variant-numeric: tabular-nums; }`
        + `.calendar-print-day-title { font-size: 10pt; font-weight: 750; }`
        + `.calendar-print-day-title::first-letter { text-transform: uppercase; }`
        + `.calendar-print-day-count { flex: 0 0 auto; margin-left: auto; background: #fff; border: 1pt solid #bbb; border-radius: 999pt; padding: 1pt 6pt; font-size: 8pt; color: #444; white-space: nowrap; }`
        + `.calendar-print-appointment { display: grid; grid-template-columns: 48pt minmax(0, 1fr); gap: 8pt; padding: 4.5pt 7pt; border-bottom: 1pt solid #e3e3e3; break-inside: avoid; page-break-inside: avoid; }`
        + `.calendar-print-appointment-alt { background: #f1f1f1; print-color-adjust: exact; -webkit-print-color-adjust: exact; }`
        + `.calendar-print-appointment:last-child { border-bottom: none; }`
        + `.calendar-print-time { font-size: 9.5pt; font-weight: 800; font-variant-numeric: tabular-nums; padding-top: 1pt; }`
        + `.calendar-print-time-empty { color: #888; font-weight: 400; }`
        + `.calendar-print-patient { font-size: 10pt; font-weight: 750; overflow-wrap: anywhere; }`
        + `.calendar-print-meta { font-size: 9pt; color: #333; margin-top: 1pt; overflow-wrap: anywhere; }`
        + `.calendar-print-field-label { font-size: 7pt; font-weight: 800; letter-spacing: .05em; text-transform: uppercase; color: #666; }`
        + `.calendar-print-gap { margin: 7pt 0; border-top: 1pt dashed #aaa; break-inside: avoid; page-break-inside: avoid; break-after: avoid; page-break-after: avoid; }`
        + `</style></head><body>`
        + `<div class="calendar-print-header">`
        + `<div><div class="calendar-print-title">${escaparHtml(calendarName)}</div><div class="calendar-print-team">Equipe ${escaparHtml(String(teamId ?? ""))}</div></div>`
        + `<div class="calendar-print-printed">impresso em<strong>${escaparHtml(printedAt)}</strong></div>`
        + `</div>`
        + bodyContent
        + `<script>window.addEventListener("load", function () { setTimeout(function () { window.focus(); window.print(); }, 150); });</script>`
        + `</body></html>`
}

export default function CalendarUI() {
    const [teamId, setTeamId] = React.useState<number | null>(null)
    const [teamInput, setTeamInput] = React.useState("")
    const [availableTeams, setAvailableTeams] = React.useState<number[]>([])
    const [teamsLoading, setTeamsLoading] = React.useState(true)
    const [showTeamInput, setShowTeamInput] = React.useState(false)
    const [calendars, setCalendars] = React.useState<CalendarRecord[]>([])
    const [selectedCalendarId, setSelectedCalendarId] = React.useState("")
    const [selectedDate, setSelectedDate] = React.useState("2000-01-01")
    const [hasMounted, setHasMounted] = React.useState(false)
    const [loadedDetailsKey, setLoadedDetailsKey] = React.useState("")
    const [calendarMetadataById, setCalendarMetadataById] = React.useState<Record<string, CalendarMetadata>>({})
    const detailsRequestSequence = React.useRef(0)
    const [calendarView, setCalendarView] = React.useState<CalendarView>("month")
    const [monthViewStart, setMonthViewStart] = React.useState("")
    const [customDateSelected, setCustomDateSelected] = React.useState(false)
    const [appointmentCounts, setAppointmentCounts] = React.useState<Record<string, number>>({})
    const [appointmentNamesByDate, setAppointmentNamesByDate] = React.useState<Record<string, string[]>>({})
    const [teamsLoadError, setTeamsLoadError] = React.useState(false)
    const [calendarsLoadError, setCalendarsLoadError] = React.useState(false)
    const [detailsLoadError, setDetailsLoadError] = React.useState(false)
    const [countsLoadError, setCountsLoadError] = React.useState(false)
    const countsRequestSequence = React.useRef(0)
    const [searchQuery, setSearchQuery] = React.useState("")
    const [searchIndex, setSearchIndex] = React.useState<{ calendarId: string; rows: { id: string; appointment_date: string; start_time: string | null; patient_name: string }[] } | null>(null)
    const [searchLoading, setSearchLoading] = React.useState(false)
    const [searchLoadError, setSearchLoadError] = React.useState(false)
    const [focusedDate, setFocusedDate] = React.useState("")
    const searchRequestSequence = React.useRef(0)
    const [fields, setFields] = React.useState<CalendarField[]>([])
    const [staff, setStaff] = React.useState<StaffRecord[]>([])
    const [appointments, setAppointments] = React.useState<AppointmentRecord[]>([])
    const [blocks, setBlocks] = React.useState<TimeBlockRecord[]>([])
    const [calendarHours, setCalendarHours] = React.useState<CalendarHour[]>([])
    const [loading, setLoading] = React.useState(true)
    const [saving, setSaving] = React.useState(false)
    const [printingSchedule, setPrintingSchedule] = React.useState(false)
    const [staffUnlocking, setStaffUnlocking] = React.useState(false)
    const [removingStaffId, setRemovingStaffId] = React.useState("")
    const [error, setError] = React.useState("")
    const [notice, setNotice] = React.useState("")
    const [appointmentNotice, setAppointmentNotice] = React.useState("")
    const appointmentNoticeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
    const pendingStaffActionRef = React.useRef<(() => void) | null>(null)
    const [showCalendarForm, setShowCalendarForm] = React.useState(false)
    const [showStaffPasswordDialog, setShowStaffPasswordDialog] = React.useState(false)
    const [showStaffManagerDialog, setShowStaffManagerDialog] = React.useState(false)
    const [showScheduleEditModal, setShowScheduleEditModal] = React.useState(false)
    const [showFieldForm, setShowFieldForm] = React.useState(false)
    const [showStaffForm, setShowStaffForm] = React.useState(false)
    const [showBlockForm, setShowBlockForm] = React.useState(false)
    const [showAppointmentModal, setShowAppointmentModal] = React.useState(false)
    const [showConfigMenu, setShowConfigMenu] = React.useState(false)
    const [showFieldsDialog, setShowFieldsDialog] = React.useState(false)
    const [printingConfirmationId, setPrintingConfirmationId] = React.useState("")
    const calendarDatesRef = React.useRef<HTMLDivElement>(null)
    const [calendarName, setCalendarName] = React.useState("")
    const [calendarDescription, setCalendarDescription] = React.useState("")
    const [calendarColor, setCalendarColor] = React.useState("var(--info)")
    const [calendarSchedule, setCalendarSchedule] = React.useState<CalendarScheduleDay[]>(horarioPadrao)
    const [defaultDuration, setDefaultDuration] = React.useState("")
    const [calendarPassword, setCalendarPassword] = React.useState("")
    const [staffPassword, setStaffPassword] = React.useState("")
    const [staffAccess, setStaffAccess] = React.useState(false)
    const staffPasswordRef = React.useRef("")
    const staffAccessRef = React.useRef(false)
    const staffUnlockingRef = React.useRef(false)
    const activeCalendarRef = React.useRef<CalendarRecord | null>(null)
    const [showDeleteCalendarDialog, setShowDeleteCalendarDialog] = React.useState(false)
    const [deleteCalendarConfirmName, setDeleteCalendarConfirmName] = React.useState("")
    const [deleteCalendarFutureCount, setDeleteCalendarFutureCount] = React.useState<number | null>(null)
    const [deleteCalendarCountLoading, setDeleteCalendarCountLoading] = React.useState(false)
    const [deleteCalendarCountError, setDeleteCalendarCountError] = React.useState("")
    const [deleteCalendarError, setDeleteCalendarError] = React.useState("")
    const [deletingCalendar, setDeletingCalendar] = React.useState(false)
    const deleteCalendarTargetIdRef = React.useRef("")
    const deletingCalendarRef = React.useRef(false)

    function atualizarStaffAccess(valor: boolean) {
        staffAccessRef.current = valor
        setStaffAccess(valor)
    }

    function atualizarStaffPassword(valor: string) {
        staffPasswordRef.current = valor
        setStaffPassword(valor)
    }
    const [editingAppointmentId, setEditingAppointmentId] = React.useState("")
    const [editingAppointmentDate, setEditingAppointmentDate] = React.useState("")
    const [patientName, setPatientName] = React.useState("")
    const [appointmentTime, setAppointmentTime] = React.useState("")
    const [appointmentStaff, setAppointmentStaff] = React.useState("")
    const [customValues, setCustomValues] = React.useState<Record<string, unknown>>({})
    const [fieldLabel, setFieldLabel] = React.useState("")
    const [fieldType, setFieldType] = React.useState("text")
    const [fieldOptions, setFieldOptions] = React.useState("")
    const [fieldRequired, setFieldRequired] = React.useState(false)
    const [staffName, setStaffName] = React.useState("")
    const [staffColor, setStaffColor] = React.useState("#64748b")
    const [blockLabel, setBlockLabel] = React.useState("")
    const [blockStart, setBlockStart] = React.useState("")
    const [blockEnd, setBlockEnd] = React.useState("")

    const staffPasswordDialogRef = useDialogAccessibility<HTMLFormElement>(showStaffPasswordDialog, fecharDialogoSenha)
    const deleteCalendarDialogRef = useDialogAccessibility<HTMLFormElement>(showDeleteCalendarDialog, fecharDialogoExcluirCalendario)
    const staffManagerDialogRef = useDialogAccessibility<HTMLDivElement>(showStaffManagerDialog, () => {
        setShowStaffManagerDialog(false)
        setShowStaffForm(false)
    })
    const scheduleDialogRef = useDialogAccessibility<HTMLFormElement>(showScheduleEditModal, () => {
        if (!saving) setShowScheduleEditModal(false)
    })
    const calendarFormDialogRef = useDialogAccessibility<HTMLFormElement>(showCalendarForm, () => {
        setShowCalendarForm(false)
    })
    const fieldsDialogRef = useDialogAccessibility<HTMLDivElement>(showFieldsDialog, () => {
        setShowFieldsDialog(false)
        setShowFieldForm(false)
    })
    const blockDialogRef = useDialogAccessibility<HTMLFormElement>(showBlockForm, () => {
        setShowBlockForm(false)
    })
    const appointmentDialogRef = useDialogAccessibility<HTMLFormElement>(showAppointmentModal, () => {
        if (saving) return
        setShowAppointmentModal(false)
        setEditingAppointmentId("")
        setPatientName("")
        setAppointmentTime("")
        setAppointmentStaff("")
        setCustomValues({})
    })

    React.useEffect(() => {
        if (!showAppointmentModal) return
        const nome = document.getElementById("calendar-patient-name")
        if (nome instanceof HTMLInputElement) nome.focus()
    }, [showAppointmentModal])

    const activeCalendar = calendars.find(calendar => calendar.id === selectedCalendarId) || null
    activeCalendarRef.current = activeCalendar
    const sortedCalendars = [...calendars].sort((left, right) => left.name.localeCompare(right.name, "pt-BR", { sensitivity: "base" }))
    const calendarDetailsReady = !selectedCalendarId || loadedDetailsKey === `${selectedCalendarId}:${selectedDate}`
    const calendarMetadataReady = !selectedCalendarId || Boolean(calendarMetadataById[selectedCalendarId])
    const scheduleHours = calendarMetadataReady ? (calendarMetadataById[selectedCalendarId]?.hours || []) : []
    const scheduleKnown = calendarMetadataReady
    const selectedDayHours = scheduleHours.filter(hours => hours.weekday === new Date(selectedDate + "T12:00:00").getDay())
    const scheduleConfigured = scheduleKnown && scheduleHours.length > 0
    const selectedDayIsOpen = !scheduleConfigured || selectedDayHours.length > 0
    const selectedTimeIsAllowed = !appointmentTime || !scheduleConfigured || selectedDayHours.some(hours => appointmentTime.slice(0, 5) >= hours.starts_at.slice(0, 5) && appointmentTime.slice(0, 5) < hours.ends_at.slice(0, 5))
    const avisoForaDoHorario = scheduleConfigured && (!selectedDayIsOpen || !selectedTimeIsAllowed)
    const podeSubstituirHorario = customDateSelected && staffAccess
    const bloqueioDeHorario = !scheduleKnown || (avisoForaDoHorario && !podeSubstituirHorario)
    const textoAvisoHorario = !scheduleKnown ? "Carregando horários do calendário…" : !avisoForaDoHorario ? "" : podeSubstituirHorario ? "Fora do horário regular. A autorização da equipe permitirá este agendamento." : customDateSelected ? "Data ou horário fora do expediente. Desbloqueie a edição da equipe para continuar." : !selectedDayIsOpen ? "Este calendário não atende no dia selecionado." : "O horário escolhido fica fora do horário de atendimento."
    const periodDates = calendarView === "month" ? datasDeMesesEmSequencia(monthViewStart || selectedDate, 12) : datasVisiveis(selectedDate, calendarView)
    const scheduleWeekdays = scheduleConfigured ? DIAS_SEMANA.filter(day => scheduleHours.some(hours => hours.weekday === day.weekday)) : DIAS_SEMANA
    const hasWeekends = scheduleWeekdays.some(day => day.weekday === 0 || day.weekday === 6)
    const weekdayOrder = hasWeekends ? scheduleWeekdays.map(day => day.weekday) : [1, 2, 3, 4, 5]
    /* Dia fora da config com agendamento nunca some: a coluna do dia da
       semana entra na grade e aquele dia específico é desocultado. Dia
       vazio fora da config continua oculto. */
    const weekdaysWithAppointments = new Set(periodDates
        .filter(date => (appointmentCounts[date] || 0) > 0)
        .map(date => new Date(date + "T12:00:00").getDay()))
    const expandedWeekdayOrder = DIAS_SEMANA.map(day => day.weekday)
        .filter(weekday => weekdayOrder.includes(weekday) || weekdaysWithAppointments.has(weekday))
    const visibleWeekdays = DIAS_SEMANA
        .filter(day => scheduleWeekdays.some(item => item.weekday === day.weekday) || weekdaysWithAppointments.has(day.weekday))
    const visibleDates = periodDates.filter(date => scheduleWeekdays.some(day => day.weekday === new Date(date + "T12:00:00").getDay()) || (appointmentCounts[date] || 0) > 0)
    /* Um tab stop só na grade: o dia focado (ou o selecionado, se o focado
       saiu da visão) é o único alcançável por Tab; setas movem o foco. */
    const dataFocavel = visibleDates.includes(focusedDate) ? focusedDate
        : visibleDates.includes(selectedDate) ? selectedDate
        : visibleDates[0] || ""

    const moverFocoNaGrade = (origem: string, dias: number) => {
        const visiveis = new Set(visibleDates)
        let alvo = deslocarData(origem, dias)
        for (let passo = 0; passo < 14 && !visiveis.has(alvo); passo++) {
            alvo = deslocarData(alvo, dias > 0 ? 1 : -1)
        }
        if (!visiveis.has(alvo)) return
        setFocusedDate(alvo)
        window.requestAnimationFrame(() => {
            const celula = calendarDatesRef.current?.querySelector(`[data-data="${alvo}"]`)
            if (celula instanceof HTMLElement) {
                celula.focus()
                celula.scrollIntoView({ block: "nearest" })
            }
        })
    }

    const aoTeclarNaGrade = (date: string) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
        const deslocamentos: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
        const dias = deslocamentos[event.key]
        if (!dias) return
        event.preventDefault()
        moverFocoNaGrade(date, dias)
    }
    const monthViewSections = Array.from({ length: 12 }, (_, monthIndex) => {
        const [year, month] = (monthViewStart || selectedDate).split("-").map(Number)
        const monthDate = new Date(year, month - 1 + monthIndex, 1, 12)
        const monthKey = isoLocal(monthDate).slice(0, 7)
        const allDates = datasVisiveis(isoLocal(monthDate), "month")
        const slots: (string | null)[] = []
        const weekGroups: Record<number, string[]> = {}
        allDates.forEach(date => {
            if (!date || date.slice(0, 7) !== monthKey) return
            const weekday = new Date(date + "T12:00:00").getDay()
            if (!expandedWeekdayOrder.includes(weekday)) return
            const weekNum = Math.floor((new Date(date + "T12:00:00").getDate() - 1) / 7)
            if (!weekGroups[weekNum]) weekGroups[weekNum] = []
            weekGroups[weekNum].push(date)
        })
        Object.keys(weekGroups).sort((a, b) => Number(a) - Number(b)).forEach(weekNum => {
            const weekDates = weekGroups[Number(weekNum)]
            expandedWeekdayOrder.forEach(weekday => {
                const isConfigured = scheduleWeekdays.some(wd => wd.weekday === weekday)
                const candidate = weekDates.find(d => new Date(d + "T12:00:00").getDay() === weekday)
                const date = candidate && (isConfigured || (appointmentCounts[candidate] || 0) > 0) ? candidate : null
                slots.push(date)
            })
        })
        return { key: monthKey, label: rotuloMes(isoLocal(monthDate)), slots }
    })
    /* Registro retroativo desabilitado: criar no passado ou mover pra
       data passada não salva. Corrigir campo de agendamento antigo na
       mesma data continua possível. */
    const retroativoBloqueado = selectedDate < hojeIso()
        && (!editingAppointmentId || selectedDate !== editingAppointmentDate)
    const navigatePeriod = (direction: number) => {
        setCustomDateSelected(false)
        const nextDate = moverDataVisao(selectedDate, calendarView, direction)
        if (calendarView === "month") {
            const anchor = monthViewStart || selectedDate
            const [anchorYear, anchorMonth] = anchor.split("-").map(Number)
            setMonthViewStart(isoLocal(new Date(anchorYear, anchorMonth - 1 + direction, 1, 12)))
            if (scheduleConfigured) {
                const targetMonth = nextDate.slice(0, 7)
                const targetDay = Number(nextDate.slice(-2))
                const lastDay = new Date(Number(targetMonth.slice(0, 4)), Number(targetMonth.slice(5, 7)), 0).getDate()
                const openDates = Array.from({ length: lastDay }, (_, index) => `${targetMonth}-${String(index + 1).padStart(2, "0")}`)
                    .filter(date => calendarHours.some(hours => hours.weekday === new Date(date + "T12:00:00").getDay()))
                setSelectedDate(openDates.find(date => Number(date.slice(-2)) >= targetDay) || openDates[openDates.length - 1] || nextDate)
            } else {
                setSelectedDate(nextDate)
            }
            return
        }
        setSelectedDate(nextDate)
    }

    const openMonthView = () => {
        setMonthViewStart(selectedDate.slice(0, 7) + "-01")
        setCalendarView("month")
    }

    const refreshCalendarList = async (selectCreatedId?: string, teamOverride?: number) => {
        const team = teamOverride ?? teamId
        if (!team) {
            setCalendars([])
            setSelectedCalendarId("")
            setLoading(false)
            return
        }
        setCalendarsLoadError(false)
        try {
            const rows = await carregarCalendarios(team)
            setCalendars(rows)
            if (selectCreatedId) setSelectedCalendarId(selectCreatedId)
            else if (rows.length) {
                const selectedStillExists = rows.some(calendar => calendar.id === selectedCalendarId)
                if (!selectedCalendarId || !selectedStillExists) {
                    const firstSortedCalendar = [...rows].sort((left, right) => left.name.localeCompare(right.name, "pt-BR", { sensitivity: "base" }))[0]
                    setSelectedCalendarId(firstSortedCalendar.id)
                }
            } else {
                setSelectedCalendarId("")
            }
        } catch {
            setCalendarsLoadError(true)
        } finally {
            setLoading(false)
        }
    }

    const refreshCalendarDetails = async () => {
        const requestSequence = detailsRequestSequence.current + 1
        detailsRequestSequence.current = requestSequence
        if (!selectedCalendarId) {
            setFields([])
            setStaff([])
            setAppointments([])
            setBlocks([])
            setCalendarHours([])
            return
        }
        const cachedMetadata = calendarMetadataById[selectedCalendarId]
        if (cachedMetadata) {
            setFields(cachedMetadata.fields)
            setStaff(cachedMetadata.staff)
            setCalendarHours(cachedMetadata.hours)
        }
        if (!cachedMetadata) setLoading(true)
        setDetailsLoadError(false)
        let redirectingToOpenDate = false
        try {
            const details = await carregarDetalhes(selectedCalendarId, selectedDate, cachedMetadata)
            if (requestSequence !== detailsRequestSequence.current) return
            const metadata: CalendarMetadata = {
                fields: details.fields,
                staff: details.staff,
                hours: details.hours,
                loadedAt: cachedMetadata?.loadedAt || Date.now(),
            }
            setCalendarMetadataById(current => ({ ...current, [selectedCalendarId]: metadata }))
            if (!customDateSelected && details.appointments.length === 0 && details.hours.length && !details.hours.some(hours => hours.weekday === new Date(selectedDate + "T12:00:00").getDay())) {
                const nextOpenDate = Array.from({ length: 7 }, (_, offset) => deslocarData(selectedDate, offset))
                    .find(date => details.hours.some(hours => hours.weekday === new Date(date + "T12:00:00").getDay()))
                if (nextOpenDate && nextOpenDate !== selectedDate) {
                    redirectingToOpenDate = true
                    setCalendarHours(details.hours)
                    setSelectedDate(nextOpenDate)
                    return
                }
            }
            setFields(details.fields)
            setStaff(details.staff)
            setAppointments(details.appointments)
            setBlocks(details.blocks)
            setCalendarHours(details.hours)
            setLoadedDetailsKey(`${selectedCalendarId}:${selectedDate}`)
        } catch {
            if (requestSequence !== detailsRequestSequence.current) return
            setDetailsLoadError(true)
        } finally {
            if (requestSequence === detailsRequestSequence.current && !redirectingToOpenDate) setLoading(false)
        }
    }

    const updateCachedCalendarMetadata = (calendarId: string, changes: Partial<Pick<CalendarMetadata, "fields" | "staff" | "hours">>) => {
        setCalendarMetadataById(current => {
            const cached = current[calendarId]
            return cached ? { ...current, [calendarId]: { ...cached, ...changes } } : current
        })
    }

    const refreshAppointmentCounts = async () => {
        const requestSequence = countsRequestSequence.current + 1
        countsRequestSequence.current = requestSequence
        if (!selectedCalendarId) {
            setAppointmentCounts({})
            setAppointmentNamesByDate({})
            setCountsLoadError(false)
            return
        }
        const dates = calendarView === "month" ? datasDeMesesEmSequencia(monthViewStart || selectedDate, 12) : datasVisiveis(selectedDate, calendarView)
        const firstDate = dates[0]
        const lastDate = dates[dates.length - 1]
        const rows: { appointment_date: string; patient_name: string }[] = []
        let offset = 0
        while (true) {
            const { data, error: countError } = await supabase.from("appointments")
                .select("appointment_date, patient_name")
                .eq("calendar_id", selectedCalendarId)
                .eq("status", "scheduled")
                .gte("appointment_date", firstDate)
                .lte("appointment_date", lastDate)
                .order("appointment_date").order("start_time").order("created_at")
                .range(offset, offset + 999)
            if (requestSequence !== countsRequestSequence.current) return
            if (countError) {
                setCountsLoadError(true)
                return
            }
            const page = (data || []) as unknown as { appointment_date: string; patient_name: string }[]
            rows.push(...page)
            if (page.length < 1000) break
            offset += 1000
        }
        setCountsLoadError(false)
        setAppointmentCounts(rows.reduce((counts, appointment) => {
            counts[appointment.appointment_date] = (counts[appointment.appointment_date] || 0) + 1
            return counts
        }, {} as Record<string, number>))
        setAppointmentNamesByDate(rows.reduce((names, appointment) => {
            names[appointment.appointment_date] = [...(names[appointment.appointment_date] || []), appointment.patient_name]
            return names
        }, {} as Record<string, string[]>))
    }

    /* Busca de paciente: índice leve do calendário atual (nome/data/hora),
       carregado uma vez e filtrado local sem acento/caixa. Invalidado ao
       salvar/excluir e ao trocar de calendário. */
    const carregarIndiceBusca = async () => {
        if (!selectedCalendarId || searchLoading) return
        if (searchIndex?.calendarId === selectedCalendarId) return
        const calendarId = selectedCalendarId
        const requestSequence = searchRequestSequence.current + 1
        searchRequestSequence.current = requestSequence
        setSearchLoading(true)
        setSearchLoadError(false)
        try {
            const rows: { id: string; appointment_date: string; start_time: string | null; patient_name: string }[] = []
            let offset = 0
            while (true) {
                const { data, error: searchError } = await supabase.from("appointments")
                    .select("id, appointment_date, start_time, patient_name")
                    .eq("calendar_id", calendarId)
                    .eq("status", "scheduled")
                    .order("appointment_date").order("start_time").order("created_at")
                    .range(offset, offset + 999)
                if (searchError) throw searchError
                const page = (data || []) as unknown as typeof rows
                rows.push(...page)
                if (page.length < 1000) break
                offset += 1000
            }
            if (requestSequence !== searchRequestSequence.current) return
            setSearchIndex({ calendarId, rows })
        } catch {
            if (requestSequence === searchRequestSequence.current) setSearchLoadError(true)
        } finally {
            if (requestSequence === searchRequestSequence.current) setSearchLoading(false)
        }
    }

    const termoBusca = normalizarTexto(searchQuery)
    const resultadosBusca = termoBusca.length >= 2 && searchIndex?.calendarId === selectedCalendarId
        ? searchIndex.rows
            .filter(row => normalizarTexto(row.patient_name).includes(termoBusca))
            .sort((left, right) => {
                const hoje = hojeIso()
                const leftFuturo = left.appointment_date >= hoje
                const rightFuturo = right.appointment_date >= hoje
                if (leftFuturo !== rightFuturo) return leftFuturo ? -1 : 1
                return leftFuturo
                    ? left.appointment_date.localeCompare(right.appointment_date)
                    : right.appointment_date.localeCompare(left.appointment_date)
            })
            .slice(0, 30)
        : []

    const irParaResultadoBusca = (date: string) => {
        setSelectedDate(date)
        setMonthViewStart(date.slice(0, 7) + "-01")
        setCustomDateSelected(false)
        setSearchQuery("")
    }

    const carregarListaEquipes = async () => {
        setTeamsLoading(true)
        setTeamsLoadError(false)
        try {
            const teams = await carregarEquipes()
            setAvailableTeams(teams)
        } catch {
            setTeamsLoadError(true)
        } finally {
            setTeamsLoading(false)
        }
    }

    React.useEffect(() => {
        setSelectedDate(hojeIso())
        setMonthViewStart(hojeIso().slice(0, 7) + "-01")
        setHasMounted(true)
        const stored = window.localStorage.getItem("calendar-selected-team")
        if (stored) setTeamInput(stored)
        void carregarListaEquipes()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    React.useEffect(() => () => {
        if (appointmentNoticeTimer.current) clearTimeout(appointmentNoticeTimer.current)
    }, [])

    const showAppointmentNotice = (message: string) => {
        if (appointmentNoticeTimer.current) clearTimeout(appointmentNoticeTimer.current)
        setAppointmentNotice(message)
        appointmentNoticeTimer.current = setTimeout(() => setAppointmentNotice(""), 5000)
    }

    React.useEffect(() => {
        setCalendars([])
        setSelectedCalendarId("")
        setLoadedDetailsKey("")
        setCalendarMetadataById({})
        setFields([])
        setStaff([])
        setAppointments([])
        setBlocks([])
        setCalendarHours([])
        setAppointmentCounts({})
        setAppointmentNamesByDate({})
        setError("")
        setNotice("")
        setCustomDateSelected(false)
        if (teamId) {
            setLoading(true)
            void refreshCalendarList(undefined, teamId)
        } else {
            setLoading(false)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [teamId])

    React.useEffect(() => {
        void refreshCalendarDetails()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedCalendarId, selectedDate])

    React.useEffect(() => {
        void refreshAppointmentCounts()
        // Update day chips when the calendar or visible range changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedCalendarId, selectedDate, calendarView, monthViewStart])

    React.useEffect(() => {
        setFocusedDate(selectedDate)
    }, [selectedDate])

    React.useEffect(() => {
        if (normalizarTexto(searchQuery).length < 2) return
        const timer = setTimeout(() => void carregarIndiceBusca(), 300)
        return () => clearTimeout(timer)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchQuery, selectedCalendarId])

    React.useEffect(() => {
        atualizarStaffAccess(false)
        atualizarStaffPassword("")
        setShowAppointmentModal(false)
        setAppointmentCounts({})
        setAppointmentNamesByDate({})
        setCountsLoadError(false)
        setDetailsLoadError(false)
        setSearchQuery("")
        setSearchIndex(null)
        setSearchLoadError(false)
        setEditingAppointmentId("")
        setEditingAppointmentDate("")
        setCustomDateSelected(false)
        setCalendarHours([])
        setAppointments([])
        setBlocks([])
        setFields([])
        setStaff([])
        setLoadedDetailsKey("")
        setLoading(true)
    }, [selectedCalendarId])

    const selecionarEquipe = (valor: number) => {
        if (!Number.isInteger(valor) || valor < 1) {
            setError("Informe um número de equipe válido.")
            return
        }
        setError("")
        setNotice("")
        window.localStorage.setItem("calendar-selected-team", String(valor))
        setTeamId(valor)
        setTeamInput(String(valor))
        setAvailableTeams(current => Array.from(new Set([...current, valor])).sort((a, b) => a - b))
    }

    function selecionarDataPersonalizada(valor: string) {
        if (!valor) return
        setSelectedDate(valor)
        setMonthViewStart(valor.slice(0, 7) + "-01")
        setCustomDateSelected(true)
    }

    function aoAlterarDataPersonalizada(event: React.ChangeEvent<HTMLInputElement>) {
        selecionarDataPersonalizada(event.target.value)
    }

    function selecionarDataDoCalendario(valor: string) {
        setSelectedDate(valor)
        setCustomDateSelected(false)
    }

    function rolarParaSemanaAtual() {
        const alvo = calendarDatesRef.current?.querySelector('[data-semana-atual="true"]')
        if (alvo instanceof HTMLElement) {
            const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches
            alvo.scrollIntoView({ block: "center", behavior: reduzirMovimento ? "auto" : "smooth" })
        }
    }

    function irParaHoje() {
        setSelectedDate(hojeIso())
        setMonthViewStart(hojeIso().slice(0, 7) + "-01")
        setCustomDateSelected(false)
        window.requestAnimationFrame(() => window.requestAnimationFrame(rolarParaSemanaAtual))
    }

    const updateScheduleDay = (weekday: number, changes: Partial<CalendarScheduleDay>) => setCalendarSchedule(current => current.map(day => day.weekday === weekday ? { ...day, ...changes } : day))

    const abrirEditorDeHorarios = () => {
        const defaults = horarioPadrao()
        setCalendarSchedule(DIAS_SEMANA.map(day => {
            const morning = calendarHours.find(hours => hours.weekday === day.weekday && hours.period === 1)
            const afternoon = calendarHours.find(hours => hours.weekday === day.weekday && hours.period === 2)
            const fallback = defaults.find(item => item.weekday === day.weekday)
            return {
                weekday: day.weekday,
                enabled: Boolean(morning || afternoon),
                morningStart: morning?.starts_at.slice(0, 5) || fallback?.morningStart || "08:00",
                morningEnd: morning?.ends_at.slice(0, 5) || fallback?.morningEnd || "12:00",
                afternoonEnabled: Boolean(afternoon),
                afternoonStart: afternoon?.starts_at.slice(0, 5) || fallback?.afternoonStart || "13:00",
                afternoonEnd: afternoon?.ends_at.slice(0, 5) || fallback?.afternoonEnd || "17:00",
            }
        }))
        setError("")
        setShowScheduleEditModal(true)
    }

    const saveCalendar = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        setError("")
        setNotice("")
        if (!calendarName.trim()) {
            setError("Informe um nome para o calendário.")
            return
        }
        if (calendarPassword.length < 4) {
            setError("A senha da equipe precisa ter pelo menos 4 caracteres.")
            return
        }
        const invalidSchedule = calendarSchedule.find(day => day.enabled && (
            day.morningStart >= day.morningEnd
            || (day.afternoonEnabled && (day.afternoonStart >= day.afternoonEnd || day.afternoonStart < day.morningEnd))
        ))
        const hours = calendarSchedule.flatMap(day => day.enabled ? [
            { weekday: day.weekday, period: 1, starts_at: day.morningStart, ends_at: day.morningEnd },
            ...(day.afternoonEnabled ? [{ weekday: day.weekday, period: 2, starts_at: day.afternoonStart, ends_at: day.afternoonEnd }] : []),
        ] : [])
        if (invalidSchedule) {
            setError("Confira os horários: cada período precisa ter início antes do fim, e a tarde deve começar após a manhã.")
            return
        }
        if (!hours.length) {
            setError("Selecione pelo menos um dia e um horário para este calendário.")
            return
        }
        setSaving(true)
        if (!teamId) {
            setError("Selecione uma equipe antes de criar um calendário.")
            return
        }
        try {
            const { data, error: saveError } = await supabase.functions.invoke("calendar-staff", {
                body: {
                    action: "create_calendar",
                    team: teamId,
                    name: calendarName.trim(),
                    description: calendarDescription.trim() || null,
                    color: calendarColor,
                    defaultDurationMinutes: defaultDuration ? Number(defaultDuration) : null,
                    password: calendarPassword,
                    hours,
                },
            })
            if (saveError) {
                const response = saveError.context instanceof Response ? saveError.context : null
                const payload = response ? await response.clone().json().catch(() => null) as { error?: string } | null : null
                throw new Error(payload?.error || saveError.message || "Não foi possível criar o calendário.")
            }
            if (data?.error || !data?.calendar?.id) throw new Error(data?.error || "O Supabase não retornou o calendário criado.")
            setCalendarName("")
            setCalendarDescription("")
            setDefaultDuration("")
            setCalendarPassword("")
            setCalendarSchedule(horarioPadrao())
            setShowCalendarForm(false)
            setNotice("Calendário criado.")
            await refreshCalendarList(data.calendar.id)
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Falha ao conectar com a função calendar-staff.")
        } finally {
            setSaving(false)
        }
    }

    const saveCalendarHours = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!activeCalendar || !staffAccessRef.current) return
        setError("")
        setNotice("")
        const invalidSchedule = calendarSchedule.find(day => day.enabled && (
            day.morningStart >= day.morningEnd
            || (day.afternoonEnabled && (day.afternoonStart >= day.afternoonEnd || day.afternoonStart < day.morningEnd))
        ))
        const hours = calendarSchedule.flatMap(day => day.enabled ? [
            { weekday: day.weekday, period: 1, starts_at: day.morningStart, ends_at: day.morningEnd },
            ...(day.afternoonEnabled ? [{ weekday: day.weekday, period: 2, starts_at: day.afternoonStart, ends_at: day.afternoonEnd }] : []),
        ] : [])
        if (invalidSchedule) {
            setError("Confira os horários: cada período precisa ter início antes do fim, e o segundo turno deve começar após a manhã.")
            return
        }
        if (!hours.length) {
            setError("Selecione pelo menos um dia e um horário para este calendário.")
            return
        }
        setSaving(true)
        try {
            const { data, error: updateError } = await supabase.functions.invoke("calendar-staff", {
                body: { action: "update_calendar_hours", calendarId: activeCalendar.id, password: staffPasswordRef.current, hours },
            })
            if (updateError || data?.error) throw new Error(data?.error || updateError?.message || "Não foi possível atualizar os horários.")
            setShowScheduleEditModal(false)
            const updatedHours = hours.map(period => ({ weekday: period.weekday, period: period.period, starts_at: period.starts_at, ends_at: period.ends_at }))
            setCalendarHours(updatedHours)
            updateCachedCalendarMetadata(activeCalendar.id, { hours: updatedHours })
            setNotice("Horários do calendário atualizados.")
            const selectedWeekday = new Date(selectedDate + "T12:00:00").getDay()
            if (!hours.some(period => period.weekday === selectedWeekday) && (appointmentCounts[selectedDate] || 0) === 0) {
                const nextOpenDate = Array.from({ length: 7 }, (_, offset) => deslocarData(selectedDate, offset))
                    .find(date => hours.some(period => period.weekday === new Date(date + "T12:00:00").getDay()))
                if (nextOpenDate) {
                    setCustomDateSelected(false)
                    setSelectedDate(nextOpenDate)
                }
            }
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Não foi possível atualizar os horários.")
        } finally {
            setSaving(false)
        }
    }

    const imprimirAgendaCompleta = async () => {
        if (!activeCalendar || printingSchedule) return
        const printWindow = window.open("about:blank", "_blank")
        if (!printWindow) {
            setError("Permita pop-ups para abrir a agenda para impressão.")
            return
        }
        printWindow.document.title = "Preparando PDF…"
        printWindow.document.body.textContent = "Preparando a agenda para impressão…"
        setPrintingSchedule(true)
        setError("")
        try {
            const futuros = await carregarAgendamentosFuturos(activeCalendar.id)
            const html = gerarHtmlImpressaoAgenda(activeCalendar.name, teamId, futuros, staff, fields)
            const blobUrl = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }))
            const revogarUrl = () => URL.revokeObjectURL(blobUrl)
            printWindow.addEventListener("afterprint", revogarUrl, { once: true })
            window.setTimeout(revogarUrl, 60000)
            printWindow.location.href = blobUrl
        } catch {
            printWindow.close()
            setError("Não foi possível carregar os agendamentos para impressão. Tente novamente.")
        } finally {
            setPrintingSchedule(false)
        }
    }

    const printAppointmentConfirmation = async (appointment: AppointmentRecord, printWindow: Window) => {
        // pdf-lib (~176 kB gz) só baixa ao imprimir a confirmação, não no
        // carregamento da agenda.
        const [response, { PDFDocument, PDFHexString, PDFName }] = await Promise.all([
            fetch("/appointment-confirmation-template.pdf"),
            import("pdf-lib"),
        ])
        if (!response.ok) throw new Error("Não foi possível carregar o modelo da confirmação.")
        const document = await PDFDocument.load(await response.arrayBuffer())
        const form = document.getForm()
        const cabecalhoConfirmacao = "AO ACOLHIMENTO (CONSULTA MÉDICA DE ENCAIXE)"
        const documentTitle = form.getDropdown("Dropdown1")
        documentTitle.setOptions([cabecalhoConfirmacao])
        documentTitle.select(cabecalhoConfirmacao)
        documentTitle.acroField.dict.set(PDFName.of("DV"), PDFHexString.fromText(cabecalhoConfirmacao))
        documentTitle.enableReadOnly()
        const [year, month, day] = appointment.appointment_date.split("-")
        const weekday = new Date(Number(year), Number(month) - 1, Number(day), 12).getDay()
        const firstAvailableTime = calendarHours
            .filter(hours => hours.weekday === weekday)
            .sort((left, right) => left.period - right.period || left.starts_at.localeCompare(right.starts_at))[0]?.starts_at.slice(0, 5) || ""
        const scheduledTime = appointment.start_time?.slice(0, 5) || firstAvailableTime
        const weekdayName = DIAS_SEMANA.find(item => item.weekday === weekday)?.name.toLowerCase() || ""
        const shortYear = year.slice(-2)
        const appointmentDateLabel = `${day}/${month}/${shortYear}${weekdayName ? ` (${weekdayName})` : ""}`
        const horaChegada = scheduledTime ? scheduledTime.split(":")[0] : ""
        const horarioLabel = horaChegada
            ? `comparecer às ${horaChegada}h - por ordem de chegada`
            : "comparecer por ordem de chegada"
        const customFieldLines = fields.filter(field => field.is_active !== false)
            .filter(field => appointment.custom_values[field.field_key] !== undefined && appointment.custom_values[field.field_key] !== "" && appointment.custom_values[field.field_key] !== null)
            .map(field => `${field.label}: ${textoDoCampo(appointment.custom_values[field.field_key])}`)
        const textLines = [
            `DATA: ${appointmentDateLabel}`,
            `HORÁRIO: ${horarioLabel}`,
            ...(customFieldLines.length ? ["", ...customFieldLines] : []),
        ]
        form.getTextField("Text1").setText((appointment.patient_name || "").toUpperCase())
        form.getTextField("Text2").setText(textLines.join("\n"))
        form.getTextField("Text2").setFontSize(11)
        const issuedAt = new Date(appointment.created_at)
        const issueDateParts = new Intl.DateTimeFormat("pt-BR", {
            timeZone: "America/Fortaleza",
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
        }).formatToParts(issuedAt)
        const issueDay = issueDateParts.find(part => part.type === "day")?.value || ""
        const issueMonth = issueDateParts.find(part => part.type === "month")?.value || ""
        const issueYear = issueDateParts.find(part => part.type === "year")?.value || ""
        form.getTextField("DD").setText(issueDay)
        form.getTextField("MM").setText(issueMonth)
        form.getTextField("YYYY").setText(issueYear)
        form.updateFieldAppearances()
        document.catalog.delete(PDFName.of("OpenAction"))
        const pdfBytes = await document.save()
        const pdfBuffer = new ArrayBuffer(pdfBytes.byteLength)
        new Uint8Array(pdfBuffer).set(pdfBytes)
        const pdfUrl = URL.createObjectURL(new Blob([pdfBuffer], { type: "application/pdf" }))
        printWindow.onload = () => {
            printWindow.focus()
            printWindow.print()
        }
        printWindow.location.href = pdfUrl
        window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 60000)
    }

    const saveAppointment = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!activeCalendar || !patientName.trim()) return
        if (bloqueioDeHorario) return
        if (retroativoBloqueado) {
            setError("Não é possível agendar em data passada.")
            return
        }
        /* Duplicado/horário ocupado: aviso não-bloqueante, ele confirma.
           Compara com a lista do dia já carregada (caso comum). */
        if (calendarDetailsReady) {
            const nomeNormalizado = normalizarTexto(patientName)
            const mesmoPaciente = appointments.find(item => item.id !== editingAppointmentId
                && normalizarTexto(item.patient_name) === nomeNormalizado)
            const horarioOcupado = appointmentTime
                ? appointments.find(item => item.id !== editingAppointmentId
                    && item.start_time?.slice(0, 5) === appointmentTime.slice(0, 5)
                    && item.id !== mesmoPaciente?.id)
                : undefined
            const avisos: string[] = []
            if (mesmoPaciente) avisos.push(`${mesmoPaciente.patient_name} já tem agendamento neste dia${mesmoPaciente.start_time ? ` às ${rotuloHora(mesmoPaciente.start_time)}` : ""}.`)
            if (horarioOcupado) avisos.push(`Horário ${rotuloHora(appointmentTime)} já ocupado por ${horarioOcupado.patient_name}.`)
            if (avisos.length && !window.confirm(`${avisos.join("\n")}\nSalvar mesmo assim?`)) return
        }
        const usarAutorizacaoEquipe = avisoForaDoHorario && podeSubstituirHorario
        const isNewAppointment = !editingAppointmentId
        const confirmationWindow = isNewAppointment ? window.open("about:blank", "_blank") : null
        if (confirmationWindow) {
            confirmationWindow.document.title = "Preparando confirmação"
            confirmationWindow.document.body.textContent = "Preparando a confirmação para impressão…"
        }
        setSaving(true)
        setError("")
        const appointment = {
            appointment_date: selectedDate,
            start_time: appointmentTime || null,
            patient_name: capitalizarSeTudoMaiusculo(patientName.trim()),
            staff_id: appointmentStaff || null,
            custom_values: fields.reduce((values, field) => {
                const value = customValues[field.field_key]
                values[field.field_key] = field.field_type === "text" && typeof value === "string" ? capitalizarSeTudoMaiusculo(value) : value
                return values
            }, {} as Record<string, unknown>),
        }
        const existingAppointment = appointments.find(item => item.id === editingAppointmentId)
        let savedAppointment: AppointmentRecord
        if (editingAppointmentId) {
            const { data, error: updateError } = await supabase.functions.invoke("calendar-staff", {
                body: { action: "update_appointment", calendarId: activeCalendar.id, password: staffPasswordRef.current, appointmentId: editingAppointmentId, appointment },
            })
            if (updateError || data?.error || !existingAppointment) {
                confirmationWindow?.close()
                setSaving(false)
                setError(await erroDeInvoke(updateError, (data as { error?: string } | null)?.error || "Não foi possível salvar o agendamento. Verifique a senha ou tente novamente."))
                return
            }
            savedAppointment = { ...existingAppointment, ...appointment }
        } else if (usarAutorizacaoEquipe) {
            const { data, error: createError } = await supabase.functions.invoke("calendar-staff", {
                body: { action: "create_appointment", calendarId: activeCalendar.id, password: staffPasswordRef.current, appointment },
            })
            if (createError || data?.error || !data?.appointment) {
                confirmationWindow?.close()
                setSaving(false)
                setError(await erroDeInvoke(createError, (data as { error?: string } | null)?.error || "Não foi possível salvar o agendamento autorizado."))
                return
            }
            savedAppointment = data.appointment as AppointmentRecord
        } else {
            const { data, error: insertError } = await supabase.from("appointments")
                .insert({ ...appointment, calendar_id: activeCalendar.id, status: "scheduled" })
                .select("*").single()
            if (insertError || !data) {
                confirmationWindow?.close()
                setSaving(false)
                setError("Não foi possível salvar o agendamento. Tente novamente.")
                return
            }
            savedAppointment = data as unknown as AppointmentRecord
        }
        setSaving(false)
        setShowAppointmentModal(false)
        setAppointments(current => [...current.filter(item => item.id !== savedAppointment.id), savedAppointment].sort((left, right) => (left.start_time || "").localeCompare(right.start_time || "") || left.created_at.localeCompare(right.created_at)))
        setEditingAppointmentId("")
        setEditingAppointmentDate("")
        setPatientName("")
        setAppointmentTime("")
        setAppointmentStaff("")
        setCustomValues({})
        setSearchIndex(null)
        showAppointmentNotice(editingAppointmentId ? "Agendamento atualizado." : "Agendamento criado.")
        if (isNewAppointment && confirmationWindow) {
            try {
                await printAppointmentConfirmation(savedAppointment, confirmationWindow)
            } catch (cause) {
                confirmationWindow.close()
                setError(cause instanceof Error ? `Agendamento salvo, mas não foi possível gerar a confirmação: ${cause.message}` : "Agendamento salvo, mas não foi possível gerar a confirmação.")
            }
        } else if (isNewAppointment) {
            showAppointmentNotice("Agendamento criado. Permita pop-ups para abrir a confirmação para impressão.")
        }
        await refreshAppointmentCounts()
    }

    const unlockStaffAccess = async () => {
        const calendar = activeCalendarRef.current
        const password = staffPasswordRef.current
        if (!calendar || !password || staffUnlockingRef.current) return
        staffUnlockingRef.current = true
        setStaffUnlocking(true)
        setError("")
        try {
            const { data, error: verifyError } = await supabase.functions.invoke("calendar-staff", {
                body: { action: "verify_password", calendarId: calendar.id, password },
            })
            if (verifyError || !data?.valid) {
                atualizarStaffAccess(false)
                setError(data?.error || verifyError?.message || "Senha incorreta ou função de equipe indisponível.")
                return
            }
            atualizarStaffAccess(true)
            setShowStaffPasswordDialog(false)
            setNotice("Edição da equipe desbloqueada neste navegador.")
            const pendingAction = pendingStaffActionRef.current
            pendingStaffActionRef.current = null
            if (pendingAction) pendingAction()
        } catch (cause) {
            atualizarStaffAccess(false)
            setError(cause instanceof Error ? cause.message : "Não foi possível verificar a senha da equipe.")
        } finally {
            staffUnlockingRef.current = false
            setStaffUnlocking(false)
        }
    }

    const verifyStaffPassword = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        await unlockStaffAccess()
    }

    const openStaffManager = () => {
        if (staffAccessRef.current) setShowStaffManagerDialog(true)
    }

    const executarComDesbloqueio = (acao: () => void) => {
        if (staffAccessRef.current) {
            acao()
            return
        }
        pendingStaffActionRef.current = acao
        setError("")
        atualizarStaffPassword("")
        setShowStaffPasswordDialog(true)
    }

    const acaoConfigurar = (acao: () => void) => {
        setShowConfigMenu(false)
        executarComDesbloqueio(acao)
    }

    const pedirEditarAgendamento = (appointment: AppointmentRecord) => {
        executarComDesbloqueio(() => startEditingAppointment(appointment))
    }

    const pedirExcluirAgendamento = (appointmentId: string) => {
        executarComDesbloqueio(() => void deleteAppointment(appointmentId))
    }

    function fecharDialogoSenha() {
        pendingStaffActionRef.current = null
        setShowStaffPasswordDialog(false)
        atualizarStaffPassword("")
    }

    function fecharDialogoExcluirCalendario() {
        if (deletingCalendarRef.current) return
        deleteCalendarTargetIdRef.current = ""
        setShowDeleteCalendarDialog(false)
        setDeleteCalendarConfirmName("")
        setDeleteCalendarFutureCount(null)
        setDeleteCalendarCountLoading(false)
        setDeleteCalendarCountError("")
        setDeleteCalendarError("")
    }

    const abrirNovoAgendamento = () => {
        setEditingAppointmentId("")
        setEditingAppointmentDate("")
        setPatientName("")
        setAppointmentTime("")
        setAppointmentStaff("")
        setCustomValues({})
        setError("")
        setShowAppointmentModal(true)
    }

    const startEditingAppointment = (appointment: AppointmentRecord) => {
        setEditingAppointmentId(appointment.id)
        setEditingAppointmentDate(appointment.appointment_date)
        setPatientName(appointment.patient_name)
        setAppointmentTime(appointment.start_time || "")
        setAppointmentStaff(appointment.staff_id || "")
        setCustomValues(appointment.custom_values || {})
        setError("")
        setShowAppointmentModal(true)
    }

    const cancelEditingAppointment = () => {
        setShowAppointmentModal(false)
        setEditingAppointmentId("")
        setEditingAppointmentDate("")
        setPatientName("")
        setAppointmentTime("")
        setAppointmentStaff("")
        setCustomValues({})
    }

    /* Reimpressão pelo card: mesmo PDF do fluxo de salvar, sem trava nova
       (salvar agendamento novo também não exige desbloqueio). */
    const reimprimirConfirmacao = async (appointment: AppointmentRecord) => {
        if (printingConfirmationId) return
        const printWindow = window.open("about:blank", "_blank")
        if (!printWindow) {
            showAppointmentNotice("Permita pop-ups para abrir a confirmação para impressão.")
            return
        }
        printWindow.document.title = "Preparando confirmação"
        printWindow.document.body.textContent = "Preparando a confirmação para impressão…"
        setPrintingConfirmationId(appointment.id)
        setError("")
        try {
            await printAppointmentConfirmation(appointment, printWindow)
        } catch (cause) {
            printWindow.close()
            setError(cause instanceof Error ? `Não foi possível gerar a confirmação: ${cause.message}` : "Não foi possível gerar a confirmação.")
        } finally {
            setPrintingConfirmationId("")
        }
    }

    const deleteAppointment = async (appointmentId: string) => {
        const calendar = activeCalendarRef.current
        if (!calendar || !staffAccessRef.current || !window.confirm("Marcar este agendamento como excluído?")) return
        setError("")
        const { data, error: deleteError } = await supabase.functions.invoke("calendar-staff", {
            body: { action: "delete_appointment", calendarId: calendar.id, password: staffPasswordRef.current, appointmentId },
        })
        if (deleteError || data?.error) {
            setError(data?.error || "Não foi possível excluir o agendamento.")
            return
        }
        if (editingAppointmentId === appointmentId) cancelEditingAppointment()
        setAppointments(current => current.filter(appointment => appointment.id !== appointmentId))
        setSearchIndex(null)
        showAppointmentNotice("Agendamento marcado como excluído.")
        await refreshAppointmentCounts()
    }

    const carregarContagemFutura = async (targetId: string) => {
        try {
            const { count, error: countError } = await supabase.from("appointments")
                .select("id", { count: "exact", head: true })
                .eq("calendar_id", targetId)
                .eq("status", "scheduled")
                .gte("appointment_date", hojeIso())
            if (deleteCalendarTargetIdRef.current !== targetId) return
            setDeleteCalendarCountLoading(false)
            if (countError) {
                setDeleteCalendarCountError("Não foi possível contar os agendamentos futuros.")
                return
            }
            setDeleteCalendarFutureCount(count ?? 0)
        } catch {
            if (deleteCalendarTargetIdRef.current !== targetId) return
            setDeleteCalendarCountLoading(false)
            setDeleteCalendarCountError("Não foi possível contar os agendamentos futuros.")
        }
    }

    const pedirExcluirCalendario = () => {
        const calendar = activeCalendarRef.current
        if (!calendar) return
        deleteCalendarTargetIdRef.current = calendar.id
        setDeleteCalendarConfirmName("")
        setDeleteCalendarError("")
        setDeleteCalendarCountError("")
        setDeleteCalendarFutureCount(null)
        setDeleteCalendarCountLoading(true)
        setShowDeleteCalendarDialog(true)
        void carregarContagemFutura(calendar.id)
    }

    const excluirCalendario = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        const calendar = calendars.find(item => item.id === deleteCalendarTargetIdRef.current) || null
        if (!calendar || !staffAccessRef.current || deletingCalendarRef.current || deleteCalendarCountLoading || deleteCalendarCountError || deleteCalendarFutureCount === null) return
        if (deleteCalendarConfirmName.trim() !== calendar.name) return
        deletingCalendarRef.current = true
        setDeletingCalendar(true)
        setDeleteCalendarError("")
        try {
            const { data, error: deleteError } = await supabase.functions.invoke("calendar-staff", {
                body: { action: "delete_calendar", calendarId: calendar.id, password: staffPasswordRef.current },
            })
            if (deleteError || data?.error) throw new Error(data?.error || deleteError?.message || "Não foi possível excluir o calendário.")
            const remaining = calendars.filter(item => item.id !== calendar.id)
            setCalendars(remaining)
            setCalendarMetadataById(current => {
                const updated = { ...current }
                delete updated[calendar.id]
                return updated
            })
            if (selectedCalendarId === calendar.id) {
                const nextCalendar = [...remaining].sort((left, right) => left.name.localeCompare(right.name, "pt-BR", { sensitivity: "base" }))[0]
                setSelectedCalendarId(nextCalendar?.id || "")
            }
            deletingCalendarRef.current = false
            fecharDialogoExcluirCalendario()
            setNotice(`Calendário ${calendar.name} excluído.`)
        } catch (cause) {
            setDeleteCalendarError(cause instanceof Error ? cause.message : "Não foi possível excluir o calendário.")
        } finally {
            deletingCalendarRef.current = false
            setDeletingCalendar(false)
        }
    }

    const saveField = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!activeCalendar || !fieldLabel.trim()) return
        const keyBase = chaveDoCampo(fieldLabel)
        const count = fields.filter(field => field.field_key === keyBase || field.field_key.startsWith(keyBase + "_")).length
        const key = count ? keyBase + "_" + (count + 1) : keyBase
        const options = fieldOptions.split(",").map(option => option.trim()).filter(Boolean)
        if ((fieldType === "dropdown" || fieldType === "multi_select") && options.length === 0) {
            setError("Informe ao menos uma opção para este campo.")
            return
        }
        setSaving(true)
        setError("")
        const { data, error: saveError } = await supabase.functions.invoke("calendar-staff", {
            body: {
                action: "create_field",
                calendarId: activeCalendar.id,
                password: staffPasswordRef.current,
                field: { field_key: key, label: fieldLabel.trim(), field_type: fieldType, is_required: fieldRequired, options, display_order: fields.length },
            },
        })
        setSaving(false)
        if (saveError || data?.error) {
            setError(data?.error || "Não foi possível adicionar o campo.")
            return
        }
        setFieldLabel("")
        setFieldOptions("")
        setFieldRequired(false)
        setShowFieldForm(false)
        const newField = {
            id: data.fieldId,
            calendar_id: activeCalendar.id,
            field_key: key,
            label: fieldLabel.trim(),
            field_type: fieldType,
            is_required: fieldRequired,
            is_active: true,
            options,
            display_order: fields.length,
        }
        setFields(current => [...current, newField])
        updateCachedCalendarMetadata(activeCalendar.id, { fields: [...fields, newField] })
        setNotice("Campo adicionado ao calendário.")
    }

    const updateCalendarField = async (field: CalendarField, updates: { is_active?: boolean; is_required?: boolean }) => {
        const calendar = activeCalendarRef.current
        if (!calendar || !staffAccessRef.current || saving) return
        setSaving(true)
        setError("")
        const { data, error: updateError } = await supabase.functions.invoke("calendar-staff", {
            body: { action: "update_field", calendarId: calendar.id, password: staffPasswordRef.current, fieldId: field.id, fieldUpdates: updates },
        })
        setSaving(false)
        if (updateError || data?.error) {
            setError(data?.error || updateError?.message || "Não foi possível atualizar o campo.")
            return
        }
        const updatedFields = fields.map(item => item.id === field.id ? { ...item, ...updates } : item)
        setFields(updatedFields)
        updateCachedCalendarMetadata(calendar.id, { fields: updatedFields })
        setNotice("Campo atualizado.")
    }

    const saveStaff = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!activeCalendar || !staffName.trim()) return
        setSaving(true)
        setError("")
        const { data, error: saveError } = await supabase.functions.invoke("calendar-staff", {
            body: { action: "create_staff", calendarId: activeCalendar.id, password: staffPasswordRef.current, staff: { name: staffName.trim(), color: staffColor } },
        })
        setSaving(false)
        if (saveError || data?.error) {
            const response = saveError?.context instanceof Response ? saveError.context : null
            const payload = response ? await response.clone().json().catch(() => null) as { error?: string } | null : null
            setError(data?.error || payload?.error || saveError?.message || "Não foi possível adicionar o profissional.")
            return
        }
        setStaffName("")
        setShowStaffForm(false)
        const restoredStaff = staff.find(person => person.name.trim().toLocaleLowerCase() === staffName.trim().toLocaleLowerCase())
        let updatedStaff: StaffRecord[]
        if (restoredStaff) {
            updatedStaff = staff.map(person => person.id === restoredStaff.id ? { ...person, color: staffColor, is_active: true } : person)
            setStaff(updatedStaff)
        } else if (data?.staffId) {
            updatedStaff = [...staff, { id: data.staffId, calendar_id: activeCalendar.id, name: staffName.trim(), color: staffColor, is_active: true }]
            setStaff(updatedStaff)
        } else {
            updatedStaff = staff
        }
        updateCachedCalendarMetadata(activeCalendar.id, { staff: updatedStaff })
        setNotice("Profissional adicionado.")
    }

    const removeStaff = async (person: StaffRecord) => {
        const calendar = activeCalendarRef.current
        if (!calendar || !staffAccessRef.current || removingStaffId) return
        setRemovingStaffId(person.id)
        setError("")
        try {
            const { data, error: removeError } = await supabase.functions.invoke("calendar-staff", {
                body: { action: "remove_staff", calendarId: calendar.id, password: staffPasswordRef.current, staffId: person.id },
            })
            if (removeError || data?.error) throw new Error(data?.error || removeError?.message || "Não foi possível remover o profissional.")
            if (appointmentStaff === person.id) setAppointmentStaff("")
            const updatedStaff = staff.map(member => member.id === person.id ? { ...member, is_active: false } : member)
            setStaff(updatedStaff)
            updateCachedCalendarMetadata(calendar.id, { staff: updatedStaff })
            setNotice(`${person.name} removido da lista de profissionais.`)
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Não foi possível remover o profissional.")
        } finally {
            setRemovingStaffId("")
        }
    }

    const saveBlock = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!activeCalendar || !blockLabel.trim() || !blockStart || !blockEnd) return
        setSaving(true)
        setError("")
        const { data, error: saveError } = await supabase.functions.invoke("calendar-staff", {
            body: {
                action: "create_time_block",
                calendarId: activeCalendar.id,
                password: staffPasswordRef.current,
                timeBlock: { label: blockLabel.trim(), starts_at: new Date(blockStart).toISOString(), ends_at: new Date(blockEnd).toISOString() },
            },
        })
        setSaving(false)
        if (saveError || data?.error) {
            setError(data?.error || "Não foi possível criar o aviso.")
            return
        }
        setBlockLabel("")
        setBlockStart("")
        setBlockEnd("")
        setShowBlockForm(false)
        const savedBlock = data?.blockId ? {
            id: data.blockId,
            calendar_id: activeCalendar.id,
            label: blockLabel.trim(),
            starts_at: new Date(blockStart).toISOString(),
            ends_at: new Date(blockEnd).toISOString(),
        } : null
        const dayBounds = limitesDoDia(selectedDate)
        if (savedBlock && savedBlock.starts_at < dayBounds.fim && savedBlock.ends_at >= dayBounds.inicio) {
            setBlocks(current => [...current, savedBlock])
        }
        setNotice("Aviso criado.")
    }

    const setCustomValue = (key: string, value: unknown) => {
        setCustomValues(current => ({ ...current, [key]: value }))
    }

    const labelStyle: React.CSSProperties = { display: "grid", gap: 6, fontSize: "var(--text-sm)", color: "var(--text-muted)", fontWeight: 600, fontFamily: 'var(--font-sans)' }
    const inputStyle: React.CSSProperties = { width: "100%", height: "var(--control-h-lg)", boxSizing: "border-box", border: "1px solid var(--border-input)", borderRadius: "var(--radius-md)", padding: "8px 12px", color: "var(--text)", background: "var(--field-bg)", font: "var(--text-md) var(--font-sans)", colorScheme: "light dark" }
    const buttonStyle: React.CSSProperties = { border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-pill)", minHeight: "var(--control-h-lg)", padding: "8px 14px", background: "var(--fill-subtle)", color: "var(--text)", font: "600 var(--text-sm) var(--font-sans)", cursor: "pointer" }
    const primaryStyle: React.CSSProperties = { ...buttonStyle, borderColor: "var(--accent)", background: "var(--accent)", color: "var(--text-on-accent)" }
    const menuItemStyle: React.CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, width: "100%", minHeight: 40, padding: "8px 12px", border: "none", borderRadius: "var(--radius-sm)", background: "transparent", color: "var(--text)", font: "500 var(--text-md) var(--font-sans)", textAlign: "left", cursor: "pointer" }

    const scheduleEditor = <div style={{ display: "grid", gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: "var(--text-md)", fontWeight: 600 }}>Dias e horários de atendimento</h3>
        {calendarSchedule.map(day => <div key={day.weekday} className="calendar-schedule-day" style={{ padding: 10, border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-md)" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 40, fontSize: 13, fontWeight: 600, color: "var(--text)", cursor: "pointer" }}><input type="checkbox" checked={day.enabled} onChange={event => updateScheduleDay(day.weekday, { enabled: event.target.checked })} />{DIAS_SEMANA.find(item => item.weekday === day.weekday)?.name}</label>
            {day.enabled ? <>
                <div style={{ display: "grid", gap: 5 }}><span style={{ fontSize: 11, fontWeight: 600 }}>Manhã</span><div className="calendar-session-inputs"><label style={labelStyle}>Início<input required type="time" value={day.morningStart} onChange={event => updateScheduleDay(day.weekday, { morningStart: event.target.value })} style={inputStyle} /></label><label style={labelStyle}>Fim<input required type="time" value={day.morningEnd} onChange={event => updateScheduleDay(day.weekday, { morningEnd: event.target.value })} style={inputStyle} /></label></div></div>
                <div style={{ display: "grid", gap: 5 }}><label style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 40, fontSize: 12, fontWeight: 600, cursor: "pointer" }}><input type="checkbox" checked={day.afternoonEnabled} onChange={event => updateScheduleDay(day.weekday, { afternoonEnabled: event.target.checked })} />Segundo turno</label>{day.afternoonEnabled ? <div className="calendar-session-inputs"><label style={labelStyle}>Início<input required type="time" value={day.afternoonStart} onChange={event => updateScheduleDay(day.weekday, { afternoonStart: event.target.value })} style={inputStyle} /></label><label style={labelStyle}>Fim<input required type="time" value={day.afternoonEnd} onChange={event => updateScheduleDay(day.weekday, { afternoonEnd: event.target.value })} style={inputStyle} /></label></div> : <span className="calendar-muted" style={{ fontSize: 10 }}>Sem segundo turno</span>}</div>
            </> : <span className="calendar-muted" style={{ fontSize: 11 }}>Fechado</span>}
        </div>)}
    </div>

    const renderCalendarDate = (date: string, isMonth: boolean) => {
        const isSelected = date === selectedDate
        const hoje = hojeIso()
        const isToday = date === hoje
        const isCurrentWeek = inicioDaSemanaIso(date) === inicioDaSemanaIso(hoje)
        const holiday = feriadoNacional(date)
        const count = appointmentCounts[date] || 0
        const isPastDate = date < hojeIso()
        const countColor = corDoDia(count)
        const patientNames = appointmentNamesByDate[date] || []
        return <button type="button" data-data={date} data-semana-atual={isCurrentWeek ? "true" : undefined} tabIndex={date === dataFocavel ? 0 : -1} aria-label={rotuloDiaAcessivel(date, count, holiday, isToday, isCurrentWeek)} title={holiday || undefined} aria-pressed={isSelected} onClick={() => selecionarDataDoCalendario(date)} onKeyDown={aoTeclarNaGrade(date)} onFocus={() => setFocusedDate(date)} style={{ position: "relative", display: "flex", width: "100%", minWidth: 0, minHeight: isMonth ? 72 : 200, boxSizing: "border-box", flexDirection: "column", alignItems: "flex-start", gap: 5, padding: "8px 7px", borderRadius: "var(--radius-md)", border: isSelected ? "2px solid var(--text)" : `1px solid ${holiday ? "color-mix(in srgb, var(--danger) 55%, transparent)" : countColor.border}`, boxShadow: isCurrentWeek ? "inset 0 0 0 2px var(--accent)" : undefined, background: countColor.background, color: "var(--text)", opacity: isPastDate && count === 0 ? 0.65 : 1, textAlign: "left", cursor: "pointer" }}>
            {isToday ? <span aria-hidden="true" style={{ position: "absolute", top: 9, right: 8, width: 8, height: 8, borderRadius: "50%", background: "var(--accent)" }} /> : null}
            <span className="calendar-date-display" style={{ fontSize: 18, lineHeight: 1.1, fontWeight: isSelected || isToday ? 600 : 500 }}>{date.slice(8, 10)}<span style={{ fontSize: 14, fontWeight: 400, marginLeft: 2 }}>/</span><span style={{ fontSize: 14, fontWeight: 400, marginLeft: 1 }}>{date.slice(5, 7)}</span></span>
            {holiday ? <span aria-hidden="true" style={{ position: "absolute", left: 7, bottom: 6, color: "var(--warn)", fontSize: 10, fontWeight: 700 }}>F</span> : null}
            {isMonth ? <span aria-label={`${count} agendamentos`} style={{ position: "absolute", right: 7, bottom: 6, display: "inline-flex", alignItems: "center", maxWidth: "100%", borderRadius: "var(--radius-pill)", padding: "3px 7px", background: countColor.badge, color: countColor.badgeText, fontSize: 10, fontWeight: 600, whiteSpace: "nowrap" }}>{count}</span> : <div style={{ display: "grid", gap: 3, width: "100%", maxHeight: 150, overflowY: "auto", fontSize: 14, lineHeight: 1.3 }}>{patientNames.map((name, index) => <span key={`${date}-${index}`} style={{ width: "100%", overflowWrap: "anywhere" }}>{name}</span>)}</div>}
        </button>
    }

    if (!hasMounted || teamsLoading) {
        return <main aria-busy="true" style={{ minHeight: "100vh", width: "100%", display: "grid", placeItems: "center", background: "var(--canvas)", color: "var(--text-muted)", fontFamily: 'var(--font-sans)' }}>
            <Spinner rotulo="Carregando agenda" />
        </main>
    }

    if (teamId === null) {
        return <main style={{ minHeight: "100vh", width: "100%", display: "grid", placeItems: "center", padding: 24, background: "var(--canvas)", color: "var(--text)", fontFamily: 'var(--font-sans)' }}>
            <div className="calendar-surface" style={{ width: "min(460px, 100%)", display: "grid", gap: 14, padding: 24, border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-lg)", background: "var(--canvas)", color: "var(--text)" }}>
                <div>
                    <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Selecionar equipe</h1>
                </div>
                {teamsLoadError ? <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: 10, borderRadius: "var(--radius-md)", color: "var(--danger)", background: "var(--danger-soft)", fontSize: 13 }}><span>Não foi possível carregar as equipes.</span><button type="button" style={buttonStyle} onClick={() => void carregarListaEquipes()}>Tentar novamente</button></div> : error ? <div role="alert" style={{ padding: 10, borderRadius: "var(--radius-md)", color: "var(--danger)", background: "var(--danger-soft)", fontSize: 13 }}>{error}</div> : null}
                <div style={{ display: "grid", gap: 8 }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {availableTeams.map(team => <button key={team} type="button" onClick={() => selecionarEquipe(team)} style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-md)", minHeight: 40, padding: "8px 14px", background: "var(--field-bg)", color: "inherit", font: "600 13px var(--font-sans)", cursor: "pointer" }}>Equipe {team}</button>)}
                        <button type="button" aria-label="Adicionar nova equipe" aria-expanded={showTeamInput} onClick={() => { setShowTeamInput(true); setError("") }} style={{ border: `1px solid ${showTeamInput ? "var(--accent)" : "var(--border-subtle)"}`, borderRadius: "var(--radius-md)", minHeight: 40, minWidth: 40, padding: "8px 14px", background: showTeamInput ? "var(--accent-soft)" : "var(--field-bg)", color: showTeamInput ? "var(--accent-strong)" : "var(--text-muted)", font: "600 16px var(--font-sans)", lineHeight: 1, cursor: "pointer" }}>+</button>
                    </div>
                </div>
                {showTeamInput ? <form onSubmit={event => { event.preventDefault(); selecionarEquipe(Number(teamInput)) }} style={{ display: "grid", gap: 10 }}>
                    <label style={labelStyle}>Número da nova equipe
                        <input required autoFocus inputMode="numeric" pattern="[0-9]*" value={teamInput} onChange={event => { setTeamInput(event.target.value.replace(/\D/g, "")); setError("") }} onKeyDown={event => { if (event.key === "Escape") { setShowTeamInput(false); setTeamInput(""); setError("") } }} style={{ width: "100%", height: 42, boxSizing: "border-box", border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-md)", padding: "10px 14px", color: "inherit", background: "var(--field-bg)", font: "14px var(--font-sans)" }} />
                    </label>
                    <button type="submit" style={primaryStyle}>Abrir equipe</button>
                </form> : null}
            </div>
        </main>
    }

    if (hasMounted && !loading && selectedCalendarId && !calendarMetadataReady && detailsLoadError) {
        return <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "var(--canvas)", color: "var(--text)", fontFamily: 'var(--font-sans)' }}><div style={{ display: "grid", justifyItems: "center", gap: 12, maxWidth: 440, textAlign: "center" }}><div role="alert" style={{ fontSize: 14 }}>Não foi possível carregar a agenda.</div><button type="button" onClick={() => void refreshCalendarDetails()} style={buttonStyle}>Tentar novamente</button></div></main>
    }

    if (loading && (!selectedCalendarId || !calendarMetadataReady) || selectedCalendarId && !calendarMetadataReady) {
        return <main aria-busy="true" style={{ minHeight: "100vh", width: "100%", display: "grid", placeItems: "center", background: "var(--canvas)", color: "var(--text-muted)", fontFamily: 'var(--font-sans)' }}>
            <Spinner rotulo="Carregando agenda" />
        </main>
    }

    const handleAtalhoClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
        event.preventDefault()
        const globalWin = typeof window !== "undefined"
            ? (window as unknown as Record<string, { preview?: () => void }>)
            : null
        if (globalWin && globalWin.FastMedicAgenda && typeof globalWin.FastMedicAgenda.preview === "function") {
            globalWin.FastMedicAgenda.preview()
            return
        }
        if (typeof window !== "undefined") {
            Reflect.set(window, "__FASTMEDIC_AGENDA_PREVIEW__", true)
        }
        const script = document.createElement("script")
        script.src = "/fastmedic-agenda.js"
        script.onload = () => {
            const g = window as unknown as Record<string, { preview?: () => void }>
            if (g.FastMedicAgenda && typeof g.FastMedicAgenda.preview === "function") {
                g.FastMedicAgenda.preview()
            }
            Reflect.deleteProperty(window, "__FASTMEDIC_AGENDA_PREVIEW__")
        }
        script.onerror = () => {
            Reflect.deleteProperty(window, "__FASTMEDIC_AGENDA_PREVIEW__")
            alert("Arraste este botão para a sua barra de favoritos do navegador.")
        }
        document.head.appendChild(script)
    }

    const toastMessage = error || notice || appointmentNotice
    const toastTone = error ? "danger" : "ok"
    const fecharToast = () => { setError(""); setNotice(""); setAppointmentNotice(""); if (appointmentNoticeTimer.current) clearTimeout(appointmentNoticeTimer.current) }
    const deleteCalendarTargetName = calendars.find(calendar => calendar.id === deleteCalendarTargetIdRef.current)?.name || ""

    return <main className="calendar-root" style={{ minHeight: "100vh", width: "100%", minWidth: 0, boxSizing: "border-box", borderRadius: "var(--radius-lg)", background: "var(--canvas)", padding: 24, color: "var(--text)", fontFamily: 'var(--font-sans)', colorScheme: "light dark" }}>
        <style>{".calendar-root { --editor-bg: var(--surface); --editor-text: var(--text); --meta-text: var(--text-muted); --editor-border: var(--border-subtle); --meta-border: var(--border-subtle); --meta-bg: var(--fill-subtle); --calendar-input-bg: var(--fill-subtle); --editor-shadow: none; } .calendar-root h1, .calendar-root h2, .calendar-root h3, .calendar-root strong { font-family: inherit !important; } @media (max-width: 760px) { .calendar-agenda-grid { grid-template-columns: minmax(0, 1fr) !important; } .calendar-content-grid { grid-template-columns: minmax(0, 1fr) !important; } .calendar-page-title { font-size: 20px !important; } .calendar-date-display { font-size: 14px !important; } .calendar-date-display span { display: none !important; } } .calendar-surface { background: var(--editor-bg) !important; border-color: var(--editor-border) !important; color: var(--editor-text); box-shadow: var(--editor-shadow); } .calendar-muted { color: var(--meta-text) !important; } .calendar-page-title { font-family: inherit !important; font-size: 20px !important; } .calendar-agenda-grid { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(320px, .9fr); gap: 16px; align-items: start; } .calendar-view-dates { padding: 10px; } .calendar-action { transition: var(--transition-feedback); } .calendar-appointment-actions-wrap { display: grid; grid-template-rows: 0fr; opacity: 0; pointer-events: none; transition: grid-template-rows .18s ease, opacity .15s ease; } .calendar-appointment-card:hover .calendar-appointment-actions-wrap, .calendar-appointment-card:focus-within .calendar-appointment-actions-wrap { grid-template-rows: 1fr; opacity: 1; pointer-events: auto; } @media (hover: none), (pointer: coarse) { .calendar-appointment-actions-wrap { grid-template-rows: 1fr; opacity: 1; pointer-events: auto; } } @media (prefers-reduced-motion: reduce) { .calendar-appointment-actions-wrap { transition: none; } } .calendar-create-modal { width: min(760px, 100%) !important; } .calendar-schedule-day { display: grid; grid-template-columns: minmax(135px, .65fr) minmax(210px, 1fr) minmax(230px, 1.1fr); align-items: center; gap: 12px; } .calendar-session-inputs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } @media (max-width: 720px) { .calendar-schedule-day { grid-template-columns: minmax(0, 1fr); gap: 8px; } } .calendar-atalho-btn { background: var(--fill-subtle); border: 1.5px dashed var(--border-subtle); border-radius: var(--radius-pill); min-height: 40px; box-sizing: border-box; padding: 8px 14px; cursor: grab; color: var(--meta-text); display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; text-decoration: none; user-select: none; white-space: nowrap; } .calendar-atalho-btn:hover { color: var(--accent-strong); border-color: var(--accent-border); background: var(--accent-soft); } .calendar-atalho-btn:active { cursor: grabbing; background: var(--accent-soft); } @keyframes calendarToastIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } } .calendar-toast { animation: calendarToastIn .2s ease; } "}</style>
        <div style={{ width: "100%", minWidth: 0, boxSizing: "border-box" }}>
            <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
                <h1 className="calendar-page-title" style={{ margin: 0, fontSize: 20, letterSpacing: "normal", fontWeight: 600 }}>Agenda - Equipe {teamId}</h1>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <a
                        href={FASTMEDIC_AGENDA_BOOKMARKLET_HREF}
                        title="arraste este botão para a barra de favoritos"
                        aria-label="arraste este botão para a barra de favoritos"
                        draggable={true}
                        onClick={handleAtalhoClick}
                        className="calendar-atalho-btn"
                    >
                        <IconeBookmarkAgenda />
                        Imprimir agenda
                    </a>
                    <div style={{ position: "relative" }}>
                        <button type="button" aria-haspopup="menu" aria-expanded={showConfigMenu} style={buttonStyle} onClick={() => setShowConfigMenu(!showConfigMenu)}>Configurar</button>
                        {showConfigMenu ? <>
                            <div role="presentation" onClick={() => setShowConfigMenu(false)} style={{ position: "fixed", inset: 0, zIndex: 29 }} />
                            <div role="menu" aria-label="Configurar" onKeyDown={event => { if (event.key === "Escape") setShowConfigMenu(false) }} className="calendar-surface" style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 30, display: "grid", gap: 2, width: 240, padding: 6, border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-lg)", background: "var(--surface)", boxShadow: "var(--shadow-lg)" }}>
                                <button type="button" role="menuitem" disabled={!activeCalendar} style={{ ...menuItemStyle, opacity: activeCalendar ? 1 : 0.5 }} onClick={() => acaoConfigurar(abrirEditorDeHorarios)}>Editar horários{!staffAccess ? <IconeCadeado aberto={false} /> : null}</button>
                                <button type="button" role="menuitem" disabled={!activeCalendar} style={{ ...menuItemStyle, opacity: activeCalendar ? 1 : 0.5 }} onClick={() => acaoConfigurar(() => setShowBlockForm(true))}>Avisos{!staffAccess ? <IconeCadeado aberto={false} /> : null}</button>
                                <button type="button" role="menuitem" disabled={!activeCalendar} style={{ ...menuItemStyle, opacity: activeCalendar ? 1 : 0.5 }} onClick={() => acaoConfigurar(() => setShowFieldsDialog(true))}>Campos do calendário{!staffAccess ? <IconeCadeado aberto={false} /> : null}</button>
                                <button type="button" role="menuitem" disabled={!activeCalendar} style={{ ...menuItemStyle, opacity: activeCalendar ? 1 : 0.5 }} onClick={() => acaoConfigurar(openStaffManager)}>Profissionais{!staffAccess ? <IconeCadeado aberto={false} /> : null}</button>
                                <button type="button" role="menuitem" style={menuItemStyle} onClick={() => { setShowConfigMenu(false); setError(""); setNotice(""); setShowCalendarForm(true) }}>Criar calendário</button>
                                <button type="button" role="menuitem" disabled={!activeCalendar || printingSchedule} style={{ ...menuItemStyle, opacity: activeCalendar && !printingSchedule ? 1 : 0.5 }} onClick={() => { setShowConfigMenu(false); void imprimirAgendaCompleta() }}>{printingSchedule ? "Preparando PDF…" : "Exportar PDF"}</button>
                                <button type="button" role="menuitem" disabled={!activeCalendar} style={{ ...menuItemStyle, color: "var(--danger)", borderTop: "1px solid var(--border-subtle)", borderRadius: 0, marginTop: 4, opacity: activeCalendar ? 1 : 0.5 }} onClick={() => acaoConfigurar(pedirExcluirCalendario)}>Excluir calendário{!staffAccess ? <IconeCadeado aberto={false} /> : null}</button>
                            </div>
                        </> : null}
                    </div>
                    <button type="button" style={buttonStyle} onClick={() => { setTeamId(null); setError(""); setNotice("") }}>Trocar equipe</button>
                </div>
            </header>

            {toastMessage ? <div role={toastTone === "danger" ? "alert" : "status"} aria-live="polite" style={{ position: "fixed", left: "50%", bottom: 20, transform: "translateX(-50%)", zIndex: 30, width: "min(560px, calc(100vw - 32px))", pointerEvents: "none" }}>
                <div className="calendar-toast calendar-surface" style={{ pointerEvents: "auto", display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 14px", borderRadius: "var(--radius-lg)", border: `1px solid ${toastTone === "danger" ? "var(--danger-line)" : "var(--ok-line)"}`, background: "var(--surface)", boxShadow: "var(--shadow-lg)", color: toastTone === "danger" ? "var(--danger)" : "var(--ok)", fontSize: 13 }}>
                    <span aria-hidden="true" style={{ width: 8, height: 8, marginTop: 5, borderRadius: "var(--radius-pill)", background: "currentColor", flex: "0 0 auto" }} />
                    <div style={{ flex: 1, lineHeight: 1.45 }}>{toastMessage}</div>
                    <button type="button" aria-label="Fechar aviso" onClick={fecharToast} style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0, border: "none", background: "transparent", color: "var(--text-muted)", boxShadow: "none" }}>×</button>
                </div>
            </div> : null}

            {showStaffPasswordDialog ? <div role="presentation" onClick={fecharDialogoSenha} style={{ position: "fixed", inset: 0, zIndex: 40, display: "grid", placeItems: "center", padding: 16, background: "var(--surface-scrim)", backdropFilter: "blur(5px)" }}>
                <form ref={staffPasswordDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="calendar-staff-password-title" onSubmit={verifyStaffPassword} onClick={event => event.stopPropagation()} className="calendar-surface" style={{ display: "grid", gap: 12, width: "min(380px, 100%)", padding: 20, border: "1px solid var(--border)", borderRadius: "var(--radius-lg)" }}>
                    <h2 id="calendar-staff-password-title" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Edição da equipe</h2>
                    {error ? <div role="alert" style={{ padding: 9, borderRadius: "var(--radius-md)", color: "var(--danger)", background: "var(--danger-soft)", fontSize: 12 }}>{error}</div> : null}
                    <label style={labelStyle}>Senha<input autoFocus required type="password" autoComplete="current-password" value={staffPassword} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void unlockStaffAccess() } }} onChange={event => { atualizarStaffPassword(event.target.value); setError("") }} style={inputStyle} /></label>
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}><button type="button" disabled={staffUnlocking} style={buttonStyle} onClick={fecharDialogoSenha}>Cancelar</button><button type="submit" disabled={staffUnlocking || !staffPassword} style={{ ...primaryStyle, opacity: staffUnlocking ? 0.7 : 1, cursor: staffUnlocking ? "wait" : "pointer" }}>{staffUnlocking ? "Verificando…" : "Desbloquear"}</button></div>
                </form>
            </div> : null}

            {showDeleteCalendarDialog ? <div role="presentation" onClick={fecharDialogoExcluirCalendario} style={{ position: "fixed", inset: 0, zIndex: 41, display: "grid", placeItems: "center", padding: 16, background: "var(--surface-scrim)", backdropFilter: "blur(5px)" }}>
                <form ref={deleteCalendarDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="calendar-delete-title" onSubmit={excluirCalendario} onClick={event => event.stopPropagation()} className="calendar-surface" style={{ display: "grid", gap: 12, width: "min(420px, 100%)", padding: 20, border: "1px solid var(--border)", borderRadius: "var(--radius-lg)" }}>
                    <h2 id="calendar-delete-title" style={{ margin: 0, fontSize: 18, fontWeight: 600, color: "var(--danger)" }}>Excluir calendário</h2>
                    <div style={{ padding: 12, borderRadius: "var(--radius-md)", background: "var(--danger-soft)", color: "var(--danger)", fontSize: 13 }}>
                        <div style={{ fontWeight: 600 }}>{deleteCalendarTargetName}</div>
                        {deleteCalendarCountLoading ? <div style={{ marginTop: 4, fontSize: 12 }}>Contando agendamentos futuros…</div> : deleteCalendarCountError ? <div role="alert" style={{ marginTop: 4, fontSize: 12 }}>{deleteCalendarCountError}</div> : <div style={{ marginTop: 4, fontSize: 12 }}>{deleteCalendarFutureCount === 1 ? "1 agendamento futuro" : `${deleteCalendarFutureCount ?? 0} agendamentos futuros`}</div>}
                    </div>
                    {deleteCalendarError ? <div role="alert" style={{ padding: 9, borderRadius: "var(--radius-md)", color: "var(--danger)", background: "var(--danger-soft)", fontSize: 12 }}>{deleteCalendarError}</div> : null}
                    <label style={labelStyle}>Digite o nome do calendário<input autoFocus required value={deleteCalendarConfirmName} onChange={event => setDeleteCalendarConfirmName(event.target.value)} style={inputStyle} /></label>
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}><button type="button" disabled={deletingCalendar} style={buttonStyle} onClick={fecharDialogoExcluirCalendario}>Cancelar</button><button type="submit" disabled={deletingCalendar || deleteCalendarCountLoading || Boolean(deleteCalendarCountError) || deleteCalendarFutureCount === null || deleteCalendarConfirmName.trim() !== deleteCalendarTargetName} style={{ ...buttonStyle, borderColor: "var(--danger)", background: "var(--danger)", color: "#fff", opacity: deletingCalendar || deleteCalendarCountLoading || Boolean(deleteCalendarCountError) || deleteCalendarFutureCount === null || deleteCalendarConfirmName.trim() !== deleteCalendarTargetName ? 0.55 : 1 }}>{deletingCalendar ? "Excluindo…" : "Excluir calendário"}</button></div>
                </form>
            </div> : null}

            {showStaffManagerDialog ? <div role="presentation" onClick={() => setShowStaffManagerDialog(false)} style={{ position: "fixed", inset: 0, zIndex: 40, display: "grid", placeItems: "center", padding: 16, background: "var(--surface-scrim)", backdropFilter: "blur(5px)" }}>
                <div ref={staffManagerDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="calendar-staff-manager-title" onClick={event => event.stopPropagation()} className="calendar-surface" style={{ display: "grid", gap: 12, width: "min(440px, 100%)", maxHeight: "min(80vh, 620px)", overflowY: "auto", padding: 20, border: "1px solid var(--border)", borderRadius: "var(--radius-lg)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}><h2 id="calendar-staff-manager-title" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Profissionais</h2><button type="button" aria-label="Fechar profissionais" style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0 }} onClick={() => { setShowStaffManagerDialog(false); setShowStaffForm(false) }}>×</button></div>
                    {staff.filter(person => person.is_active).length ? <div style={{ display: "grid", gap: 7 }}>{staff.filter(person => person.is_active).map(person => <div key={person.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "9px 10px", border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-md)" }}><span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}><span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: "50%", background: person.color }} />{person.name}</span><button type="button" disabled={Boolean(removingStaffId)} style={{ ...buttonStyle, color: "var(--danger)" }} onClick={() => void removeStaff(person)}>{removingStaffId === person.id ? "Removendo…" : "Remover"}</button></div>)}</div> : <div className="calendar-muted" style={{ padding: 12, textAlign: "center", fontSize: 13 }}>Nenhum profissional ativo.</div>}
                    {showStaffForm ? <form onSubmit={saveStaff} style={{ display: "grid", gap: 10, padding: 12, border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-md)" }}><h3 style={{ margin: 0, fontSize: 14 }}>Adicionar profissional</h3><label style={labelStyle}>Nome<input required value={staffName} onChange={event => setStaffName(event.target.value)} style={inputStyle} /></label><div style={labelStyle}><span>Cor do profissional</span><div role="group" aria-label="Paleta de cores" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{PALETA_CORES.map(color => <button key={color.valor} type="button" aria-label={color.nome} aria-pressed={staffColor === color.valor} title={color.nome} onClick={() => setStaffColor(color.valor)} style={{ width: 40, height: 40, padding: 0, display: "grid", placeItems: "center", border: "none", background: "transparent", cursor: "pointer" }}><span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: "50%", border: staffColor === color.valor ? "3px solid var(--text)" : "2px solid transparent", outline: staffColor === color.valor ? "2px solid " + color.valor : "none", background: color.valor }} /></button>)}</div></div><button disabled={saving} type="submit" style={primaryStyle}>{saving ? "Adicionando…" : "Adicionar"}</button></form> : <button type="button" style={{ ...buttonStyle, justifySelf: "start" }} onClick={() => setShowStaffForm(true)}>+ Adicionar profissional</button>}
                </div>
            </div> : null}

            {showScheduleEditModal ? <div role="presentation" onClick={() => { if (!saving) setShowScheduleEditModal(false) }} style={{ position: "fixed", inset: 0, zIndex: 22, display: "grid", placeItems: "center", padding: 16, background: "var(--surface-scrim)", backdropFilter: "blur(5px)" }}>
                <form ref={scheduleDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="calendar-hours-edit-title" onSubmit={saveCalendarHours} onClick={event => event.stopPropagation()} className="calendar-surface calendar-create-modal" style={{ display: "grid", gap: 12, width: "min(760px, 100%)", maxHeight: "min(88vh, 760px)", overflowY: "auto", border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-lg)", padding: 20 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}><h2 id="calendar-hours-edit-title" style={{ margin: 0, fontSize: 18, fontWeight: 600, fontFamily: 'var(--font-display)' }}>Editar horários</h2><button type="button" disabled={saving} aria-label="Fechar edição de horários" style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0 }} onClick={() => setShowScheduleEditModal(false)}>×</button></div>
                    {error ? <div role="alert" style={{ padding: 9, borderRadius: "var(--radius-md)", color: "var(--danger)", background: "var(--danger-soft)", fontSize: 12 }}>{error}</div> : null}
                    {scheduleEditor}
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}><button type="button" disabled={saving} style={buttonStyle} onClick={() => setShowScheduleEditModal(false)}>Cancelar</button><button disabled={saving} type="submit" style={{ ...primaryStyle, opacity: saving ? 0.65 : 1, cursor: saving ? "wait" : "pointer" }}>{saving ? "Salvando…" : "Salvar horários"}</button></div>
                </form>
            </div> : null}

            {showCalendarForm ? <div role="presentation" onClick={() => setShowCalendarForm(false)} style={{ position: "fixed", inset: 0, zIndex: 22, display: "grid", placeItems: "center", padding: 16, background: "var(--surface-scrim)", backdropFilter: "blur(5px)" }}>
                <form ref={calendarFormDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="calendar-create-title" onSubmit={saveCalendar} onClick={event => event.stopPropagation()} className="calendar-surface calendar-create-modal" style={{ display: "grid", gap: 12, width: "min(760px, 100%)", maxHeight: "min(88vh, 760px)", overflowY: "auto", border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-lg)", padding: 20 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}><h2 id="calendar-create-title" style={{ margin: 0, fontSize: 18, fontWeight: 600, fontFamily: 'var(--font-display)' }}>Novo calendário</h2><button type="button" aria-label="Fechar criação de calendário" style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0 }} onClick={() => setShowCalendarForm(false)}>×</button></div>
                    {error ? <div role="alert" style={{ padding: 9, borderRadius: "var(--radius-md)", color: "var(--danger)", background: "var(--danger-soft)", fontSize: 12 }}>{error}</div> : null}
                    <label style={labelStyle}>Nome do calendário<input required maxLength={80} value={calendarName} onChange={event => { setCalendarName(event.target.value); setError("") }} style={inputStyle} /></label>
                    <label style={labelStyle}>Descrição<input value={calendarDescription} onChange={event => setCalendarDescription(event.target.value)} style={inputStyle} /></label>
                    <div style={labelStyle}><span>Cor do calendário</span><div role="group" aria-label="Paleta de cores" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{PALETA_CORES.map(color => <button key={color.valor} type="button" aria-label={color.nome} aria-pressed={calendarColor === color.valor} title={color.nome} onClick={() => setCalendarColor(color.valor)} style={{ width: 40, height: 40, padding: 0, display: "grid", placeItems: "center", border: "none", background: "transparent", cursor: "pointer" }}><span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: "50%", border: calendarColor === color.valor ? "3px solid var(--text)" : "2px solid transparent", outline: calendarColor === color.valor ? "2px solid " + color.valor : "none", background: color.valor }} /></button>)}</div></div>
                    {scheduleEditor}
                    <label style={labelStyle}>Duração sugerida (minutos)<input type="number" min="1" value={defaultDuration} onChange={event => setDefaultDuration(event.target.value)} style={inputStyle} /></label>
                    <label style={labelStyle}>Senha compartilhada da equipe<input required minLength={4} type="password" autoComplete="new-password" value={calendarPassword} onChange={event => { setCalendarPassword(event.target.value); setError("") }} style={inputStyle} /><span className="calendar-muted" style={{ fontSize: 11, fontWeight: 400 }}>Mínimo de 4 caracteres.</span></label>
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}><button type="button" disabled={saving} style={buttonStyle} onClick={() => setShowCalendarForm(false)}>Cancelar</button><button disabled={saving} type="submit" className="calendar-action" style={{ ...primaryStyle, opacity: saving ? 0.65 : 1, cursor: saving ? "wait" : "pointer" }}>{saving ? "Criando calendário…" : "Criar calendário"}</button></div>
                </form>
            </div> : null}


            {showFieldsDialog ? <div role="presentation" onClick={() => { setShowFieldsDialog(false); setShowFieldForm(false) }} style={{ position: "fixed", inset: 0, zIndex: 24, display: "grid", placeItems: "center", padding: 16, background: "var(--surface-scrim)", backdropFilter: "blur(5px)" }}>
                <div ref={fieldsDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="calendar-fields-title" onClick={event => event.stopPropagation()} className="calendar-surface" style={{ display: "grid", gap: 12, width: "min(480px, 100%)", maxHeight: "min(80vh, 640px)", overflowY: "auto", padding: 20, border: "1px solid var(--border)", borderRadius: "var(--radius-lg)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}><h2 id="calendar-fields-title" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Campos do calendário</h2><button type="button" aria-label="Fechar campos" style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0 }} onClick={() => { setShowFieldsDialog(false); setShowFieldForm(false) }}>×</button></div>
                    {error ? <div role="alert" style={{ padding: 9, borderRadius: "var(--radius-md)", color: "var(--danger)", background: "var(--danger-soft)", fontSize: 12 }}>{error}</div> : null}
                    {fields.length ? <div style={{ display: "grid", gap: 0 }}>{fields.map(field => <div key={field.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "8px 0", borderTop: "1px solid var(--border-subtle)" }}><label style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 40, fontSize: 13, cursor: "pointer" }}><input type="checkbox" checked={field.is_active !== false} disabled={saving} onChange={event => void updateCalendarField(field, { is_active: event.target.checked })} /><span>{field.label}{field.is_active === false ? <span className="calendar-muted"> · Inativo</span> : null}</span></label><label style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 40, fontSize: 12, cursor: "pointer" }}><input type="checkbox" checked={field.is_required} disabled={saving} onChange={event => void updateCalendarField(field, { is_required: event.target.checked })} />Obrigatório</label></div>)}</div> : <div className="calendar-muted" style={{ fontSize: 13 }}>Nenhum campo.</div>}
                    {showFieldForm ? <form onSubmit={saveField} style={{ display: "grid", gap: 10, padding: 12, border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-md)" }}><h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Novo campo</h3><label style={labelStyle}>Rótulo<input required value={fieldLabel} onChange={event => setFieldLabel(event.target.value)} style={inputStyle} /></label><label style={labelStyle}>Tipo<select value={fieldType} onChange={event => setFieldType(event.target.value)} style={inputStyle}><option value="text">Texto</option><option value="number">Número</option><option value="date">Data</option><option value="boolean">Sim/não</option><option value="dropdown">Lista de escolha</option><option value="multi_select">Múltipla escolha</option></select></label>{fieldType === "dropdown" || fieldType === "multi_select" ? <label style={labelStyle}>Opções, separadas por vírgula<input value={fieldOptions} onChange={event => setFieldOptions(event.target.value)} style={inputStyle} /></label> : null}<label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 40, fontSize: 13, cursor: "pointer" }}><input type="checkbox" checked={fieldRequired} onChange={event => setFieldRequired(event.target.checked)} />Obrigatório</label><button disabled={saving} type="submit" style={primaryStyle}>Adicionar campo</button></form> : null}
                    {!showFieldForm ? <button type="button" style={{ ...buttonStyle, justifySelf: "start" }} onClick={() => setShowFieldForm(true)}>+ Adicionar campo</button> : null}
                </div>
            </div> : null}

            {showBlockForm ? <div role="presentation" onClick={() => setShowBlockForm(false)} style={{ position: "fixed", inset: 0, zIndex: 24, display: "grid", placeItems: "center", padding: 16, background: "var(--surface-scrim)", backdropFilter: "blur(5px)" }}>
                <form ref={blockDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="calendar-block-title" onSubmit={saveBlock} onClick={event => event.stopPropagation()} className="calendar-surface" style={{ display: "grid", gap: 12, width: "min(440px, 100%)", padding: 20, border: "1px solid var(--border)", borderRadius: "var(--radius-lg)" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}><h2 id="calendar-block-title" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Novo aviso</h2><button type="button" aria-label="Fechar avisos" style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0 }} onClick={() => setShowBlockForm(false)}>×</button></div><label style={labelStyle}>Descrição<input required value={blockLabel} onChange={event => setBlockLabel(event.target.value)} style={inputStyle} /></label><label style={labelStyle}>Início<input required type="datetime-local" value={blockStart} onChange={event => setBlockStart(event.target.value)} style={inputStyle} /></label><label style={labelStyle}>Fim<input required type="datetime-local" value={blockEnd} onChange={event => setBlockEnd(event.target.value)} style={inputStyle} /></label><button disabled={saving} type="submit" style={primaryStyle}>Criar aviso</button></form>
            </div> : null}

            {showAppointmentModal && activeCalendar ? <div role="presentation" onClick={() => { if (!saving) cancelEditingAppointment() }} style={{ position: "fixed", inset: 0, zIndex: 23, display: "grid", placeItems: "center", padding: 16, background: "var(--surface-scrim)", backdropFilter: "blur(5px)" }}>
                <form ref={appointmentDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="calendar-appointment-title" onSubmit={saveAppointment} onClick={event => event.stopPropagation()} className="calendar-surface" style={{ display: "grid", gap: 12, width: "min(560px, 100%)", maxHeight: "min(88vh, 760px)", overflowY: "auto", boxSizing: "border-box", background: "var(--surface)", border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-lg)", padding: 20 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 8 }}><div><h2 id="calendar-appointment-title" style={{ margin: 0, fontSize: 19 }}>{editingAppointmentId ? "Editar agendamento" : "Novo agendamento"}</h2></div><button type="button" disabled={saving} aria-label="Fechar" style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0 }} onClick={cancelEditingAppointment}>×</button></div>
                            {error ? <div role="alert" style={{ padding: 9, borderRadius: "var(--radius-md)", color: "var(--danger)", background: "var(--danger-soft)", fontSize: 12 }}>{error}</div> : null}
                            <label style={labelStyle}>Data<input required type="date" min={editingAppointmentId ? undefined : hojeIso()} value={selectedDate} onChange={aoAlterarDataPersonalizada} style={inputStyle} /></label>
                            {retroativoBloqueado ? <div role="status" style={{ padding: 9, borderRadius: "var(--radius-md)", color: "var(--warn)", background: "var(--warn-soft)", fontSize: 12 }}>Não é possível agendar em data passada.</div> : null}
                            <label style={labelStyle}>Horário (opcional)<input type="time" value={appointmentTime} onChange={event => setAppointmentTime(event.target.value)} style={inputStyle} /></label>
                            <label style={labelStyle}>Nome do paciente<input id="calendar-patient-name" required maxLength={160} value={patientName} onChange={event => setPatientName(event.target.value)} onBlur={() => setPatientName(current => capitalizarSeTudoMaiusculo(current))} style={inputStyle} /></label>
                            {!scheduleKnown || avisoForaDoHorario ? <div role="status" style={{ padding: 9, borderRadius: "var(--radius-md)", color: !scheduleKnown || podeSubstituirHorario ? "var(--info)" : "var(--warn)", background: !scheduleKnown || podeSubstituirHorario ? "var(--info-soft)" : "var(--warn-soft)", fontSize: 12 }}>{textoAvisoHorario}</div> : null}
                            {staff.some(person => person.is_active) ? <div style={{ display: "flex", alignItems: "end", gap: 7 }}><label style={{ ...labelStyle, flex: 1 }}>Profissional<select value={appointmentStaff} onChange={event => setAppointmentStaff(event.target.value)} style={inputStyle}><option value="">Equipe</option>{staff.filter(person => person.is_active).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>{staffAccess ? <button type="button" aria-label="Gerenciar profissionais" title="Adicionar ou remover profissionais" onClick={openStaffManager} style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0, color: "var(--text-muted)" }}><IconeProfissionais /></button> : null}</div> : staffAccess ? <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 7 }}><span style={{ ...labelStyle, display: "block" }}>Profissional</span><button type="button" aria-label="Gerenciar profissionais" title="Adicionar profissionais" onClick={openStaffManager} style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0, color: "var(--text-muted)" }}><IconeProfissionais /></button></div> : null}
                            {fields.filter(field => field.is_active !== false).map(field => <label key={field.id} style={labelStyle}>{field.label}{field.field_type === "dropdown" ? <select required={field.is_required} value={String(customValues[field.field_key] || "")} onChange={event => setCustomValue(field.field_key, event.target.value)} style={inputStyle}><option value="">Selecione…</option>{field.options.map(option => <option key={option} value={option}>{option}</option>)}</select> : field.field_type === "multi_select" ? <select multiple value={stringArray(customValues[field.field_key])} onChange={event => setCustomValue(field.field_key, Array.from(event.target.selectedOptions).map(option => option.value))} style={{ ...inputStyle, minHeight: 76 }}>{field.options.map(option => <option key={option} value={option}>{option}</option>)}</select> : field.field_type === "boolean" ? <select required={field.is_required} value={String(customValues[field.field_key] ?? "")} onChange={event => setCustomValue(field.field_key, event.target.value === "true" ? true : event.target.value === "false" ? false : "")} style={inputStyle}><option value="">Selecione…</option><option value="true">Sim</option><option value="false">Não</option></select> : <input required={field.is_required} type={field.field_type === "number" || field.field_type === "date" ? field.field_type : "text"} value={String(customValues[field.field_key] || "")} onChange={event => setCustomValue(field.field_key, field.field_type === "number" ? (event.target.value === "" ? "" : Number(event.target.value)) : event.target.value)} onBlur={field.field_type === "text" ? () => setCustomValue(field.field_key, capitalizarSeTudoMaiusculo(String(customValues[field.field_key] || ""))) : undefined} style={inputStyle} />}</label>)}
                            <div style={{ display: "flex", gap: 8 }}><button type="button" disabled={saving} style={buttonStyle} onClick={cancelEditingAppointment}>Cancelar</button><button disabled={loading || saving || (Boolean(editingAppointmentId) && !staffAccess) || bloqueioDeHorario || retroativoBloqueado} type="submit" style={{ ...primaryStyle, flex: 1 }}>{saving ? "Salvando…" : editingAppointmentId ? "Salvar alterações" : "Agendar"}</button></div>
                        </form>
            </div> : null}

            {calendarsLoadError ? <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 16, padding: 10, borderRadius: "var(--radius-md)", color: "var(--danger)", background: "var(--danger-soft)", fontSize: 13 }}><span>Não foi possível carregar os calendários.</span><button type="button" style={buttonStyle} onClick={() => void refreshCalendarList()}>Tentar novamente</button></div> : null}
            <nav aria-label="Calendários" className="ui-tabs" style={{ marginBottom: 16 }}>
                {sortedCalendars.map(calendar => <button key={calendar.id} type="button" className="ui-tab" aria-pressed={calendar.id === selectedCalendarId} onClick={() => setSelectedCalendarId(calendar.id)} style={{ minHeight: 40, ...(calendar.id === selectedCalendarId ? { borderColor: calendar.color, background: `color-mix(in srgb, ${calendar.color} 14%, transparent)`, color: calendar.color } : {}) }}>{calendar.name}</button>)}
                {!loading && calendars.length === 0 ? <span style={{ color: "var(--text-muted)", fontSize: 14, alignSelf: "center" }}>Nenhum calendário.</span> : null}
            </nav>

            {activeCalendar ? <>
                <div className="calendar-agenda-grid">
                <section className="calendar-view-card calendar-surface" style={{ overflow: "hidden", border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-lg)" }}>
                    <div style={{ display: "grid", gap: 12, padding: "14px 16px", borderBottom: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span aria-hidden="true" style={{ width: 4, height: 28, borderRadius: "var(--radius-pill)", background: activeCalendar.color, flexShrink: 0 }} />
                        <div><h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{activeCalendar.name}</h2>{activeCalendar.description || activeCalendar.default_duration_minutes ? <div className="calendar-muted" style={{ fontSize: 12 }}>{[activeCalendar.description, activeCalendar.default_duration_minutes ? activeCalendar.default_duration_minutes + " min" : null].filter(Boolean).join(" · ")}</div> : null}</div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-start", flexWrap: "wrap", gap: 6 }}>
                        <button type="button" aria-label="Período anterior" style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }} onClick={() => navigatePeriod(-1)}>‹</button>
                        <strong style={{ minWidth: 140, textAlign: "center", textTransform: "capitalize", fontSize: 16, fontWeight: 600 }}>{calendarView === "month" ? rotuloMes(selectedDate) : new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" }).format(new Date(periodDates[0] + "T12:00:00")) + " – " + new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric" }).format(new Date(periodDates[6] + "T12:00:00"))}</strong>
                        <button type="button" aria-label="Próximo período" style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }} onClick={() => navigatePeriod(1)}>›</button>
                        <button type="button" style={buttonStyle} onClick={irParaHoje}>Hoje</button>
                        <div role="group" aria-label="Visualização do calendário" style={{ display: "flex", marginLeft: "auto", padding: 3, borderRadius: "var(--radius-pill)", border: "1px solid var(--border-subtle)", background: "var(--fill-subtle)" }}>
                            <button type="button" aria-pressed={calendarView === "month"} onClick={openMonthView} style={{ ...buttonStyle, minHeight: 34, padding: "4px 12px", border: 0, background: calendarView === "month" ? "var(--surface)" : "transparent", boxShadow: calendarView === "month" ? "var(--shadow-sm)" : "none" }}>Mês</button>
                            <button type="button" aria-pressed={calendarView === "week"} onClick={() => setCalendarView("week")} style={{ ...buttonStyle, minHeight: 34, padding: "4px 12px", border: 0, background: calendarView === "week" ? "var(--surface)" : "transparent", boxShadow: calendarView === "week" ? "var(--shadow-sm)" : "none" }}>Semana</button>
                        </div>
                    </div>
                    <div style={{ display: "grid", gap: 6 }}>
                        <input type="search" aria-label="Buscar paciente" placeholder="Buscar paciente" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} style={inputStyle} />
                        {termoBusca.length >= 2 ? searchLoading ? <Spinner rotulo="Buscando paciente" /> : searchLoadError ? <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}><span>Não foi possível buscar.</span><button type="button" style={buttonStyle} onClick={() => void carregarIndiceBusca()}>Tentar novamente</button></div> : resultadosBusca.length ? <div style={{ display: "grid", gap: 4 }}>{resultadosBusca.map(row => <button key={row.id} type="button" onClick={() => irParaResultadoBusca(row.appointment_date)} style={{ ...buttonStyle, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, textAlign: "left" }}><span>{row.patient_name}</span><span className="calendar-muted" style={{ flex: "0 0 auto", fontVariantNumeric: "tabular-nums" }}>{row.appointment_date.split("-").reverse().join("/")}{row.start_time ? ` · ${rotuloHora(row.start_time)}` : ""}</span></button>)}</div> : searchIndex?.calendarId === selectedCalendarId ? <div className="calendar-muted" style={{ fontSize: 13 }}>Nenhum paciente encontrado.</div> : null : null}
                    </div>
                    </div>

                <div ref={calendarDatesRef} className="calendar-view-dates" aria-label={calendarView === "month" ? "Calendário mensal" : "Calendário semanal"} style={calendarView === "month" ? { maxHeight: "70vh", overflowY: "auto" } : undefined}>
                    <div className="calendar-muted" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 10px", marginBottom: 8, fontSize: 11 }}>
                        <span>Agendamentos</span>
                        {([ ["0", ESCALA_DIAS[0]], ["1", ESCALA_DIAS[1]], ["2", ESCALA_DIAS[2]], ["3+", COR_DIA_NEUTRO] ] as const).map(([rotulo, cor]) => <span key={rotulo} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 3, border: `1px solid ${cor.border}`, background: cor.background }} />{rotulo}</span>)}
                        <span><span aria-hidden="true" style={{ color: "var(--warn)", fontWeight: 700 }}>F</span> Feriado nacional</span>
                    </div>
                    {countsLoadError ? <div role="alert" style={{ display: "grid", justifyItems: "center", gap: 10, padding: "32px 16px", textAlign: "center" }}><div style={{ fontSize: 14 }}>Não foi possível carregar os agendamentos da grade.</div><button type="button" style={buttonStyle} onClick={() => void refreshAppointmentCounts()}>Tentar novamente</button></div> : <>
                    {calendarView === "month" ? monthViewSections.map(section => <section key={section.key} style={{ marginBottom: 18 }}>
                        <h3 className="calendar-muted" style={{ position: "sticky", top: 0, zIndex: 1, margin: "8px 0", padding: "8px 6px", background: "var(--surface)", fontSize: 15, fontWeight: 700, textTransform: "capitalize" }}>{section.label}</h3>
                        <div style={{ display: "grid", gridTemplateColumns: `repeat(${expandedWeekdayOrder.length}, minmax(0, 1fr))`, gap: 5, marginBottom: 5 }}>
                            {expandedWeekdayOrder.map(weekday => {
                                const day = DIAS_SEMANA.find(d => d.weekday === weekday)
                                return <div key={weekday} className="calendar-muted" style={{ padding: "5px 7px", fontSize: 11, fontWeight: 600 }}>{rotuloDiaComHorario(weekday, day?.name || "", calendarHours)}</div>
                            })}
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: `repeat(${expandedWeekdayOrder.length}, minmax(0, 1fr))`, gap: 5 }}>
                            {section.slots.map((date, slotIndex) => date ? <React.Fragment key={date}>{renderCalendarDate(date, true)}</React.Fragment> : <div key={`${section.key}-empty-${slotIndex}`} aria-hidden="true" style={{ minHeight: 72 }} />)}
                        </div>
                    </section>) : <>
                        <div style={{ display: "grid", gridTemplateColumns: `repeat(${visibleWeekdays.length}, minmax(0, 1fr))`, gap: 5, marginBottom: 5 }}>
                            {visibleWeekdays.map(day => <div key={day.weekday} className="calendar-muted" style={{ padding: "5px 7px", fontSize: 11, fontWeight: 600 }}>{rotuloDiaComHorario(day.weekday, day.name, calendarHours)}</div>)}
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: `repeat(${visibleWeekdays.length}, minmax(0, 1fr))`, gap: 5 }}>
                            {visibleDates.map(date => <React.Fragment key={date}>{renderCalendarDate(date, false)}</React.Fragment>)}
                        </div>
                    </>}
                    </>}
                </div>
                </section>

                <div className="calendar-content-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
                    <section className="calendar-surface" style={{ background: "var(--surface)", border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-lg)", padding: 18 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
                            <div><h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, textTransform: "capitalize" }}>{rotuloData(selectedDate)}</h2><div className="calendar-muted" style={{ fontSize: 12, marginTop: 4 }}>{calendarDetailsReady ? `${appointments.length} agendamento${appointments.length === 1 ? "" : "s"}` : ""}</div>{scheduleConfigured ? <div className="calendar-muted" style={{ fontSize: 11, marginTop: 4 }}>{selectedDayHours.length ? selectedDayHours.map(hours => `${hours.starts_at.slice(0, 5)}–${hours.ends_at.slice(0, 5)}`).join(" · ") : "Fechado neste dia"}</div> : null}</div>
                        </div>

                        {!calendarDetailsReady ? detailsLoadError ? <div role="alert" style={{ display: "grid", justifyItems: "center", gap: 10, padding: "32px 16px", textAlign: "center" }}><div style={{ fontSize: 14 }}>Não foi possível carregar os agendamentos deste dia.</div><button type="button" style={buttonStyle} onClick={() => void refreshCalendarDetails()}>Tentar novamente</button></div> : <Spinner rotulo="Carregando consultas" /> : <>
                        {feriadoNacional(selectedDate) ? <div role="note" style={{ padding: "10px 12px", marginBottom: 9, borderRadius: "var(--radius-md)", borderLeft: "4px solid var(--warn)", background: "var(--warn-soft)", color: "var(--text)", fontSize: 13 }}><strong>Feriado nacional:</strong> {feriadoNacional(selectedDate)}. Aviso visual; agendamentos continuam disponíveis.</div> : null}
                        {blocks.map(block => <div key={block.id} style={{ padding: "10px 12px", marginBottom: 9, borderRadius: "var(--radius-md)", borderLeft: "4px solid var(--warn)", background: "var(--warn-soft)", color: "var(--warn)", fontSize: 13 }}><strong>{block.label}</strong><span> · {new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(block.starts_at))}–{new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(block.ends_at))}</span></div>)}
                        {appointments.length ? appointments.map(appointment => {
                            const assigned = staff.find(person => person.id === appointment.staff_id)
                            const visibleFields = fields.filter(field => appointment.custom_values[field.field_key] !== undefined && appointment.custom_values[field.field_key] !== "")
                            return <article key={appointment.id} className="calendar-appointment-card" style={{ display: "grid", gap: assigned || visibleFields.length ? 4 : 0, padding: "10px 12px", marginBottom: 9, border: "1px solid var(--border-subtle)", borderLeft: `3px solid ${activeCalendar.color}`, borderRadius: "var(--radius-md)", background: "var(--surface-sunken)", color: "var(--text)" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}><strong>{appointment.patient_name}</strong><span style={{ flex: "0 0 auto", fontVariantNumeric: "tabular-nums", color: "var(--text-muted)", fontSize: 12, fontWeight: 700 }}>{appointment.start_time ? rotuloHora(appointment.start_time) : ""}</span></div>
                                <div>{assigned ? <div style={{ marginBottom: visibleFields.length ? 4 : 0, color: assigned.color, fontSize: 12, fontWeight: 600 }}>{assigned.name}</div> : null}
                                    {visibleFields.map(field => <div key={field.id} style={{ marginTop: 3, color: "var(--text)", fontSize: 13 }}><span style={{ color: "var(--text-muted)" }}>{field.label}:</span> {textoDoCampo(appointment.custom_values[field.field_key])}</div>)}
                                    <div className="calendar-appointment-actions-wrap"><div style={{ overflow: "hidden", minHeight: 0 }}><div className="calendar-appointment-actions" style={{ display: "flex", gap: 7, paddingTop: 8, flexWrap: "wrap", alignItems: "center" }}>
                                        <button type="button" disabled={printingConfirmationId === appointment.id} aria-label={printingConfirmationId === appointment.id ? "Preparando confirmação" : "Imprimir confirmação"} title={printingConfirmationId === appointment.id ? "Preparando confirmação" : "Imprimir confirmação"} style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", opacity: printingConfirmationId === appointment.id ? 0.65 : 1, cursor: printingConfirmationId === appointment.id ? "wait" : "pointer" }} onClick={() => void reimprimirConfirmacao(appointment)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg></button>
                                        <button type="button" aria-label="Editar agendamento" title="Editar agendamento" style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }} onClick={() => pedirEditarAgendamento(appointment)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
                                        <button type="button" aria-label="Excluir agendamento" title="Excluir agendamento" style={{ ...buttonStyle, width: 40, minWidth: 40, height: 40, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", color: "var(--danger)" }} onClick={() => pedirExcluirAgendamento(appointment.id)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>
                                    </div></div></div>
                                </div>
                            </article>
                        }) : <div style={{ padding: "24px 4px", color: "var(--text-muted)", textAlign: "center" }}>Nenhum agendamento para esta data.</div>}
                        <button type="button" onClick={abrirNovoAgendamento} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", boxSizing: "border-box", minHeight: 56, padding: 12, border: `1.5px dashed color-mix(in srgb, ${activeCalendar.color} 55%, var(--border))`, borderRadius: "var(--radius-md)", background: "transparent", color: "var(--text-muted)", font: "600 13px var(--font-sans)", textAlign: "left", cursor: "pointer" }}><span aria-hidden="true" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 26, height: 26, flex: "0 0 auto", borderRadius: "50%", border: `1.5px dashed color-mix(in srgb, ${activeCalendar.color} 55%, var(--border))`, fontSize: 16, lineHeight: 1 }}>+</span>Novo agendamento</button>
                        </>}
                    </section>

                </div>
                </div>
            </> : null}

        </div>
    </main>
}
