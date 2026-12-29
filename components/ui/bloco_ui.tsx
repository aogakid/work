import * as React from "react"
import { forwardRef, useImperativeHandle, useMemo, useCallback } from "react"
import { createPortal } from "react-dom"
import { createClient } from "@supabase/supabase-js"
import { useEditor, useTimer } from "../contexts/AppContext"
import { COMPANIONS, type CompanionConfig, type CompanionRef } from "../companions/registry"
import { CONTEXTO_VAZIO, definirSexoContexto, extrairContexto } from "../../lib/contexto-paciente"
import { DadosBaseForm, ListaProblemasForm, MedicamentosForm } from "./dados_base_ui"
import { CaixaParagrafos } from "./caixa_paragrafos"
import { SubjetivoForm } from "./subjetivo_ui"
import { ObjetivoForm } from "./objetivo_ui"
import { ArrumadorBloco } from "./arrumador_bloco_ui"
import { SECTION_META, createDefaultSections, mergeSections, migrarSecoesLegadas, parseSections, type Section } from "../../lib/bloco-secoes"
import { AVISO_CLIPBOARD_BLOQUEADO, escreverClipboard, lerClipboard } from "../../lib/clipboard"
import { publicarTextoDoBloco } from "../companions/bloco-texto"
import { clearFieldSync } from "../companions/field-sync"
import { extrairLinhaId } from "../../lib/dados-base"
import { compositarObjetivo, parseObjetivo } from "../../lib/objetivo"
import { alfa } from "../../lib/paletas"
import { cifrarConteudo, criarMaterialCripto, decifrarConteudo, decifrarMaterial, normalizarUsername, senhaObvia, temMaterialCripto, type CamposCripto } from "../../lib/bloco-cripto"

const COR_SECAO_CONCLUIDA = "var(--danger)"

function SafeCompanion({ component, id, companionRefs }: { component: React.ElementType; id: string; companionRefs: React.MutableRefObject<Record<string, CompanionRef>> }) {
    const Comp = component
    return <Comp ref={(el: CompanionRef | null) => { if (el) companionRefs.current[id] = el }} />
}

class CompanionErrorBoundary extends React.Component<
    { children: React.ReactNode; name: string },
    { hasError: boolean }
> {
    constructor(props: { children: React.ReactNode; name: string }) {
        super(props)
        this.state = { hasError: false }
    }
    static getDerivedStateFromError() {
        return { hasError: true }
    }
    render() {
        if (this.state.hasError) {
            return (
                <div style={{ padding: "16px", borderRadius: "var(--radius-md)", background: "var(--danger-soft)", border: "1px solid var(--danger-line)", fontSize: "13px", color: "var(--danger)", lineHeight: 1.5 }}>
                    <strong>Erro ao carregar {this.props.name}.</strong>
                    <div style={{ marginTop: "4px", fontSize: "12px", color: "var(--meta-text)" }}>Tente recarregar a página.</div>
                </div>
            )
        }
        return this.props.children
    }
}

/* Sessão só em memória (computador compartilhado): recarregar pede login de
   novo e nenhum token fica no localStorage. A chave de criptografia também
   vive só em memória — ver lib/bloco-cripto.ts. */
const supabase = createClient(
    "https://odqdzyqjpufitvahrhiq.supabase.co",
    "sb_publishable_5ftHtUIl4DlyHy9KQ-jvGw_AfnhQn1Q",
    { auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false } }
)

/* Erro de auth sempre em linguagem da tela — nunca o texto cru do Supabase. */
const traduzirErroAuth = (msg: string) => {
    if (msg.includes("Password should be at least 6 characters")) return "a senha deve ter pelo menos 6 caracteres"
    if (msg.includes("Invalid login credentials")) return "usuário ou senha não conferem — se é sua primeira vez, toque em criar conta"
    if (msg.includes("Email not confirmed")) return "conta ainda não confirmada"
    if (msg.includes("User already registered")) return "esse usuário já existe — toque em entrar"
    if (msg.toLowerCase().includes("rate limit") || msg.toLowerCase().includes("too many")) return "muitas tentativas — espere um pouco e tente de novo"
    if (msg.toLowerCase().includes("fetch") || msg.toLowerCase().includes("network")) return "sem conexão — confira a internet e tente de novo"
    return "não foi possível entrar — confira usuário e senha"
}

/* "teste" is a scratch account: it skips auth entirely and always starts from
   an empty block, reading and writing nothing. */
const USUARIO_TESTE = "teste"
const ehUsuarioTeste = (nome: string) => nome.trim().toLowerCase() === USUARIO_TESTE

/* Entrar e criar conta são ações separadas: errar uma letra do usuário não
   pode criar uma conta nova em silêncio e abrir um bloco vazio (a pessoa
   acha que perdeu o conteúdo). A página em si é criada/carregada na carga
   (já cifrada, se nova; migrada, se legada) — nada de upsert vazio aqui,
   que poderia pisar numa linha existente. */
async function entrarComUsername(username: string, password: string): Promise<string> {
    const { data, error } = await supabase.auth.signInWithPassword({ email: `${username}@aoga.local`, password })
    if (error || !data.user) throw new Error(traduzirErroAuth(error?.message || ""))
    return data.user.id
}

async function criarContaComUsername(username: string, password: string): Promise<string> {
    /* Senha óbvia só é barrada no cadastro — quem já tem conta entra com a
       senha que tem. */
    if (senhaObvia(password, username)) {
        throw new Error("senha muito óbvia — escolha outra")
    }
    const { data, error } = await supabase.auth.signUp({ email: `${username}@aoga.local`, password })
    if (error) throw new Error(traduzirErroAuth(error.message))
    /* Sem sessão no cadastro = conta já existia (resposta anti-enumeração do
       Supabase) ou confirmação pendente: não entra por tabela, avisa. */
    if (!data.session || !data.user) {
        throw new Error("esse usuário já existe — toque em entrar")
    }
    return data.user.id
}

/* ── Types ───────────────────────────────────────────────────────── */
export interface BlocoActions {
    copiar(): void
    colar(): void
    substituir(texto: string): void
    limpar(): void
    cronometro(): void
}

/* ── Timer clock helpers ── */
const pontoNoRelogio = (cx: number, cy: number, r: number, graus: number): [number, number] => {
    const rad = (graus * Math.PI) / 180
    return [cx + r * Math.sin(rad), cy - r * Math.cos(rad)]
}

interface FatiaTempo {
    d: string
    op: number
}

const fatiasTempoGradiente = (graus: number): FatiaTempo[] => {
    const fatias: FatiaTempo[] = []
    const total = Math.max(1, Math.round(graus))
    for (let i = 0; i < total; i += 1) {
        const p0 = pontoNoRelogio(42, 42, 38, i)
        const p1 = pontoNoRelogio(42, 42, 38, i + 1)
        fatias.push({ d: `M 42 42 L ${p0[0]} ${p0[1]} A 38 38 0 0 1 ${p1[0]} ${p1[1]} Z`, op: 0.12 + 0.42 * (i / total) })
    }
    return fatias
}

const MARCAS_RELOGIO: { x1: number; y1: number; x2: number; y2: number; principal: boolean }[] = []
for (let i = 0; i < 12; i += 1) {
    const a = i * 30
    const p1 = pontoNoRelogio(42, 42, 38, a)
    const p2 = pontoNoRelogio(42, 42, 33, a)
    MARCAS_RELOGIO.push({ x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], principal: i === 0 })
}

/* ── Sanitization ────────────────────────────────────────────────── */
function limparTextoInvisivel(txt: string): string {
    return (txt || "")
        .replace(/[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]/g, " ")
        .replace(/[\u200B\u200C\u200D\u2060\u00AD]/g, "")
        .replace(/\u00D7/g, "x")
        .replace(/\u00F7/g, "/")
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2013\u2014\u2015]/g, "-")
        .replace(/\u2022/g, "-")
        .replace(/\u2026/g, "...")
        .replace(/\u00A9/g, "(c)")
        .replace(/\u00AE/g, "(R)")
        .replace(/\u2122/g, "(TM)")
        .split("\n")
        .map(line => line.trimEnd())
        .filter((line, i, arr) => {
            if (line !== "") return true
            return !((i > 0 && arr[i - 1] === "") || (i < arr.length - 1 && arr[i + 1] === ""))
        })
        .join("\n")
}

/* ── Exemplos do modal de primeiro acesso ────────────────────────────
   Miniaturas estáticas dos dois formatos, com o mesmo visual dos campos
   reais (cores de SECTION_META, cartão branco interno, editor de texto
   corrido) e o mesmo conteúdo fictício nos dois, pra comparação direta. */
function ExemploModular() {
    const cartao = (id: string, linhas: string[]) => {
        const meta = SECTION_META.find(m => m.id === id)!
        return (
            <div key={id} style={{ background: meta.bg, border: `1px solid ${meta.border}`, borderRadius: "var(--radius-sm)", padding: "4px 6px 6px", marginBottom: "5px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "4px", marginBottom: "3px" }}>
                    <span style={{ fontWeight: 800, color: meta.color, fontSize: "8px", fontFamily: 'var(--font-sans)', width: "9px", textAlign: "center" }}>{meta.letter}</span>
                    <span style={{ fontWeight: 600, fontSize: "8.5px", color: "var(--editor-text)", fontFamily: 'var(--font-display)' }}>{meta.label}</span>
                </div>
                <div style={{ background: "var(--editor-bg)", border: "1px solid var(--editor-border)", borderRadius: "var(--radius-sm)", padding: "4px 6px", fontSize: "7.5px", lineHeight: 1.45, color: "var(--editor-text)", fontFamily: 'var(--font-sans)' }}>
                    {linhas.map((linha, i) => <div key={i}>{linha}</div>)}
                </div>
            </div>
        )
    }
    return (
        <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "38% 1fr", gap: "0 6px", alignItems: "start", pointerEvents: "none", userSelect: "none" }}>
            <div>
                {cartao("dados_base", ["Maria Exemplo, 42 anos", "casada, residente em Fortaleza"])}
                {cartao("medicamentos", ["losartana 50 mg/d", "metformina 850 mg/d"])}
                {cartao("lista_problemas", ["1. Hipertensão arterial", "2. Diabetes tipo 2"])}
            </div>
            <div>
                {cartao("subjetivo", ["\"dor de cabeça há 3 dias\"", "piora no fim do dia, sem febre"])}
                {cartao("objetivo", ["PA 130x80 · FC 72 bpm", "sem sinais de alarme"])}
                {cartao("avaliacao", ["Cefaleia tensional"])}
                {cartao("plano", ["Orientações gerais", "Retorno em 30 dias"])}
            </div>
        </div>
    )
}

function ExemploTextoCorrido() {
    return (
        <div aria-hidden="true" style={{ pointerEvents: "none", userSelect: "none" }}>
            <div style={{ background: "var(--editor-bg)", border: "1px solid var(--editor-border)", borderRadius: "var(--radius-sm)", padding: "8px 10px", fontSize: "8.5px", lineHeight: 1.55, color: "var(--editor-text)", fontFamily: 'var(--font-sans)' }}>
                <div style={{ marginBottom: "4px" }}>Maria Exemplo, 42 anos, hipertensa e diabética. Vem por dor de cabeça há 3 dias, pior no fim do dia, sem febre nem vômitos.</div>
                <div style={{ marginBottom: "4px" }}>PA 130x80, FC 72 bpm, sem sinais de alarme ao exame.</div>
                <div style={{ marginBottom: "4px" }}>Impressão: cefaleia tensional.</div>
                <div>Orientações gerais e retorno em 30 dias.</div>
            </div>
        </div>
    )
}

/* ── Component ───────────────────────────────────────────────────── */
const Bloco = forwardRef<BlocoActions>(function Bloco(_props, ref) {
    const editor = useEditor()
    const timer = useTimer()

    /* ── Title ── */
    const [title, setTitle] = React.useState("")
    const [recolherGruposTrigger, setRecolherGruposTrigger] = React.useState(0)
    const [expandirGruposTrigger, setExpandirGruposTrigger] = React.useState(0)
    const selecionarDemandaEspontanea = () => {
        setTitle("Demanda Espontânea")
        setRecolherGruposTrigger(prev => prev + 1)
    }
    /* ── Sections ── */
    const [sections, setSections] = React.useState<Section[]>(() => {
        const base = createDefaultSections()
        try {
            const recolhidas = JSON.parse(window.localStorage.getItem("bloco-secoes-recolhidas") || "[]") as string[]
            return base.map(sec => ({ ...sec, collapsed: recolhidas.includes(sec.id) }))
        } catch {
            return base
        }
    })
    React.useEffect(() => {
        try {
            window.localStorage.setItem("bloco-secoes-recolhidas", JSON.stringify(sections.filter(sec => sec.collapsed).map(sec => sec.id)))
        } catch { /* sem storage, segue */ }
    }, [sections])

    /* Consulta agendada é o oposto da demanda espontânea: todos os campos
       expandidos, nenhum grupo recolhido. */
    const expandirConsultaAgendada = (titulo: string) => {
        setTitle(titulo)
        setExpandirGruposTrigger(prev => prev + 1)
        setSections(prev => prev.map(s => ({ ...s, collapsed: false })))
    }
    const abrirCompanionSeVisivel = (id: string) => {
        const comp = COMPANIONS.find(c => c.id === id)
        if (comp && companionVisivel(comp)) {
            companionEverOpened.current[id] = true
            setActiveCompanionId(id)
        }
    }
    const selecionarConsultaAgendada = () => {
        expandirConsultaAgendada("Consulta Agendada")
    }
    const selecionarConsultaPrenatal = () => {
        expandirConsultaAgendada("Consulta Pré-natal")
        abrirCompanionSeVisivel("prenatal")
    }
    const selecionarConsultaPuericultura = () => {
        expandirConsultaAgendada("Consulta de Puericultura")
        abrirCompanionSeVisivel("puericultura")
    }
    const tipoConsultaBtnStyle = (ativo: boolean): React.CSSProperties => ({
        width: "40px",
        height: "40px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        border: "none",
        borderRadius: "50%",
        background: ativo ? "var(--accent-soft)" : "transparent",
        color: ativo ? "var(--accent)" : "var(--meta-text)",
        cursor: "pointer",
        padding: 0,
    })

    /* ── Editor refs ── */

    /* ── Companions ── */
    const companionRefs = React.useRef<Record<string, CompanionRef>>({})
    const [activeCompanionId, setActiveCompanionId] = React.useState<string | null>(null)
    const [sexoIdentificacao, setSexoIdentificacao] = React.useState<"M" | "F" | "">("")

    /* ── Sticky header stuck-state (masks rounded top corners while stuck) ── */
    const scrollContentRef = React.useRef<HTMLDivElement | null>(null)
    const stickyIoRef = React.useRef<IntersectionObserver | null>(null)
    const observeStickySentinel = (el: HTMLDivElement | null) => {
        const root = scrollContentRef.current
        if (!el || !root || typeof IntersectionObserver === "undefined") return
        if (!stickyIoRef.current) {
            stickyIoRef.current = new IntersectionObserver(entries => {
                entries.forEach(entry => {
                    const head = entry.target.nextElementSibling
                    if (head) head.classList.toggle("is-stuck", !entry.isIntersecting)
                })
            }, { root, rootMargin: "-20px 0px 0px 0px", threshold: 0 })
        }
        stickyIoRef.current.observe(el)
    }

    const companionEverOpened = React.useRef<Record<string, boolean>>({})

    const toggleCompanion = (id: string, isSelected: boolean) => {
        setActiveCompanionId(isSelected ? null : id)
        if (!isSelected) companionEverOpened.current[id] = true
    }

    const renderCompanionCard = (c: CompanionConfig) => {
        const isOpen = activeCompanionId === c.id
        if (isOpen) companionEverOpened.current[c.id] = true
        const shouldMount = isOpen || !!companionEverOpened.current[c.id]
        return (
            <section key={c.id} id={`companion-panel-${c.id}`} aria-labelledby={`companion-tab-${c.id}`} hidden={!isOpen} style={{ width: "100%", minWidth: 0, boxSizing: "border-box", marginTop: "var(--space-3)", marginBottom: "var(--space-3)", borderRadius: "var(--radius-md)", background: "var(--surface-sunken)", border: "1px solid var(--border-subtle)" }}>
                <div ref={observeStickySentinel} className="bloco-sticky-sentinel" />
                <div className="bloco-sticky-head" style={{ position: "sticky", top: 0, zIndex: 1, background: "var(--editor-bg)", borderRadius: "var(--radius-md) var(--radius-md) 0 0" }}>
                    <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", rowGap: "var(--space-1)", gap: "var(--space-2)", padding: "var(--space-2) var(--space-3)", userSelect: "none", background: "var(--surface-sunken)", borderRadius: "var(--radius-md) var(--radius-md) 0 0" }}>
                        <span style={{ fontWeight: 600, fontSize: "16px", color: "var(--editor-text)", fontFamily: 'var(--font-display)' }}>{c.label}</span>
                        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end", gap: "6px" }}>
                            {isOpen && c.outputGroups.length > 0 && (
                                <button type="button" onClick={e => handleAppendCompanion(c, e)} style={{ minHeight: "40px", display: "inline-flex", alignItems: "center", gap: "6px", padding: "var(--space-1) var(--space-3)", borderRadius: "var(--radius-pill)", border: "1px solid var(--accent-border)", background: "var(--accent-soft)", color: "var(--accent)", fontSize: "var(--text-sm)", fontWeight: 600, cursor: "pointer", fontFamily: 'var(--font-sans)', whiteSpace: "nowrap" }}>
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
                                    Anexar ao prontuário
                                </button>
                            )}
                            {isOpen && (
                                <button type="button" aria-label={`fechar ${c.label}`} title="fechar" onClick={() => setActiveCompanionId(null)} style={{ width: "40px", height: "40px", flexShrink: 0, borderRadius: "var(--radius-sm)", border: "none", background: "transparent", color: "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
                <div style={{ width: "100%", minWidth: 0, boxSizing: "border-box", padding: "0 12px 12px 12px", overflow: "visible" }}>
                    {shouldMount && (
                        <CompanionErrorBoundary name={c.label}>
                            <SafeCompanion component={c.component} id={c.id} companionRefs={companionRefs} />
                        </CompanionErrorBoundary>
                    )}
                </div>
            </section>
        )
    }
    const renderCompanionShelf = (placement: "after-objetivo" | "after-plano") => {
        const available = COMPANIONS.filter(c => !!c.placement && c.placement === placement && companionVisivel(c))
        if (!available.length) return null
        return (
            <div key="companion-shelf" style={{ width: "100%", minWidth: 0, marginBottom: "8px" }}>
                <div role="group" aria-label="Acompanhamentos" className="bloco-prateleira" style={{ display: "flex", flexWrap: "nowrap", gap: "var(--space-2)", overflowX: "auto", padding: "var(--space-1) 12px var(--space-2) 1px", scrollbarWidth: "thin" }}>
                    {available.map(c => {
                        const selected = activeCompanionId === c.id
                        return <button key={c.id} id={`companion-tab-${c.id}`} type="button" aria-expanded={selected} aria-controls={`companion-panel-${c.id}`} onClick={() => toggleCompanion(c.id, selected)} style={{ flex: "0 0 auto", minHeight: "40px", border: `1px solid ${selected ? "var(--accent-border)" : "var(--editor-border)"}`, borderRadius: "var(--radius-pill)", padding: "var(--space-1) var(--space-3)", background: selected ? "var(--accent-soft)" : "var(--editor-bg)", color: selected ? "var(--accent)" : "var(--editor-text)", fontSize: "var(--text-sm)", fontWeight: selected ? 700 : 500, cursor: "pointer", whiteSpace: "nowrap" }}>{c.label}</button>
                    })}
                </div>
                {available.map(renderCompanionCard)}
            </div>
        )
    }
    const resetAllCompanions = React.useCallback(() => {
        Object.values(companionRefs.current).forEach(ref => ref?.reset())
    }, [])
    const [companionToast, setCompanionToast] = React.useState<{ texto: string; erro?: boolean; desfazer?: boolean } | null>(null)

    /* ── Overlay (fullscreen) mode ── */
    const [isOverlay, setIsOverlay] = React.useState(false)

    /* ── Arrumador (paint brush) overlay ── */
    const [arrumadorAberto, setArrumadorAberto] = React.useState(false)

    /* ── Plaintext mode ──
       plaintext=false é o prontuário modular (seções), true é o texto
       corrido. A preferência mora na coluna pages.plaintext, gravada a cada
       save — o botão "Texto corrido" e o modal de primeiro acesso alteram
       esse mesmo estado, sem preferência paralela. */
    const [plaintext, setPlaintext] = React.useState(false)
    /* Modal de escolha de formato: só no primeiro acesso (conta recém-criada
       sem linha salva, ou usuário teste a cada entrada). */
    const [mostrarEscolhaFormato, setMostrarEscolhaFormato] = React.useState(false)
    const [plainTextContent, setPlainTextContent] = React.useState("")
    const plainTextEditorRef = React.useRef<HTMLDivElement | null>(null)
    const plainTextVersionRef = React.useRef(0)

    /* ── Current document text (shared with companions) ── */
    const textoDoBloco = React.useMemo(
        () => (plaintext ? limparTextoInvisivel(plainTextContent) : limparTextoInvisivel(mergeSections(title, sections))),
        [plaintext, plainTextContent, title, sections]
    )
    React.useEffect(() => { publicarTextoDoBloco(textoDoBloco) }, [textoDoBloco])

    /* ── Auth / save ── */
    const [saveTime, setSaveTime] = React.useState<string | null>(null)
    const [username, setUsername] = React.useState<string | null>(null)
    const [showUsernameInput, setShowUsernameInput] = React.useState(true)
    const [inputUsername, setInputUsername] = React.useState(() => {
        try { return window.localStorage.getItem("bloco-ultimo-usuario") || "" } catch { return "" }
    })
    const [inputPassword, setInputPassword] = React.useState("")
    const [authError, setAuthError] = React.useState<string | null>(null)
    const [authLoading, setAuthLoading] = React.useState(false)
    const usernameInputRef = React.useRef<HTMLInputElement>(null)
    const initialContentRef = React.useRef<string | null>(null)
    /* Carga do Supabase: sem carga ok, nada salva (auditoria item 1) — um erro
       de leitura não pode virar bloco vazio que sobrescreve o salvo. */
    const [erroCarga, setErroCarga] = React.useState<string | null>(null)
    const [cargaOk, setCargaOk] = React.useState(false)
    const [recarregando, setRecarregando] = React.useState(false)
    const [erroSalvar, setErroSalvar] = React.useState(false)
    const [tentativaSalvar, setTentativaSalvar] = React.useState(0)
    /* Cripto: senha (só até derivar/migrar), auth_id, id real da linha (pode
       ser legado com outra caixa) e chave de dados — tudo só em memória,
       limpo no logout. */
    const senhaRef = React.useRef<string | null>(null)
    const authIdRef = React.useRef<string | null>(null)
    const paginaIdRef = React.useRef<string | null>(null)
    const chaveDeDadosRef = React.useRef<CryptoKey | null>(null)
    const filaSalvarRef = React.useRef<Promise<void>>(Promise.resolve())
    /* Salvar visível + conflito entre abas: estado do save na tela (sem
       depender de hover), updated_at conhecido da linha e pendência pra
       avisar ao fechar a aba dentro do debounce. */
    const [estadoSalvar, setEstadoSalvar] = React.useState<"salvando" | "salvo" | null>(null)
    const [conflitoSalvar, setConflitoSalvar] = React.useState(false)
    const atualizadoConhecidoRef = React.useRef<string | null>(null)
    const pendenteSalvarRef = React.useRef(false)
    const forcarSalvarRef = React.useRef(false)
    const [mostrarSenha, setMostrarSenha] = React.useState(false)

    React.useEffect(() => {
        if (!showUsernameInput) return
        const focar = () => usernameInputRef.current?.focus()
        focar()
        /* o input pode entrar no DOM depois do efeito (montagem tardia do modal):
           refaz a tentativa no próximo frame e logo depois */
        const frame = window.requestAnimationFrame(focar)
        const timeout = window.setTimeout(focar, 150)
        return () => {
            window.cancelAnimationFrame(frame)
            window.clearTimeout(timeout)
        }
    }, [showUsernameInput])

    /* ── Editing state ── */
    const [edicaoIniciada, setEdicaoIniciada] = React.useState(false)
    const edicaoIniciadaRef = React.useRef<number | null>(null)
    const [popupDispensado, setPopupDispensado] = React.useState(false)
    const [mostrarPopupSugestao, setMostrarPopupSugestao] = React.useState(false)
    const dispensarPopupSugestao = () => {
        setMostrarPopupSugestao(false)
        setPopupDispensado(true)
    }
    const [sugestaoTimerCount, setSugestaoTimerCount] = React.useState(0)
    const agendarSugestaoTimer = useCallback(() => {
        setSugestaoTimerCount(c => c + 1)
    }, [])
    const [confirmAction, setConfirmAction] = React.useState<{ message: string; onConfirm: () => void } | null>(null)
    const externalUpdateRef = React.useRef(false)
    const contentVersionRef = React.useRef<Record<string, number>>({})
    /* Desfazer das ações destrutivas (limpar, substituir colando, inserir do
       arrumador/companion, converter formato): instantâneo do documento
       antes da ação, histórico curto em memória, toast com "desfazer". */
    type Instantaneo = { title: string; sections: Section[]; plaintext: boolean; plainTextContent: string }
    const historicoRef = React.useRef<Instantaneo[]>([])
    const estadoAtualRef = React.useRef<Instantaneo>({ title: "", sections: createDefaultSections(), plaintext: false, plainTextContent: "" })
    React.useEffect(() => {
        estadoAtualRef.current = { title, sections, plaintext, plainTextContent }
    }, [title, sections, plaintext, plainTextContent])
    const temConteudoAtual = useCallback(() => {
        const e = estadoAtualRef.current
        return e.plaintext ? !!e.plainTextContent.trim() : e.sections.some(sec => sec.content.trim())
    }, [])
    const registrarHistorico = useCallback(() => {
        if (!temConteudoAtual()) return
        const e = estadoAtualRef.current
        historicoRef.current = [...historicoRef.current.slice(-19), {
            title: e.title,
            sections: e.sections.map(sec => ({ ...sec })),
            plaintext: e.plaintext,
            plainTextContent: e.plainTextContent,
        }]
    }, [temConteudoAtual])
    const desfazerUltimaAcao = useCallback(() => {
        const anterior = historicoRef.current[historicoRef.current.length - 1]
        if (!anterior) return
        historicoRef.current = historicoRef.current.slice(0, -1)
        externalUpdateRef.current = true
        ;["dados_base", "medicamentos", "lista_problemas", "subjetivo", "objetivo", "avaliacao", "plano"].forEach(id => {
            contentVersionRef.current[id] = (contentVersionRef.current[id] || 0) + 1
        })
        plainTextVersionRef.current++
        setTitle(anterior.title)
        setSections(migrarSecoesLegadas(anterior.sections))
        setPlaintext(anterior.plaintext)
        setPlainTextContent(anterior.plainTextContent)
        setCompanionToast({ texto: "desfeito" })
    }, [])

    /* ── Timer state ── */
    const [tempoLimite, setTempoLimite] = React.useState<number>(15)
    const [segundosDecorridos, setSegundosDecorridos] = React.useState<number>(0)
    const [cronometroAtivo, setCronometroAtivo] = React.useState<boolean>(false)
    const [mostrarSetupRelogio, setMostrarSetupRelogio] = React.useState<boolean>(false)
    const [relogioExiting, setRelogioExiting] = React.useState<boolean>(false)
    const [isPaused, setIsPaused] = React.useState<boolean>(false)
    const [mostrarBurocracia, setMostrarBurocracia] = React.useState<boolean>(false)
    const [tempoBurocracia, setTempoBurocracia] = React.useState<number>(15)
    const [progressoVertical, setProgressoVertical] = React.useState<boolean>(true)
    const [arquivadoManualmente, setArquivadoManualmente] = React.useState<boolean>(false)
    const momentoInicioRef = React.useRef<number>(0)
    const segundosAcumuladosRef = React.useRef<number>(0)
    const relogioRef = React.useRef<SVGSVGElement>(null)
    const [chipsRecolhidos, setChipsRecolhidos] = React.useState<boolean>(false)
    const [chipAtivoMobile, setChipAtivoMobile] = React.useState<string | null>(null)
    const chipMobileTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

    React.useEffect(() => {
        if (!username || showUsernameInput) {
            setChipsRecolhidos(false)
            return
        }
        setChipsRecolhidos(false)
        const timer = setTimeout(() => setChipsRecolhidos(true), 5000)
        return () => clearTimeout(timer)
    }, [username, showUsernameInput])

    const marcarChipAtivoMobile = (id: string) => {
        if (typeof window === "undefined") return
        if (!window.matchMedia("(hover: none)").matches) return
        setChipAtivoMobile(id)
        if (chipMobileTimerRef.current) clearTimeout(chipMobileTimerRef.current)
        chipMobileTimerRef.current = setTimeout(() => setChipAtivoMobile(null), 2200)
    }

    const classeChip = (id: string, expandido?: boolean, extra?: string) => {
        const classes = ["bloco-chip"]
        if (extra) classes.push(extra)
        if (expandido || chipAtivoMobile === id) classes.push("bloco-chip-expandido")
        return classes.join(" ")
    }

    const abrirSetupCronometro = () => {
        marcarChipAtivoMobile("cronometro")
        setPopupDispensado(false)
        setMostrarSetupRelogio(true)
        setMostrarPopupSugestao(false)
    }

    const alternarTextoCorrido = () => {
        marcarChipAtivoMobile("texto_corrido")
        converterFormato()
    }

    const acionarCopiarTudo = () => {
        marcarChipAtivoMobile("copiar")
        copiarTudo()
    }

    const abrirArrumadorChip = () => {
        marcarChipAtivoMobile("arrumar")
        setArrumadorAberto(true)
    }

    const acionarColarChip = () => {
        marcarChipAtivoMobile("colar")
        void colarDoClipboard()
    }

    const acionarLimparChip = () => {
        marcarChipAtivoMobile("limpar")
        requestConfirm("tem certeza que deseja limpar todo o conteúdo?", () => {
            limparTudo()
            setCompanionToast({ texto: "bloco limpo", desfazer: historicoRef.current.length > 0 })
        })
    }

    const alternarTelaCheiaChip = () => {
        marcarChipAtivoMobile("tela_cheia")
        setIsOverlay(prev => !prev)
    }

    const acionarSairChip = () => {
        marcarChipAtivoMobile("sair")
        sair()
    }

    /* ── Stable content hash for save effect ── */
    const sectionsHash = useMemo(() => JSON.stringify(sections.map(s => ({ c: s.content, e: s.enabled }))), [sections])
    const contentHash = plaintext ? `pt||${plainTextContent}` : title + "||" + sectionsHash

    /* ── Bump editor versions on external paste/load ── */
    const bumpAllVersions = useCallback(() => {
        const ids = ["dados_base", "medicamentos", "lista_problemas", "subjetivo", "objetivo", "avaliacao", "plano"]
        ids.forEach(id => {
            contentVersionRef.current[id] = (contentVersionRef.current[id] || 0) + 1
        })
        plainTextVersionRef.current++
    }, [])

    /* ── Section helpers ── */
    function renderProgressFill(cor: string, preenchimento: number, urgente: boolean, concluido: boolean) {
        const tamanho = Math.max(0, Math.min(100, preenchimento))
        const corFill = concluido ? COR_SECAO_CONCLUIDA : cor
        const classes = `gas-section-progress ${progressoVertical ? "gas-progress-vertical" : "gas-progress-horizontal"} ${urgente ? "gas-progress-urgente" : ""}`
        const fundo = concluido ? alfa(corFill, 50) : alfa(cor, 25)
        const borda: React.CSSProperties = progressoVertical
            ? { borderBottom: `2px solid ${cor}`, boxShadow: `0 3px 12px ${alfa(cor, 67)}`, background: `linear-gradient(to top, ${alfa(cor, 50)}, transparent)`, backgroundRepeat: "no-repeat" }
            : { borderRight: `2px solid ${cor}`, boxShadow: `3px 0 12px ${alfa(cor, 67)}`, background: `linear-gradient(to left, ${alfa(cor, 50)}, transparent)`, backgroundRepeat: "no-repeat" }
        return (
            <div className={classes} style={progressoVertical
                ? { position: "absolute", top: 0, left: 0, width: "100%", height: `${tamanho}%`, background: fundo, transition: "height 0.25s linear, background 0.3s", pointerEvents: "none", zIndex: 0 }
                : { position: "absolute", top: 0, left: 0, height: "100%", width: `${tamanho}%`, background: fundo, transition: "width 0.25s linear, background 0.3s", pointerEvents: "none", zIndex: 0 }}>
                {!concluido && <div className="gas-progress-edge" style={borda} />}
            </div>
        )
    }

    const toggleCollapse = useCallback((sectionId: string) => {
        setSections(prev => prev.map(s => s.id === sectionId ? { ...s, collapsed: !s.collapsed } : s))
    }, [])

    const toggleObjetivo = useCallback(() => {
        setSections(prev => prev.map(s =>
            s.id === "objetivo" ? { ...s, enabled: !s.enabled, collapsed: !s.enabled ? false : s.collapsed } : s
        ))
    }, [])

    /* ── Companion output append (single batch button per companion) ── */
    const handleAppendCompanion = useCallback((c: CompanionConfig, e?: React.MouseEvent) => {
        if (e) e.stopPropagation()
        const ref = companionRefs.current[c.id]
        if (!ref) return

        const pendentes: Array<{ label: string; targetSection: string; text: string }> = []
        let preenchidos = 0

        for (const og of c.outputGroups) {
            const raw = ref.getOutput(og.id)
            if (!raw || !raw.trim()) continue
            preenchidos++
            const trimmed = raw.trim()
            const destinoAtual = plaintext
                ? plainTextContent
                : (sections.find(sec => sec.id === og.targetSection)?.content || "")
            const jaNoObjetivo = !plaintext && og.targetSection === "objetivo" && c.id !== "puericultura"
                ? destinoAtual.includes(trimmed.split("\n").map(l => l ? `- ${l.replace(/^\s*-\s*/, "")}` : "").join("\n"))
                : false
            if (destinoAtual.includes(trimmed) || jaNoObjetivo) continue
            pendentes.push({ label: og.label, targetSection: og.targetSection, text: raw })
        }

        if (preenchidos === 0) {
            setCompanionToast({ texto: "nada preenchido para anexar", erro: true })
            return
        }
        if (pendentes.length === 0) {
            setCompanionToast({ texto: "tudo que está preenchido já está no bloco", erro: true })
            return
        }

        registrarHistorico()
        externalUpdateRef.current = true

        const secoesAlteradas: string[] = []
        if (plaintext) {
            plainTextVersionRef.current++
            const blocoNovo = pendentes.map(p => p.text).join("\n")
            setPlainTextContent(prev => {
                const sep = prev && !prev.endsWith("\n") ? "\n" : ""
                return prev + sep + blocoNovo
            })
        } else {
            for (const p of pendentes) {
                if (!secoesAlteradas.includes(p.targetSection)) {
                    secoesAlteradas.push(p.targetSection)
                    contentVersionRef.current[p.targetSection] = (contentVersionRef.current[p.targetSection] || 0) + 1
                }
            }
            setSections(prev => prev.map(s => {
                const itens = pendentes.filter(p => p.targetSection === s.id)
                if (itens.length === 0) return s
                if (s.id === "objetivo") {
                    const objetivo = parseObjetivo(s.content)
                    if (c.id === "puericultura") {
                        const merged = [objetivo.crescimentoDesenvolvimento.trim(), ...itens.map(p => p.text.trim())].filter(Boolean).join("\n\n")
                        return { ...s, content: compositarObjetivo({ ...objetivo, crescimentoDesenvolvimento: merged }) }
                    }
                    const outros = [objetivo.exameFisico.outros.trim(), ...itens.map(p => p.text.trim())].filter(Boolean).join("\n")
                    return { ...s, content: compositarObjetivo({ ...objetivo, exameFisico: { ...objetivo.exameFisico, outros } }) }
                }
                const adicionado = itens.map(p => p.text).join("\n")
                const sep = s.content && !s.content.endsWith("\n") ? "\n" : ""
                return { ...s, content: s.content + sep + adicionado }
            }))
        }

        if (edicaoIniciadaRef.current === null) {
            edicaoIniciadaRef.current = Date.now()
            setEdicaoIniciada(true)
        }

        const nomes = pendentes.map(p => p.label).join(", ")
        setCompanionToast({ texto: `anexado: ${nomes}`, desfazer: historicoRef.current.length > 0 })

        if (!plaintext && secoesAlteradas.length > 0) {
            const primeiraSecao = secoesAlteradas[0]
            window.setTimeout(() => {
                document.querySelector(`[data-bloco-secao="${primeiraSecao}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" })
            }, 60)
        }
    }, [plaintext, plainTextContent, sections, registrarHistorico])

    const [copiado, setCopiado] = React.useState<string | null>(null)
    const copiedTimerRef = React.useRef<number | null>(null)
    const copiarTexto = React.useCallback((texto: string, chave: string) => {
        void (async () => {
            const ok = await escreverClipboard(texto)
            if (!ok) {
                setCompanionToast({ texto: "erro ao copiar — o conteúdo antigo continua na área de transferência", erro: true })
                return
            }
            setCopiado(chave)
            if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current)
            copiedTimerRef.current = window.setTimeout(() => setCopiado(null), 1500)
        })()
    }, [])

    /* ── Depois de "copiar tudo": oferece a cópia em maiúsculas (some em 5s) ── */
    const [popupMaiusculos, setPopupMaiusculos] = React.useState(false)
    const popupMaiusculosTimerRef = React.useRef<number | null>(null)

    const fecharPopupMaiusculos = React.useCallback(() => {
        if (popupMaiusculosTimerRef.current) window.clearTimeout(popupMaiusculosTimerRef.current)
        popupMaiusculosTimerRef.current = null
        setPopupMaiusculos(false)
    }, [])

    const abrirPopupMaiusculos = React.useCallback(() => {
        if (popupMaiusculosTimerRef.current) window.clearTimeout(popupMaiusculosTimerRef.current)
        setPopupMaiusculos(true)
        popupMaiusculosTimerRef.current = window.setTimeout(() => {
            popupMaiusculosTimerRef.current = null
            setPopupMaiusculos(false)
        }, 5000)
    }, [])

    const copiarTudo = React.useCallback(() => {
        copiarTexto(textoDoBloco, "all")
        abrirPopupMaiusculos()
    }, [abrirPopupMaiusculos, copiarTexto, textoDoBloco])

    const copiarTudoMaiusculo = React.useCallback(() => {
        copiarTexto(textoDoBloco.toLocaleUpperCase("pt-BR"), "all")
        fecharPopupMaiusculos()
    }, [copiarTexto, fecharPopupMaiusculos, textoDoBloco])

    React.useEffect(() => () => { if (popupMaiusculosTimerRef.current) window.clearTimeout(popupMaiusculosTimerRef.current) }, [])

    const requestConfirm = useCallback((message: string, onConfirm: () => void) => {
        if (plaintext ? !plainTextContent.trim() : !sections.some(s => s.content.trim())) { onConfirm(); return }
        setConfirmAction({ message, onConfirm })
    }, [sections, plaintext, plainTextContent])

    const clearSection = useCallback((sectionId: string) => {
        const section = sections.find(s => s.id === sectionId)
        if (!section?.content.trim()) return
        setConfirmAction({
            message: `limpar somente a seção "${section.title}"?`,
            onConfirm: () => {
                registrarHistorico()
                externalUpdateRef.current = true
                contentVersionRef.current[sectionId] = (contentVersionRef.current[sectionId] || 0) + 1
                setSections(prev => prev.map(s => s.id === sectionId ? { ...s, content: "" } : s))
                setCompanionToast({ texto: `seção "${section.title}" limpa`, desfazer: true })
                if (sectionId === "dados_base") {
                    definirSexoContexto("")
                    setSexoIdentificacao("")
                }
                if (edicaoIniciadaRef.current === null) {
                    edicaoIniciadaRef.current = Date.now()
                    setEdicaoIniciada(true)
                }
            },
        })
    }, [sections, registrarHistorico])

    React.useEffect(() => {
        if (!companionToast) return
        const duracao = companionToast.desfazer ? 8000 : companionToast.erro ? 5000 : 2500
        const t = setTimeout(() => setCompanionToast(null), duracao)
        return () => clearTimeout(t)
    }, [companionToast])

    /* ── Auth modal ── */
    const usuarioTesteDigitado = ehUsuarioTeste(inputUsername)
    const autenticar = (criar: boolean) => {
        const n = normalizarUsername(inputUsername)
        const p = inputPassword.trim()
        if (!n) return
        setAuthError(null)
        if (ehUsuarioTeste(n)) {
            setAuthLoading(false)
            setUsername(USUARIO_TESTE)
            return
        }
        if (!p) {
            setAuthError("informe a senha")
            return
        }
        if (p.length < 6) {
            setAuthError("a senha deve ter pelo menos 6 caracteres")
            return
        }
        setAuthLoading(true)
        const acao = criar ? criarContaComUsername(n, p) : entrarComUsername(n, p)
        acao.then(
            authId => {
                authIdRef.current = authId
                senhaRef.current = p
                setInputPassword("")
                setMostrarSenha(false)
                /* Lembra só o usuário (nunca a senha) pra próxima entrada. */
                try { window.localStorage.setItem("bloco-ultimo-usuario", n) } catch { /* sem storage, segue */ }
                setUsername(n)
            },
            err => { setAuthError(err instanceof Error ? err.message : "não foi possível entrar — confira usuário e senha"); setAuthLoading(false) },
        )
    }
    const entrar = () => autenticar(false)
    const criarConta = () => autenticar(true)
    /* Logout visível: limpa chave, senha, sessão e o conteúdo da tela
       (computador compartilhado). */
    const sair = () => {
        const executar = () => {
            chaveDeDadosRef.current = null
            senhaRef.current = null
            authIdRef.current = null
            paginaIdRef.current = null
            initialContentRef.current = null
            void supabase.auth.signOut()
            setTitle("")
            setSections(createDefaultSections())
            setPlaintext(false)
            setMostrarEscolhaFormato(false)
            setPlainTextContent("")
            setCargaOk(false)
            setErroCarga(null)
            setErroSalvar(false)
            setEstadoSalvar(null)
            setConflitoSalvar(false)
            atualizadoConhecidoRef.current = null
            pendenteSalvarRef.current = false
            historicoRef.current = []
            setSaveTime(null)
            setInputPassword("")
            setUsername(null)
            setShowUsernameInput(true)
        }
        if (erroSalvar) {
            setConfirmAction({ message: "há alterações não salvas. sair mesmo assim?", onConfirm: executar })
        } else {
            executar()
        }
    }
    const focarSenha = () => {
        if (ehUsuarioTeste(inputUsername)) {
            entrar()
            return
        }
        document.querySelector<HTMLInputElement>("input[data-auth-pw]")?.focus()
    }
    const entrarComEnter = () => {
        if (inputUsername.trim() && (inputPassword.trim() || ehUsuarioTeste(inputUsername))) {
            document.querySelector<HTMLButtonElement>("button[data-auth-btn]")?.click()
        }
    }

    /* ── Load / Save ── */
    type LinhaPagina = {
        id: string
        content: string | null
        plaintext: boolean | null
        updated_at: string | null
    } & Partial<CamposCripto>

    const aplicarConteudo = (conteudo: string, modoPlaintext: boolean) => {
        if (modoPlaintext && conteudo) {
            setPlaintext(true)
            setPlainTextContent(conteudo)
            initialContentRef.current = "\x00" + conteudo
            externalUpdateRef.current = true
            plainTextVersionRef.current++
        } else if (conteudo) {
            const cleaned = limparTextoInvisivel(conteudo)
            const parsed = parseSections(cleaned)
            setTitle(parsed.title)
            setSections(parsed.sections)
            initialContentRef.current = cleaned
            externalUpdateRef.current = true
            bumpAllVersions()
        } else {
            setTitle("")
            setSections(createDefaultSections())
            setPlainTextContent("")
            externalUpdateRef.current = true
            bumpAllVersions()
            plainTextVersionRef.current++
            initialContentRef.current = modoPlaintext ? "\x00" : ""
        }
    }

    /* Migração legado → cifrado, em duas fases pra nunca perder o texto:
       1) grava o material cifrado MANTENDO o plaintext; relê do banco e
          decifra conferindo com o original;
       2) só então apaga o plaintext, com guarda no ciphertext verificado.
       Qualquer falha mantém o estado anterior e bloqueia a edição. */
    async function migrarParaCifrado(linha: LinhaPagina, textoPuro: string): Promise<boolean> {
        const authId = authIdRef.current
        const senha = senhaRef.current
        if (!authId || !senha) return false
        const { campos, chaveDeDados } = await criarMaterialCripto(senha, authId, textoPuro)
        const fase1 = await supabase.from("pages")
            .update({ ...campos })
            .eq("id", linha.id).eq("auth_id", authId)
            .select("id")
        if (fase1.error || !fase1.data?.length) return false
        const relida = await supabase.from("pages").select("*")
            .eq("id", linha.id).eq("auth_id", authId).maybeSingle()
        if (relida.error || !relida.data || !temMaterialCripto(relida.data)) return false
        const conferencia = await decifrarMaterial(senha, authId, relida.data)
        if (conferencia.textoPuro !== textoPuro) return false
        const fase2 = await supabase.from("pages")
            .update({ content: null })
            .eq("id", linha.id).eq("auth_id", authId)
            .eq("content_ciphertext", campos.content_ciphertext)
            .select("id")
        if (fase2.error || !fase2.data?.length) return false
        chaveDeDadosRef.current = chaveDeDados
        return true
    }

    async function load(): Promise<boolean> {
        if (!username) return false
        if (ehUsuarioTeste(username)) {
            initialContentRef.current = "\x00"
            /* Teste também passa pela escolha de formato, valendo só pra
               sessão (nada é salvo, como já era). */
            setMostrarEscolhaFormato(true)
            setErroCarga(null)
            setCargaOk(true)
            return true
        }
        const authId = authIdRef.current
        const senha = senhaRef.current
        if (!authId || !senha) {
            setErroCarga("sessão não encontrada — entre de novo")
            setCargaOk(false)
            return false
        }
        let linhas: LinhaPagina[]
        try {
            /* Por auth_id (dono), não só pelo nome: adota linha legada com
               outra caixa e nunca lê página de outro usuário. */
            const resultado = await supabase.from("pages").select("*").eq("auth_id", authId)
            if (resultado.error) throw resultado.error
            linhas = (resultado.data || []) as LinhaPagina[]
        } catch {
            setErroCarga("não foi possível carregar seu bloco salvo")
            setCargaOk(false)
            return false
        }
        const linha = linhas.find(l => l.id === username)
            || linhas.slice().sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")))[0]
        try {
            if (!linha) {
                /* Conta nova (ou página ainda não criada): já nasce cifrada. */
                const { campos, chaveDeDados } = await criarMaterialCripto(senha, authId, "")
                const inserida = await supabase.from("pages")
                    .insert({ id: username, auth_id: authId, content: null, plaintext: false, ...campos })
                    .select("id, updated_at")
                if (inserida.error || !inserida.data?.length) throw inserida.error || new Error("insert vazio")
                atualizadoConhecidoRef.current = inserida.data[0].updated_at || null
                paginaIdRef.current = username
                chaveDeDadosRef.current = chaveDeDados
                aplicarConteudo("", false)
                /* Primeiro acesso: conta sem linha/preferência salva escolhe
                   o formato no modal. Quem já tem linha nunca vê. */
                setMostrarEscolhaFormato(true)
            } else {
                paginaIdRef.current = linha.id
                const textoLegado = linha.content || ""
                if (textoLegado) {
                    /* Plaintext presente é a fonte da verdade (legado, migração
                       interrompida ou cliente antigo que voltou a gravar texto
                       puro): mostra ele e (re)migra antes de liberar edição. */
                    if (!(await migrarParaCifrado(linha, textoLegado))) {
                        throw new Error("migração não confirmada")
                    }
                    aplicarConteudo(textoLegado, !!linha.plaintext)
                } else if (temMaterialCripto(linha)) {
                    const { textoPuro, chaveDeDados } = await decifrarMaterial(senha, authId, linha)
                    chaveDeDadosRef.current = chaveDeDados
                    aplicarConteudo(textoPuro, !!linha.plaintext)
                } else {
                    /* Linha vazia legada: cifra o vazio pra nascer no esquema novo. */
                    if (!(await migrarParaCifrado(linha, ""))) throw new Error("migração não confirmada")
                    aplicarConteudo("", !!linha.plaintext)
                }
                /* Normaliza o id legado (outra caixa) se estiver livre; se
                   conflitar, mantém o id atual — saves usam paginaIdRef. */
                if (paginaIdRef.current !== username) {
                    const renomeada = await supabase.from("pages")
                        .update({ id: username })
                        .eq("id", paginaIdRef.current).eq("auth_id", authId)
                        .select("id")
                    if (!renomeada.error && renomeada.data?.length) paginaIdRef.current = username
                }
            }
        } catch {
            /* Decifrar/migrar falhou: nada foi apagado nem sobrescrito, e a
               edição segue bloqueada até resolver. */
            chaveDeDadosRef.current = null
            setErroCarga("não foi possível abrir seu bloco com esta senha")
            setCargaOk(false)
            return false
        }
        /* updated_at conhecido pra checagem de conflito ao salvar (outra aba
           ou aparelho salvando por cima). Relê depois de migrar/renomear,
           que também mexem na linha. */
        if (paginaIdRef.current) {
            const atual = await supabase.from("pages").select("updated_at")
                .eq("id", paginaIdRef.current).eq("auth_id", authId).maybeSingle()
            if (!atual.error && atual.data) atualizadoConhecidoRef.current = atual.data.updated_at || null
        }
        /* Senha só era necessária pra derivar/migrar; a chave fica em memória. */
        senhaRef.current = null
        setErroCarga(null)
        setEstadoSalvar("salvo")
        setCargaOk(true)
        return true
    }

    const tentarCarregarDeNovo = async () => {
        setRecarregando(true)
        try {
            await load()
        } finally {
            setRecarregando(false)
        }
    }

    /* Escolha do modal de primeiro acesso: grava a mesma preferência que o
       botão "Texto corrido" altera (estado plaintext → pages.plaintext).
       A gravação imediata cobre fechar a aba antes do save com debounce;
       o save normal também escreve a coluna, então uma falha aqui aparece
       no chip de "não salvo" e pode ser tentada de novo. */
    const escolherFormato = (textoCorrido: boolean) => {
        setPlaintext(textoCorrido)
        if (textoCorrido) {
            setPlainTextContent("")
            externalUpdateRef.current = true
            plainTextVersionRef.current++
        }
        setMostrarEscolhaFormato(false)
        if (!username || ehUsuarioTeste(username)) return
        const authId = authIdRef.current
        const paginaId = paginaIdRef.current
        if (!authId || !paginaId) return
        void supabase.from("pages")
            .update({ plaintext: textoCorrido })
            .eq("id", paginaId).eq("auth_id", authId)
            .select("id, updated_at")
            .then(({ data, error }) => {
                if (!error && data?.length) atualizadoConhecidoRef.current = data[0].updated_at || atualizadoConhecidoRef.current
                if (error || !data?.length) {
                    /* Força o próximo save a escrever mesmo com conteúdo
                       vazio igual ao inicial, senão o retry do chip não
                       gravaria a preferência. */
                    initialContentRef.current = "\x00"
                    setErroSalvar(true)
                }
            })
    }

    React.useEffect(() => {
        if (!username) return
        load().then(() => { setAuthLoading(false); setShowUsernameInput(false) })

        /* ── Assign context methods (so Plasmic HOCs & external events work) ── */
        editor.copiar = () => {
            const textoLimpo = plaintext ? limparTextoInvisivel(plainTextContent) : limparTextoInvisivel(mergeSections(title, sections))
            copiarTexto(textoLimpo, "all")
        }
        editor.colar = () => { void colarDoClipboard() }
        editor.substituir = substituirConteudo
        timer.ativarCronometro = () => {
            fecharCronometroCompleto()
            setMostrarSetupRelogio(true)
        }

        const lidarComSubstituicaoOuvinte = (e: Event) => {
            const customEvent = e as CustomEvent
            if (customEvent.detail && typeof customEvent.detail.texto === "string") {
                registrarHistorico()
                if (plaintext) {
                    externalUpdateRef.current = true; plainTextVersionRef.current++
                    setPlainTextContent(customEvent.detail.texto)
                } else {
                    const parsed = parseSections(customEvent.detail.texto)
                    externalUpdateRef.current = true; bumpAllVersions()
                    setTitle(parsed.title)
                    setSections(parsed.sections)
                }
                setActiveCompanionId(null)
                setPopupDispensado(false)
                setEdicaoIniciada(true)
                edicaoIniciadaRef.current = Date.now()
                resetAllCompanions()
            }
        }

        document.addEventListener("framerSubstituirTexto", lidarComSubstituicaoOuvinte)
        const lidarComCopiarOuvinte = () => editor.copiar()
        window.addEventListener("framerCopiar", lidarComCopiarOuvinte)
        const lidarComColarOuvinte = () => {
            const active = document.activeElement
            if (active instanceof HTMLElement && (active.isContentEditable || active.closest('input, textarea, select, [contenteditable]'))) return
            setConfirmAction({ message: "deseja substituir o conteúdo atual pelo texto copiado?", onConfirm: () => editor.colar() })
        }
        window.addEventListener("framerColar", lidarComColarOuvinte)
        const lidarComLimparOuvinte = () => editor.substituir("")
        window.addEventListener("framerLimpar", lidarComLimparOuvinte)
        const lidarComCronometroOuvinte = () => timer.ativarCronometro()
        window.addEventListener("framerCronometro", lidarComCronometroOuvinte)

        return () => {
            document.removeEventListener("framerSubstituirTexto", lidarComSubstituicaoOuvinte)
            window.removeEventListener("framerCopiar", lidarComCopiarOuvinte)
            window.removeEventListener("framerColar", lidarComColarOuvinte)
            window.removeEventListener("framerLimpar", lidarComLimparOuvinte)
            window.removeEventListener("framerCronometro", lidarComCronometroOuvinte)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [username])

    /* Debounced save — sempre cifrado, nunca plaintext; serializado pra um
       save lento não pousar depois de um mais novo. Antes de gravar, confere
       o updated_at da linha: se outra aba/aparelho salvou depois da nossa
       carga, não sobrescreve em silêncio — mostra o conflito e a pessoa
       escolhe recarregar a versão salva ou salvar a dela por cima. */
    React.useEffect(() => {
        if (!cargaOk || initialContentRef.current === null || !username || ehUsuarioTeste(username)) return
        const conteudoSalvar = plaintext ? limparTextoInvisivel(plainTextContent) : limparTextoInvisivel(mergeSections(title, sections))
        const modoSalvar = plaintext
        if (conteudoSalvar === initialContentRef.current && !forcarSalvarRef.current) {
            pendenteSalvarRef.current = false
            return
        }
        pendenteSalvarRef.current = true
        setEstadoSalvar("salvando")
        const timeout = setTimeout(() => {
            filaSalvarRef.current = filaSalvarRef.current.then(async () => {
                try {
                    const authId = authIdRef.current
                    const paginaId = paginaIdRef.current
                    const chaveDeDados = chaveDeDadosRef.current
                    if (!authId || !paginaId || !chaveDeDados) throw new Error("sem chave em memória")
                    if (!forcarSalvarRef.current && atualizadoConhecidoRef.current) {
                        const atual = await supabase.from("pages").select("updated_at")
                            .eq("id", paginaId).eq("auth_id", authId).maybeSingle()
                        if (!atual.error && atual.data?.updated_at
                            && String(atual.data.updated_at) > String(atualizadoConhecidoRef.current)) {
                            setConflitoSalvar(true)
                            setEstadoSalvar(null)
                            return
                        }
                    }
                    const cifrado = await cifrarConteudo(chaveDeDados, authId, conteudoSalvar)
                    const { data, error: saveError } = await supabase.from("pages")
                        .update({ ...cifrado, content: null, updated_at: new Date(), plaintext: modoSalvar })
                        .eq("id", paginaId).eq("auth_id", authId)
                        .select("id, updated_at")
                    if (saveError) throw saveError
                    if (!data?.length) throw new Error("nenhuma linha atualizada (sessão expirada?)")
                    atualizadoConhecidoRef.current = data[0].updated_at || atualizadoConhecidoRef.current
                } catch {
                                setEstadoSalvar(null)
                    setErroSalvar(true)
                    return
                }
                forcarSalvarRef.current = false
                setConflitoSalvar(false)
                setErroSalvar(false)
                pendenteSalvarRef.current = false
                initialContentRef.current = conteudoSalvar
                const agora = new Date()
                setSaveTime(`${String(agora.getHours()).padStart(2, "0")}:${String(agora.getMinutes()).padStart(2, "0")}`)
                setEstadoSalvar("salvo")
            })
        }, 800)
        return () => clearTimeout(timeout)
    }, [contentHash, username, cargaOk, tentativaSalvar]) // eslint-disable-line react-hooks/exhaustive-deps

    /* Fechar a aba dentro do debounce perdia a última edição sem aviso. */
    React.useEffect(() => {
        const avisar = (e: BeforeUnloadEvent) => {
            if (!pendenteSalvarRef.current) return
            e.preventDefault()
            e.returnValue = ""
        }
        window.addEventListener("beforeunload", avisar)
        return () => window.removeEventListener("beforeunload", avisar)
    }, [])

    /* Atalhos dos comandos diários. Ctrl/Cmd+Shift+letra não conflita com a
       digitação nos campos; Alt+1..7 pula pra seção; Ctrl/Cmd+Z desfaz a
       última ação destrutiva só fora de campo editável (dentro, o desfazer
       nativo do campo manda). */
    React.useEffect(() => {
        if (!username || !cargaOk) return
        const aoTeclar = (e: KeyboardEvent) => {
            const alvo = e.target instanceof HTMLElement ? e.target : null
            const emCampo = !!alvo && (alvo.isContentEditable || !!alvo.closest("input, textarea, select, [contenteditable]"))
            const mod = e.ctrlKey || e.metaKey
            if (mod && e.shiftKey && e.key.toLowerCase() === "c") { e.preventDefault(); copiarTudo(); return }
            if (mod && e.shiftKey && e.key.toLowerCase() === "a") { e.preventDefault(); setArrumadorAberto(true); return }
            if (mod && e.shiftKey && e.key.toLowerCase() === "t") { e.preventDefault(); fecharCronometroCompleto(); setMostrarSetupRelogio(true); return }
            if (mod && e.shiftKey && e.key.toLowerCase() === "e") {
                e.preventDefault()
                setSections(prev => {
                    const algumaAberta = prev.some(sec => sec.enabled && !sec.collapsed)
                    return prev.map(sec => ({ ...sec, collapsed: algumaAberta }))
                })
                return
            }
            if (mod && !e.shiftKey && e.key.toLowerCase() === "z" && !emCampo) { e.preventDefault(); desfazerUltimaAcao(); return }
            if (e.altKey && /^[1-7]$/.test(e.key)) {
                e.preventDefault()
                const meta = SECTION_META[Number(e.key) - 1]
                if (!meta) return
                setSections(prev => prev.map(sec => sec.id === meta.id ? { ...sec, collapsed: false } : sec))
                window.setTimeout(() => {
                    const cartao = document.querySelector(`[data-bloco-secao="${meta.id}"]`)
                    cartao?.scrollIntoView({ behavior: "smooth", block: "center" })
                    const campo = cartao?.querySelector<HTMLElement>("input, textarea, select, [contenteditable]")
                    campo?.focus()
                }, 60)
            }
        }
        window.addEventListener("keydown", aoTeclar)
        return () => window.removeEventListener("keydown", aoTeclar)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [username, cargaOk, copiarTudo])

    /* Conflito: recarregar a versão salva (decifra com a chave em memória) ou
       salvar a versão da tela por cima, por escolha explícita. */
    const recarregarVersaoSalva = async () => {
        const authId = authIdRef.current
        const paginaId = paginaIdRef.current
        const chaveDeDados = chaveDeDadosRef.current
        if (!authId || !paginaId || !chaveDeDados) return
        try {
            const atual = await supabase.from("pages").select("*")
                .eq("id", paginaId).eq("auth_id", authId).maybeSingle()
            if (atual.error || !atual.data) throw new Error("leitura falhou")
            const linha = atual.data as LinhaPagina
            let texto = linha.content || ""
            if (!texto && temMaterialCripto(linha)) {
                texto = await decifrarConteudo(chaveDeDados, authId, linha.content_nonce, linha.content_ciphertext)
            }
            registrarHistorico()
            aplicarConteudo(texto, !!linha.plaintext)
            setPlaintext(!!linha.plaintext)
            atualizadoConhecidoRef.current = linha.updated_at || null
            pendenteSalvarRef.current = false
            setConflitoSalvar(false)
            setErroSalvar(false)
            setCompanionToast({ texto: "versão salva recarregada", desfazer: true })
        } catch {
            setCompanionToast({ texto: "não foi possível recarregar — saia e entre de novo", erro: true })
        }
    }
    const salvarPorCima = () => {
        forcarSalvarRef.current = true
        setConflitoSalvar(false)
        setTentativaSalvar(t => t + 1)
    }

    React.useEffect(() => {
        if (!username || popupDispensado || cronometroAtivo || mostrarSetupRelogio || !edicaoIniciada) return
        const t = setTimeout(() => setMostrarPopupSugestao(true), 60000)
        return () => clearTimeout(t)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [username, popupDispensado, cronometroAtivo, mostrarSetupRelogio, edicaoIniciada])

    React.useEffect(() => {
        if (sugestaoTimerCount === 0 || !username || popupDispensado || cronometroAtivo || mostrarSetupRelogio || !edicaoIniciada) return
        const t = setTimeout(() => setMostrarPopupSugestao(true), 3000)
        return () => clearTimeout(t)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sugestaoTimerCount, username, popupDispensado, cronometroAtivo, mostrarSetupRelogio, edicaoIniciada])

    /* ── Imperative handle ── */
    useImperativeHandle(ref, () => ({
        copiar: () => copiarTexto(textoDoBloco, "all"),
        colar: () => { void colarDoClipboard() },
        substituir: (texto: string) => {
            const cleaned = limparTextoInvisivel(texto || "")
            if (plaintext) {
                externalUpdateRef.current = true; plainTextVersionRef.current++
                setPlainTextContent(cleaned)
            } else {
                const parsed = parseSections(cleaned)
                externalUpdateRef.current = true; bumpAllVersions()
                setTitle(parsed.title)
                setSections(parsed.sections)
            }
            setPopupDispensado(false)
            if (texto) {
                setEdicaoIniciada(true)
                edicaoIniciadaRef.current = Date.now()
            } else {
                setEdicaoIniciada(false)
                edicaoIniciadaRef.current = null
            }
            resetAllCompanions()
        },
        limpar: () => limparTudo(),
        cronometro: () => {
            fecharCronometroCompleto()
            setMostrarSetupRelogio(true)
        },
    })) // eslint-disable-line react-hooks/exhaustive-deps

    /* ── Plaintext editor HTML rendering ── */
    const renderPlainTextHtml = useCallback((content: string): string => {
        if (!content || !content.trim()) return "<div><br></div>"
        return content.split("\n").map(l => {
            if (l === "") return "<div><br></div>"
            return `<div>${l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>`
        }).join("")
    }, [])

    /* ── Section editor event handlers ── */
    const handleSectionChange = useCallback((sectionId: string, value: string) => {
        setSections(prev => prev.map(s => s.id === sectionId ? { ...s, content: value } : s))
        if (edicaoIniciadaRef.current === null) {
            edicaoIniciadaRef.current = Date.now()
            setEdicaoIniciada(true)
        }
    }, [])

    /* ── Plaintext editor event handlers ── */
    const handlePlainTextInput = useCallback(() => {
        const el = plainTextEditorRef.current
        if (!el) return
        const text = limparTextoInvisivel(el.innerText || "")
        setPlainTextContent(text)
        if (edicaoIniciadaRef.current === null) {
            edicaoIniciadaRef.current = Date.now()
            setEdicaoIniciada(true)
        }
    }, [])

    const handlePlainTextBlur = useCallback(() => {
        const el = plainTextEditorRef.current
        if (!el) return
        const text = limparTextoInvisivel(el.innerText || "")
        setPlainTextContent(text)
    }, [])

    /* ── Global paste: replace all sections ── */
    const handleGlobalPaste = useCallback((e: React.ClipboardEvent) => {
        /* O alvo do paste nem sempre é o campo: com o cursor num parágrafo
           vazio, o navegador pode mirar o <br> (que não é contentEditable) e
           o evento sobe até aqui como se fosse fora de campo — era isso que
           abria o "substituir tudo" colando dentro de um campo. Por isso a
           checagem olha o caminho inteiro do evento, o elemento focado e a
           seleção atual, não só e.target. */
        const caminho = typeof e.nativeEvent.composedPath === "function" ? e.nativeEvent.composedPath() : []
        const emCampo = (no: EventTarget | null) =>
            no instanceof HTMLElement && (no.isContentEditable || !!no.closest('input, textarea, select, [contenteditable]'))
        if (caminho.some(emCampo)) return
        if (emCampo(document.activeElement)) return
        const selecao = typeof window !== "undefined" ? window.getSelection() : null
        const ancora = selecao?.anchorNode
        if (ancora && emCampo(ancora instanceof HTMLElement ? ancora : ancora.parentElement)) return
        e.preventDefault()
        const text = limparTextoInvisivel(e.clipboardData.getData("text/plain"))
        const doPaste = () => {
            registrarHistorico()
            if (plaintext) {
                externalUpdateRef.current = true; plainTextVersionRef.current++
                setPlainTextContent(text)
            } else {
                const parsed = parseSections(text)
                externalUpdateRef.current = true; bumpAllVersions()
                setTitle(parsed.title)
                setSections(parsed.sections)
            }
            setPopupDispensado(false)
            setEdicaoIniciada(true)
            edicaoIniciadaRef.current = Date.now()
            setCompanionToast({ texto: "conteúdo substituído", desfazer: historicoRef.current.length > 0 })
        }
        requestConfirm("deseja substituir o conteúdo atual pelo texto copiado?", doPaste)
    }, [bumpAllVersions, requestConfirm, plaintext, registrarHistorico])

    /* ── Timer calculations ── */
    const tratarMovimentoPonteiro = (clientX: number, clientY: number) => {
        if (!relogioRef.current) return
        const rect = relogioRef.current.getBoundingClientRect()
        const anguloRad = Math.atan2(clientY - (rect.top + rect.height / 2), clientX - (rect.left + rect.width / 2))
        let anguloGraus = anguloRad * (180 / Math.PI) + 90
        if (anguloGraus < 0) anguloGraus += 360
        let minutosCalculados = Math.round(anguloGraus / 6)
        if (minutosCalculados === 60 || minutosCalculados === 0) minutosCalculados = 60
        setTempoLimite(Math.min(60, Math.max(1, minutosCalculados)))
    }

    const iniciarArrastoPonteiro = (e: React.PointerEvent) => {
        tratarMovimentoPonteiro(e.clientX, e.clientY)
        const mover = (ev: PointerEvent) => tratarMovimentoPonteiro(ev.clientX, ev.clientY)
        const soltar = () => { window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", soltar); window.removeEventListener("pointercancel", soltar) }
        window.addEventListener("pointermove", mover)
        window.addEventListener("pointerup", soltar)
        window.addEventListener("pointercancel", soltar)
    }

    const totalSegundosLimite = (tempoLimite + (mostrarBurocracia ? tempoBurocracia : 0)) * 60
    const limiteSegundosS = tempoLimite * 60 * 0.5
    const limiteSegundosO = tempoLimite * 60 * 0.6
    const limiteSegundosA = tempoLimite * 60 * 0.7
    const limiteSegundosP = tempoLimite * 60
    const limiteSegundosB = totalSegundosLimite

    let secaoAtual = "S"
    let secaoExtrapolada = false
    let progressoVaoS = 0, progressoVaoO = 0, progressoVaoA = 0, progressoVaoP = 0, progressoVaoB = 0, progressoExtrapolado = 0

    if (cronometroAtivo) {
        if (segundosDecorridos < limiteSegundosS) { secaoAtual = "S"; progressoVaoS = (segundosDecorridos / limiteSegundosS) * 100 }
        else if (segundosDecorridos < limiteSegundosO) { secaoAtual = "O"; progressoVaoS = 100; progressoVaoO = ((segundosDecorridos - limiteSegundosS) / (limiteSegundosO - limiteSegundosS)) * 100 }
        else if (segundosDecorridos < limiteSegundosA) { secaoAtual = "A"; progressoVaoS = 100; progressoVaoO = 100; progressoVaoA = ((segundosDecorridos - limiteSegundosO) / (limiteSegundosA - limiteSegundosO)) * 100 }
        else if (segundosDecorridos < limiteSegundosP) { secaoAtual = "P"; progressoVaoS = 100; progressoVaoO = 100; progressoVaoA = 100; progressoVaoP = ((segundosDecorridos - limiteSegundosA) / (limiteSegundosP - limiteSegundosA)) * 100 }
        else if (mostrarBurocracia && segundosDecorridos < limiteSegundosB) { secaoAtual = "B"; progressoVaoS = 100; progressoVaoO = 100; progressoVaoA = 100; progressoVaoP = 100; progressoVaoB = ((segundosDecorridos - limiteSegundosP) / (limiteSegundosB - limiteSegundosP)) * 100 }
        else { secaoAtual = "FIM"; secaoExtrapolada = true; progressoVaoS = 100; progressoVaoO = 100; progressoVaoA = 100; progressoVaoP = 100; progressoVaoB = 100; progressoExtrapolado = Math.min((segundosDecorridos - (mostrarBurocracia ? limiteSegundosB : limiteSegundosP)) * 0.35, 55) }
    }

    const minutosDecorridos = Math.floor(segundosDecorridos / 60)
    const textoCronometro = cronometroAtivo ? `${minutosDecorridos} min.` : "00 min."
    const textoLimiteCronometro = `/${tempoLimite} min.`
    const idSecaoAtiva = !cronometroAtivo || arquivadoManualmente ? ""
        : secaoAtual === "S" ? "subjetivo"
        : secaoAtual === "O" ? "objetivo"
        : secaoAtual === "A" ? "avaliacao"
        : secaoAtual === "P" ? "plano"
        : ""

    const plaintextBarColor = secaoAtual === "S" ? "var(--sec-subjetivo)" : secaoAtual === "O" ? "var(--sec-objetivo)" : secaoAtual === "A" ? "var(--sec-avaliacao)" : "var(--sec-plano)"

    /* Timer tick */
    React.useEffect(() => {
        let interval: NodeJS.Timeout
        if (cronometroAtivo && !isPaused && !arquivadoManualmente) {
            momentoInicioRef.current = Date.now() - segundosAcumuladosRef.current * 1000
            interval = setInterval(() => {
                const totalSegundosReais = Math.floor((Date.now() - momentoInicioRef.current) / 1000)
                segundosAcumuladosRef.current = totalSegundosReais
                setSegundosDecorridos(totalSegundosReais)
            }, 250)
        }
        return () => clearInterval(interval)
    }, [cronometroAtivo, isPaused, arquivadoManualmente])

    /* Timer colors */
    let corDinamicaPopup = "var(--sec-subjetivo)", bgDinamicoPopup = "color-mix(in srgb, var(--sec-subjetivo) 12%, transparent)", borderDinamicaPopup = "color-mix(in srgb, var(--sec-subjetivo) 25%, transparent)"
    if (tempoLimite > 15 && tempoLimite <= 30) { corDinamicaPopup = "var(--sec-objetivo)"; bgDinamicoPopup = "color-mix(in srgb, var(--sec-objetivo) 12%, transparent)"; borderDinamicaPopup = "color-mix(in srgb, var(--sec-objetivo) 25%, transparent)" }
    else if (tempoLimite > 30 && tempoLimite <= 45) { corDinamicaPopup = "var(--sec-avaliacao)"; bgDinamicoPopup = "color-mix(in srgb, var(--sec-avaliacao) 12%, transparent)"; borderDinamicaPopup = "color-mix(in srgb, var(--sec-avaliacao) 25%, transparent)" }
    else if (tempoLimite > 45) { corDinamicaPopup = "var(--danger)"; bgDinamicoPopup = "var(--danger-soft)"; borderDinamicaPopup = "var(--danger-line)" }

    let chipBg = "color-mix(in srgb, var(--sec-subjetivo) 22%, transparent)", chipBorder = "color-mix(in srgb, var(--sec-subjetivo) 35%, transparent)", chipTextColor = "var(--sec-subjetivo)"
    if (cronometroAtivo) {
        if (arquivadoManualmente) { chipBg = "var(--fill-subtle)"; chipBorder = "var(--border-subtle)"; chipTextColor = "var(--meta-text)" }
        else if (secaoExtrapolada) { chipBg = "color-mix(in srgb, var(--danger) 22%, transparent)"; chipBorder = "color-mix(in srgb, var(--danger) 45%, transparent)"; chipTextColor = "var(--danger)" }
        else if (secaoAtual === "S") { chipBg = "color-mix(in srgb, var(--sec-subjetivo) 22%, transparent)"; chipBorder = "color-mix(in srgb, var(--sec-subjetivo) 35%, transparent)"; chipTextColor = "var(--sec-subjetivo)" }
        else if (secaoAtual === "O") { chipBg = "color-mix(in srgb, var(--sec-objetivo) 22%, transparent)"; chipBorder = "color-mix(in srgb, var(--sec-objetivo) 35%, transparent)"; chipTextColor = "var(--sec-objetivo)" }
        else if (secaoAtual === "A") { chipBg = "color-mix(in srgb, var(--sec-avaliacao) 22%, transparent)"; chipBorder = "color-mix(in srgb, var(--sec-avaliacao) 35%, transparent)"; chipTextColor = "var(--sec-avaliacao)" }
        else if (secaoAtual === "P") { chipBg = "color-mix(in srgb, var(--sec-plano) 22%, transparent)"; chipBorder = "color-mix(in srgb, var(--sec-plano) 35%, transparent)"; chipTextColor = "var(--sec-plano)" }
        else if (secaoAtual === "B") { chipBg = "color-mix(in srgb, var(--sec-dados-base) 22%, transparent)"; chipBorder = "color-mix(in srgb, var(--sec-dados-base) 35%, transparent)"; chipTextColor = "var(--sec-dados-base)" }
    }

    const dispararCronometroAtivo = () => {
        setMostrarSetupRelogio(false); setArquivadoManualmente(false); setSegundosDecorridos(0)
        segundosAcumuladosRef.current = 0; momentoInicioRef.current = Date.now()
        setCronometroAtivo(true); setIsPaused(false)
    }

    const fecharCronometroCompleto = () => {
        setCronometroAtivo(false); setIsPaused(false); setArquivadoManualmente(false); setSegundosDecorridos(0)
        segundosAcumuladosRef.current = 0; setMostrarSetupRelogio(false)
    }

    const limparTudo = () => {
        registrarHistorico()
        externalUpdateRef.current = true
        bumpAllVersions()
        setTitle("")
        setSections(createDefaultSections())
        setPlaintext(false)
        setPlainTextContent("")
        setActiveCompanionId(null)
        setEdicaoIniciada(false)
        edicaoIniciadaRef.current = null
        setSexoIdentificacao("")
        definirSexoContexto("")
        setPopupDispensado(false)
        setMostrarPopupSugestao(false)
        setSugestaoTimerCount(0)
        setRelogioExiting(false)
        resetAllCompanions()
        clearFieldSync()
        fecharCronometroCompleto()
    }

    const exibirControlesPainel = true

    /* ── Character counts ── */
    const totalCaracteres = plaintext ? plainTextContent.length : sections.reduce((sum, s) => sum + (s.enabled ? s.content.length : 0), 0)
    const limiteAtingido = totalCaracteres > 4000

    /* ── Re-render plaintext contentEditable on external changes ── */
    React.useEffect(() => {
        if (!externalUpdateRef.current) return
        externalUpdateRef.current = false
        if (plaintext) {
            const el = plainTextEditorRef.current
            if (el) el.innerHTML = renderPlainTextHtml(plainTextContent)
        }
    }, [contentHash, plaintext, renderPlainTextHtml, plainTextContent])

    /* ── Identificação form (structured fields, stored as one comma-separated line) ── */
    /* ── Structured form sections (Dados base, Medicamentos, Lista de Condições) ── */
    const handleDadosBaseChange = useCallback((linha: string) => {
        setSections(prev => prev.map(s => (s.id === "dados_base" ? { ...s, content: linha } : s)))
    }, [])

    const handleMedicamentosChange = useCallback((linha: string) => {
        setSections(prev => prev.map(s => (s.id === "medicamentos" ? { ...s, content: linha } : s)))
    }, [])

    const handleListaProblemasChange = useCallback((linha: string) => {
        setSections(prev => prev.map(s => (s.id === "lista_problemas" ? { ...s, content: linha } : s)))
    }, [])

    const enviarListaProblemasParaAvaliacao = useCallback((texto: string) => {
        const conteudo = texto.trim()
        if (!conteudo) return
        setSections(prev => prev.map(s => s.id === "avaliacao"
            ? { ...s, content: conteudo + (s.content.trim() ? `\n${s.content.trim()}` : "") }
            : s))
    }, [])

    const handleSubjetivoChange = useCallback((linha: string) => {
        setSections(prev => prev.map(s => (s.id === "subjetivo" ? { ...s, content: linha } : s)))
    }, [])

    /* When the chief complaint ("motivo da consulta") is first left, offer to start
       the timer right away instead of waiting for the 60s fallback. */
    const sugerirTimerAoSairDoMotivo = useCallback(() => {
        if (!username || popupDispensado || cronometroAtivo || mostrarSetupRelogio) return
        setMostrarPopupSugestao(true)
    }, [username, popupDispensado, cronometroAtivo, mostrarSetupRelogio])

    const handleObjetivoChange = useCallback((linha: string) => {
        setSections(prev => prev.map(s => (s.id === "objetivo" ? { ...s, content: linha } : s)))
    }, [])

    /* Sexo/idade drive which companions are offered (prenatal, puericultura, geriatria, escores).
       Idade is parsed from the Identificação line; sexo comes from the form dropdown and is
       session-scoped, since it is never written into the record. */
    const contextoPaciente = useMemo(() => {
        const sec = sections.find(s => s.id === "dados_base")
        const linha = sec && sec.content.trim() ? extrairLinhaId(sec.content) : ""
        const base = linha ? extrairContexto(linha) : CONTEXTO_VAZIO
        return { ...base, sexo: sexoIdentificacao || base.sexo }
    }, [sections, sexoIdentificacao])

    const handleSexoChange = useCallback((sexo: "M" | "F" | "") => {
        definirSexoContexto(sexo)
        setSexoIdentificacao(sexo)
    }, [])

    /* ── Replace the whole document from text (paste, arrumador, external events) ── */
    const substituirConteudo = useCallback((novoTexto: string) => {
        registrarHistorico()
        const cleaned = limparTextoInvisivel(novoTexto || "")
        if (plaintext) {
            externalUpdateRef.current = true; plainTextVersionRef.current++
            setPlainTextContent(cleaned)
        } else {
            const parsed = parseSections(cleaned)
            externalUpdateRef.current = true; bumpAllVersions()
            setTitle(parsed.title)
            setSections(parsed.sections)
        }
        setActiveCompanionId(null)
        setPopupDispensado(false)
        if (novoTexto) {
            setEdicaoIniciada(true)
            edicaoIniciadaRef.current = Date.now()
        } else {
            setEdicaoIniciada(false)
            edicaoIniciadaRef.current = null
        }
        resetAllCompanions()
    }, [plaintext, registrarHistorico, bumpAllVersions, resetAllCompanions])

    const handleArrumadorInserir = useCallback((texto: string) => {
        const inserir = () => {
            substituirConteudo(texto)
            setTitle("Consulta Agendada")
            setExpandirGruposTrigger(prev => prev + 1)
            setSections(prev => prev.map(sec => ({ ...sec, collapsed: false })))
            setArrumadorAberto(false)
            setCompanionToast({ texto: "texto inserido no bloco", desfazer: historicoRef.current.length > 0 })
        }
        if (temConteudoAtual()) {
            setConfirmAction({ message: "inserir substitui o conteúdo atual do bloco. continuar?", onConfirm: inserir })
        } else {
            inserir()
        }
    }, [substituirConteudo, temConteudoAtual])

    /* Conversão modular ↔ corrido preservando a estrutura: modular→corrido
       escreve "# título" + "## Seção" (inclusive Objetivo desligado com
       conteúdo, que antes sumia sem aviso); corrido→modular relê esses
       títulos com parseSections, então a volta é fiel. Texto corrido sem
       títulos vai inteiro pro Subjetivo, como antes. */
    const converterFormato = () => {
        if (plaintext) {
            const texto = plainTextContent.trim() ? limparTextoInvisivel(plainTextContent.trim()) : ""
            const parsed = parseSections(texto)
            const temEstrutura = !!parsed.title || parsed.sections.some(sec => sec.content.trim())
            const doToggle = () => {
                registrarHistorico()
                setPlaintext(false)
                setPlainTextContent("")
                if (temEstrutura) {
                    setTitle(parsed.title)
                    setSections(parsed.sections)
                } else {
                    setSections(createDefaultSections().map(sec => (sec.id === "subjetivo" ? { ...sec, content: texto } : sec)))
                    setTitle("")
                }
                setEdicaoIniciada(false)
                edicaoIniciadaRef.current = null
                resetAllCompanions()
                definirSexoContexto("")
                externalUpdateRef.current = true
                bumpAllVersions()
                setCompanionToast({ texto: "convertido para seções", desfazer: historicoRef.current.length > 0 })
            }
            if (texto) {
                setConfirmAction({
                    message: temEstrutura
                        ? "converter para seções? os títulos ## viram as seções do bloco"
                        : "converter para seções? o texto vai inteiro para Subjetivo",
                    onConfirm: doToggle,
                })
            } else {
                doToggle()
            }
        } else {
            registrarHistorico()
            const objetivoDesligado = sections.find(sec => sec.id === "objetivo" && !sec.enabled && sec.content.trim())
            const partes: string[] = []
            if (title.trim()) partes.push(`# ${title.trim()}`)
            sections.forEach(sec => {
                if (sec.content.trim()) partes.push(`## ${sec.title}\n${sec.content.trim()}`)
            })
            setPlaintext(true)
            setPlainTextContent(partes.join("\n\n"))
            externalUpdateRef.current = true
            plainTextVersionRef.current++
            setCompanionToast({
                texto: objetivoDesligado
                    ? "convertido para texto corrido — o Objetivo desligado entrou no texto"
                    : "convertido para texto corrido",
                desfazer: historicoRef.current.length > 0,
            })
        }
    }

    /* ── Botão "colar" ── */
    const colarDoClipboard = useCallback(async () => {
        const texto = await lerClipboard()
        if (texto === null) {
            setCompanionToast({ texto: AVISO_CLIPBOARD_BLOQUEADO, erro: true })
            return
        }
        requestConfirm("deseja substituir o conteúdo atual pelo texto copiado?", () => {
            substituirConteudo(texto)
            setCompanionToast({ texto: "conteúdo substituído", desfazer: historicoRef.current.length > 0 })
            agendarSugestaoTimer()
        })
    }, [requestConfirm, substituirConteudo, agendarSugestaoTimer])

    const companionVisivel = (c: CompanionConfig) => !c.when || c.when(contextoPaciente)
    const puericulturaCompanion = COMPANIONS.find(c => c.id === "puericultura")
    const mostrarCrescimentoDesenvolvimento = puericulturaCompanion ? companionVisivel(puericulturaCompanion) : false

    /* ── Render a section card (+ its placement companions) inside a column ── */
    const renderColuna = (coluna: "esquerda" | "direita", s: Section): React.ReactNode[] => {
        const meta = SECTION_META.find(m => m.id === s.id)!

        /* Per-section timer progress (0-100, resets when section done) */
        let sectionProgress = 0
        if (cronometroAtivo && !arquivadoManualmente) {
            if (s.id === "subjetivo" && segundosDecorridos < limiteSegundosS) sectionProgress = (segundosDecorridos / limiteSegundosS) * 100
            else if (s.id === "objetivo" && segundosDecorridos >= limiteSegundosS && segundosDecorridos < limiteSegundosO) sectionProgress = ((segundosDecorridos - limiteSegundosS) / (limiteSegundosO - limiteSegundosS)) * 100
            else if (s.id === "avaliacao" && segundosDecorridos >= limiteSegundosO && segundosDecorridos < limiteSegundosA) sectionProgress = ((segundosDecorridos - limiteSegundosO) / (limiteSegundosA - limiteSegundosO)) * 100
            else if (s.id === "plano" && segundosDecorridos >= limiteSegundosA && segundosDecorridos < limiteSegundosP) sectionProgress = ((segundosDecorridos - limiteSegundosA) / (limiteSegundosP - limiteSegundosA)) * 100
        }

        /* Each SOAP section keeps its own color while its window is open; once
           the window ends the fill stops at 100% and turns solid red. */
        const limiteFimSecao = s.id === "subjetivo" ? limiteSegundosS
            : s.id === "objetivo" ? limiteSegundosO
            : s.id === "avaliacao" ? limiteSegundosA
            : s.id === "plano" ? limiteSegundosP
            : null
        const secaoConcluida = cronometroAtivo && !arquivadoManualmente && limiteFimSecao !== null && segundosDecorridos >= limiteFimSecao
        const preenchimentoSecao = secaoConcluida ? 100 : sectionProgress
        const classeSecao = secaoConcluida ? "gas-section-concluida" : sectionProgress > 0 ? "gas-section-timer-active" : undefined
        const progressoUrgente = sectionProgress >= 80 && !secaoConcluida
        const secaoPendente = cronometroAtivo && !arquivadoManualmente && !!idSecaoAtiva && s.id !== idSecaoAtiva && !secaoConcluida

        const cartao = (
            <div key={s.id} data-bloco-secao={s.id} style={{ width: "100%", minWidth: 0, boxSizing: "border-box", marginBottom: "8px", borderRadius: "var(--radius-lg)", position: "relative", background: meta.bg, border: `1px solid ${meta.border}`, boxShadow: sectionProgress > 0 ? `0 0 0 2px ${meta.color}99, 0 0 24px ${meta.color}44` : undefined, opacity: secaoPendente ? 0.8 : 1, transition: "background 0.3s, border-color 0.3s, box-shadow 0.3s, opacity 0.3s" }}>
                {/* ── Section Header (sticky) ── */}
                <div ref={observeStickySentinel} className="bloco-sticky-sentinel" />
                <div className="bloco-sticky-head" style={{ position: "sticky", top: 0, zIndex: 2, background: "var(--editor-bg)", borderRadius: "var(--radius-md) var(--radius-md) 0 0" }}>
                    <div style={{ display: "flex", alignItems: "center", minWidth: 0, boxSizing: "border-box", gap: "6px", padding: "6px 8px 6px 12px", transition: "background-color 0.2s ease", userSelect: "none", background: meta.bg, borderRadius: "var(--radius-md) var(--radius-md) 0 0" }}>
                        <button type="button" aria-expanded={s.enabled && !s.collapsed} aria-label={`${s.collapsed ? "Expandir" : "Recolher"} seção ${meta.label || s.title}`} onClick={() => toggleCollapse(s.id)} style={{ display: "flex", alignItems: "center", minWidth: 0, flex: "1 1 auto", gap: "6px", minHeight: "40px", padding: "0 4px", border: 0, background: "transparent", font: "inherit", textAlign: "left", cursor: "pointer" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, color: "var(--meta-text)", transform: s.collapsed ? "rotate(-90deg)" : "rotate(0deg)", transition: "transform 0.15s ease" }}><path d="m6 9 6 6 6-6"/></svg>
                            <span style={{ fontWeight: 700, color: meta.color, fontSize: "13px", fontFamily: 'var(--font-sans)', width: "16px", flexShrink: 0, textAlign: "center" }}>{meta.letter}</span>
                            <span className="bloco-section-title" style={{ flex: "1 1 0%", minWidth: 0, overflowWrap: "anywhere", fontWeight: 600, fontSize: "16px", color: "var(--editor-text)" }}>{meta.label || s.title}</span>
                        </button>

                        {/* Right-side controls */}
                        <div style={{ display: "flex", alignItems: "center", flexShrink: 0, gap: "2px", marginLeft: "auto" }}>
                            {/* Objetivo toggle inside chip */}
                            {s.id === "objetivo" && (
                                <button type="button" role="switch" aria-checked={s.enabled} aria-label="Ativar seção Objetivo" onClick={toggleObjetivo} style={{ width: "48px", height: "40px", padding: 0, border: 0, borderRadius: "var(--radius-pill)", background: "transparent", cursor: "pointer", position: "relative", flexShrink: 0 }}><span aria-hidden="true" style={{ position: "absolute", left: "2px", right: "2px", top: "6px", height: "28px", borderRadius: "var(--radius-pill)", background: s.enabled ? meta.color : "var(--fill-muted)", transition: "background-color 0.2s ease" }} />
                                    <span aria-hidden="true" style={{ width: "18px", height: "18px", borderRadius: "50%", background: "var(--text-on-accent)", position: "absolute", top: "11px", left: s.enabled ? "25px" : "7px", transition: "left 0.2s ease", boxShadow: "var(--shadow-sm)" }} />
                                </button>
                            )}

                            {/* Copy section button */}
                            {s.enabled && (
                                <button className="bloco-icon-btn bloco-secao-icon-btn" onClick={e => { e.stopPropagation(); copiarTexto(`## ${s.title}${s.content.trim() ? `\n${s.content.trim()}` : ""}`, s.id) }} title={copiado === s.id ? "copiado" : "copiar seção"} aria-label={`copiar seção ${s.title}`} style={{ width: "28px", height: "28px", flexShrink: 0, borderRadius: "var(--radius-pill)", border: "none", background: "transparent", color: copiado === s.id ? "var(--ok)" : "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, opacity: 0.85 }}>
                                    {copiado === s.id ? <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg> : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>}
                                </button>
                            )}

                            <span aria-hidden="true" style={{ width: "1px", height: "16px", background: "var(--editor-border)", margin: "0 2px", flexShrink: 0 }} />
                            <button className="bloco-icon-btn bloco-secao-icon-btn" onClick={e => { e.stopPropagation(); clearSection(s.id) }} style={{ width: "28px", height: "28px", flexShrink: 0, borderRadius: "var(--radius-pill)", border: "none", background: "transparent", color: "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, opacity: 0.75 }} title={`limpar somente a seção ${s.title}`} aria-label={`limpar somente a seção ${s.title}`}>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg>
                            </button>

                        </div>
                    </div>
                </div>

                {s.enabled && s.collapsed && s.content.trim() && (
                    <div style={{ margin: "0 12px 10px 12px", padding: "0 2px", fontSize: "12px", lineHeight: 1.45, color: "var(--meta-text)", fontFamily: 'var(--font-sans)', whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {s.content.trim().split("\n").find(l => l.trim())}
                        {s.content.trim().split("\n").filter(l => l.trim()).length > 1 ? ` · ${s.content.trim().split("\n").filter(l => l.trim()).length} linhas` : ""}
                    </div>
                )}

                {/* ── Section Body (white card inside color-coded card) ── */}
                {s.enabled && !s.collapsed && (
                    <div className={classeSecao} style={{ margin: "0 12px 10px 12px", background: preenchimentoSecao > 0 ? "transparent" : "var(--editor-bg)", borderRadius: "var(--radius-md)", border: "1px solid var(--editor-border)", padding: meta.formulario ? "4px 14px 0 14px" : "12px 14px", position: "relative", overflow: "hidden", transition: "background 0.3s, border-color 0.3s" }}>
                        {preenchimentoSecao > 0 && cronometroAtivo && !arquivadoManualmente && meta.formulario !== "dados_base" && meta.formulario !== "medicamentos" && meta.formulario !== "lista_problemas" && (
                            renderProgressFill(meta.color, preenchimentoSecao, progressoUrgente, secaoConcluida)
                        )}
                        {meta.formulario ? (
                            <div style={{ position: "relative", zIndex: 1 }}>
                                {meta.formulario === "dados_base" ? (
                                    <DadosBaseForm key={`${s.id}-${contentVersionRef.current[s.id] || 0}`} value={s.content} onChange={handleDadosBaseChange} idade={contextoPaciente.idade} onSexoChange={handleSexoChange} expandirNaoVazios={(contentVersionRef.current[s.id] || 0) + expandirGruposTrigger} recolherCampos={recolherGruposTrigger || undefined} />
                                ) : meta.formulario === "medicamentos" ? (
                                    <MedicamentosForm key={`${s.id}-${contentVersionRef.current[s.id] || 0}`} value={s.content} onChange={handleMedicamentosChange} />
                                ) : meta.formulario === "lista_problemas" ? (
                                    <ListaProblemasForm key={`${s.id}-${contentVersionRef.current[s.id] || 0}`} value={s.content} onChange={handleListaProblemasChange} onSendToAssessment={enviarListaProblemasParaAvaliacao} sexo={contextoPaciente.sexo} idade={contextoPaciente.idade} expandirNaoVazios={(contentVersionRef.current[s.id] || 0) + expandirGruposTrigger} recolherCampos={recolherGruposTrigger || undefined} />
                                ) : meta.formulario === "subjetivo" ? (
                                    <SubjetivoForm key={`${s.id}-${contentVersionRef.current[s.id] || 0}`} value={s.content} onChange={handleSubjetivoChange} onMotivoBlur={sugerirTimerAoSairDoMotivo} />
                                ) : (
                                    <ObjetivoForm key={`${s.id}-${contentVersionRef.current[s.id] || 0}`} value={s.content} onChange={handleObjetivoChange} idade={contextoPaciente.idade} mostrarPrenatal={contextoPaciente.sexo === "F" && contextoPaciente.idade !== null && contextoPaciente.idade > 14} mostrarPuericultura={mostrarCrescimentoDesenvolvimento} expandirNaoVazios={(contentVersionRef.current[s.id] || 0) + expandirGruposTrigger} recolherCampos={recolherGruposTrigger || undefined} />
                                )}
                            </div>
                        ) : (
                            /* Avaliação e Plano são as únicas seções sem formulário
                               próprio: viram blocos com espaçamento entre parágrafos. */
                            <CaixaParagrafos
                                key={`${s.id}-${contentVersionRef.current[s.id] || 0}`}
                                value={s.content}
                                ariaLabel={meta.label || s.title}
                                dados={{ "data-section-id": s.id }}
                                onChange={valor => handleSectionChange(s.id, valor)}
                                style={{ position: "relative", zIndex: 1 }}
                            />
                        )}
                    </div>
                )}
            </div>
        )

        if (coluna === "direita" && s.id === "objetivo") return [cartao, renderCompanionShelf("after-objetivo")]
        if (coluna === "direita" && s.id === "plano") return [cartao, renderCompanionShelf("after-plano")]
        return [cartao]
    }

    /* ── Render ── */
    return (
        <>{isOverlay && createPortal(
            <div onClick={() => setIsOverlay(false)} style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "var(--surface-scrim)", backdropFilter: "blur(4px)", zIndex: 9998 }} />,
            document.body
        )}
        <div className="framer-editor-container" style={{ ...(isOverlay ? { position: "fixed", top: "16px", left: "16px", right: "16px", bottom: "16px", width: "auto", height: "auto", zIndex: 9999, borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-xl)" } : { width: "100%", height: "100%", borderRadius: "var(--radius-md)" }), boxSizing: "border-box", overflow: "hidden", position: isOverlay ? "fixed" : "relative", overflowX: "hidden" }}>

            <style>{`
                :root {
                    --editor-bg: var(--surface);
                    --editor-border: var(--border);
                    --editor-shadow: var(--shadow-md);
                    --editor-text: var(--text);
                    --editor-placeholder: var(--text-placeholder);
                    --meta-bg: var(--overlay-strong);
                    --meta-border: var(--border-subtle);
                    --meta-text: var(--text-muted);
                    --limite-bg: var(--danger-tint);
                    --limite-border: var(--danger);
                    --limite-text: var(--danger);
                }
                .framer-editor-container { background: var(--editor-bg); border: 1px solid var(--editor-border); box-shadow: var(--editor-shadow); }
                .framer-editor-container input:focus,
                .framer-editor-container textarea:focus,
                .framer-editor-container select:focus { border-color: var(--text-strong) !important; box-shadow: none !important; }

                .gas-ui-blockout { user-select: none !important; -webkit-user-select: none !important; pointer-events: auto; }
                @keyframes gasPopIn { 0% { transform: translateY(4px); opacity: 0; } 100% { transform: translateY(0); opacity: 1; } }
                /* Scrim dos popups vermelhos: desfoca e escurece tudo atrás do popup. */
                .gas-popup-scrim { animation: gasScrimIn 0.18s ease-out; }
                @keyframes gasScrimIn { 0% { opacity: 0; } 100% { opacity: 1; } }
                .framer-timer-entrance { animation: gasPopIn 0.18s ease-out forwards; }
                @keyframes gasFadeOut { 0% { opacity: 1; } 100% { opacity: 0; } }
                .framer-timer-exit { animation: gasFadeOut 0.2s cubic-bezier(0.25, 1, 0.5, 1) forwards !important; }
                @keyframes gasAmplifiedShake { 0%, 100% { transform: scale(1) rotate(0deg); } 12%, 36%, 60% { transform: scale(1.16) rotate(-6deg); } 24%, 48%, 72% { transform: scale(1.16) rotate(6deg); } 80% { transform: scale(1.04) rotate(-2deg); } 90% { transform: scale(1.01) rotate(1deg); } }
                                @keyframes gasPlayPulse { 0%, 100% { opacity: 0.35; transform: scale(1); } 50% { opacity: 1; transform: scale(1.12); } }
                                @keyframes gasSlowCriticalBlink { 0%, 100% { opacity: 0.3; transform: scale(1); } 50% { opacity: 1; transform: scale(1.12); } }
                                @keyframes gasFlash { 0% { opacity: 0.4; } 100% { opacity: 0; } }
                                /* Progress fill: a flat wash with a colored leading edge and shimmer. */
                @keyframes gasProgressEdgeY { 0%, 100% { transform: translateY(-2px); opacity: 0.65; } 50% { transform: translateY(2px); opacity: 1; } }
                @keyframes gasProgressEdgeX { 0%, 100% { transform: translateX(-2px); opacity: 0.65; } 50% { transform: translateX(2px); opacity: 1; } }
                @keyframes gasProgressShimmerY { 0% { background-position: 0 -120%; } 100% { background-position: 0 120%; } }
                @keyframes gasProgressShimmerX { 0% { background-position: -120% 0; } 100% { background-position: 120% 0; } }
                .gas-progress-edge { position: absolute; pointer-events: none; }
                .gas-progress-vertical .gas-progress-edge { left: 0; bottom: -1px; width: 100%; height: 10px; animation: gasProgressEdgeY 2s ease-in-out infinite; }
                .gas-progress-horizontal .gas-progress-edge { top: 0; right: -1px; height: 100%; width: 10px; animation: gasProgressEdgeX 2s ease-in-out infinite; }
                                .gas-progress-horizontal                 .gas-progress-urgente .gas-progress-edge { animation-duration: 0.7s; }
                .gas-progress-urgente                 .gas-soap-track { height: 2px; background: var(--track); border-radius: 1px; align-self: center; position: relative; overflow: hidden; transition: width 0.4s cubic-bezier(0.25,1,0.5,1), opacity 0.4s ease; }
                .gas-hover-btn { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: var(--radius-sm); cursor: pointer; transition: background 0.15s; border: none; }
                                                .gas-scale-hover { transition: background 0.15s, opacity 0.15s, box-shadow 0.15s; }
                                                input[type="number"]::-webkit-inner-spin-button, input[type="number"]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
                input[type="number"] { -moz-appearance: textfield; }
                /* Sticky headers: 1px sentinel before the bar reports stuck state via IO
                   (rootMargin -20px top = the scroller's padding-top, so the flag flips
                   exactly when the bar pins 20px below the panel top). While stuck,
                   a bg-colored strip paints above the bar's own background (z -1)
                   covering the 20px padding band so scrolled text can't show through
                   (extended 8px past each side so card borders don't peek out), and
                   the bar's rounded top corners go square for a seamless look. */
                .bloco-sticky-sentinel { height: 1px; margin-top: -1px; pointer-events: none; }
                .bloco-sticky-head.is-stuck::before {
                    content: ""; position: absolute; top: -20px; left: -8px; right: -8px;
                    height: 20px; background: var(--editor-bg); z-index: -1;
                }
                .bloco-sticky-head.is-stuck,
                .bloco-sticky-head.is-stuck > div { border-radius: 0 !important; }
                .gas-btn-pause-bars { font-weight: 700 !important; font-size: 8px !important; letter-spacing: 0.5px !important; transform: scaleY(0.95); }

                .gas-responsive-footer-bar { position: absolute; bottom: 0px; left: 0px; right: 0px; padding: 16px; display: flex; flex-direction: row; align-items: center; justify-content: flex-start; gap: 12px; pointer-events: none; z-index: 10; }
                .gas-order-chars { margin-left: auto; }
                .gas-section-progress { mix-blend-mode: multiply; }
                .gas-section-timer-active .caixa-paragrafos,
                .gas-section-timer-active input:not([type="checkbox"]):not([type="radio"]),
                .gas-section-timer-active textarea,
                .gas-section-timer-active select {
                    background: color-mix(in srgb, var(--editor-bg) 50%, transparent) !important;
                }
                /* Once the section's window is over the fill stays at 100%, so the
                   fields become fully transparent to show the red fill behind. */
                .gas-section-concluida .caixa-paragrafos,
                .gas-section-concluida input:not([type="checkbox"]):not([type="radio"]),
                .gas-section-concluida textarea,
                .gas-section-concluida select {
                    background: transparent !important;
                    color: var(--editor-text) !important;
                }
                @media (prefers-color-scheme: dark) {
                    .gas-section-progress { mix-blend-mode: screen; }
                }
                @media (max-width: 520px) {
                    .gas-responsive-footer-bar { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px; }
                    .gas-order-progress { width: max-content !important; }
                    .gas-order-time { width: max-content; }
                    .gas-order-chars { justify-content: flex-end; flex: 1 1 auto; margin-left: 0 !important; }
                }

                /* Dashboard columns: the left one is narrower (structured data),
                   the right one takes the rest (free-text SOAP + companions). */
                .bloco-colunas { display: grid; grid-template-columns: minmax(260px, 400px) minmax(0, 1fr); gap: 0 16px; align-items: start; }
                .bloco-coluna { min-width: 0; }
                .bloco-coluna-esq { position: sticky; top: 0; align-self: start; padding-right: 4px; overflow-x: clip; }
                @media (max-width: 900px) {
                    /* No celular segue a ordem da nota: Dados base, Medicamentos
                       e Lista de Condições primeiro, SOAP depois. */
                    .bloco-colunas { display: flex; flex-direction: column; gap: 0; }
                    .bloco-coluna-esq { order: 1; width: 100%; position: static; padding-right: 0; }
                    .bloco-coluna-dir { order: 2; width: 100%; }
                }
                .bloco-prateleira { mask-image: linear-gradient(to right, black calc(100% - 28px), transparent); -webkit-mask-image: linear-gradient(to right, black calc(100% - 28px), transparent); }

                .bloco-plaintext-editor { font-family: var(--font-sans); font-weight: 400; width: 100%; min-height: 200px; font-size: 15px; line-height: 1.5; color: var(--editor-text); outline: none; white-space: pre-wrap; word-break: break-word; overflow-wrap: anywhere; padding: 2px 0 16px 0; overflow-x: hidden; }
                .bloco-plaintext-editor:empty:before { content: attr(data-placeholder); color: var(--editor-placeholder); font-style: italic; pointer-events: none; }
                .bloco-plaintext-editor div { margin-bottom: 4px; color: var(--editor-text) !important; }
                .bloco-plaintext-editor div:empty { height: 1em; }
                .gas-plaintext-concluido,
                .gas-plaintext-concluido div { color: var(--editor-text) !important; }

                .bloco-formato-opcao { transition: border-color 0.15s, box-shadow 0.15s, transform 0.1s; }
                .bloco-formato-opcao:hover { border-color: var(--accent) !important; box-shadow: 0 4px 18px rgba(0,0,0,0.10); }
                .bloco-formato-opcao:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
                .bloco-icon-btn { transition: background 0.15s, color 0.15s, opacity 0.15s, transform 0.1s; }
                .bloco-icon-btn:hover { background: var(--meta-bg) !important; color: var(--editor-text) !important; opacity: 1 !important; }
                .bloco-secao-icon-btn { position: relative; }
                .bloco-secao-icon-btn::after { content: ""; position: absolute; inset: -6px; }
                .bloco-section-title { font-family: var(--font-display); }
                .bloco-save-chip:hover .bloco-save-time { opacity: 1 !important; max-width: 200px !important; }
                .bloco-chip { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 36px; padding: 0 12px; box-sizing: border-box; transition: padding 0.25s ease, gap 0.25s ease, background 0.15s ease, color 0.15s ease; }
                .bloco-chip-label { display: inline-block; max-width: 140px; opacity: 1; overflow: hidden; white-space: nowrap; transition: max-width 0.25s ease, opacity 0.2s ease; }
                .bloco-chips-recolhidos .bloco-chip { gap: 0 !important; padding: 0 10px !important; }
                .bloco-chips-recolhidos .bloco-chip .bloco-chip-label { max-width: 0; opacity: 0; }
                .bloco-chips-recolhidos .bloco-chip.bloco-chip-expandido { gap: 6px !important; padding: 0 12px !important; }
                .bloco-chips-recolhidos .bloco-chip.bloco-chip-expandido .bloco-chip-label { max-width: 140px; opacity: 1; }
                @media (hover: hover) {
                    .bloco-chips-recolhidos .bloco-chip:hover,
                    .bloco-chips-recolhidos .bloco-chip:focus-visible { gap: 6px !important; padding: 0 12px !important; }
                    .bloco-chips-recolhidos .bloco-chip:hover .bloco-chip-label,
                    .bloco-chips-recolhidos .bloco-chip:focus-visible .bloco-chip-label { max-width: 140px; opacity: 1; }
                }
                @keyframes bloco-spin { to { transform: rotate(360deg) } }
                .bloco-spinner { animation: bloco-spin 0.7s linear infinite; }
            `}</style>

            {/* ── USERNAME MODAL ── */}
            {showUsernameInput && (
                <div className="framer-timer-entrance gas-ui-blockout" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, background: "var(--surface-scrim)", backdropFilter: "blur(8px)", zIndex: 30, display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box" }}>
                    <div style={{ background: "var(--editor-bg)", border: "1px solid var(--editor-border)", borderRadius: "var(--radius-lg)", padding: "24px", width: "280px", maxWidth: "90vw", boxShadow: "var(--shadow-lg)", boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
                        <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--editor-text)", marginBottom: "16px", fontFamily: 'var(--font-sans)' }}>entrar no bloco</div>
                        <form onSubmit={e => { e.preventDefault(); if (usuarioTesteDigitado || inputPassword.trim()) entrar(); else focarSenha() }} style={{ display: "flex", flexDirection: "column" }}>
                        <label htmlFor="bloco-usuario" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>usuário</label>
                        <input id="bloco-usuario" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} ref={usernameInputRef} type="text" placeholder="usuário" value={inputUsername} onChange={e => setInputUsername(e.target.value)} autoFocus onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); focarSenha() } }} style={{ width: "100%", padding: "10px 12px", borderRadius: "var(--radius-lg)", border: "1px solid var(--editor-border)", background: "var(--editor-bg)", color: "var(--editor-text)", fontSize: "13px", fontFamily: 'var(--font-sans)', outline: "none", marginBottom: "10px", boxSizing: "border-box" }} />
                        {usuarioTesteDigitado ? null : (<>
                        <label htmlFor="bloco-senha" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>senha</label>
                        <div style={{ position: "relative", marginBottom: "12px" }}>
                        <input id="bloco-senha" name="password" autoComplete="current-password" data-auth-pw type={mostrarSenha ? "text" : "password"} placeholder="senha" value={inputPassword} onChange={e => { setInputPassword(e.target.value); if (authError) setAuthError(null) }} onKeyDown={e => { if (e.key === "Enter") entrarComEnter() }} style={{ width: "100%", padding: "10px 44px 10px 12px", borderRadius: "var(--radius-lg)", border: authError ? "1px solid var(--danger)" : "1px solid var(--editor-border)", background: "var(--editor-bg)", color: "var(--editor-text)", fontSize: "13px", fontFamily: 'var(--font-sans)', outline: "none", boxSizing: "border-box" }} />
                        <button type="button" aria-label={mostrarSenha ? "ocultar senha" : "mostrar senha"} title={mostrarSenha ? "ocultar senha" : "mostrar senha"} onClick={() => setMostrarSenha(v => !v)} style={{ position: "absolute", right: "2px", top: "50%", transform: "translateY(-50%)", width: "40px", height: "40px", border: "none", background: "transparent", color: "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
                            {mostrarSenha
                                ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.4 10.4 0 0 1 12 5c7 0 10 7 10 7a13.2 13.2 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>
                                : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>}
                        </button>
                        </div>
                        </>)}
                        {authError && <div role="alert" style={{ fontSize: "11px", color: "var(--danger)", marginBottom: "10px", fontFamily: 'var(--font-sans)' }}>{authError}</div>}
                        <button type="submit" data-auth-btn className="gas-scale-hover" disabled={!inputUsername.trim() || (!usuarioTesteDigitado && !inputPassword.trim()) || authLoading} style={{ width: "100%", minHeight: "40px", padding: "10px", borderRadius: "var(--radius-pill)", border: "none", background: inputUsername.trim() && (inputPassword.trim() || usuarioTesteDigitado) ? "var(--accent)" : "var(--fill-muted)", color: inputUsername.trim() && (inputPassword.trim() || usuarioTesteDigitado) ? "var(--text-on-accent)" : "var(--meta-text)", fontSize: "13px", fontWeight: 600, cursor: inputUsername.trim() && (inputPassword.trim() || usuarioTesteDigitado) ? "pointer" : "not-allowed", fontFamily: 'var(--font-sans)', boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>{authLoading ? <svg className="bloco-spinner" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M21 12a9 9 0 11-6.219-8.56"/></svg> : "entrar"}</button>
                        {!usuarioTesteDigitado && (
                            <button type="button" className="gas-scale-hover" disabled={!inputUsername.trim() || !inputPassword.trim() || authLoading} onClick={criarConta} style={{ width: "100%", minHeight: "40px", padding: "10px", marginTop: "8px", borderRadius: "var(--radius-pill)", border: "1px solid var(--editor-border)", background: "transparent", color: "var(--editor-text)", fontSize: "13px", fontWeight: 600, cursor: inputUsername.trim() && inputPassword.trim() ? "pointer" : "not-allowed", opacity: inputUsername.trim() && inputPassword.trim() ? 1 : 0.55, fontFamily: 'var(--font-sans)', boxSizing: "border-box" }}>criar conta</button>
                        )}
                        </form>
                        {!usuarioTesteDigitado && (
                            <div style={{ fontSize: "11px", lineHeight: 1.5, color: "var(--meta-text)", fontFamily: 'var(--font-sans)', marginTop: "12px" }}>seu bloco é criptografado com sua senha e salvo na sua conta.</div>
                        )}
        </div>
    </div>
            )}

            {/* ── ERRO DE CARGA: bloqueia edição/salvamento até carregar (item 1) ── */}
            {!showUsernameInput && erroCarga && (
                <div className="framer-timer-entrance gas-ui-blockout" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, background: "var(--surface-scrim)", backdropFilter: "blur(8px)", zIndex: 30, display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box" }}>
                    <div role="alert" style={{ background: "var(--editor-bg)", border: "1px solid var(--danger-line)", borderRadius: "var(--radius-lg)", padding: "24px", width: "320px", maxWidth: "90vw", boxShadow: "var(--shadow-lg)", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "10px", fontFamily: 'var(--font-sans)' }}>
                        <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--danger)" }}>{erroCarga}</div>
                        <div style={{ fontSize: "12px", lineHeight: 1.5, color: "var(--meta-text)" }}>nada foi apagado: seu texto continua salvo. a edição fica bloqueada até o bloco carregar, pra um bloco vazio não sobrescrever o que está guardado.</div>
                        <button type="button" className="gas-scale-hover" disabled={recarregando} onClick={() => { void tentarCarregarDeNovo() }} style={{ width: "100%", padding: "10px", borderRadius: "var(--radius-pill)", border: "none", background: "var(--accent)", color: "var(--text-on-accent)", fontSize: "13px", fontWeight: 600, cursor: recarregando ? "wait" : "pointer", fontFamily: 'var(--font-sans)', boxSizing: "border-box", opacity: recarregando ? 0.6 : 1 }}>{recarregando ? "carregando…" : "tentar de novo"}</button>
                        <button type="button" disabled={recarregando} onClick={sair} style={{ width: "100%", padding: "8px", borderRadius: "var(--radius-pill)", border: "1px solid var(--editor-border)", background: "transparent", color: "var(--meta-text)", fontSize: "12px", fontWeight: 600, cursor: "pointer", fontFamily: 'var(--font-sans)', boxSizing: "border-box" }}>entrar com outro usuário</button>
                    </div>
                </div>
            )}

            {/* ── PRIMEIRO ACESSO: escolha do formato (modular x texto corrido) ── */}
            {!showUsernameInput && cargaOk && !erroCarga && mostrarEscolhaFormato && (
                <div className="framer-timer-entrance gas-ui-blockout" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, background: "var(--surface-scrim)", backdropFilter: "blur(8px)", zIndex: 31, display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", padding: "16px", overflowY: "auto" }}>
                    <div role="dialog" aria-modal="true" aria-label="escolha o formato do prontuário" style={{ background: "var(--editor-bg)", border: "1px solid var(--editor-border)", borderRadius: "var(--radius-lg)", padding: "24px", width: "640px", maxWidth: "94vw", maxHeight: "100%", overflowY: "auto", boxShadow: "var(--shadow-lg)", boxSizing: "border-box", fontFamily: 'var(--font-sans)' }}>
                        <div style={{ fontSize: "16px", fontWeight: 700, color: "var(--editor-text)", marginBottom: "16px" }}>como você prefere escrever?</div>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "12px", alignItems: "start" }}>
                            <button type="button" className="bloco-formato-opcao" onClick={() => escolherFormato(false)} style={{ textAlign: "left", background: "var(--editor-bg)", border: "1px solid var(--editor-border)", borderRadius: "var(--radius-lg)", padding: "14px", cursor: "pointer", fontFamily: 'var(--font-sans)', boxSizing: "border-box", width: "100%" }}>
                                <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--editor-text)", marginBottom: "10px" }}>prontuário modular</div>
                                <ExemploModular />
                            </button>
                            <button type="button" className="bloco-formato-opcao" onClick={() => escolherFormato(true)} style={{ textAlign: "left", background: "var(--editor-bg)", border: "1px solid var(--editor-border)", borderRadius: "var(--radius-lg)", padding: "14px", cursor: "pointer", fontFamily: 'var(--font-sans)', boxSizing: "border-box", width: "100%" }}>
                                <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--editor-text)", marginBottom: "10px" }}>texto corrido</div>
                                <ExemploTextoCorrido />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── TIMER SETUP POPUP ── */}
            {mostrarSetupRelogio && (
                <>
                    <div className={`framer-timer-entrance gas-ui-blockout ${relogioExiting ? "framer-timer-exit" : ""}`} onAnimationEnd={() => { if (relogioExiting) { setMostrarSetupRelogio(false); setRelogioExiting(false) } }} style={{ position: "absolute", bottom: "16px", left: "16px", background: bgDinamicoPopup, backdropFilter: "blur(12px)", border: `1px solid ${borderDinamicaPopup}`, borderRadius: "var(--radius-lg)", padding: "14px", zIndex: 20, fontFamily: 'var(--font-sans)', display: "flex", flexDirection: "column", alignItems: "center", boxShadow: "var(--shadow-md)", width: "160px" }}>
                        <div style={{ display: "flex", width: "100%", justifyContent: "center", alignItems: "center", marginBottom: "10px", position: "relative" }}>
                            <span style={{ fontSize: "11px", fontWeight: 600, color: corDinamicaPopup }}>tempo</span>
                            <button className="gas-scale-hover" onClick={() => setProgressoVertical(v => !v)} title={progressoVertical ? "Progresso vertical (cima → baixo)" : "Progresso horizontal (esquerda → direita)"} style={{ position: "absolute", top: "0px", right: "0px", background: progressoVertical ? corDinamicaPopup : "var(--fill-muted)", border: "none", borderRadius: "var(--radius-sm)", padding: "3px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: progressoVertical ? "var(--text-on-accent)" : corDinamicaPopup }}>
                                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                                    {progressoVertical ? (
                                        <>
                                            <rect x="1.5" y="2.5" width="11" height="3" rx="1" />
                                            <path d="M7 8.5 L7 12 M5.25 10.25 L7 12 L8.75 10.25" />
                                        </>
                                    ) : (
                                        <>
                                            <rect x="2.5" y="1.5" width="3" height="11" rx="1" />
                                            <path d="M8.5 7 L12 7 M10.25 5.25 L12 7 L10.25 8.75" />
                                        </>
                                    )}
                                </svg>
                            </button>
                        </div>
                        <svg ref={relogioRef} onPointerDown={iniciarArrastoPonteiro} role="slider" aria-label="tempo limite em minutos" aria-valuemin={1} aria-valuemax={60} aria-valuenow={tempoLimite} style={{ width: "96px", height: "96px", cursor: "ew-resize", overflow: "visible", touchAction: "none" }}>
                            <circle cx="42" cy="42" r="38" fill="var(--overlay-soft)" stroke="var(--border-subtle)" strokeWidth="1.5" />
                            {fatiasTempoGradiente(tempoLimite * 6).map((f, i) => (
                                <path key={i} d={f.d} fill={corDinamicaPopup} fillOpacity={f.op} />
                            ))}
                            {MARCAS_RELOGIO.map(m => (
                                <line key={`${m.x1}-${m.y1}`} x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2} stroke={m.principal ? "var(--editor-text)" : "var(--meta-text)"} strokeWidth={m.principal ? 2 : 1.5} strokeLinecap="round" />
                            ))}
                            <circle cx="42" cy="42" r="38" fill="none" stroke="var(--meta-text)" strokeWidth="1.5" strokeDasharray={`${2 * Math.PI * 38}`} strokeDashoffset={`${2 * Math.PI * 38 * (1 - tempoLimite / 60)}`} style={{ opacity: 0.15 }} />
                            <g transform={`rotate(${tempoLimite * 6}, 42, 42)`}>
                                <line x1="42" y1="42" x2="42" y2="8" stroke="var(--editor-text)" strokeWidth="2" strokeLinecap="round" />
                                <circle cx="42" cy="8" r="3" fill="var(--editor-text)" />
                            </g>
                            <circle cx="42" cy="42" r="3" fill="var(--meta-text)" />
                        </svg>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "10px", marginBottom: "10px" }}>
                            <button className="gas-scale-hover" onClick={() => setTempoLimite(p => Math.max(1, p - 5))} style={{ background: "var(--fill-muted)", border: "none", color: corDinamicaPopup, borderRadius: "var(--radius-sm)", padding: "3px 7px", fontSize: "10px", fontWeight: 700, cursor: "pointer" }}>-5</button>
                            <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--editor-text)", display: "flex", alignItems: "baseline", gap: "2px" }}>
                                {tempoLimite}<span style={{ fontSize: "10px", fontWeight: 500, color: "var(--meta-text)" }}>minutos</span>
                            </div>
                            <button className="gas-scale-hover" onClick={() => setTempoLimite(p => Math.min(60, p + 5))} style={{ background: "var(--fill-muted)", border: "none", color: corDinamicaPopup, borderRadius: "var(--radius-sm)", padding: "3px 7px", fontSize: "10px", fontWeight: 700, cursor: "pointer" }}>+5</button>
                        </div>
                        <div style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px", marginTop: "8px" }}>
                            <span style={{ fontSize: "11px", fontWeight: 500, color: "var(--meta-text)" }}>burocracia</span>
                            <button className="gas-scale-hover" onClick={() => setMostrarBurocracia(!mostrarBurocracia)} style={{ width: "36px", height: "20px", borderRadius: "var(--radius-md)", background: mostrarBurocracia ? corDinamicaPopup : "var(--border-subtle)", border: "none", cursor: "pointer", position: "relative", transition: "background 0.2s, transform 0.2s ease-in-out" }}>
                                <div style={{ width: "16px", height: "16px", borderRadius: "50%", background: "var(--text-on-accent)", position: "absolute", top: "2px", left: mostrarBurocracia ? "18px" : "2px", transition: "left 0.2s" }} />
                            </button>
                        </div>
                        {mostrarBurocracia && (
                            <div style={{ width: "100%", marginBottom: "8px", display: "flex", alignItems: "center", gap: "4px" }}>
                                <input type="number" value={tempoBurocracia} onChange={e => setTempoBurocracia(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} onWheel={e => e.currentTarget.blur()} style={{ width: "50px", padding: "6px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--editor-border)", background: "var(--editor-bg)", color: "var(--editor-text)", fontSize: "11px", fontFamily: 'var(--font-sans)', outline: "none", textAlign: "center" }} />
                                <span style={{ fontSize: "11px", fontWeight: 500, color: "var(--meta-text)" }}>min</span>
                            </div>
                        )}
                        <button className="gas-scale-hover" onClick={dispararCronometroAtivo} style={{ width: "100%", background: corDinamicaPopup, color: "var(--text-on-accent)", border: "none", borderRadius: "var(--radius-sm)", padding: "6px 0", fontSize: "11px", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "4px", boxShadow: "var(--shadow-sm)" }}>
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4l14 8-14 8z"/></svg> Iniciar {tempoLimite + (mostrarBurocracia ? tempoBurocracia : 0)} min.
                        </button>
                    </div>
                </>
            )}

            {/* ── TIMER SUGGESTION POPUP ── */}
            {mostrarPopupSugestao && (
                <>
                    <div
                        className="gas-popup-scrim"
                        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 19, background: "var(--surface-scrim)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
                        onClick={dispensarPopupSugestao}
                    />
                    <div className="framer-timer-entrance gas-ui-blockout" style={{ position: "absolute", bottom: "64px", left: "16px", background: "var(--editor-bg)", backdropFilter: "blur(12px)", border: "1px solid var(--danger-line)", borderRadius: "var(--radius-lg)", padding: "14px 12px", zIndex: 20, fontFamily: 'var(--font-sans)', display: "flex", flexDirection: "column", boxShadow: "var(--shadow-lg)", boxSizing: "border-box" }}>
                        <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--danger)", lineHeight: "1.4", marginBottom: "12px", textAlign: "center" }}>deseja iniciar o cronômetro para este atendimento?</div>
                        <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
                            <button className="gas-scale-hover" onClick={() => { setMostrarPopupSugestao(false); timer.ativarCronometro() }} style={{ background: "var(--danger)", color: "var(--text-on-accent)", border: "none", borderRadius: "var(--radius-sm)", padding: "6px 16px", fontSize: "11px", fontWeight: 700, cursor: "pointer", fontFamily: 'var(--font-sans)' }}>Sim</button>
                            <button className="gas-scale-hover" onClick={dispensarPopupSugestao} style={{ background: "var(--fill-muted)", color: "var(--danger)", border: "none", borderRadius: "var(--radius-sm)", padding: "6px 16px", fontSize: "11px", fontWeight: 700, cursor: "pointer", fontFamily: 'var(--font-sans)' }}>Não</button>
                        </div>
                    </div>
                </>
            )}

            {popupMaiusculos && (
                <>
                    <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 24 }} onClick={fecharPopupMaiusculos} />
                    <div className="framer-timer-entrance gas-ui-blockout gas-maiusculo-card" style={{ position: "absolute", bottom: "56px", right: "16px", background: "var(--meta-bg)", backdropFilter: "blur(12px)", border: "1px solid var(--meta-border)", borderRadius: "var(--radius-lg)", padding: "10px 12px", zIndex: 25, fontFamily: 'var(--font-sans)', display: "flex", flexDirection: "column", gap: "8px", boxShadow: "var(--shadow-md)", boxSizing: "border-box", maxWidth: "260px" }}>
                        <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--meta-text)", lineHeight: 1.4 }}>Copiar tudo em maiúsculas?</div>
                        <div style={{ display: "flex", alignItems: "center" }}>
                            <button className="gas-scale-hover" onClick={copiarTudoMaiusculo} title="copiar tudo em maiúsculas" style={{ background: "var(--accent)", color: "var(--text-on-accent)", border: "none", borderRadius: "var(--radius-pill)", padding: "6px 12px", fontSize: "11px", fontWeight: 700, cursor: "pointer", fontFamily: 'var(--font-sans)', whiteSpace: "nowrap" }}>
                                copiar em maiúsculas
                            </button>
                        </div>
                    </div>
                </>
            )}

            <ArrumadorBloco
                aberto={arrumadorAberto}
                titulo={title}
                aoFechar={() => setArrumadorAberto(false)}
                aoInserir={handleArrumadorInserir}
            />

            {confirmAction && (
                <>
                    <div className="gas-popup-scrim" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 10002, background: "var(--surface-scrim)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }} onClick={() => setConfirmAction(null)} />
                    <div className="framer-timer-entrance gas-ui-blockout" style={{ position: "absolute", top: "16px", right: "16px", background: "var(--editor-bg)", backdropFilter: "blur(12px)", border: "1px solid var(--danger-line)", borderRadius: "var(--radius-lg)", padding: "14px 12px", zIndex: 10003, fontFamily: 'var(--font-sans)', display: "flex", flexDirection: "column", boxShadow: "var(--shadow-lg)", boxSizing: "border-box" }}>
                        <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--danger)", lineHeight: "1.4", marginBottom: "12px", textAlign: "center", padding: "0 12px" }}>{confirmAction.message}</div>
                        <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
                            <button className="gas-scale-hover" onClick={() => { confirmAction.onConfirm(); setConfirmAction(null) }} style={{ background: "var(--danger)", color: "var(--text-on-accent)", border: "none", borderRadius: "var(--radius-sm)", padding: "6px 16px", fontSize: "11px", fontWeight: 700, cursor: "pointer", fontFamily: 'var(--font-sans)' }}>Sim</button>
                            <button className="gas-scale-hover" onClick={() => setConfirmAction(null)} style={{ background: "var(--danger-soft)", color: "var(--danger)", border: "none", borderRadius: "var(--radius-sm)", padding: "6px 16px", fontSize: "11px", fontWeight: 700, cursor: "pointer", fontFamily: 'var(--font-sans)' }}>Não</button>
                        </div>
                    </div>
                </>
            )}

            {/* ════════════════════════════════════════════════════════════ */}
            {/* SECTIONS EDITOR                                            */}
            {/* ════════════════════════════════════════════════════════════ */}
            <div ref={scrollContentRef} style={{ width: "100%", height: "100%", overflowY: "auto", overflowX: "hidden", boxSizing: "border-box", padding: "20px 24px 94px 24px" }} onPaste={handleGlobalPaste}>
                {/* Title bar */}
                <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", rowGap: "2px", gap: "8px", marginBottom: "20px" }}>
                    {plaintext ? (
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: "24px", fontWeight: 800, color: "var(--editor-text)", padding: 0, minWidth: "160px", flex: 1 }}>bloco de notas</div>
                    ) : (
                        <div aria-label="Tipo de consulta" style={{ display: "flex", alignItems: "center", gap: "2px", padding: "3px", borderRadius: "var(--radius-pill)", border: "1px solid var(--editor-border)", background: "var(--meta-bg)", flexShrink: 0 }}>
                            <button type="button" onClick={selecionarDemandaEspontanea} title="Demanda Espontânea" aria-label="Demanda Espontânea" style={tipoConsultaBtnStyle(title === "Demanda Espontânea")}>
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                            </button>
                            <button type="button" onClick={selecionarConsultaAgendada} title="Consulta Agendada" aria-label="Consulta Agendada" style={tipoConsultaBtnStyle(title === "Consulta Agendada")}>
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>
                            </button>
                            <button type="button" onClick={selecionarConsultaPrenatal} title="Consulta Pré-natal" aria-label="Consulta Pré-natal" style={tipoConsultaBtnStyle(title === "Consulta Pré-natal")}>
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19.5 12.57 12 20l-7.5-7.43A5 5 0 1 1 12 6a5 5 0 1 1 7.5 6.57Z"/><path d="M7 12h2.5l1.5-2.5 2 5 1.5-2.5H17"/></svg>
                            </button>
                            <button type="button" onClick={selecionarConsultaPuericultura} title="Consulta de Puericultura" aria-label="Consulta de Puericultura" style={tipoConsultaBtnStyle(title === "Consulta de Puericultura")}>
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3c-1.5 0-2.2 1-2.2 2s.8 1.5 1.7 1.5c.7 0 1.2-.5 1.2-1.1"/><path d="M9 12h.01M15 12h.01M9.5 15.5a3.5 3.5 0 0 0 5 0"/></svg>
                            </button>
                        </div>
                    )}
                    {plaintext ? null : (
                        <input
                            type="text"
                            value={title}
                            onChange={e => setTitle(e.target.value)}
                            placeholder="título"
                            aria-label="título da consulta"
                            style={{ flex: 1, border: "none", background: "transparent", outline: "none", fontFamily: 'var(--font-display)', fontSize: "24px", fontWeight: 800, color: "var(--editor-text)", padding: 0, minWidth: "160px" }}
                        />
                    )}
                </div>

                {/* ═══ Plaintext editor ═══ */}
                {plaintext && (
                    <div style={{ marginBottom: "8px", borderRadius: "var(--radius-md)", background: "var(--editor-bg)", border: "1px solid var(--editor-border)" }}>
                        <div style={{ position: "relative", overflow: "hidden", borderRadius: "var(--radius-md)", padding: "4px 14px 0 14px" }}>
                            {cronometroAtivo && !arquivadoManualmente && (
                                renderProgressFill(plaintextBarColor, (segundosDecorridos / totalSegundosLimite) * 100, (segundosDecorridos / totalSegundosLimite) * 100 >= 80, secaoExtrapolada)
                            )}
                            <div
                                key={`plaintext-${plainTextVersionRef.current}`}
                                ref={el => {
                                    if (el && !el.dataset.mounted) {
                                        el.dataset.mounted = "1"
                                        plainTextEditorRef.current = el
                                        el.innerHTML = renderPlainTextHtml(plainTextContent)
                                    } else if (el) {
                                        plainTextEditorRef.current = el
                                    }
                                }}
                                className={`bloco-plaintext-editor ${secaoExtrapolada && !arquivadoManualmente ? "gas-plaintext-concluido" : ""}`}
                                contentEditable
                                role="textbox"
                                aria-multiline="true"
                                aria-label="texto do bloco"
                                suppressContentEditableWarning
                                onInput={handlePlainTextInput}
                                onBlur={handlePlainTextBlur}
                                style={{ position: "relative", zIndex: 1 }}
                            />
                        </div>
                    </div>
                )}

                {plaintext && (
                    <div className="bloco-coluna bloco-coluna-dir" style={{ width: "100%" }}>
                        {renderCompanionShelf("after-objetivo")}
                        {renderCompanionShelf("after-plano")}
                    </div>
                )}

                {/* ═══ Dashboard: left = narrow data column, right = SOAP + companions ═══ */}
                {!plaintext && (
                <div className="bloco-colunas">
                    <div className="bloco-coluna bloco-coluna-esq">
                        {sections.filter(s => SECTION_META.find(m => m.id === s.id)?.coluna === "esquerda").flatMap(s => renderColuna("esquerda", s))}
                    </div>
                    <div className="bloco-coluna bloco-coluna-dir">
                        {sections.filter(s => SECTION_META.find(m => m.id === s.id)?.coluna === "direita").flatMap(s => renderColuna("direita", s))}
                    </div>
                </div>
                )}
            </div>

            {/* ════════════════════════════════════════════════════════════ */}
            {/* FOOTER BAR                                                */}
            {/* ════════════════════════════════════════════════════════════ */}
            <div className={chipsRecolhidos ? "gas-responsive-footer-bar bloco-chips-recolhidos" : "gas-responsive-footer-bar"}>
                {/* Time chip */}
                {cronometroAtivo ? (
                    <div className="framer-timer-entrance gas-ui-blockout gas-order-time" style={{ background: chipBg, backdropFilter: "blur(6px)", padding: exibirControlesPainel ? "5px 8px 5px 10px" : "6px 10px", borderRadius: "var(--radius-sm)", fontSize: "13px", fontFamily: 'var(--font-sans)', color: chipTextColor, border: `1px solid ${chipBorder}`, transition: "transform 0.25s", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px", pointerEvents: "auto", transform: "none" }}>
                        <span><span style={{ fontWeight: 700 }}>{textoCronometro}</span> <span style={{ fontWeight: 400, opacity: 0.85 }}>{textoLimiteCronometro}</span></span>
                        {exibirControlesPainel && (
                            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                                {secaoExtrapolada && !arquivadoManualmente ? (
                                    <button className="gas-hover-btn" aria-label="concluir cronômetro" onClick={e => { e.stopPropagation(); setArquivadoManualmente(true) }} style={{ background: "var(--fill-muted)", color: chipTextColor }}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg></button>
                                ) : !arquivadoManualmente ? (
                                    <button className="gas-hover-btn" aria-label={isPaused ? "retomar cronômetro" : "pausar cronômetro"} onClick={e => { e.stopPropagation(); setIsPaused(!isPaused) }} style={{ background: "var(--fill-muted)", color: chipTextColor }}>
                                        {isPaused
                                            ? <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4l14 8-14 8z"/></svg>
                                            : <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>}
                                    </button>
                                ) : null}
                                <button className="gas-hover-btn" aria-label="fechar cronômetro" onClick={e => { e.stopPropagation(); fecharCronometroCompleto() }} style={{ background: "var(--danger-soft)", color: "var(--danger)" }}><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
                            </div>
                        )}
                    </div>
                ) : <div style={{ width: "1px", display: "none" }} />}

                {/* SOAP progress chip */}
                {cronometroAtivo && !arquivadoManualmente ? (
                    <div className="framer-timer-entrance gas-ui-blockout gas-order-progress" style={{ background: chipBg, backdropFilter: "blur(6px)", padding: "6px 12px", borderRadius: "var(--radius-sm)", fontSize: "11px", fontFamily: 'var(--font-sans)', color: secaoExtrapolada && !arquivadoManualmente ? "var(--danger)" : "var(--meta-text)", border: `1px solid ${chipBorder}`, display: "flex", alignItems: "center", gap: "5px", pointerEvents: "auto" }}>
                        {/* S */}
                        <button type="button" aria-label="Ir para Subjetivo" onClick={() => document.querySelector('[data-section-id="subjetivo"]')?.scrollIntoView({ behavior: "smooth", block: "center" })} style={{ display: "flex", alignItems: "center", gap: "2px", border: 0, padding: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                            <span style={{ fontWeight: 700, color: "var(--sec-subjetivo)" }}>S</span>
                            {segundosDecorridos >= limiteSegundosS && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>}
                        </button>
                        <div className="gas-soap-track" style={{ width: secaoAtual === "S" ? "14px" : "0px", opacity: secaoAtual === "S" ? 1 : 0 }}>
                            <div style={{ width: `${progressoVaoS}%`, background: "var(--sec-subjetivo)", height: "100%" }} />
                        </div>
                        {/* O */}
                        <button type="button" aria-label="Ir para Objetivo" onClick={() => document.querySelector('[data-section-id="objetivo"]')?.scrollIntoView({ behavior: "smooth", block: "center" })} style={{ display: "flex", alignItems: "center", gap: "2px", opacity: segundosDecorridos >= limiteSegundosS ? 1 : 0.25, border: 0, padding: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                            <span style={{ fontWeight: 700, color: "var(--sec-objetivo)" }}>O</span>
                            {segundosDecorridos >= limiteSegundosO && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>}
                        </button>
                        <div className="gas-soap-track" style={{ width: secaoAtual === "O" ? "14px" : "0px", opacity: secaoAtual === "O" ? 1 : 0 }}>
                            <div style={{ width: `${progressoVaoO}%`, background: "var(--sec-objetivo)", height: "100%" }} />
                        </div>
                        {/* A */}
                        <button type="button" aria-label="Ir para Avaliação" onClick={() => document.querySelector('[data-section-id="avaliacao"]')?.scrollIntoView({ behavior: "smooth", block: "center" })} style={{ display: "flex", alignItems: "center", gap: "2px", opacity: segundosDecorridos >= limiteSegundosO ? 1 : 0.25, border: 0, padding: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                            <span style={{ fontWeight: 700, color: "var(--sec-avaliacao)" }}>A</span>
                            {segundosDecorridos >= limiteSegundosA && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>}
                        </button>
                        <div className="gas-soap-track" style={{ width: secaoAtual === "A" ? "14px" : "0px", opacity: secaoAtual === "A" ? 1 : 0 }}>
                            <div style={{ width: `${progressoVaoA}%`, background: "var(--sec-avaliacao)", height: "100%" }} />
                        </div>
                        {/* P */}
                        <button type="button" aria-label="Ir para Plano" onClick={() => document.querySelector('[data-section-id="plano"]')?.scrollIntoView({ behavior: "smooth", block: "center" })} style={{ display: "flex", alignItems: "center", gap: "2px", opacity: segundosDecorridos >= limiteSegundosA ? 1 : 0.25, border: 0, padding: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                            <span style={{ fontWeight: 700, color: "var(--sec-plano)" }}>P</span>
                            {segundosDecorridos >= limiteSegundosP && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>}
                        </button>
                        <div className="gas-soap-track" style={{ width: secaoAtual === "P" ? "14px" : "0px", opacity: secaoAtual === "P" ? 1 : 0 }}>
                            <div style={{ width: `${progressoVaoP}%`, background: "var(--sec-plano)", height: "100%" }} />
                        </div>
                        {/* B */}
                        {mostrarBurocracia && <>
                            <button type="button" aria-label="Ir para Burocracia" onClick={() => document.querySelector('[data-section-id="plano"]')?.scrollIntoView({ behavior: "smooth", block: "center" })} style={{ display: "flex", alignItems: "center", gap: "2px", opacity: segundosDecorridos >= limiteSegundosP ? 1 : 0.25, border: 0, padding: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                                <span style={{ fontWeight: 700, color: "var(--sec-dados-base)" }}>B</span>
                                {segundosDecorridos >= limiteSegundosB && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>}
                            </button>
                            <div className="gas-soap-track" style={{ width: secaoAtual === "B" ? "14px" : "0px", opacity: secaoAtual === "B" ? 1 : 0 }}>
                                <div style={{ width: `${progressoVaoB}%`, background: "var(--sec-dados-base)", height: "100%" }} />
                            </div>
                        </>}
                        {/* Overtime */}
                        {secaoExtrapolada && <>
                            <div style={{ width: "12px", height: "12px", marginLeft: "2px", display: "flex", alignItems: "center" }}>
                                <svg viewBox="0 0 24 24" fill="none" style={{ width: "100%", height: "100%" }}>
                                    <path d="M12 3L2 22H22L12 3Z" fill="var(--meta-text)" />
                                    <path d="M12 9V15" stroke="var(--editor-bg)" strokeWidth="2" strokeLinecap="round" />
                                    <circle cx="12" cy="18" r="1" fill="var(--editor-bg)" />
                                </svg>
                            </div>
                            <div style={{ height: "2px", background: "var(--meta-text)", width: `${progressoExtrapolado}px`, borderRadius: "1px", marginLeft: "1px", border: "1px solid var(--meta-border)", transition: isPaused ? "none" : "width 0.3s ease-out" }} />
                        </>}
                    </div>
                ) : <div style={{ width: "1px", display: "none" }} />}

                {/* Timer trigger */}
                {!cronometroAtivo && (
                    <button type="button" className={classeChip("cronometro", false, "gas-ui-blockout gas-hover-btn gas-order-time")} onClick={abrirSetupCronometro} title="Cronômetro" aria-label="Cronômetro" style={{ background: "var(--overlay-hover)", backdropFilter: "blur(6px)", borderRadius: "var(--radius-pill)", fontSize: "12px", fontFamily: 'var(--font-sans)', color: "var(--editor-text)", border: "1px solid var(--border-subtle)", pointerEvents: "auto", cursor: "pointer", fontWeight: 500, whiteSpace: "nowrap", flexShrink: 0, width: "auto" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><line x1="10" x2="14" y1="2" y2="2" /><line x1="12" x2="15" y1="14" y2="11" /><circle cx="12" cy="14" r="8" /></svg>
                        <span className="bloco-chip-label">Cronômetro</span>
                    </button>
                )}

                {/* Global actions + Save chip + character count + sair */}
                <div className="gas-ui-blockout gas-order-chars" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px", pointerEvents: "auto" }}>
                    <button type="button" className={classeChip("texto_corrido", false, "bloco-icon-btn")} onClick={alternarTextoCorrido} style={{ flexShrink: 0, borderRadius: "var(--radius-pill)", border: `1px solid ${plaintext ? "var(--sec-subjetivo)" : "var(--border-subtle)"}`, background: plaintext ? "color-mix(in srgb, var(--sec-subjetivo) 12%, transparent)" : "var(--overlay-hover)", backdropFilter: "blur(6px)", color: plaintext ? "var(--sec-subjetivo)" : "var(--editor-text)", cursor: "pointer", fontSize: "11px", fontWeight: 600, fontFamily: 'var(--font-sans)', whiteSpace: "nowrap" }} title={plaintext ? "modo seções" : "modo texto"} aria-label={plaintext ? "modo seções" : "Texto corrido"}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/></svg>
                        <span className="bloco-chip-label">Texto corrido</span>
                    </button>
                    <button type="button" className={classeChip("copiar", copiado === "all", "bloco-icon-btn")} onClick={acionarCopiarTudo} style={{ flexShrink: 0, borderRadius: "var(--radius-pill)", border: "1px solid var(--border-subtle)", background: "var(--overlay-hover)", backdropFilter: "blur(6px)", color: copiado === "all" ? "var(--ok)" : "var(--editor-text)", cursor: "pointer", fontSize: "12px", fontWeight: 600, fontFamily: 'var(--font-sans)', whiteSpace: "nowrap" }} title="copiar tudo (ctrl+shift+c)" aria-label={copiado === "all" ? "copiado" : "copiar tudo"}>
                        {copiado === "all" ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><polyline points="20 6 9 17 4 12" /></svg> : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>}
                        <span className="bloco-chip-label">{copiado === "all" ? "copiado" : "copiar"}</span>
                    </button>
                    <button type="button" className={classeChip("arrumar", false, "bloco-icon-btn")} onClick={abrirArrumadorChip} style={{ flexShrink: 0, borderRadius: "var(--radius-pill)", border: "1px solid var(--border-subtle)", background: "var(--overlay-hover)", backdropFilter: "blur(6px)", color: "var(--editor-text)", cursor: "pointer", fontSize: "12px", fontWeight: 600, fontFamily: 'var(--font-sans)', whiteSpace: "nowrap" }} title="arrumar com IA (ctrl+shift+a)" aria-label="arrumar">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z"/><path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7"/><path d="M14.5 17.5 4.5 15"/></svg>
                        <span className="bloco-chip-label">arrumar</span>
                    </button>
                    <button type="button" className={classeChip("colar", false, "bloco-icon-btn")} onClick={acionarColarChip} style={{ flexShrink: 0, borderRadius: "var(--radius-pill)", border: "1px solid var(--border-subtle)", background: "var(--overlay-hover)", backdropFilter: "blur(6px)", color: "var(--editor-text)", cursor: "pointer", fontSize: "12px", fontWeight: 600, fontFamily: 'var(--font-sans)', whiteSpace: "nowrap" }} title="colar" aria-label="colar">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>
                        <span className="bloco-chip-label">colar</span>
                    </button>
                    <button type="button" className={classeChip("limpar", false, "bloco-icon-btn")} onClick={acionarLimparChip} style={{ flexShrink: 0, borderRadius: "var(--radius-pill)", border: "1px solid var(--border-subtle)", background: "var(--overlay-hover)", backdropFilter: "blur(6px)", color: "var(--editor-text)", cursor: "pointer", fontSize: "12px", fontWeight: 600, fontFamily: 'var(--font-sans)', whiteSpace: "nowrap" }} title="limpar" aria-label="limpar tudo">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>
                        <span className="bloco-chip-label">limpar</span>
                    </button>
                    <button type="button" className={classeChip("tela_cheia", false, "bloco-icon-btn")} onClick={alternarTelaCheiaChip} style={{ flexShrink: 0, borderRadius: "var(--radius-pill)", border: `1px solid ${isOverlay ? "var(--sec-subjetivo)" : "var(--border-subtle)"}`, background: isOverlay ? "color-mix(in srgb, var(--sec-subjetivo) 12%, transparent)" : "var(--overlay-hover)", backdropFilter: "blur(6px)", color: isOverlay ? "var(--sec-subjetivo)" : "var(--editor-text)", cursor: "pointer", fontSize: "12px", fontWeight: 600, fontFamily: 'var(--font-sans)', whiteSpace: "nowrap" }} title={isOverlay ? "sair da tela cheia" : "tela cheia"} aria-label={isOverlay ? "sair da tela cheia" : "tela cheia"}>
                        {isOverlay ? (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
                        ) : (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
                        )}
                        <span className="bloco-chip-label">{isOverlay ? "sair da tela cheia" : "tela cheia"}</span>
                    </button>
                    {erroSalvar && (
                        <button type="button" role="alert" className="framer-timer-entrance gas-scale-hover" onClick={() => setTentativaSalvar(t => t + 1)} title="tentar salvar de novo" style={{ display: "flex", alignItems: "center", gap: "5px", flexShrink: 0, height: "36px", background: "var(--danger-soft)", backdropFilter: "blur(12px)", border: "1px solid var(--danger-line)", borderRadius: "var(--radius-pill)", padding: "0 12px", fontFamily: 'var(--font-sans)', fontSize: "11px", fontWeight: 700, color: "var(--danger)", cursor: "pointer", whiteSpace: "nowrap" }}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></svg> não salvo — tentar de novo
                        </button>
                    )}
                    {conflitoSalvar && (
                        <div role="alert" className="framer-timer-entrance" style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0, height: "36px", background: "var(--warn-soft)", backdropFilter: "blur(12px)", border: "1px solid var(--warn-line)", borderRadius: "var(--radius-pill)", padding: "0 12px", fontFamily: 'var(--font-sans)', fontSize: "11px", fontWeight: 600, color: "var(--warn)", whiteSpace: "nowrap" }}>
                            <span>salvo em outra aba/aparelho</span>
                            <button type="button" onClick={() => { void recarregarVersaoSalva() }} style={{ border: "none", background: "transparent", color: "inherit", font: "inherit", fontWeight: 700, cursor: "pointer", padding: "4px 2px", textDecoration: "underline" }}>recarregar</button>
                            <button type="button" onClick={salvarPorCima} style={{ border: "none", background: "transparent", color: "inherit", font: "inherit", fontWeight: 700, cursor: "pointer", padding: "4px 2px", textDecoration: "underline" }}>salvar por cima</button>
                        </div>
                    )}
                    {!erroSalvar && !conflitoSalvar && estadoSalvar && (
                        <div className="framer-timer-entrance" role="status" style={{ display: "flex", alignItems: "center", gap: "5px", flexShrink: 0, height: "36px", boxSizing: "border-box", background: "var(--ok-soft)", backdropFilter: "blur(12px)", border: "1px solid var(--ok-line)", borderRadius: "var(--radius-pill)", padding: "0 12px", fontFamily: 'var(--font-sans)', fontSize: "11px", fontWeight: 600, color: "var(--ok)", whiteSpace: "nowrap" }}>
                            {estadoSalvar === "salvando"
                                ? <svg className="bloco-spinner" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M21 12a9 9 0 11-6.219-8.56"/></svg>
                                : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>}
                            <span>{estadoSalvar === "salvando" ? "salvando…" : saveTime ? `salvo às ${saveTime}` : "salvo"}</span>
                        </div>
                    )}
                    {totalCaracteres >= 3000 && (
                    <div style={{ background: limiteAtingido ? "var(--danger-soft)" : "var(--fill-subtle)", backdropFilter: "blur(6px)", height: "36px", boxSizing: "border-box", display: "inline-flex", alignItems: "center", padding: "0 12px", borderRadius: "var(--radius-pill)", fontSize: "11px", fontFamily: 'var(--font-sans)', color: limiteAtingido ? "var(--limite-text)" : "var(--editor-text)", border: limiteAtingido ? "1px solid var(--danger-line)" : "1px solid var(--border-subtle)", fontWeight: limiteAtingido ? 600 : 400, whiteSpace: "nowrap" }}>
                        {totalCaracteres} / 4000 caracteres
                    </div>
                    )}
                    {username && (
                        <button type="button" className={classeChip("sair", false, "gas-scale-hover")} onClick={acionarSairChip} title={`sair (${username})`} aria-label={`sair (${username})`} style={{ background: "var(--overlay-hover)", backdropFilter: "blur(6px)", borderRadius: "var(--radius-pill)", fontSize: "11px", fontFamily: 'var(--font-sans)', color: "var(--editor-text)", border: "1px solid var(--border-subtle)", cursor: "pointer", whiteSpace: "nowrap", fontWeight: 600 }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                            <span className="bloco-chip-label">sair</span>
                        </button>
                    )}
                </div>
            </div>
            {companionToast && (
                <div role={companionToast.erro ? "alert" : undefined} className="framer-timer-entrance gas-ui-blockout" style={{ position: "absolute", bottom: "64px", right: "16px", background: companionToast.erro ? "var(--danger-soft)" : "var(--accent-soft)", backdropFilter: "blur(12px)", border: `1px solid ${companionToast.erro ? "var(--danger-line)" : "var(--accent-border)"}`, borderRadius: "var(--radius-md)", padding: "8px 12px", zIndex: 5, fontFamily: 'var(--font-sans)', fontSize: "12px", fontWeight: 600, color: companionToast.erro ? "var(--danger)" : "var(--accent)", display: "flex", alignItems: "center", gap: "8px", maxWidth: "min(440px, 92%)", pointerEvents: "auto" }}>
                    {companionToast.erro
                        ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></svg>
                        : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><polyline points="20 6 9 17 4 12"/></svg>}
                    <span>{companionToast.texto}</span>
                    {companionToast.desfazer && (
                        <button type="button" onClick={desfazerUltimaAcao} style={{ border: "none", background: "transparent", color: "inherit", font: "inherit", fontWeight: 700, cursor: "pointer", padding: "6px 2px", textDecoration: "underline", whiteSpace: "nowrap" }}>desfazer</button>
                    )}
                </div>
            )}

        </div>
        </>
    )
})

export default Bloco
