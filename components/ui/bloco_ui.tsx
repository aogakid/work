import * as React from "react"
import { forwardRef, useImperativeHandle, useMemo, useCallback } from "react"
import { createPortal } from "react-dom"
import { createClient } from "@supabase/supabase-js"
import { useEditor, useTimer } from "../contexts/AppContext"
import { COMPANIONS, type CompanionConfig, type CompanionRef } from "../companions/registry"
import GeriatriaUI from "./geriatria_ui"
import PsiquiatriaUI from "./psiquiatria_ui"
import CalculadoraPREVENT from "./escores_ui"
import ExamesUI from "./exames_ui"
import RastreiosPreventivos from "./rastreios_ui"
import PuericulturaUI from "./puericultura_ui"
import CalculadoraGestacional from "./prenatal_ui"
import { CONTEXTO_VAZIO, definirSexoContexto, extrairContexto } from "../../lib/contexto-paciente"
import { DadosBaseForm, ListaProblemasForm } from "./dados_base_ui"
import { CaixaParagrafos } from "./caixa_paragrafos"
import { SubjetivoForm } from "./subjetivo_ui"
import { ObjetivoForm } from "./objetivo_ui"
import { ArrumadorBloco } from "./arrumador_bloco_ui"
import { SECTION_META, createDefaultSections, mergeSections, parseSections, type Section } from "../../lib/bloco-secoes"
import { AVISO_CLIPBOARD_BLOQUEADO, escreverClipboard, lerClipboard } from "../../lib/clipboard"
import { publicarTextoDoBloco } from "../companions/bloco-texto"
import { clearFieldSync } from "../companions/field-sync"
import { extrairLinhaId } from "../../lib/dados-base"
import { compositarObjetivo, parseObjetivo } from "../../lib/objetivo"
import { alfa } from "../../lib/paletas"

const COR_SECAO_CONCLUIDA = "var(--danger)"

function SafeCompanion({ component, id, companionRefs }: { component: React.ElementType; id: string; companionRefs: React.MutableRefObject<Record<string, CompanionRef>> }) {
    const Comp = component
    return <Comp ref={(el: CompanionRef | null) => { if (el) companionRefs.current[id] = el }} />
}

function DirectCompanion({ Comp, id, companionRefs }: { Comp: React.ElementType; id: string; companionRefs: React.MutableRefObject<Record<string, CompanionRef>> }) {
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
                <div style={{ padding: "16px", borderRadius: "8px", background: "var(--danger-soft)", border: "1px solid var(--danger-line)", fontSize: "13px", color: "var(--danger)", lineHeight: 1.5 }}>
                    <strong>Erro ao carregar {this.props.name}.</strong>
                    <div style={{ marginTop: "4px", fontSize: "12px", color: "var(--meta-text)" }}>Tente recarregar a página.</div>
                </div>
            )
        }
        return this.props.children
    }
}

const supabase = createClient(
    "https://odqdzyqjpufitvahrhiq.supabase.co",
    "sb_publishable_5ftHtUIl4DlyHy9KQ-jvGw_AfnhQn1Q"
)

const traduzirErroAuth = (msg: string) => {
    if (msg.includes("Password should be at least 6 characters")) return "A senha deve ter pelo menos 6 caracteres"
    if (msg.includes("Invalid login credentials")) return "Credenciais inválidas"
    if (msg.includes("Email not confirmed")) return "E-mail não confirmado"
    if (msg.includes("User already registered")) return "Usuário já registrado"
    return msg
}

/* "teste" is a scratch account: it skips auth entirely and always starts from
   an empty block, reading and writing nothing. */
const USUARIO_TESTE = "teste"
const ehUsuarioTeste = (nome: string) => nome.trim().toLowerCase() === USUARIO_TESTE

async function authenticateWithUsername(username: string, password: string) {
    const fakeEmail = `${username}@aoga.local`
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: fakeEmail, password })
    if (!signInError) return
    const { data, error: signUpError } = await supabase.auth.signUp({ email: fakeEmail, password })
    if (signUpError) {
        const retry = await supabase.auth.signInWithPassword({ email: fakeEmail, password })
        if (retry.error) throw new Error("Senha inválida")
        return
    }
    if (data.user && !data.session) {
        const retry = await supabase.auth.signInWithPassword({ email: fakeEmail, password })
        if (retry.error) throw new Error(traduzirErroAuth(retry.error.message) || "Conta criada, mas falhou ao entrar.")
    }
    if (!data.user) throw new Error("Erro ao criar conta")
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error("Sessão não encontrada")
    const { error: upsertError } = await supabase
        .from("pages")
        .upsert({ id: username, auth_id: user.id }, { onConflict: "id" })
    if (upsertError) throw new Error(upsertError.message || "Erro ao salvar dados")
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

/* ── Component ───────────────────────────────────────────────────── */
const Bloco = forwardRef<BlocoActions>(function Bloco(_props, ref) {
    const editor = useEditor()
    const timer = useTimer()

    /* ── Title ── */
    const [title, setTitle] = React.useState("")
    const [recolherGruposTrigger, setRecolherGruposTrigger] = React.useState(0)
    const selecionarDemandaEspontanea = () => {
        setTitle("Demanda Espontânea")
        setRecolherGruposTrigger(prev => prev + 1)
    }

    /* ── Sections ── */
    const [sections, setSections] = React.useState<Section[]>(createDefaultSections)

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

    const DIRETOS: Record<string, React.ElementType> = {
        escores: CalculadoraPREVENT,
        exames: ExamesUI,
        rastreios: RastreiosPreventivos,
        geriatria: GeriatriaUI,
        psiquiatria: PsiquiatriaUI,
        puericultura: PuericulturaUI,
        prenatal: CalculadoraGestacional,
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
                <div className="bloco-sticky-head" style={{ position: "sticky", top: 0, zIndex: 1, background: "var(--editor-bg)", borderRadius: "10px 10px 0 0" }}>
                    <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", rowGap: "var(--space-1)", gap: "var(--space-2)", padding: "var(--space-2) var(--space-3)", userSelect: "none", background: "var(--surface-sunken)", borderRadius: "var(--radius-md) var(--radius-md) 0 0" }}>
                        <span style={{ fontWeight: 600, fontSize: "16px", color: "var(--editor-text)", fontFamily: 'var(--font-display)' }}>{c.label}</span>
                        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end", gap: "6px" }}>
                            {isOpen && c.outputGroups.map(og => (
                                <button key={og.id} onClick={e => { e.stopPropagation(); handleAppendOutput(c.id, og.id, og.targetSection) }} className="gas-scale-hover" style={{ minHeight: "36px", padding: "var(--space-1) var(--space-2)", borderRadius: "var(--radius-sm)", border: "1px solid var(--accent-border)", background: "var(--accent-soft)", color: "var(--accent)", fontSize: "var(--text-sm)", fontWeight: 600, cursor: "pointer", fontFamily: 'var(--font-sans)', whiteSpace: "nowrap" }}>
                                    ↑ {og.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
                <div style={{ width: "100%", minWidth: 0, boxSizing: "border-box", padding: "0 12px 12px 12px", overflow: "visible" }}>
                    {shouldMount && (
                        <CompanionErrorBoundary name={c.label}>
                            {c.id === "geriatria" ? (
                                <GeriatriaUI ref={el => { if (el) companionRefs.current[c.id] = el }} />
                            ) : DIRETOS[c.id] ? (
                                <DirectCompanion Comp={DIRETOS[c.id]} id={c.id} companionRefs={companionRefs} />
                            ) : (
                                <SafeCompanion component={c.component} id={c.id} companionRefs={companionRefs} />
                            )}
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
                <div role="group" aria-label="Acompanhamentos" style={{ display: "flex", flexWrap: "nowrap", gap: "var(--space-2)", overflowX: "auto", padding: "var(--space-1) 1px var(--space-2)", scrollbarWidth: "thin" }}>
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
    const [companionToast, setCompanionToast] = React.useState<string | null>(null)

    /* ── Overlay (fullscreen) mode ── */
    const [isOverlay, setIsOverlay] = React.useState(false)

    /* ── Arrumador (paint brush) overlay ── */
    const [arrumadorAberto, setArrumadorAberto] = React.useState(false)

    /* ── Plaintext mode ── */
    const [plaintext, setPlaintext] = React.useState(false)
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
    const [saveTick, setSaveTick] = React.useState(0)
    const [showSavePopup, setShowSavePopup] = React.useState(false)
    const [username, setUsername] = React.useState<string | null>(null)
    const [showUsernameInput, setShowUsernameInput] = React.useState(true)
    const [inputUsername, setInputUsername] = React.useState("")
    const [inputPassword, setInputPassword] = React.useState("")
    const [authError, setAuthError] = React.useState<string | null>(null)
    const [authLoading, setAuthLoading] = React.useState(false)
    const usernameInputRef = React.useRef<HTMLInputElement>(null)
    const initialContentRef = React.useRef<string | null>(null)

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
    const [sugestaoTimerCount, setSugestaoTimerCount] = React.useState(0)
    const agendarSugestaoTimer = useCallback(() => {
        setSugestaoTimerCount(c => c + 1)
    }, [])
    const [confirmAction, setConfirmAction] = React.useState<{ message: string; onConfirm: () => void } | null>(null)
    const externalUpdateRef = React.useRef(false)
    const contentVersionRef = React.useRef<Record<string, number>>({})

    /* ── Timer state ── */
    const [tempoLimite, setTempoLimite] = React.useState<number>(15)
    const [segundosDecorridos, setSegundosDecorridos] = React.useState<number>(0)
    const [cronometroAtivo, setCronometroAtivo] = React.useState<boolean>(false)
    const [mostrarSetupRelogio, setMostrarSetupRelogio] = React.useState<boolean>(false)
    const [relogioExiting, setRelogioExiting] = React.useState<boolean>(false)
    const [isPaused, setIsPaused] = React.useState<boolean>(false)
    const [hoverTimer, setHoverTimer] = React.useState<boolean>(false)
    const [mostrarBurocracia, setMostrarBurocracia] = React.useState<boolean>(false)
    const [tempoBurocracia, setTempoBurocracia] = React.useState<number>(15)
    const [progressoVertical, setProgressoVertical] = React.useState<boolean>(true)
    const [shakeTimeCount, setShakeTimeCount] = React.useState<number>(0)
    const [shakeProgressCount, setShakeProgressCount] = React.useState<number>(0)
    const [arquivadoManualmente, setArquivadoManualmente] = React.useState<boolean>(false)
    const ultimoPercentualRef = React.useRef<number>(0)
    const ultimaSecaoRef = React.useRef<string>("S")
    const momentoInicioRef = React.useRef<number>(0)
    const segundosAcumuladosRef = React.useRef<number>(0)
    const relogioRef = React.useRef<SVGSVGElement>(null)

    /* ── Stable content hash for save effect ── */
    const sectionsHash = useMemo(() => JSON.stringify(sections.map(s => ({ c: s.content, e: s.enabled }))), [sections])
    const contentHash = plaintext ? `pt||${plainTextContent}` : title + "||" + sectionsHash

    /* ── Bump editor versions on external paste/load ── */
    const bumpAllVersions = useCallback(() => {
        const ids = ["dados_base", "lista_problemas", "subjetivo", "objetivo", "avaliacao", "plano"]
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
        const brilho: React.CSSProperties = progressoVertical
            ? { background: `linear-gradient(180deg, transparent 35%, ${alfa(cor, 90)} 50%, transparent 65%)`, backgroundSize: "100% 220%", backgroundRepeat: "no-repeat" }
            : { background: `linear-gradient(90deg, transparent 35%, ${alfa(cor, 90)} 50%, transparent 65%)`, backgroundSize: "220% 100%", backgroundRepeat: "no-repeat" }
        return (
            <div className={classes} style={progressoVertical
                ? { position: "absolute", top: 0, left: 0, width: "100%", height: `${tamanho}%`, background: fundo, transition: "height 0.25s linear, background 0.3s", pointerEvents: "none", zIndex: 0 }
                : { position: "absolute", top: 0, left: 0, height: "100%", width: `${tamanho}%`, background: fundo, transition: "width 0.25s linear, background 0.3s", pointerEvents: "none", zIndex: 0 }}>
                {!concluido && <div className="gas-progress-edge" style={borda} />}
                {!concluido && <div className="gas-progress-shimmer" style={brilho} />}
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

    /* ── Companion output append ── */
    const handleAppendOutput = useCallback((companionId: string, groupId: string, targetSection: string) => {
        const ref = companionRefs.current[companionId]
        if (!ref) return
        const text = ref.getOutput(groupId)
        if (!text) return
        externalUpdateRef.current = true
        if (plaintext) {
            plainTextVersionRef.current++
            setPlainTextContent(prev => {
                const sep = prev && !prev.endsWith("\n") ? "\n" : ""
                return prev + sep + text
            })
        } else if (targetSection === "objetivo") {
            contentVersionRef.current[targetSection] = (contentVersionRef.current[targetSection] || 0) + 1
            setSections(prev => prev.map(s => {
                if (s.id !== targetSection) return s
                const objetivo = parseObjetivo(s.content)
                if (companionId === "puericultura") {
                    const merged = [objetivo.crescimentoDesenvolvimento.trim(), text.trim()].filter(Boolean).join("\n\n")
                    return { ...s, content: compositarObjetivo({ ...objetivo, crescimentoDesenvolvimento: merged }) }
                }
                const outros = [objetivo.exameFisico.outros.trim(), text.trim()].filter(Boolean).join("\n")
                return { ...s, content: compositarObjetivo({ ...objetivo, exameFisico: { ...objetivo.exameFisico, outros } }) }
            }))
        } else {
            contentVersionRef.current[targetSection] = (contentVersionRef.current[targetSection] || 0) + 1
            setSections(prev => prev.map(s => {
                if (s.id !== targetSection) return s
                const sep = s.content && !s.content.endsWith("\n") ? "\n" : ""
                return { ...s, content: s.content + sep + text }
            }))
        }
        if (edicaoIniciadaRef.current === null) {
            edicaoIniciadaRef.current = Date.now()
            setEdicaoIniciada(true)
        }
        const sectionLabel = plaintext ? "texto" : (SECTION_META.find(m => m.id === targetSection)?.title || targetSection)
        setCompanionToast(`Adicionado a ${sectionLabel}`)
    }, [plaintext])

    const [copiado, setCopiado] = React.useState<string | null>(null)
    const copiedTimerRef = React.useRef<number | null>(null)
    const copiarTexto = React.useCallback((texto: string, chave: string) => {
        void (async () => {
            const ok = await escreverClipboard(texto)
            if (!ok) return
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
                externalUpdateRef.current = true
                contentVersionRef.current[sectionId] = (contentVersionRef.current[sectionId] || 0) + 1
                setSections(prev => prev.map(s => s.id === sectionId ? { ...s, content: "" } : s))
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
    }, [sections])

    React.useEffect(() => {
        if (!companionToast) return
        const t = setTimeout(() => setCompanionToast(null), 2000)
        return () => clearTimeout(t)
    }, [companionToast])

    /* ── Auth modal ── */
    const usuarioTesteDigitado = ehUsuarioTeste(inputUsername)
    const entrar = () => {
        const n = inputUsername.trim()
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
            setAuthError("A senha deve ter pelo menos 6 caracteres")
            return
        }
        setAuthLoading(true)
        authenticateWithUsername(n, p).then(
            () => { setUsername(n) },
            err => { setAuthError(err instanceof Error ? err.message : "Erro ao autenticar"); setAuthLoading(false) },
        )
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
    async function load() {
        if (!username) return
        if (ehUsuarioTeste(username)) {
            initialContentRef.current = "\x00"
            return
        }
        const { data } = await supabase
            .from("pages")
            .select("*")
            .eq("id", username)
            .maybeSingle()
        if (data?.plaintext && data.content) {
            setPlaintext(true)
            setPlainTextContent(data.content)
            initialContentRef.current = "\x00" + data.content
            externalUpdateRef.current = true
            plainTextVersionRef.current++
        } else if (data?.content) {
            const cleaned = limparTextoInvisivel(data.content)
            const parsed = parseSections(cleaned)
            setTitle(parsed.title)
            setSections(parsed.sections)
            initialContentRef.current = cleaned
            externalUpdateRef.current = true
            bumpAllVersions()
        } else {
            initialContentRef.current = "\x00"
        }
    }

    React.useEffect(() => {
        if (!username) return
        load().then(() => { setAuthLoading(false); setShowUsernameInput(false) })

        /* ── Assign context methods (so Plasmic HOCs & external events work) ── */
        editor.copiar = () => {
            const textoLimpo = plaintext ? limparTextoInvisivel(plainTextContent) : limparTextoInvisivel(mergeSections(title, sections))
            navigator.clipboard.writeText(textoLimpo)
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
            if (active instanceof HTMLElement && active.closest('input, textarea, select, [contenteditable="true"]')) return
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

    /* Debounced save */
    React.useEffect(() => {
        if (initialContentRef.current === null || !username || ehUsuarioTeste(username)) return
        const conteudoSalvar = plaintext ? limparTextoInvisivel(plainTextContent) : limparTextoInvisivel(mergeSections(title, sections))
        if (conteudoSalvar === initialContentRef.current) return
        setShowSavePopup(false)
        const timeout = setTimeout(async () => {
            const { data: { user } } = await supabase.auth.getUser()
            const { error: saveError } = await supabase.from("pages").upsert({
                id: username,
                content: conteudoSalvar,
                updated_at: new Date(),
                plaintext,
                ...(user ? { auth_id: user.id } : {}),
            })
            if (saveError) return
            initialContentRef.current = conteudoSalvar
            const agora = new Date()
            setSaveTime(`${String(agora.getHours()).padStart(2, "0")}:${String(agora.getMinutes()).padStart(2, "0")}`)
            setSaveTick(t => t + 1)
        }, 800)
        return () => clearTimeout(timeout)
    }, [contentHash, username]) // eslint-disable-line react-hooks/exhaustive-deps

    React.useEffect(() => {
        if (!saveTime) return
        setShowSavePopup(true)
    }, [saveTick]) // eslint-disable-line react-hooks/exhaustive-deps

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
        copiar: () => {
            const textoLimpo = limparTextoInvisivel(mergeSections(title, sections))
            navigator.clipboard.writeText(textoLimpo)
        },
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
        const target = e.target instanceof HTMLElement ? e.target : null
        /* `isContentEditable` cobre tanto contentEditable="true" quanto
           "plaintext-only" (o CaixaParagrafos); antes o seletor só pegava
           "true" e o Ctrl/Cmd+V dentro da seção abria o "substituir tudo". */
        if (target?.isContentEditable) return
        if (target?.closest('input, textarea, select')) return
        e.preventDefault()
        const text = limparTextoInvisivel(e.clipboardData.getData("text/plain"))
        const doPaste = () => {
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
        }
        requestConfirm("deseja substituir o conteúdo atual pelo texto copiado?", doPaste)
    }, [bumpAllVersions, requestConfirm, plaintext])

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

    const iniciarArrastoPonteiro = (e: React.MouseEvent) => {
        tratarMovimentoPonteiro(e.clientX, e.clientY)
        const mover = (ev: MouseEvent) => tratarMovimentoPonteiro(ev.clientX, ev.clientY)
        const soltar = () => { window.removeEventListener("mousemove", mover); window.removeEventListener("mouseup", soltar) }
        window.addEventListener("mousemove", mover)
        window.addEventListener("mouseup", soltar)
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

    React.useEffect(() => {
        if (!cronometroAtivo || isPaused || arquivadoManualmente || totalSegundosLimite <= 0) return
        const p = Math.floor((segundosDecorridos / totalSegundosLimite) * 10)
        if (p > ultimoPercentualRef.current && p <= 10 && p > 0) { ultimoPercentualRef.current = p; setShakeTimeCount(c => c + 1) }
        if (secaoAtual !== ultimaSecaoRef.current) { ultimaSecaoRef.current = secaoAtual; setShakeProgressCount(c => c + 1) }
    }, [segundosDecorridos, cronometroAtivo, isPaused, secaoAtual, totalSegundosLimite, arquivadoManualmente])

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
        segundosAcumuladosRef.current = 0; ultimoPercentualRef.current = 0; ultimaSecaoRef.current = "S"
        setShakeTimeCount(0); setShakeProgressCount(0); momentoInicioRef.current = Date.now()
        setCronometroAtivo(true); setIsPaused(false)
    }

    const fecharCronometroCompleto = () => {
        setCronometroAtivo(false); setIsPaused(false); setArquivadoManualmente(false); setSegundosDecorridos(0)
        segundosAcumuladosRef.current = 0; ultimoPercentualRef.current = 0; ultimaSecaoRef.current = "S"
        setShakeTimeCount(0); setShakeProgressCount(0); setMostrarSetupRelogio(false)
    }

    const limparTudo = () => {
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

    const exibirControlesPainel = hoverTimer || isPaused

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
    /* ── Structured form sections (Dados base, Lista de problemas) ── */
    const handleDadosBaseChange = useCallback((linha: string) => {
        setSections(prev => prev.map(s => (s.id === "dados_base" ? { ...s, content: linha } : s)))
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
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [plaintext])

    const handleArrumadorInserir = useCallback((texto: string) => {
        substituirConteudo(texto)
        setTitle("Consulta Agendada")
        setArrumadorAberto(false)
    }, [substituirConteudo])

    /* ── Botão "colar" ── */
    const colarDoClipboard = useCallback(async () => {
        const texto = await lerClipboard()
        if (texto === null) {
            setCompanionToast(AVISO_CLIPBOARD_BLOQUEADO)
            return
        }
        requestConfirm("deseja substituir o conteúdo atual pelo texto copiado?", () => {
            substituirConteudo(texto)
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
            <div key={s.id} style={{ width: "100%", minWidth: 0, boxSizing: "border-box", marginBottom: "8px", borderRadius: "10px", position: "relative", background: meta.bg, border: `1px solid ${meta.border}`, boxShadow: sectionProgress > 0 ? `0 0 0 2px ${meta.color}99, 0 0 24px ${meta.color}44` : undefined, opacity: secaoPendente ? 0.8 : 1, transition: "background 0.3s, border-color 0.3s, box-shadow 0.3s, opacity 0.3s" }}>
                {cronometroAtivo && !arquivadoManualmente && s.id === idSecaoAtiva && shakeProgressCount > 0 && (
                    <div key={`gas-flash-${shakeProgressCount}`} className="gas-flash" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: "10px", background: meta.color, pointerEvents: "none", zIndex: 4 }} />
                )}
                {/* ── Section Header (sticky) ── */}
                <div ref={observeStickySentinel} className="bloco-sticky-sentinel" />
                <div className="bloco-sticky-head" style={{ position: "sticky", top: 0, zIndex: 2, background: "var(--editor-bg)", borderRadius: "10px 10px 0 0" }}>
                    <div style={{ display: "flex", alignItems: "center", minWidth: 0, boxSizing: "border-box", gap: "6px", padding: "6px 8px 6px 12px", transition: "background-color 0.2s ease", userSelect: "none", background: meta.bg, borderRadius: "10px 10px 0 0" }}>
                        <button type="button" aria-expanded={s.enabled && !s.collapsed} aria-label={`${s.collapsed ? "Expandir" : "Recolher"} seção ${meta.label || s.title}`} onClick={() => toggleCollapse(s.id)} style={{ display: "flex", alignItems: "center", minWidth: 0, flex: "1 1 auto", gap: "6px", minHeight: "40px", padding: "0 4px", border: 0, background: "transparent", font: "inherit", textAlign: "left", cursor: "pointer" }}>
                            <span style={{ fontWeight: 800, color: meta.color, fontSize: "13px", fontFamily: 'var(--font-sans)', width: "16px", flexShrink: 0, textAlign: "center" }}>{meta.letter}</span>
                            <span className="bloco-section-title" style={{ flex: "1 1 0%", minWidth: 0, overflowWrap: "anywhere", fontWeight: 600, fontSize: "16px", color: "var(--editor-text)" }}>{meta.label || s.title}</span>
                        </button>

                        {/* Right-side controls */}
                        <div style={{ display: "flex", alignItems: "center", flexShrink: 0, gap: "4px", marginLeft: "auto" }}>
                            {/* Objetivo toggle inside chip */}
                            {s.id === "objetivo" && (
                                <button type="button" role="switch" aria-checked={s.enabled} aria-label="Ativar seção Objetivo" onClick={toggleObjetivo} style={{ width: "44px", height: "28px", padding: 0, border: 0, borderRadius: "999px", background: s.enabled ? meta.color : "var(--fill-muted)", cursor: "pointer", position: "relative", transition: "background-color 0.2s ease", flexShrink: 0 }}>
                                    <span aria-hidden="true" style={{ width: "18px", height: "18px", borderRadius: "50%", background: "var(--text-on-accent)", position: "absolute", top: "5px", left: s.enabled ? "21px" : "5px", transition: "left 0.2s ease", boxShadow: "0 1px 3px rgba(0,0,0,0.15)" }} />
                                </button>
                            )}

                            {/* Copy section button */}
                            {s.enabled && (
                                <button className="bloco-icon-btn" onClick={e => { e.stopPropagation(); copiarTexto(`## ${s.title}${s.content.trim() ? `\n${s.content.trim()}` : ""}`, s.id) }} title={copiado === s.id ? "copiado" : "copiar seção"} aria-label={`copiar seção ${s.title}`} style={{ width: "20px", height: "20px", flexShrink: 0, borderRadius: "4px", border: "none", background: "transparent", color: copiado === s.id ? "var(--ok)" : "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, opacity: 0.75 }}>
                                    {copiado === s.id ? <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg> : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>}
                                </button>
                            )}

                            <button className="bloco-icon-btn" onClick={e => { e.stopPropagation(); clearSection(s.id) }} style={{ width: "20px", height: "20px", flexShrink: 0, borderRadius: "4px", border: "none", background: "transparent", color: "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, opacity: 0.65 }} title={`limpar somente a seção ${s.title}`} aria-label={`limpar somente a seção ${s.title}`}>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg>
                            </button>

                        </div>
                    </div>
                </div>

                {/* ── Section Body (white card inside color-coded card) ── */}
                {s.enabled && !s.collapsed && (
                    <div className={classeSecao} style={{ margin: "0 12px 10px 12px", background: preenchimentoSecao > 0 ? "transparent" : "var(--editor-bg)", borderRadius: "8px", border: "1px solid var(--editor-border)", padding: meta.formulario ? "4px 14px 0 14px" : "12px 14px", position: "relative", overflow: "hidden", transition: "background 0.3s, border-color 0.3s" }}>
                        {preenchimentoSecao > 0 && cronometroAtivo && !arquivadoManualmente && meta.formulario !== "dados_base" && meta.formulario !== "lista_problemas" && (
                            renderProgressFill(meta.color, preenchimentoSecao, progressoUrgente, secaoConcluida)
                        )}
                        {meta.formulario ? (
                            <div style={{ position: "relative", zIndex: 1 }}>
                                {meta.formulario === "dados_base" ? (
                                    <DadosBaseForm key={`${s.id}-${contentVersionRef.current[s.id] || 0}`} value={s.content} onChange={handleDadosBaseChange} idade={contextoPaciente.idade} onSexoChange={handleSexoChange} expandirNaoVazios={contentVersionRef.current[s.id] || 0} recolherCampos={recolherGruposTrigger || undefined} />
                                ) : meta.formulario === "lista_problemas" ? (
                                    <ListaProblemasForm key={`${s.id}-${contentVersionRef.current[s.id] || 0}`} value={s.content} onChange={handleListaProblemasChange} onSendToAssessment={enviarListaProblemasParaAvaliacao} />
                                ) : meta.formulario === "subjetivo" ? (
                                    <SubjetivoForm key={`${s.id}-${contentVersionRef.current[s.id] || 0}`} value={s.content} onChange={handleSubjetivoChange} onMotivoBlur={sugerirTimerAoSairDoMotivo} />
                                ) : (
                                    <ObjetivoForm key={`${s.id}-${contentVersionRef.current[s.id] || 0}`} value={s.content} onChange={handleObjetivoChange} idade={contextoPaciente.idade} mostrarPrenatal={contextoPaciente.sexo === "F" && contextoPaciente.idade !== null && contextoPaciente.idade > 14} mostrarPuericultura={mostrarCrescimentoDesenvolvimento} expandirNaoVazios={contentVersionRef.current[s.id] || 0} recolherCampos={recolherGruposTrigger || undefined} />
                                )}
                            </div>
                        ) : (
                            /* Avaliação e Plano são as únicas seções sem formulário
                               próprio: viram blocos com espaçamento entre parágrafos. */
                            <CaixaParagrafos
                                key={`${s.id}-${contentVersionRef.current[s.id] || 0}`}
                                value={s.content}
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
            <div onClick={() => setIsOverlay(false)} style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)", zIndex: 9998 }} />,
            document.body
        )}
        <div className="framer-editor-container" style={{ ...(isOverlay ? { position: "fixed", top: "16px", left: "16px", right: "16px", bottom: "16px", width: "auto", height: "auto", zIndex: 9999, borderRadius: "16px", boxShadow: "0 25px 60px rgba(0,0,0,0.4)" } : { width: "100%", height: "100%", borderRadius: "10px" }), boxSizing: "border-box", overflow: "hidden", position: isOverlay ? "fixed" : "relative", overflowX: "hidden" }}>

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
                @keyframes gasPopIn { 0% { transform: scale(0.7) translateY(8px); opacity: 0; } 100% { transform: scale(1) translateY(0); opacity: 1; } }
                /* Scrim dos popups vermelhos: desfoca e escurece tudo atrás do popup. */
                .gas-popup-scrim { animation: gasScrimIn 0.18s ease-out; }
                @keyframes gasScrimIn { 0% { opacity: 0; } 100% { opacity: 1; } }
                .framer-timer-entrance { animation: gasPopIn 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
                @keyframes gasFadeOut { 0% { opacity: 1; transform: scale(1) translateY(0); } 100% { opacity: 0; transform: scale(0.95) translateY(8px); } }
                .framer-timer-exit { animation: gasFadeOut 0.2s cubic-bezier(0.25, 1, 0.5, 1) forwards !important; }
                @keyframes gasAmplifiedShake { 0%, 100% { transform: scale(1) rotate(0deg); } 12%, 36%, 60% { transform: scale(1.16) rotate(-6deg); } 24%, 48%, 72% { transform: scale(1.16) rotate(6deg); } 80% { transform: scale(1.04) rotate(-2deg); } 90% { transform: scale(1.01) rotate(1deg); } }
                .gas-soap-heavy-trigger { animation: gasAmplifiedShake 0.95s cubic-bezier(0.25, 1, 0.5, 1) forwards; transform-origin: center center; }
                @keyframes gasPlayPulse { 0%, 100% { opacity: 0.35; transform: scale(1); } 50% { opacity: 1; transform: scale(1.12); } }
                .gas-play-pulse-btn { animation: gasPlayPulse 1.4s ease-in-out infinite; }
                @keyframes gasSlowCriticalBlink { 0%, 100% { opacity: 0.3; transform: scale(1); } 50% { opacity: 1; transform: scale(1.12); } }
                .gas-critical-svg-pulse { animation: gasSlowCriticalBlink 2.4s ease-in-out infinite; transform-origin: center center; display: inline-block; }
                @keyframes gasFlash { 0% { opacity: 0.4; } 100% { opacity: 0; } }
                .gas-flash { animation: gasFlash 0.6s ease-out forwards; }
                /* Progress fill: a flat wash with a colored leading edge and shimmer. */
                @keyframes gasProgressEdgeY { 0%, 100% { transform: translateY(-2px); opacity: 0.65; } 50% { transform: translateY(2px); opacity: 1; } }
                @keyframes gasProgressEdgeX { 0%, 100% { transform: translateX(-2px); opacity: 0.65; } 50% { transform: translateX(2px); opacity: 1; } }
                @keyframes gasProgressShimmerY { 0% { background-position: 0 -120%; } 100% { background-position: 0 120%; } }
                @keyframes gasProgressShimmerX { 0% { background-position: -120% 0; } 100% { background-position: 120% 0; } }
                .gas-progress-edge { position: absolute; pointer-events: none; }
                .gas-progress-vertical .gas-progress-edge { left: 0; bottom: -1px; width: 100%; height: 10px; animation: gasProgressEdgeY 2s ease-in-out infinite; }
                .gas-progress-horizontal .gas-progress-edge { top: 0; right: -1px; height: 100%; width: 10px; animation: gasProgressEdgeX 2s ease-in-out infinite; }
                .gas-progress-shimmer { position: absolute; inset: 0; pointer-events: none; animation: gasProgressShimmerY 2.6s linear infinite; }
                .gas-progress-horizontal .gas-progress-shimmer { animation-name: gasProgressShimmerX; }
                .gas-progress-urgente .gas-progress-edge { animation-duration: 0.7s; }
                .gas-progress-urgente .gas-progress-shimmer { animation-duration: 0.9s; }
                .gas-soap-track { height: 2px; background: rgba(120,113,108,0.16); border-radius: 1px; align-self: center; position: relative; overflow: hidden; transition: width 0.4s cubic-bezier(0.25,1,0.5,1), opacity 0.4s ease; }
                .gas-hover-btn { display: flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 4px; cursor: pointer; transition: background 0.2s, transform 0.1s; font-size: 8px; border: none; }
                .gas-hover-btn:active { transform: scale(0.85); }
                .gas-hover-btn:hover { transform: scale(1.12); }
                .gas-scale-hover { transition: transform 0.2s ease-in-out, background 0.2s, opacity 0.2s, box-shadow 0.2s; }
                .gas-scale-hover:hover:not(:disabled) { transform: scale(1.05); }
                .gas-scale-hover:active:not(:disabled) { transform: scale(0.95); }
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
                    .gas-responsive-footer-bar { display: grid; grid-template-columns: auto 1fr; gap: 10px 0px; padding: 12px; }
                    .gas-order-progress { grid-row: 1; grid-column: span 2; justify-self: start; width: max-content !important; }
                    .gas-order-time { grid-row: 2; grid-column: 1; justify-self: start; width: max-content; }
                    .gas-order-chars { grid-row: 2; grid-column: 2; justify-self: end; margin-left: 0 !important; }
                }

                /* Dashboard columns: the left one is narrower (structured data),
                   the right one takes the rest (free-text SOAP + companions). */
                .bloco-colunas { display: grid; grid-template-columns: minmax(260px, 400px) minmax(0, 1fr); gap: 0 16px; align-items: start; }
                .bloco-coluna { min-width: 0; }
                .bloco-coluna-esq { position: sticky; top: 0; align-self: start; padding-right: 4px; overflow-x: clip; }
                @media (max-width: 900px) {
                    .bloco-colunas { grid-template-columns: minmax(0, 1fr); gap: 0; }
                    .bloco-coluna-esq { position: static; padding-right: 0; }
                }

                .bloco-plaintext-editor { font-family: var(--font-sans); font-weight: 400; width: 100%; min-height: 200px; font-size: 15px; line-height: 1.5; color: var(--editor-text); outline: none; white-space: pre-wrap; word-break: break-word; overflow-wrap: anywhere; padding: 2px 0 16px 0; overflow-x: hidden; }
                .bloco-plaintext-editor:empty:before { content: attr(data-placeholder); color: var(--editor-placeholder); font-style: italic; pointer-events: none; }
                .bloco-plaintext-editor div { margin-bottom: 4px; color: var(--editor-text) !important; }
                .bloco-plaintext-editor div:empty { height: 1em; }
                .gas-plaintext-concluido,
                .gas-plaintext-concluido div { color: var(--editor-text) !important; }

                .bloco-icon-btn { transition: background 0.15s, color 0.15s, opacity 0.15s, transform 0.1s; }
                .bloco-icon-btn:hover { background: var(--meta-bg) !important; color: var(--editor-text) !important; opacity: 1 !important; }
                .bloco-icon-btn:active { transform: scale(0.9); }
                .bloco-section-title { font-family: var(--font-display); }
                .bloco-save-chip:hover .bloco-save-time { opacity: 1 !important; max-width: 200px !important; }
                @keyframes bloco-spin { to { transform: rotate(360deg) } }
                .bloco-spinner { animation: bloco-spin 0.7s linear infinite; }
            `}</style>

            {/* ── USERNAME MODAL ── */}
            {showUsernameInput && (
                <div className="framer-timer-entrance gas-ui-blockout" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(8px)", zIndex: 30, display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box" }}>
                    <div style={{ background: "var(--editor-bg)", border: "1px solid var(--editor-border)", borderRadius: "20px", padding: "24px", width: "280px", maxWidth: "90vw", boxShadow: "0 10px 40px rgba(0,0,0,0.2)", boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
                        <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--editor-text)", marginBottom: "16px", fontFamily: 'var(--font-sans)' }}>entre ou crie sua conta</div>
                        <input ref={usernameInputRef} type="text" placeholder="usuário" value={inputUsername} onChange={e => setInputUsername(e.target.value)} autoFocus onKeyDown={e => { if (e.key === "Enter") focarSenha() }} style={{ width: "100%", padding: "10px 12px", borderRadius: "12px", border: "1px solid var(--editor-border)", background: "var(--editor-bg)", color: "var(--editor-text)", fontSize: "13px", fontFamily: 'var(--font-sans)', outline: "none", marginBottom: "10px", boxSizing: "border-box" }} />
                        {usuarioTesteDigitado ? null : (
                        <input data-auth-pw type="password" placeholder="senha" value={inputPassword} onChange={e => { setInputPassword(e.target.value); if (authError) setAuthError(null) }} onKeyDown={e => { if (e.key === "Enter") entrarComEnter() }} style={{ width: "100%", padding: "10px 12px", borderRadius: "12px", border: authError ? "1px solid var(--danger)" : "1px solid var(--editor-border)", background: "var(--editor-bg)", color: "var(--editor-text)", fontSize: "13px", fontFamily: 'var(--font-sans)', outline: "none", marginBottom: "12px", boxSizing: "border-box" }} />
                        )}
                        {authError && <div style={{ fontSize: "11px", color: "var(--danger)", marginBottom: "10px", fontFamily: 'var(--font-sans)' }}>{authError}</div>}
                        <button data-auth-btn className="gas-scale-hover" disabled={!inputUsername.trim() || (!usuarioTesteDigitado && !inputPassword.trim()) || authLoading} onClick={entrar} style={{ width: "100%", padding: "10px", borderRadius: "12px", border: "none", background: inputUsername.trim() && (inputPassword.trim() || usuarioTesteDigitado) ? "var(--accent)" : "rgba(120,113,108,0.2)", color: inputUsername.trim() && (inputPassword.trim() || usuarioTesteDigitado) ? "var(--text-on-accent)" : "var(--meta-text)", fontSize: "13px", fontWeight: 600, cursor: inputUsername.trim() && (inputPassword.trim() || usuarioTesteDigitado) ? "pointer" : "not-allowed", fontFamily: 'var(--font-sans)', boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>{authLoading ? <svg className="bloco-spinner" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M21 12a9 9 0 11-6.219-8.56"/></svg> : "acessar"}</button>
        </div>
    </div>
            )}

            {/* ── TIMER SETUP POPUP ── */}
            {mostrarSetupRelogio && (
                <>
                    <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 19, background: "transparent", pointerEvents: "auto" }} onClick={() => { setRelogioExiting(true); setPopupDispensado(true) }} />
                    <div className={`framer-timer-entrance gas-ui-blockout ${relogioExiting ? "framer-timer-exit" : ""}`} onAnimationEnd={() => { if (relogioExiting) { setMostrarSetupRelogio(false); setRelogioExiting(false) } }} style={{ position: "absolute", bottom: "16px", left: "16px", background: bgDinamicoPopup, backdropFilter: "blur(12px)", border: `1px solid ${borderDinamicaPopup}`, borderRadius: "12px", padding: "14px", zIndex: 20, fontFamily: 'var(--font-sans)', display: "flex", flexDirection: "column", alignItems: "center", boxShadow: "0 10px 30px rgba(0,0,0,0.08)", width: "160px" }}>
                        <div style={{ display: "flex", width: "100%", justifyContent: "center", alignItems: "center", marginBottom: "10px", position: "relative" }}>
                            <span style={{ fontSize: "9px", fontWeight: 700, color: corDinamicaPopup, letterSpacing: "0.8px" }}>TEMPO</span>
                            <button className="gas-scale-hover" onClick={() => setProgressoVertical(v => !v)} title={progressoVertical ? "Progresso vertical (cima → baixo)" : "Progresso horizontal (esquerda → direita)"} style={{ position: "absolute", top: "0px", right: "0px", background: progressoVertical ? corDinamicaPopup : "rgba(120,113,108,0.12)", border: "none", borderRadius: "5px", padding: "3px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: progressoVertical ? "var(--text-on-accent)" : corDinamicaPopup }}>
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
                        <svg ref={relogioRef} onMouseDown={iniciarArrastoPonteiro} style={{ width: "84px", height: "84px", cursor: "ew-resize", overflow: "visible" }}>
                            <circle cx="42" cy="42" r="38" fill="rgba(255,255,255,0.4)" stroke="rgba(120,113,108,0.2)" strokeWidth="1.5" />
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
                            <button className="gas-scale-hover" onClick={() => setTempoLimite(p => Math.max(1, p - 5))} style={{ background: "rgba(120,113,108,0.12)", border: "none", color: corDinamicaPopup, borderRadius: "5px", padding: "3px 7px", fontSize: "10px", fontWeight: 700, cursor: "pointer" }}>-5</button>
                            <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--editor-text)", display: "flex", alignItems: "baseline", gap: "2px" }}>
                                {tempoLimite}<span style={{ fontSize: "10px", fontWeight: 500, color: "var(--meta-text)" }}>minutos</span>
                            </div>
                            <button className="gas-scale-hover" onClick={() => setTempoLimite(p => Math.min(60, p + 5))} style={{ background: "rgba(120,113,108,0.12)", border: "none", color: corDinamicaPopup, borderRadius: "5px", padding: "3px 7px", fontSize: "10px", fontWeight: 700, cursor: "pointer" }}>+5</button>
                        </div>
                        <div style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px", marginTop: "8px" }}>
                            <span style={{ fontSize: "9px", fontWeight: 600, color: "var(--meta-text)", letterSpacing: "0.5px" }}>burocracia</span>
                            <button className="gas-scale-hover" onClick={() => setMostrarBurocracia(!mostrarBurocracia)} style={{ width: "36px", height: "20px", borderRadius: "10px", background: mostrarBurocracia ? corDinamicaPopup : "rgba(120,113,108,0.2)", border: "none", cursor: "pointer", position: "relative", transition: "background 0.2s, transform 0.2s ease-in-out" }}>
                                <div style={{ width: "16px", height: "16px", borderRadius: "50%", background: "var(--text-on-accent)", position: "absolute", top: "2px", left: mostrarBurocracia ? "18px" : "2px", transition: "left 0.2s" }} />
                            </button>
                        </div>
                        {mostrarBurocracia && (
                            <div style={{ width: "100%", marginBottom: "8px", display: "flex", alignItems: "center", gap: "4px" }}>
                                <input type="number" value={tempoBurocracia} onChange={e => setTempoBurocracia(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} onWheel={e => e.currentTarget.blur()} style={{ width: "50px", padding: "6px 8px", borderRadius: "5px", border: "1px solid var(--editor-border)", background: "var(--editor-bg)", color: "var(--editor-text)", fontSize: "11px", fontFamily: 'var(--font-sans)', outline: "none", textAlign: "center" }} />
                                <span style={{ fontSize: "11px", fontWeight: 500, color: "var(--meta-text)" }}>min</span>
                            </div>
                        )}
                        <button className="gas-scale-hover" onClick={dispararCronometroAtivo} style={{ width: "100%", background: corDinamicaPopup, color: "var(--text-on-accent)", border: "none", borderRadius: "6px", padding: "6px 0", fontSize: "11px", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "4px", boxShadow: "0 2px 6px rgba(0,0,0,0.06)" }}>
                            <span>▶</span> Iniciar {tempoLimite + (mostrarBurocracia ? tempoBurocracia : 0)} min.
                        </button>
                    </div>
                </>
            )}

            {/* ── TIMER SUGGESTION POPUP ── */}
            {mostrarPopupSugestao && (
                <>
                    <div className="gas-popup-scrim" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 19, background: "rgba(0,0,0,0.38)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", pointerEvents: "auto" }} onClick={() => { setMostrarPopupSugestao(false); setPopupDispensado(true) }} />
                    <div className="framer-timer-entrance gas-ui-blockout" style={{ position: "absolute", bottom: "16px", left: "16px", background: "var(--editor-bg)", backdropFilter: "blur(12px)", border: "1px solid rgba(239,68,68,0.42)", borderRadius: "12px", padding: "14px 12px", zIndex: 20, fontFamily: 'var(--font-sans)', display: "flex", flexDirection: "column", boxShadow: "0 12px 36px rgba(0,0,0,0.22)", boxSizing: "border-box" }}>
                        <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--danger)", lineHeight: "1.4", marginBottom: "12px", textAlign: "center" }}>deseja iniciar o cronômetro para este atendimento?</div>
                        <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
                            <button className="gas-scale-hover" onClick={() => { setMostrarPopupSugestao(false); timer.ativarCronometro() }} style={{ background: "var(--danger)", color: "var(--text-on-accent)", border: "none", borderRadius: "6px", padding: "6px 16px", fontSize: "11px", fontWeight: 700, cursor: "pointer", fontFamily: 'var(--font-sans)' }}>Sim</button>
                            <button className="gas-scale-hover" onClick={() => { setMostrarPopupSugestao(false); setPopupDispensado(true) }} style={{ background: "rgba(120,113,108,0.12)", color: "var(--danger)", border: "none", borderRadius: "6px", padding: "6px 16px", fontSize: "11px", fontWeight: 700, cursor: "pointer", fontFamily: 'var(--font-sans)' }}>Não</button>
                        </div>
                    </div>
                </>
            )}

            {popupMaiusculos && (
                <>
                    <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 24 }} onClick={fecharPopupMaiusculos} />
                    <div className="framer-timer-entrance gas-ui-blockout gas-maiusculo-card" style={{ position: "absolute", bottom: "56px", right: "16px", background: "var(--meta-bg)", backdropFilter: "blur(12px)", border: "1px solid var(--meta-border)", borderRadius: "12px", padding: "10px 12px", zIndex: 25, fontFamily: 'var(--font-sans)', display: "flex", flexDirection: "column", gap: "8px", boxShadow: "0 10px 30px rgba(0,0,0,0.1)", boxSizing: "border-box", maxWidth: "260px" }}>
                        <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--meta-text)", lineHeight: 1.4 }}>Copiar tudo em maiúsculas?</div>
                        <div style={{ display: "flex", alignItems: "center" }}>
                            <button className="gas-scale-hover" onClick={copiarTudoMaiusculo} title="copiar tudo em maiúsculas" style={{ background: "var(--accent)", color: "var(--text-on-accent)", border: "none", borderRadius: "6px", padding: "6px 12px", fontSize: "11px", fontWeight: 700, cursor: "pointer", fontFamily: 'var(--font-sans)', whiteSpace: "nowrap" }}>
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
                    <div className="gas-popup-scrim" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 101, background: "rgba(0,0,0,0.38)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }} onClick={() => setConfirmAction(null)} />
                    <div className="framer-timer-entrance gas-ui-blockout" style={{ position: "absolute", top: "16px", right: "16px", background: "var(--editor-bg)", backdropFilter: "blur(12px)", border: "1px solid rgba(239,68,68,0.42)", borderRadius: "12px", padding: "14px 12px", zIndex: 102, fontFamily: 'var(--font-sans)', display: "flex", flexDirection: "column", boxShadow: "0 12px 36px rgba(0,0,0,0.22)", boxSizing: "border-box" }}>
                        <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--danger)", lineHeight: "1.4", marginBottom: "12px", textAlign: "center", padding: "0 12px" }}>{confirmAction.message}</div>
                        <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
                            <button className="gas-scale-hover" onClick={() => { confirmAction.onConfirm(); setConfirmAction(null) }} style={{ background: "var(--danger)", color: "var(--text-on-accent)", border: "none", borderRadius: "6px", padding: "6px 16px", fontSize: "11px", fontWeight: 700, cursor: "pointer", fontFamily: 'var(--font-sans)' }}>Sim</button>
                            <button className="gas-scale-hover" onClick={() => setConfirmAction(null)} style={{ background: "var(--danger-soft)", color: "var(--danger)", border: "none", borderRadius: "6px", padding: "6px 16px", fontSize: "11px", fontWeight: 700, cursor: "pointer", fontFamily: 'var(--font-sans)' }}>Não</button>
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
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: "24px", fontWeight: 900, color: "var(--editor-text)", padding: 0, minWidth: "160px", flex: 1 }}>bloco de notas</div>
                    ) : (
                        <div aria-label="Tipo de consulta" style={{ display: "flex", alignItems: "center", gap: "2px", padding: "3px", borderRadius: "999px", border: "1px solid var(--editor-border)", background: "var(--meta-bg)", flexShrink: 0 }}>
                            <button type="button" onClick={() => setTitle("Consulta Agendada")} title="Consulta Agendada" aria-label="Consulta Agendada" style={{ width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center", border: "none", borderRadius: "50%", background: title === "Consulta Agendada" ? "var(--accent-soft)" : "transparent", color: title === "Consulta Agendada" ? "var(--accent)" : "var(--meta-text)", cursor: "pointer", padding: 0 }}>
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>
                            </button>
                            <button type="button" onClick={selecionarDemandaEspontanea} title="Demanda Espontânea" aria-label="Demanda Espontânea" style={{ width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center", border: "none", borderRadius: "50%", background: title === "Demanda Espontânea" ? "var(--accent-soft)" : "transparent", color: title === "Demanda Espontânea" ? "var(--accent)" : "var(--meta-text)", cursor: "pointer", padding: 0 }}>
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                            </button>
                        </div>
                    )}
                    {plaintext ? null : (
                        <input
                            type="text"
                            value={title}
                            onChange={e => setTitle(e.target.value)}
                            placeholder="título"
                            style={{ flex: 1, border: "none", background: "transparent", outline: "none", fontFamily: 'var(--font-display)', fontSize: "24px", fontWeight: 900, color: "var(--editor-text)", padding: 0, minWidth: "160px" }}
                        />
                    )}
                    <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end", gap: "8px" }}>
                    <button className="bloco-icon-btn" onClick={() => {
                        if (plaintext) {
                            const doToggle = () => {
                                const texto = plainTextContent.trim() ? limparTextoInvisivel(plainTextContent.trim()) : ""
                                /* Destructive: the raw text becomes Subjetivo and every
                                   previous section is dropped, so nothing survives the
                                   conversion to be resurrected on the way back. */
                                setPlaintext(false)
                                setPlainTextContent("")
                                setSections(createDefaultSections().map(s => (s.id === "subjetivo" ? { ...s, content: texto } : s)))
                                setTitle("")
                                setEdicaoIniciada(false)
                                edicaoIniciadaRef.current = null
                                resetAllCompanions()
                                definirSexoContexto("")
                                externalUpdateRef.current = true
                                bumpAllVersions()
                            }
                            if (plainTextContent.trim()) {
                                setConfirmAction({ message: "converter para seções? o texto vai inteiro para Subjetivo e o conteúdo atual das seções será descartado", onConfirm: doToggle })
                            } else {
                                doToggle()
                            }
                        } else {
                            setPlaintext(true)
                            const merged = sections.filter(s => s.enabled && s.content.trim()).map(s => s.content).join("\n\n")
                            setPlainTextContent(merged)
                            externalUpdateRef.current = true
                            plainTextVersionRef.current++
                        }
                    }} style={{ flexShrink: 0, height: "28px", borderRadius: "6px", border: `1px solid ${plaintext ? "var(--sec-subjetivo)" : "var(--meta-border)"}`, background: plaintext ? "color-mix(in srgb, var(--sec-subjetivo) 12%, transparent)" : "var(--meta-bg)", backdropFilter: "blur(4px)", color: plaintext ? "var(--sec-subjetivo)" : "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: "0 10px", fontSize: "11px", fontWeight: 600, fontFamily: 'var(--font-sans)', gap: "4px" }} title={plaintext ? "modo seções" : "modo texto"}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/></svg>
                        Texto corrido
                    </button>
                    <button className="bloco-icon-btn" onClick={copiarTudo} style={{ flexShrink: 0, width: "28px", height: "28px", borderRadius: "6px", border: "1px solid var(--meta-border)", background: "var(--meta-bg)", backdropFilter: "blur(4px)", color: copiado === "all" ? "var(--ok)" : "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }} title={copiado === "all" ? "copiado" : "copiar tudo"}>
                        {copiado === "all" ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg> : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>}
                    </button>
                    <button className="bloco-icon-btn" onClick={() => setArrumadorAberto(true)} style={{ flexShrink: 0, width: "28px", height: "28px", borderRadius: "6px", border: "1px solid var(--meta-border)", background: "var(--meta-bg)", backdropFilter: "blur(4px)", color: "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }} title="arrumar com IA">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z"/><path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7"/><path d="M14.5 17.5 4.5 15"/></svg>
                    </button>
                    <button className="bloco-icon-btn" onClick={() => { void colarDoClipboard() }} style={{ flexShrink: 0, width: "28px", height: "28px", borderRadius: "6px", border: "1px solid var(--meta-border)", background: "var(--meta-bg)", backdropFilter: "blur(4px)", color: "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }} title="colar">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>
                    </button>
                    <button className="bloco-icon-btn" onClick={() => requestConfirm("tem certeza que deseja limpar todo o conteúdo?", limparTudo)} style={{ flexShrink: 0, width: "28px", height: "28px", borderRadius: "6px", border: "1px solid var(--meta-border)", background: "var(--meta-bg)", backdropFilter: "blur(4px)", color: "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }} title="limpar">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>
                    </button>
                    <button className="bloco-icon-btn" onClick={() => setIsOverlay(prev => !prev)} style={{ flexShrink: 0, width: "28px", height: "28px", borderRadius: "6px", border: `1px solid ${isOverlay ? "var(--sec-subjetivo)" : "var(--meta-border)"}`, background: isOverlay ? "color-mix(in srgb, var(--sec-subjetivo) 12%, transparent)" : "var(--meta-bg)", backdropFilter: "blur(4px)", color: isOverlay ? "var(--sec-subjetivo)" : "var(--meta-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }} title={isOverlay ? "sair da tela cheia" : "tela cheia"}>
                        {isOverlay ? (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
                        ) : (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
                        )}
                    </button>
                    </div>
                </div>

                {/* ═══ Plaintext editor ═══ */}
                {plaintext && (
                    <div style={{ marginBottom: "8px", borderRadius: "10px", background: "var(--editor-bg)", border: "1px solid var(--editor-border)" }}>
                        <div style={{ position: "relative", overflow: "hidden", borderRadius: "10px", padding: "4px 14px 0 14px" }}>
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
                                suppressContentEditableWarning
                                data-placeholder="digite seu texto..."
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
            <div className="gas-responsive-footer-bar">
                {/* Time chip */}
                {cronometroAtivo ? (
                    <div key={`time-shake-${shakeTimeCount}`} onMouseEnter={() => setHoverTimer(true)} onMouseLeave={() => setHoverTimer(false)} className={`framer-timer-entrance gas-ui-blockout gas-order-time ${shakeTimeCount > 0 ? "gas-soap-heavy-trigger" : ""}`} style={{ background: chipBg, backdropFilter: "blur(6px)", padding: exibirControlesPainel ? "5px 8px 5px 10px" : "6px 10px", borderRadius: "6px", fontSize: "13px", fontFamily: 'var(--font-sans)', color: chipTextColor, border: `1px solid ${chipBorder}`, transition: "transform 0.25s", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px", pointerEvents: "auto", transform: hoverTimer ? "scale(1.1)" : "scale(1)" }}>
                        <span><span style={{ fontWeight: 700 }}>{textoCronometro}</span> <span style={{ fontWeight: 400, opacity: 0.85 }}>{textoLimiteCronometro}</span></span>
                        {exibirControlesPainel && (
                            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                                {secaoExtrapolada && !arquivadoManualmente ? (
                                    <button className="gas-hover-btn" onClick={e => { e.stopPropagation(); setArquivadoManualmente(true) }} style={{ background: "rgba(120,113,108,0.14)", color: chipTextColor, fontWeight: 700, fontSize: "10px" }}>✓</button>
                                ) : !arquivadoManualmente ? (
                                    <button className={`gas-hover-btn ${isPaused ? "gas-play-pulse-btn" : ""}`} onClick={e => { e.stopPropagation(); setIsPaused(!isPaused) }} style={{ background: "rgba(120,113,108,0.14)", color: chipTextColor }}>
                                        {isPaused ? "▶" : <span className="gas-btn-pause-bars">||</span>}
                                    </button>
                                ) : null}
                                <button className="gas-hover-btn" onClick={e => { e.stopPropagation(); fecharCronometroCompleto() }} style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>✕</button>
                            </div>
                        )}
                    </div>
                ) : <div style={{ width: "1px", display: "none" }} />}

                {/* SOAP progress chip */}
                {cronometroAtivo && !arquivadoManualmente ? (
                    <div key={`progress-shake-${shakeProgressCount}`} className={`framer-timer-entrance gas-ui-blockout gas-order-progress ${shakeProgressCount > 0 ? "gas-soap-heavy-trigger" : ""}`} style={{ background: chipBg, backdropFilter: "blur(6px)", padding: "6px 12px", borderRadius: "6px", fontSize: "11px", fontFamily: 'var(--font-sans)', color: secaoExtrapolada && !arquivadoManualmente ? "var(--danger)" : "var(--meta-text)", border: `1px solid ${chipBorder}`, display: "flex", alignItems: "center", gap: "5px", pointerEvents: "auto" }}>
                        {/* S */}
                        <button type="button" aria-label="Ir para Subjetivo" onClick={() => document.querySelector('[data-section-id="subjetivo"]')?.scrollIntoView({ behavior: "smooth", block: "center" })} style={{ display: "flex", alignItems: "center", gap: "2px", border: 0, padding: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                            <span style={{ fontWeight: 700, color: "var(--sec-subjetivo)" }}>S</span>
                            {segundosDecorridos >= limiteSegundosS && <span style={{ color: "var(--sec-subjetivo)", fontWeight: 700, fontSize: "10px" }}>✓</span>}
                        </button>
                        <div className="gas-soap-track" style={{ width: secaoAtual === "S" ? "14px" : "0px", opacity: secaoAtual === "S" ? 1 : 0 }}>
                            <div style={{ width: `${progressoVaoS}%`, background: "var(--sec-subjetivo)", height: "100%" }} />
                        </div>
                        {/* O */}
                        <button type="button" aria-label="Ir para Objetivo" onClick={() => document.querySelector('[data-section-id="objetivo"]')?.scrollIntoView({ behavior: "smooth", block: "center" })} style={{ display: "flex", alignItems: "center", gap: "2px", opacity: segundosDecorridos >= limiteSegundosS ? 1 : 0.25, border: 0, padding: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                            <span style={{ fontWeight: 700, color: "var(--sec-objetivo)" }}>O</span>
                            {segundosDecorridos >= limiteSegundosO && <span style={{ color: "var(--sec-objetivo)", fontWeight: 700, fontSize: "10px" }}>✓</span>}
                        </button>
                        <div className="gas-soap-track" style={{ width: secaoAtual === "O" ? "14px" : "0px", opacity: secaoAtual === "O" ? 1 : 0 }}>
                            <div style={{ width: `${progressoVaoO}%`, background: "var(--sec-objetivo)", height: "100%" }} />
                        </div>
                        {/* A */}
                        <button type="button" aria-label="Ir para Avaliação" onClick={() => document.querySelector('[data-section-id="avaliacao"]')?.scrollIntoView({ behavior: "smooth", block: "center" })} style={{ display: "flex", alignItems: "center", gap: "2px", opacity: segundosDecorridos >= limiteSegundosO ? 1 : 0.25, border: 0, padding: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                            <span style={{ fontWeight: 700, color: "var(--sec-avaliacao)" }}>A</span>
                            {segundosDecorridos >= limiteSegundosA && <span style={{ color: "var(--sec-avaliacao)", fontWeight: 700, fontSize: "10px" }}>✓</span>}
                        </button>
                        <div className="gas-soap-track" style={{ width: secaoAtual === "A" ? "14px" : "0px", opacity: secaoAtual === "A" ? 1 : 0 }}>
                            <div style={{ width: `${progressoVaoA}%`, background: "var(--sec-avaliacao)", height: "100%" }} />
                        </div>
                        {/* P */}
                        <button type="button" aria-label="Ir para Plano" onClick={() => document.querySelector('[data-section-id="plano"]')?.scrollIntoView({ behavior: "smooth", block: "center" })} style={{ display: "flex", alignItems: "center", gap: "2px", opacity: segundosDecorridos >= limiteSegundosA ? 1 : 0.25, border: 0, padding: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                            <span style={{ fontWeight: 700, color: "var(--sec-plano)" }}>P</span>
                            {segundosDecorridos >= limiteSegundosP && <span style={{ color: "var(--sec-plano)", fontWeight: 700, fontSize: "10px" }}>✓</span>}
                        </button>
                        <div className="gas-soap-track" style={{ width: secaoAtual === "P" ? "14px" : "0px", opacity: secaoAtual === "P" ? 1 : 0 }}>
                            <div style={{ width: `${progressoVaoP}%`, background: "var(--sec-plano)", height: "100%" }} />
                        </div>
                        {/* B */}
                        {mostrarBurocracia && <>
                            <button type="button" aria-label="Ir para Burocracia" onClick={() => document.querySelector('[data-section-id="plano"]')?.scrollIntoView({ behavior: "smooth", block: "center" })} style={{ display: "flex", alignItems: "center", gap: "2px", opacity: segundosDecorridos >= limiteSegundosP ? 1 : 0.25, border: 0, padding: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                                <span style={{ fontWeight: 700, color: "var(--sec-dados-base)" }}>B</span>
                                {segundosDecorridos >= limiteSegundosB && <span style={{ color: "var(--sec-dados-base)", fontWeight: 700, fontSize: "10px" }}>✓</span>}
                            </button>
                            <div className="gas-soap-track" style={{ width: secaoAtual === "B" ? "14px" : "0px", opacity: secaoAtual === "B" ? 1 : 0 }}>
                                <div style={{ width: `${progressoVaoB}%`, background: "var(--sec-dados-base)", height: "100%" }} />
                            </div>
                        </>}
                        {/* Overtime */}
                        {secaoExtrapolada && <>
                            <div className="gas-critical-svg-pulse" style={{ width: "12px", height: "12px", marginLeft: "2px", display: "flex", alignItems: "center" }}>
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
                    <button className="gas-ui-blockout gas-hover-btn gas-order-time" onClick={() => { setPopupDispensado(false); setMostrarSetupRelogio(true); setMostrarPopupSugestao(false) }} style={{ background: "rgba(120,113,108,0.1)", backdropFilter: "blur(6px)", padding: "6px 14px", borderRadius: "6px", fontSize: "12px", fontFamily: 'var(--font-sans)', color: "var(--editor-text)", border: "1px solid rgba(120,113,108,0.2)", pointerEvents: "auto", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "5px", fontWeight: 500, whiteSpace: "nowrap", flexShrink: 0, width: "auto", height: "auto" }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><line x1="10" x2="14" y1="2" y2="2" /><line x1="12" x2="15" y1="14" y2="11" /><circle cx="12" cy="14" r="8" /></svg>
                        Cronômetro
                    </button>
                )}

                {/* Save chip + Copy all + character count */}
                <div className="gas-ui-blockout gas-order-chars" style={{ display: "flex", alignItems: "center", gap: "8px", pointerEvents: "auto" }}>
                    {showSavePopup && saveTime && (
                        <div className="framer-timer-entrance bloco-save-chip" style={{ display: "flex", alignItems: "center", gap: 0, overflow: "hidden", flexShrink: 0, background: "rgba(34,197,94,0.12)", backdropFilter: "blur(12px)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: "8px", padding: "6px", fontFamily: 'var(--font-sans)', fontSize: "11px", fontWeight: 600, color: "var(--ok)", pointerEvents: "auto", cursor: "default" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                            <span className="bloco-save-time" style={{ opacity: 0, whiteSpace: "nowrap", fontSize: "10px", fontWeight: 400, marginLeft: "2px", maxWidth: 0, overflow: "hidden", transition: "opacity 0.15s ease, max-width 0.2s ease" }}>salvo às {saveTime}</span>
                        </div>
                    )}
                    <button className="bloco-icon-btn gas-scale-hover" onClick={copiarTudo} title={copiado === "all" ? "copiado" : "copiar tudo"} style={{ width: "28px", height: "28px", background: "rgba(120,113,108,0.1)", backdropFilter: "blur(6px)", borderRadius: "6px", border: "1px solid rgba(120,113,108,0.2)", color: copiado === "all" ? "var(--ok)" : "var(--editor-text)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        {copiado === "all" ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg> : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>}
                    </button>
                    <div style={{ background: limiteAtingido ? "rgba(239,68,68,0.15)" : "rgba(120,113,108,0.1)", backdropFilter: "blur(6px)", padding: "6px 10px", borderRadius: "6px", fontSize: "11px", fontFamily: 'var(--font-sans)', color: limiteAtingido ? "var(--limite-text)" : "var(--editor-text)", border: limiteAtingido ? "1px solid rgba(239,68,68,0.3)" : "1px solid rgba(120,113,108,0.2)", fontWeight: limiteAtingido ? 600 : 400, whiteSpace: "nowrap" }}>
                        {totalCaracteres} caracteres
                    </div>
                </div>
            </div>
            {companionToast && (
                <div className="framer-timer-entrance gas-ui-blockout" style={{ position: "absolute", top: "16px", right: "16px", background: "var(--accent-soft)", backdropFilter: "blur(12px)", border: "1px solid var(--accent-border)", borderRadius: "8px", padding: "6px 12px", zIndex: 5, fontFamily: 'var(--font-sans)', fontSize: "11px", fontWeight: 600, color: "var(--accent)", display: "flex", alignItems: "center", gap: "6px" }}>
                    <span>✓</span><span>{companionToast}</span>
                </div>
            )}

        </div>
        </>
    )
})

export default Bloco
