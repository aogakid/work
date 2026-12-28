import * as React from "react"
import { forwardRef, useImperativeHandle, useState, useEffect, useRef, useCallback, useId } from "react"
import type { CompanionActions } from "../companions/registry"
import { broadcastFieldSync, getFieldSyncSnapshot, listenFieldSync } from "../companions/field-sync"
import { DADO, NIVEL, type CorNivel } from "../../lib/paletas"
import { escreverClipboard } from "../../lib/clipboard"
import { Spinner } from "./spinner"
import { buscarJsonCacheado } from "../../lib/json-cacheado"

interface BotaoCopiarResultadoProps {
    texto: string
    titulo?: string
}

/* Botão ícone de copiar dos cards de resultado: usa o fallback de
   lib/clipboard e mostra erro de forma visível (auditoria item 7) —
   o BotaoCopiar compartilhado é de texto e mudaria o visual do card. */
function BotaoCopiarResultado({ texto, titulo = "copiar" }: BotaoCopiarResultadoProps) {
    const [estado, setEstado] = useState<"idle" | "ok" | "erro">("idle")
    const timerRef = useRef<number | null>(null)
    useEffect(() => () => {
        if (timerRef.current) window.clearTimeout(timerRef.current)
    }, [])
    async function copiar() {
        const ok = texto ? await escreverClipboard(texto) : false
        setEstado(ok ? "ok" : "erro")
        if (timerRef.current) window.clearTimeout(timerRef.current)
        timerRef.current = window.setTimeout(() => setEstado("idle"), ok ? 1600 : 4000)
    }
    const rotulo = estado === "ok" ? "copiado" : estado === "erro" ? "erro ao copiar" : titulo
    return (
        <button
            type="button"
            onClick={copiar}
            title={rotulo}
            aria-label={rotulo}
            style={{
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: "34px",
                height: "34px",
                borderRadius: "8px",
                border: `1px solid ${estado === "ok" ? "var(--ok-line)" : estado === "erro" ? "var(--danger)" : "var(--prevent-border)"}`,
                background: estado === "ok" ? "var(--ok-soft)" : estado === "erro" ? "var(--danger-soft)" : "var(--prevent-input-bg)",
                color: estado === "ok" ? "var(--ok)" : estado === "erro" ? "var(--danger)" : "var(--prevent-text-muted)",
                cursor: "pointer",
                transition: "var(--transition-feedback)",
                padding: "0",
                fontFamily: "inherit",
            }}
        >
            {estado === "ok" ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <polyline points="20 6 9 17 4 12" />
                </svg>
            ) : estado === "erro" ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
            ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
            )}
            <span aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>
                {estado === "ok" ? "copiado" : estado === "erro" ? "erro ao copiar" : ""}
            </span>
        </button>
    )
}

const pasFromPa = (pa: string) => (pa || "").split(/[x×/]/)[0].replace(/[^0-9.,]/g, "").trim()

const injectStyles = `
  .prevent-container {
    --prevent-bg: var(--surface);
    --prevent-text: var(--text);
    --prevent-text-muted: var(--text-muted);
    --prevent-input-bg: var(--field-bg);
    --prevent-border: var(--border-subtle);
    --prevent-card-bg: var(--fill-subtle);
    --prevent-conduta-border: var(--border-subtle);
  }

  .prevent-root {
    display: grid;
    grid-template-columns: 1fr;
    gap: 24px;
    align-items: start;
  }
  
  @media (min-width: 900px) {
    .prevent-root {
      grid-template-columns: 1.2fr 1fr;
    }
  }

  .prevent-fields-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 12px;
    width: 100%;
  }

  .prevent-result-card {
    border-radius: 12px;
    padding: 20px;
    box-sizing: border-box;
    transition: background 0.3s ease, border 0.3s ease;
  }

  .prevent-badge-risco {
    display: inline-block;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    padding: 4px 10px;
    border-radius: 6px;
    letter-spacing: 0.04em;
    margin-bottom: 12px;
  }

  .prevent-chips-grid {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 8px;
  }
  
  .conduta-box {
    margin-top: 14px;
    padding-top: 14px;
    border-top: 1px solid var(--prevent-conduta-border);
  }

  /* Disable scroll and increment/decrement buttons on number inputs */
  .prevent-root input[type="number"]::-webkit-inner-spin-button,
  .prevent-root input[type="number"]::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  
  .prevent-root input[type="number"] {
    -moz-appearance: textfield;
  }
  
  .prevent-root input[type="number"] {
    scrollbar-width: none;
    -ms-overflow-style: none;
  }
  
  .prevent-root input[type="number"]::-webkit-scrollbar {
    display: none;
  }

  .ipss-slider-row {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 0 4px 0;
    grid-column: 1 / -1;
  }
  .ipss-slider-label {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--prevent-text-muted);
    font-weight: 600;
  }
  .ipss-slider-value {
    font-size: 14px;
    font-weight: 600;
    text-align: center;
    min-height: 20px;
    transition: color 0.2s ease;
  }
  .ipss-range {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 16px;
    border-radius: 10px;
    outline: none;
    cursor: pointer;
    transition: background 0.2s ease;
  }
  .ipss-range::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid var(--text-on-accent);
    box-shadow: 0 1px 4px rgba(0,0,0,0.25);
    cursor: pointer;
    background: var(--ipss-accent, var(--prevent-text-muted));
  }
  .ipss-range::-moz-range-thumb {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid var(--text-on-accent);
    box-shadow: 0 1px 4px rgba(0,0,0,0.25);
    cursor: pointer;
    background: var(--ipss-accent, var(--prevent-text-muted));
  }
`

const styles = {
    container: {
        background: "var(--prevent-bg)",
        color: "var(--prevent-text)",
        fontFamily:
            "var(--font-sans)",
        padding: "24px",
        borderRadius: "16px",
        width: "100%",
        boxSizing: "border-box" as const,
    },
    title: {
        fontSize: "20px",
        fontWeight: 700,
        marginBottom: "4px",
        color: "var(--prevent-text)",
    },
    subtitle: {
        fontSize: "13px",
        color: "var(--prevent-text-muted)",
        marginBottom: "20px",
    },
    inputGroup: {
        display: "flex",
        flexDirection: "column" as const,
        gap: "6px",
    },
    label: {
        fontSize: "11px",
        textTransform: "uppercase" as const,
        letterSpacing: "0.05em",
        color: "var(--prevent-text-muted)",
        fontWeight: 600,
        whiteSpace: "nowrap" as const,
        overflow: "hidden",
        textOverflow: "ellipsis",
    },
    sectionLabel: {
        fontSize: "10px",
        textTransform: "uppercase" as const,
        letterSpacing: "0.07em",
        color: "var(--prevent-text-muted)",
        fontWeight: 700,
        gridColumn: "1 / -1",
        marginTop: "4px",
        paddingBottom: "2px",
        borderBottom: "1px solid var(--prevent-border)",
    },
    input: {
        background: "var(--prevent-input-bg)",
        border: "1px solid var(--prevent-border)",
        borderRadius: "10px",
        padding: "10px 14px",
        color: "var(--prevent-text)",
        fontSize: "14px",
        outline: "none",
        height: "42px",
        boxSizing: "border-box" as const,
        width: "100%",
        transition: "var(--transition-feedback)",
    },
    select: {
        background: "var(--prevent-input-bg)",
        border: "1px solid var(--prevent-border)",
        borderRadius: "10px",
        padding: "10px 14px",
        color: "var(--prevent-text)",
        fontSize: "14px",
        outline: "none",
        cursor: "pointer",
        height: "42px",
        boxSizing: "border-box" as const,
        width: "100%",
    },
    chip: (active: boolean) => ({
        padding: "5px 14px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        lineHeight: 1.25,
        borderRadius: "20px",
        fontSize: "13px",
        cursor: "pointer",
        userSelect: "none" as const,
        background: active
            ? "var(--accent-soft)"
            : "var(--prevent-input-bg)",
        border: `1px solid ${active ? "var(--accent)" : "var(--prevent-border)"}`,
        color: active ? "var(--accent-strong)" : "var(--prevent-text-muted)",
        fontWeight: active ? 600 : 400,
        transition: "var(--transition-feedback)",
    }),
    scoreValue: {
        fontSize: "32px",
        fontWeight: 800,
        color: "var(--prevent-text)",
        margin: "4px 0 16px 0",
        display: "flex",
        flexDirection: "column" as const,
        gap: "4px",
    },
    condutaTitle: {
        fontSize: "11px",
        textTransform: "uppercase" as const,
        fontWeight: 700,
        color: "var(--prevent-text-muted)",
        marginBottom: "4px",
        letterSpacing: "0.05em",
    },
    condutaText: {
        fontSize: "13.5px",
        color: "var(--prevent-text)",
        lineHeight: "1.4",
        marginBottom: "12px",
    },
    ldlAlvoBox: {
        background: "rgba(120, 120, 120, 0.08)",
        padding: "12px",
        borderRadius: "8px",
        borderLeft: "4px solid var(--prevent-text)",
        marginBottom: "12px",
    },
    alvoSecundario: {
        background: "var(--prevent-input-bg)",
        padding: "6px 10px",
        borderRadius: "6px",
        fontSize: "12.5px",
        fontWeight: 600,
        color: "var(--prevent-text)",
    },
    resultHeader: {
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: "10px",
        marginBottom: "4px",
    },
    legendaBox: {
        marginTop: "12px",
        padding: "10px 12px",
        borderRadius: "8px",
        border: "1px dashed var(--prevent-border)",
        background: "var(--prevent-card-bg)",
        fontSize: "12px",
        color: "var(--prevent-text-muted)",
        lineHeight: "1.45",
        textAlign: "left" as const,
    },
    empty: {
        color: "var(--prevent-text-muted)",
        fontSize: "14px",
        textAlign: "center" as const,
        padding: "40px 20px",
        border: "1px dashed var(--prevent-border)",
        borderRadius: "12px",
    },
}

// Configuração adaptiva de alertas para prevenir quebras visuais em Modo Escuro
const CONFIG_RISCOS: Record<
    string,
    { nivel: CorNivel; limiteLdl: number }
> = {
    Extremo: { nivel: NIVEL.extremo, limiteLdl: 40 },
    "Muito Alto": { nivel: NIVEL.critico, limiteLdl: 50 },
    Alto: { nivel: NIVEL.grave, limiteLdl: 70 },
    Intermediário: { nivel: NIVEL.moderado, limiteLdl: 100 },
    Baixo: { nivel: NIVEL.ok, limiteLdl: 115 },
}

interface ItemLegenda {
    id: string
    label: string
}
interface GrupoLegenda {
    sigla: string
    grupo: GrupoEstrat
    itens: ItemLegenda[]
}
function contarGrupo(check: Record<string, boolean>, grupo: string): number {
    let c = 0
    const sec = LEGENDA_ESTRAT.find((s) => s.grupo === grupo)
    if (!sec) return 0
    for (const it of sec.itens) {
        if (check[it.id]) c++
    }
    return c
}

type GrupoEstrat = "ECVA" | "EAR" | "EMAR" | "AGRAVANTE" | "CONDICOES"
type ItensAuto = { [G in GrupoEstrat]: string[] }

function autoItensPorGrupo(a: {
    idade: string
    colTotal: string
    tfg: string
    hba1c: string
    lpa: string
    ldl: string
    cac: string
    diabetes: boolean
    fumante: boolean
    antiHipertensivos: boolean
    checklist: Record<string, boolean>
}): ItensAuto {
    const valorHba1c = parseFloat(a.hba1c)
    const temDiabetes =
        a.diabetes || (!isNaN(valorHba1c) && valorHba1c >= 6.5)
    const idade = parseInt(a.idade)
    const tfg = parseInt(a.tfg)
    const lpa = parseFloat(a.lpa)
    const ldl = parseFloat(a.ldl)
    const colTotal = parseInt(a.colTotal)

    const ear: string[] = []
    if (a.antiHipertensivos) ear.push("Hipertensão arterial (anti-hipertensivos)")
    if (a.fumante) ear.push("Tabagismo ativo")
    if (a.cac === "10-100" || a.cac === "100-300") ear.push("CAC 10-300 (do escore CAC)")

    const nEar = contarGrupo(a.checklist, "EAR") + ear.length

    const emar: string[] = []
    if (nEar >= 3) emar.push("3 ou mais EAR")
    if (ldl >= 190 || colTotal > 310) emar.push("CT > 310 mg/dL ou LDL-c > 190 mg/dL")

    const cond: string[] = []
    if (!isNaN(idade) && idade >= 65) cond.push("Idade ≥ 65 anos")
    if (temDiabetes) cond.push("Diabetes")
    if (a.antiHipertensivos) cond.push("Hipertensão")
    if (!isNaN(tfg) && tfg < 60) cond.push("DRC (TFGe < 60)")
    if (a.fumante) cond.push("Tabagismo atual")

    const agrav: string[] = []
    if (!isNaN(lpa) && lpa > 50) agrav.push("Lp(a) > 50 mg/dL")

    return { ECVA: [], EAR: ear, EMAR: emar, AGRAVANTE: agrav, CONDICOES: cond }
}

const LEGENDA_ESTRAT: GrupoLegenda[] = [
    {
        sigla: "Eventos cardiovasculares ateroscleróticos maiores",
        grupo: "ECVA",
        itens: [
            { id: "ecva_iam", label: "IAM no último ano" },
            { id: "ecva_sca", label: "SCA no último ano" },
            { id: "ecva_avci", label: "AVE isquêmico" },
            { id: "ecva_dap", label: "DAOP sintomática (claudicação com ABI < 0,85, revascularização ou amputação)" },
        ],
    },
    {
        sigla: "Alto risco",
        grupo: "EAR",
        itens: [
            { id: "ear_10a", label: "DM2 há mais de 10 anos" },
            { id: "ear_dac", label: "História familiar de DAC prematura" },
            { id: "ear_sm", label: "Síndrome metabólica" },
            { id: "ear_drc", label: "Doença renal de risco alto" },
            { id: "ear_placa", label: "Placa com estenose < 50% em carótida ou coronária" },
            { id: "ear_aaa", label: "Aneurisma de aorta abdominal" },
            { id: "ear_neuro", label: "Neuropatia autonômica CV incipiente" },
            { id: "ear_retino", label: "Retinopatia diabética não proliferativa leve" },
        ],
    },
    {
        sigla: "Muito alto risco",
        grupo: "EMAR",
        itens: [
            { id: "emar_sca", label: "SCA, IAM antigo ou angina estável" },
            { id: "emar_avc", label: "AVE aterotrombótico ou AIT" },
            { id: "emar_perif", label: "IVP ou amputação de membros" },
            { id: "emar_estenose", label: "Estenose arterial > 50%" },
            { id: "emar_revas", label: "Revascularização arterial" },
            { id: "emar_dm1", label: "DM1 com duração > 20 anos e diagnosticado após os 18 anos de idade" },
            { id: "emar_renal", label: "EMAR renal" },
            { id: "emar_neuro", label: "Neuropatia autonômica CV instalada" },
            { id: "emar_retino", label: "Retinopatia moderada-severa, severa, proliferativa ou evidência de progressão" },
        ],
    },
    {
        sigla: "Fatores agravantes de risco",
        grupo: "AGRAVANTE",
        itens: [
            { id: "agrav_hf", label: "História familiar de DAC prematura" },
            { id: "agrav_adip", label: "Adiposidade, MASLD e síndrome metabólica" },
            { id: "agrav_inflam", label: "Condições inflamatórias crônicas" },
            { id: "agrav_tx", label: "Transplante de órgãos" },
            { id: "agrav_mulher", label: "Fatores agravantes de risco específicos das mulheres" },
            { id: "agrav_pcr", label: "PCR ultrassensível ≥ 2,0 mg/L" },
        ],
    },
    {
        sigla: "Condições de alto risco",
        grupo: "CONDICOES",
        itens: [
            { id: "cond_hf", label: "Hipercolesterolemia familiar" },
            { id: "cond_revas", label: "Revascularização cirúrgica ou percutânea em momento diferente do evento maior" },
            { id: "cond_ldl", label: "LDL-c persistentemente ≥ 100 mg/dL apesar de estatina em dose máxima tolerada e ezetimiba" },
        ],
    },
]

const GRUPOS_DM2 = LEGENDA_ESTRAT.filter(function (g) {
    return g.grupo === "EAR" || g.grupo === "EMAR"
})

const ESTAGIOS_MOTIVACAO: string[] = [
    "Pré-contemplação",
    "Contemplação",
    "Preparação",
    "Ação",
    "Manutenção",
]

const GRAU_DEPENDENCIA: Record<string, string> = {
    "Muito baixa": "muito baixo",
    "Baixa": "baixo",
    "Média": "médio",
    "Alta": "alto",
    "Muito alta": "muito alto",
}

interface Props {
    style?: React.CSSProperties
}

interface ResultadoEscore {
    risco10Anos: string;
    idadeVascular: string | number;
    categoriaRisco: string;
    alvoLdl: string;
    alvoNaoHdl: string;
    alvoApoB: string;
    estatinaSugerida: string;
    seguimento: string;
    criterios: string[];
}

interface ScoreQuestion {
    id: string
    label: string
    labelMd?: string
    type?: string
    options: string[]
    value: string
    section?: string
    pesos: number[]
}

interface ScoreOutput {
    total: number
    maxScore: number
}

type ScoreTool = "prevent" | "ipss" | "gad7" | "phq9" | "audit" | "tabagismo"

interface ScoreRange {
    max: number
    label: string
    nivel: CorNivel
}

type ChaveCarga = "ipss" | "gad7" | "phq9" | "audit" | "fagerstrom"
type EstadoCarga = "carregando" | "ok" | "erro" | "vazio"

interface ScoreToolConfig {
    cargaKey: ChaveCarga
    title: string
    subtitle: string
    questions: ScoreQuestion[]
    total: number
    maxScore: number
    severity: string
    ranges: ScoreRange[]
    interpretation: (total: number) => string[]
    update: (id: string, val: string) => void
    extra?: React.ReactNode
}

const CalculadoraPREVENT = forwardRef<CompanionActions, Props>(function CalculadoraPREVENT({ style }: Props, ref) {
    const [activeTab, setActiveTab] = useState<ScoreTool>("prevent")
    const [ipssQuestions, setIpssQuestions] = useState<ScoreQuestion[]>([])
    const [gad7Questions, setGad7Questions] = useState<ScoreQuestion[]>([])
    const [phq9Questions, setPhq9Questions] = useState<ScoreQuestion[]>([])
    const [auditQuestions, setAuditQuestions] = useState<ScoreQuestion[]>([])
    const [fagerstromQuestions, setFagerstromQuestions] = useState<ScoreQuestion[]>([])

    const [cigarrosDia, setCigarrosDia] = useState("")
    const [anosTabagismo, setAnosTabagismo] = useState("")
    const [tempoPrimeiroCigarro, setTempoPrimeiroCigarro] = useState("")
    const [estagioMotivacao, setEstagioMotivacao] = useState("")

    const [idade, setIdade] = useState("")
    const [sexo, setSexo] = useState("")
    const [creatinina, setCreatinina] = useState("")
    const [peso, setPeso] = useState("")
    const [altura, setAltura] = useState("")
    const [imc, setImc] = useState("")
    const [asc, setAsc] = useState("")
    const [tfg, setTfg] = useState("")
    const [pas, setPas] = useState("")
    const [colTotal, setColTotal] = useState("")
    const [hdl, setHdl] = useState("")
    const [triglicerideos, setTriglicerideos] = useState("")
    const [ldl, setLdl] = useState("")
    const [hba1c, setHba1c] = useState("")
    const [rac, setRac] = useState("")
    const [diabetes, setDiabetes] = useState(false)
    const [fumante, setFumante] = useState(false)
    const [antiHipertensivos, setAntiHipertensivos] = useState(false)
    const [usoEstatinas, setUsoEstatinas] = useState(false)
    const [subclinica, setSubclinica] = useState(false)
    const [doencaAtero, setDoencaAtero] = useState(false)
    const [cac, setCac] = useState("")
    const [lpa, setLpa] = useState("")
    const [checklistEstrat, setChecklistEstrat] = useState<Record<string, boolean>>({})
    const [resultado, setResultado] = useState<ResultadoEscore | null>(null)
    const [cargaQuestoes, setCargaQuestoes] = useState<Record<ChaveCarga, EstadoCarga>>({
        ipss: "carregando", gad7: "carregando", phq9: "carregando", audit: "carregando", fagerstrom: "carregando",
    })
    const uid = useId().replace(/:/g, "")

    const cor = {
        bg: "var(--prevent-bg)",
        text: "var(--prevent-text)",
        muted: "var(--prevent-text-muted)",
        inputBg: "var(--prevent-input-bg)",
        border: "var(--prevent-border)",
        invalidBg: "var(--danger-tint)",
        ok: "var(--ok)",
        okBg: "var(--ok-soft)",
        okBorder: "var(--ok-line)",
        warn: "var(--warn)",
        warnBg: "var(--warn-soft)",
        warnBorder: "var(--warn-line)",
        danger: "var(--danger)",
        dangerBg: "var(--danger-soft)",
        dangerBorder: "var(--danger-line)",
    }

    const syncRef = useRef(false)
    const touchedRef = useRef(false)

    const ipssRef = useRef<ScoreQuestion[] | null>(null)
    const gad7Ref = useRef<ScoreQuestion[] | null>(null)
    const phq9Ref = useRef<ScoreQuestion[] | null>(null)
    const auditRef = useRef<ScoreQuestion[] | null>(null)
    const fagerstromRef = useRef<ScoreQuestion[] | null>(null)

    const broadcast = useCallback(() => {
        if (syncRef.current) return
        if (!touchedRef.current) return
        broadcastFieldSync("escores", { idade, sexo, ct: colTotal, hdl, trig: triglicerideos, cr: creatinina, hba1c, rac })
    }, [idade, sexo, colTotal, hdl, triglicerideos, creatinina, hba1c, rac])

    useEffect(() => broadcast(), [broadcast])

    useEffect(() => {
        const snap = getFieldSyncSnapshot()
        if (Object.keys(snap).length > 0) {
            syncRef.current = true
            touchedRef.current = true
            if (snap.idade !== undefined) setIdade(snap.idade)
            if (snap.sexo !== undefined) setSexo(snap.sexo)
            if (snap.pa !== undefined) setPas(pasFromPa(snap.pa))
            if (snap.peso !== undefined) setPeso(snap.peso)
            if (snap.altura !== undefined) setAltura(snap.altura)
            if (snap.ct !== undefined) setColTotal(snap.ct)
            if (snap.hdl !== undefined) setHdl(snap.hdl)
            if (snap.trig !== undefined) setTriglicerideos(snap.trig)
            if (snap.cr !== undefined) setCreatinina(snap.cr.replace(/,/g, "."))
            if (snap.hba1c !== undefined) setHba1c(snap.hba1c.replace(/,/g, "."))
            if (snap.rac !== undefined) setRac(snap.rac.replace(/,/g, "."))
            setTimeout(() => { syncRef.current = false }, 0)
        }
        return listenFieldSync(({ source, values }) => {
            if (source === "escores") return
            syncRef.current = true
            touchedRef.current = true
            if (values.idade !== undefined) setIdade(values.idade)
            if (values.sexo !== undefined) setSexo(values.sexo)
            if (values.pa !== undefined) setPas(pasFromPa(values.pa))
            if (values.peso !== undefined) setPeso(values.peso)
            if (values.altura !== undefined) setAltura(values.altura)
            if (values.ct !== undefined) setColTotal(values.ct)
            if (values.hdl !== undefined) setHdl(values.hdl)
            if (values.trig !== undefined) setTriglicerideos(values.trig)
            if (values.cr !== undefined) setCreatinina(values.cr.replace(/,/g, "."))
            if (values.hba1c !== undefined) setHba1c(values.hba1c.replace(/,/g, "."))
            if (values.rac !== undefined) setRac(values.rac.replace(/,/g, "."))
            setTimeout(() => { syncRef.current = false }, 0)
        })
    }, [])

    const carregarQuestoes = useCallback((chave: ChaveCarga) => {
        const fontes: Record<ChaveCarga, { caminhos: string[]; ref: React.MutableRefObject<ScoreQuestion[] | null>; setter: (q: ScoreQuestion[]) => void }> = {
            ipss: { caminhos: ["/contents/ipss.json", "contents/ipss.json", "public/contents/ipss.json"], ref: ipssRef, setter: setIpssQuestions },
            gad7: { caminhos: ["/contents/gad7.json", "contents/gad7.json", "public/contents/gad7.json"], ref: gad7Ref, setter: setGad7Questions },
            phq9: { caminhos: ["/contents/phq9.json", "contents/phq9.json", "public/contents/phq9.json"], ref: phq9Ref, setter: setPhq9Questions },
            audit: { caminhos: ["/contents/audit.json", "contents/audit.json", "public/contents/audit.json"], ref: auditRef, setter: setAuditQuestions },
            fagerstrom: { caminhos: ["/contents/fagerstrom.json", "contents/fagerstrom.json", "public/contents/fagerstrom.json"], ref: fagerstromRef, setter: setFagerstromQuestions },
        }
        const { caminhos, ref, setter } = fontes[chave]
        setCargaQuestoes(prev => ({ ...prev, [chave]: "carregando" }))
        function tentar(i: number): void {
            if (i >= caminhos.length) {
                setCargaQuestoes(prev => ({ ...prev, [chave]: "erro" }))
                return
            }
            buscarJsonCacheado<ScoreQuestion[]>(caminhos[i])
                .then(function(data) {
                    if (!Array.isArray(data)) { throw new Error("formato inesperado") }
                    ref.current = data
                    setter(data.map(function(q) { return { ...q, value: q.value ?? "" } }))
                    setCargaQuestoes(prev => ({ ...prev, [chave]: data.length === 0 ? "vazio" : "ok" }))
                })
                .catch(function() { tentar(i + 1) })
        }
        tentar(0)
    }, [])

    useEffect(() => {
        (["ipss", "gad7", "phq9", "audit", "fagerstrom"] as ChaveCarga[]).forEach(carregarQuestoes)
    }, [carregarQuestoes])

    const scoreTool = useCallback((questions: ScoreQuestion[]) => {
        const total = questions.reduce((acc, q) => {
            const idx = q.options.indexOf(q.value)
            return acc + (idx >= 0 ? q.pesos[idx] : 0)
        }, 0)
        const maxScore = questions.reduce((acc, q) => acc + Math.max(...q.pesos), 0)
        return { total, maxScore }
    }, [])

    const ipss = scoreTool(ipssQuestions)
    const ipssSeverity = ipss.total <= 7 ? "Leve" : ipss.total <= 19 ? "Moderado" : "Grave"
    const ipssQol = ipssQuestions.find(q => q.id === "ipss_qol")
    const ipssQolIdx = ipssQol ? ipssQol.options.indexOf(ipssQol.value) : -1

    const gad7 = scoreTool(gad7Questions)
    const gad7Severity = gad7.total <= 4 ? "Mínimo" : gad7.total <= 9 ? "Leve" : gad7.total <= 14 ? "Moderado" : "Grave"

    const phq9 = scoreTool(phq9Questions)
    const phq9Severity = phq9.total <= 4 ? "Mínimo" : phq9.total <= 9 ? "Leve" : phq9.total <= 14 ? "Moderado" : phq9.total <= 19 ? "Moderadamente grave" : "Grave"

    const fagerstrom = scoreTool(fagerstromQuestions)
    const fagerstromSeverity = fagerstrom.total <= 2 ? "Muito baixa" : fagerstrom.total <= 4 ? "Baixa" : fagerstrom.total <= 5 ? "Média" : fagerstrom.total <= 7 ? "Alta" : "Muito alta"

    const cigarrosNum = parseFloat(cigarrosDia.replace(",", "."))
    const anosNum = parseFloat(anosTabagismo.replace(",", "."))
    const cargaTabagica = !isNaN(cigarrosNum) && !isNaN(anosNum) && cigarrosNum > 0 && anosNum > 0
        ? (cigarrosNum * anosNum) / 20
        : null
    const cargaTabagicaStr = cargaTabagica !== null
        ? (cargaTabagica % 1 === 0 ? String(cargaTabagica) : cargaTabagica.toFixed(1).replace(".", ","))
        : ""

    const grauDep = fagerstrom.total > 0 ? GRAU_DEPENDENCIA[fagerstromSeverity] || "" : ""
    const estagioIdx = ESTAGIOS_MOTIVACAO.indexOf(estagioMotivacao)
    const estagioFrame = estagioMotivacao ? ` em fase de ${estagioMotivacao.toLowerCase()}` : ""

    const audit = scoreTool(auditQuestions)
    const auditSeverity = audit.total <= 7 ? "Baixo risco" : audit.total <= 15 ? "Consumo de risco" : audit.total <= 19 ? "Consumo nocivo" : "Possível dependência"

    const todayBR = new Date().toLocaleDateString("pt-BR")

    const textoOutputRisco = (r: ResultadoEscore): string => {
        const cat = r.categoriaRisco.toLowerCase()
        return `PREVENT (${todayBR}): ${r.risco10Anos} (${cat}) = LDL ${r.alvoLdl}`
    }

    const formatScoreOutput = useCallback((name: string, s: ScoreOutput) => {
        return `${name} (${todayBR}): ${s.total}/${s.maxScore}`
    }, [todayBR])

    const getOutputRef = useRef<(groupId: string) => string | null>(() => null)
    getOutputRef.current = (groupId: string): string | null => {
        if (groupId === "risco" && resultado) {
            return textoOutputRisco(resultado)
        }
        if (groupId === "ipss") return formatScoreOutput("IPSS", ipss)
        if (groupId === "gad7") return formatScoreOutput("GAD-7", gad7)
        if (groupId === "phq9") return formatScoreOutput("PHQ-9", phq9)
        if (groupId === "fagerstrom") return formatScoreOutput("Fagerström", fagerstrom)
        if (groupId === "audit") return formatScoreOutput("AUDIT", audit)
        if (groupId === "tabagismo") {
            const grauFrag = grauDep ? ` com ${grauDep} grau de dependência` : ""
            return `Tabagismo ativo${grauFrag}${estagioFrame}`
        }
        if (groupId === "carga") {
            if (!cargaTabagicaStr && !tempoPrimeiroCigarro) return null
            const tempoFrag = tempoPrimeiroCigarro
                ? `Primeiro cigarro do dia após ${tempoPrimeiroCigarro.replace(",", ".")} horas`
                : ""
            const base = cargaTabagicaStr ? `Carga tabágica ${cargaTabagicaStr}` : ""
            const partes = [base, tempoFrag].filter(Boolean)
            return partes.length > 0 ? partes.join(". ") : "Tabagista ativo"
        }
        return null
    }

    const resetAllTools = useCallback(() => {
        if (ipssRef.current) setIpssQuestions(ipssRef.current.map((q: ScoreQuestion) => ({ ...q, value: q.value ?? "" })))
        if (gad7Ref.current) setGad7Questions(gad7Ref.current.map((q: ScoreQuestion) => ({ ...q, value: q.value ?? "" })))
        if (phq9Ref.current) setPhq9Questions(phq9Ref.current.map((q: ScoreQuestion) => ({ ...q, value: q.value ?? "" })))
        if (auditRef.current) setAuditQuestions(auditRef.current.map((q: ScoreQuestion) => ({ ...q, value: q.value ?? "" })))
        if (fagerstromRef.current) setFagerstromQuestions(fagerstromRef.current.map((q: ScoreQuestion) => ({ ...q, value: q.value ?? "" })))
        setCigarrosDia("")
        setAnosTabagismo("")
        setTempoPrimeiroCigarro("")
        setEstagioMotivacao("")
    }, [])

    useImperativeHandle(ref, () => ({
        getOutput: (groupId: string) => getOutputRef.current(groupId),
        reset: () => (
            setIdade(""), setSexo(""), setCreatinina(""), setPeso(""), setAltura(""), setImc(""), setAsc(""), setTfg(""), setPas(""), setColTotal(""), setHdl(""), setTriglicerideos(""), setLdl(""), setHba1c(""), setRac(""), setLpa(""), setCac(""), setChecklistEstrat({}),
            setDiabetes(false), setFumante(false), setAntiHipertensivos(false), setUsoEstatinas(false),
            setSubclinica(false), setDoencaAtero(false),
            setResultado(null),
            setCamposTocados({ idade: false, peso: false, altura: false, imc: false, creatinina: false, pas: false, rac: false, colTotal: false, hdl: false, triglicerideos: false, hba1c: false }),
            resetAllTools()
        ),
    }), [resetAllTools])

    // Track which fields have been touched (blurred)
    const [camposTocados, setCamposTocados] = useState({
        idade: false,
        peso: false,
        altura: false,
        imc: false,
        creatinina: false,
        pas: false,
        rac: false,
        colTotal: false,
        hdl: false,
        triglicerideos: false,
        hba1c: false,
    })

    // Antropometria (IMC e ASC)
    useEffect(() => {
        const p = parseFloat(peso)
        const altCm = parseFloat(altura)
        const altMetro = altCm / 100
        if (!p || !altCm || isNaN(p) || isNaN(altCm) || altCm <= 0) {
            setImc("")
            setAsc("")
            return
        }
        setImc((p / (altMetro * altMetro)).toFixed(1))
        setAsc(
            (0.007184 * Math.pow(p, 0.425) * Math.pow(altCm, 0.725)).toFixed(2)
        )
    }, [peso, altura])

    // Renal (TFG CKD-EPI 2021)
    useEffect(() => {
        const i = parseInt(idade)
        const cr = parseFloat(creatinina)
        const valorAsc = parseFloat(asc)
        if (!i || !sexo || !cr || isNaN(cr) || cr <= 0) {
            setTfg("")
            return
        }
        const a = sexo === "F" ? 0.7 : 0.9
        const b =
            sexo === "F"
                ? cr <= 0.7
                    ? -0.241
                    : -1.2
                : cr <= 0.9
                  ? -0.302
                  : -1.2
        const fSexo = sexo === "F" ? 1.012 : 1.0
        let calcTfg = 142 * Math.pow(cr / a, b) * Math.pow(0.9938, i) * fSexo
        if (valorAsc && !isNaN(valorAsc)) calcTfg = (calcTfg * valorAsc) / 1.73
        setTfg(Math.round(calcTfg).toString())
    }, [idade, sexo, creatinina, asc])

    // Estimativa LDL Martin-Hopkins
    useEffect(() => {
        const ct = parseFloat(colTotal)
        const h = parseFloat(hdl)
        const tg = parseFloat(triglicerideos)
        if (!ct || !h || !tg || isNaN(ct) || isNaN(h) || isNaN(tg)) {
            setLdl("")
            return
        }
        if (tg >= 400) {
            setLdl("")
            return
        }
        const noHdl = ct - h
        if (noHdl <= 0) {
            setLdl("0")
            return
        }
        let fatorMh = 5.0
        if (noHdl < 100) {
            fatorMh = tg < 100 ? 4.1 : tg < 150 ? 4.8 : 5.6
        } else if (noHdl < 160) {
            fatorMh = tg < 100 ? 4.4 : tg < 150 ? 5.1 : tg < 200 ? 5.5 : 6.2
        } else {
            fatorMh = tg < 100 ? 4.7 : tg < 200 ? 5.4 : 6.7
        }
        setLdl(Math.max(0, Math.round(noHdl - tg / fatorMh)).toString())
    }, [colTotal, hdl, triglicerideos])

    const obterEstiloLdl = () => {
        const valorLdl = parseFloat(ldl)
        if (!ldl || isNaN(valorLdl))
            return { ...styles.input, background: cor.inputBg, color: cor.text }
        let limiteMeta = 130
        if (resultado && CONFIG_RISCOS[resultado.categoriaRisco])
            limiteMeta = CONFIG_RISCOS[resultado.categoriaRisco].limiteLdl
        const base = { ...styles.input, color: cor.text }
        return valorLdl <= limiteMeta
            ? {
                  ...base,
                  background: cor.okBg,
                  borderColor: cor.okBorder,
                  color: cor.ok,
                  fontWeight: 600,
              }
            : {
                  ...base,
                  background: cor.dangerBg,
                  borderColor: cor.dangerBorder,
                  color: cor.danger,
                  fontWeight: 600,
              }
    }

    const obterEstadiamentoKdigo = () => {
        const v = parseInt(tfg)
        if (!tfg || isNaN(v)) return ""
        if (v >= 90) return "G1"
        if (v >= 60) return "G2"
        if (v >= 45) return "G3a"
        if (v >= 30) return "G3b"
        if (v >= 15) return "G4"
        return "G5"
    }

    const obterEstiloTfg = () => {
        const v = parseInt(tfg)
        if (!tfg || isNaN(v))
            return { ...styles.input, background: cor.inputBg, color: cor.text }
        const base = { ...styles.input, paddingRight: "56px", color: cor.text }
        if (v >= 60)
            return {
                ...base,
                background: cor.okBg,
                borderColor: cor.okBorder,
                color: cor.ok,
                fontWeight: 600,
            }
        if (v >= 30)
            return {
                ...base,
                background: cor.warnBg,
                borderColor: cor.warnBorder,
                color: cor.warn,
                fontWeight: 600,
            }
        return {
            ...base,
            background: cor.dangerBg,
            borderColor: cor.dangerBorder,
            color: cor.danger,
            fontWeight: 600,
        }
    }

    const obterCorTextoKdigo = () => {
        const v = parseInt(tfg)
        return v >= 60 ? cor.ok : v >= 30 ? cor.warn : cor.danger
    }

    const obterClassificacaoImc = () => {
        const v = parseFloat(imc)
        if (!imc || isNaN(v)) return ""
        if (v < 18.5) return "Abaixo"
        if (v < 25) return "Eutrofia"
        if (v < 30) return "Sobrepeso"
        if (v < 35) return "Ob. I"
        if (v < 40) return "Ob. II"
        return "Ob. III"
    }

    const obterEstiloImc = () => {
        const v = parseFloat(imc)
        if (!imc || isNaN(v))
            return { ...styles.input, background: cor.inputBg, color: cor.text }
        const base = { ...styles.input, paddingRight: "72px", color: cor.text }
        if (v >= 18.5 && v < 25)
            return {
                ...base,
                background: cor.okBg,
                borderColor: cor.okBorder,
                color: cor.ok,
                fontWeight: 600,
            }
        if (v < 18.5 || (v >= 25 && v < 30))
            return {
                ...base,
                background: cor.warnBg,
                borderColor: cor.warnBorder,
                color: cor.warn,
                fontWeight: 600,
            }
        return {
            ...base,
            background: cor.dangerBg,
            borderColor: cor.dangerBorder,
            color: cor.danger,
            fontWeight: 600,
        }
    }

    const obterCorTextoImc = () => {
        const v = parseFloat(imc)
        return v >= 18.5 && v < 25 ? cor.ok : v < 18.5 || (v >= 25 && v < 30) ? cor.warn : cor.danger
    }

    // Validation functions for field limits based on cvd.js
    const validarIdade = (val: string) => {
        const num = parseInt(val)
        if (!val) return false
        return num >= 30 && num <= 79
    }

    const validarPas = (val: string) => {
        const num = parseInt(val)
        if (!val) return false
        return num >= 70 && num <= 250
    }

    const validarColTotal = (val: string) => {
        const num = parseInt(val)
        if (!val) return false
        return num >= 100 && num <= 400
    }

    const validarHdl = (val: string) => {
        const num = parseInt(val)
        if (!val) return false
        return num >= 20 && num <= 150
    }

    const validarCreatinina = (val: string) => {
        const num = parseFloat(val)
        if (!val) return false
        return num >= 0.3 && num <= 10
    }

    const validarHba1c = (val: string) => {
        const num = parseFloat(val)
        if (!val) return false
        return num >= 3 && num <= 15
    }

    const validarRac = (val: string) => {
        const num = parseFloat(val)
        if (!val) return false
        return num >= 0.1 && num <= 5000
    }

    const validarPeso = (val: string) => {
        const num = parseFloat(val)
        if (!val) return false
        return num >= 30 && num <= 300
    }

    const validarAltura = (val: string) => {
        const num = parseInt(val)
        if (!val) return false
        return num >= 100 && num <= 250
    }

    const obterEstiloInputInvalido = (
        valido: boolean,
        tocado: boolean,
        valor: string
    ) => {
        if (tocado && !valido && valor !== "") {
            return {
                ...styles.input,
                border: "2px solid var(--danger)",
                background: cor.invalidBg,
                color: cor.text,
            }
        }
        return {
            ...styles.input,
            background: cor.inputBg,
            border: `1px solid ${cor.border}`,
            color: cor.text,
        }
    }

    // Itens derivados automaticamente dos chips de Modificadores e dos inputs
    const autoItens = autoItensPorGrupo({
        idade,
        colTotal,
        tfg,
        hba1c,
        lpa,
        ldl,
        cac,
        diabetes,
        fumante,
        antiHipertensivos,
        checklist: checklistEstrat,
    })

    // EAR/EMAR vivem na seção de Modificadores (condicionados ao DM2);
    // Condições de alto risco dependem de um ECVAM
    const temEvento = contarGrupo(checklistEstrat, "ECVA") > 0
    const gruposVisiveis = LEGENDA_ESTRAT.filter(function (item) {
        if (item.grupo === "EAR" || item.grupo === "EMAR") return false
        if (item.grupo === "CONDICOES" && !temEvento) return false
        return true
    })

    const renderGrupoEstrat = function (item: GrupoLegenda, ultimo: boolean) {
        const marcados = contarGrupo(checklistEstrat, item.grupo)
        const automarcados = autoItens[item.grupo]
        const total = marcados + automarcados.length
        return (
            <div style={{ marginBottom: ultimo ? 0 : "12px" }}>
                <div style={{ fontWeight: 600, color: "var(--prevent-text)", marginBottom: "8px" }}>
                    {item.sigla}
                    {total > 0 ? (
                        <span
                            style={{
                                fontWeight: 700,
                                marginLeft: "6px",
                                fontSize: 12,
                                color: "var(--prevent-text)",
                                background: total > marcados
                                    ? DADO.azul.suave
                                    : NIVEL.critico.suave,
                                border: `1px solid ${total > marcados
                                    ? DADO.azul.linha
                                    : NIVEL.critico.linha}`,
                                borderRadius: 10,
                                padding: "0 7px",
                            }}
                        >
                            {total} marcado{total === 1 ? "" : "s"}
                        </span>
                    ) : null}
                </div>
                {automarcados.length > 0 ? (
                    <div
                        style={{
                            fontSize: 11,
                            lineHeight: 1.4,
                            marginBottom: "6px",
                            color: "var(--prevent-text)",
                            opacity: 0.7,
                        }}
                    >
                        ✓ Derivados automaticamente:{" "}
                        {automarcados.join(" · ")}
                    </div>
                ) : null}
                <div className="prevent-chips-grid">
                    {item.itens.map(function (it, j) {
                        const ativo =
                            checklistEstrat[it.id] ===
                            true
                        return (
                            <div
                                key={j}
                                style={styles.chip(ativo)}
                                onClick={() =>
                                    setChecklistEstrat({
                                        ...checklistEstrat,
                                        [it.id]: !ativo,
                                    })
                                }
                            >
                                {it.label}
                            </div>
                        )
                    })}
                </div>
            </div>
        )
    }

    // Algoritmo PREVENT Dinâmico Conforme os Biomarcadores Preenchidos
    useEffect(() => {
        const i = parseInt(idade)
        const p = parseInt(pas)
        const ct = parseInt(colTotal)
        const h = parseInt(hdl)
        const valorTfg = parseInt(tfg)
        const valorHba1c = parseFloat(hba1c)
        const valorRac = parseFloat(rac)
        const valorLdl = parseFloat(ldl)
        const valorLpa = parseFloat(lpa)

        const examesOk = i && sexo && p && ct && h

        const temDiabetes = diabetes || (!isNaN(valorHba1c) && valorHba1c >= 6.5)
        const limiarDm2 = sexo === "F" ? 56 : 50
        const dm2AcimaLimiar = temDiabetes && !isNaN(i) && i >= limiarDm2
        const earAuto =
            (antiHipertensivos ? 1 : 0) +
            (fumante ? 1 : 0) +
            (cac === "10-100" || cac === "100-300" ? 1 : 0)
        const nEar = contarGrupo(checklistEstrat, "EAR") + earAuto
        const emarAuto =
            (nEar >= 3 ? 1 : 0) +
            (ct > 310 || valorLdl >= 190 ? 1 : 0)
        const emar = contarGrupo(checklistEstrat, "EMAR") + emarAuto > 0
        const nEventos = contarGrupo(checklistEstrat, "ECVA")
        const condAuto =
            (!isNaN(i) && i >= 65 ? 1 : 0) +
            (temDiabetes ? 1 : 0) +
            (antiHipertensivos ? 1 : 0) +
            (!isNaN(valorTfg) && valorTfg < 60 ? 1 : 0) +
            (fumante ? 1 : 0)
        const nCondicoesBase = contarGrupo(checklistEstrat, "CONDICOES") + condAuto
        const nCondicoes = nCondicoesBase
        const agravante = contarGrupo(checklistEstrat, "AGRAVANTE") +
            (!isNaN(valorLpa) && valorLpa > 50 ? 1 : 0) > 0
        const ldlConhecido = ldl !== "" && !isNaN(valorLdl) && valorLdl > 0
        const ldlMuitoAlto = ldlConhecido && valorLdl >= 190
        const ldlIntermediario = ldlConhecido && valorLdl >= 160 && valorLdl < 190
        const lpaAlto = !isNaN(valorLpa) && valorLpa > 180

        const temCriterioDefinidor =
            nEventos >= 2 ||
            (nEventos === 1 && nCondicoes >= 2) ||
            doencaAtero ||
            cac === ">300" ||
            (temDiabetes && (nEar >= 3 || emar)) ||
            subclinica ||
            cac === "100-300" ||
            ldlMuitoAlto ||
            lpaAlto ||
            (temDiabetes && dm2AcimaLimiar) ||
            (temDiabetes && (nEar === 1 || nEar === 2) && !emar) ||
            (temDiabetes && !dm2AcimaLimiar && nEar === 0 && !emar)

        if (!examesOk && !temCriterioDefinidor) {
            setResultado(null)
            return
        }

        let riscoCalculado = 0

        if (examesOk) {
            const X_id = (i - 55) / 10
            const X_pas_min = (Math.min(p, 110) - 110) / 20
            const X_pas_max = (Math.max(p, 110) - 130) / 20
            const X_ct = ct * 0.02586 - 3.5
            const X_hdl = (h * 0.02586 - 1.3) / 0.3
            const X_tfg_min =
                (Math.min(!isNaN(valorTfg) ? valorTfg : 90, 60) - 60) / -15
            const X_tfg_max =
                (Math.max(!isNaN(valorTfg) ? valorTfg : 90, 60) - 90) / -15

            const temHbA1c = hba1c !== "" && !isNaN(valorHba1c)
            const temRac = rac !== "" && !isNaN(valorRac) && valorRac > 0
            const temDiab = diabetes ? 1 : 0
            const temFum = fumante ? 1 : 0
            const temAntiHip = antiHipertensivos ? 1 : 0
            const temEstatina = usoEstatinas ? 1 : 0

            let linearPredictor = 0

            if (sexo === "F") {
                if (!temHbA1c && !temRac) {
                    // 1. Modelo Feminino BASE
                    linearPredictor =
                        -3.307728 +
                        0.7939329 * X_id +
                        0.0305239 * X_ct -
                        0.1606857 * X_hdl -
                        0.2394003 * X_pas_min +
                        0.3600781 * X_pas_max +
                        0.8667604 * temDiab +
                        0.5360739 * temFum +
                        0.6045917 * X_tfg_min +
                        0.0433769 * X_tfg_max +
                        0.3151672 * temAntiHip -
                        0.1477655 * temEstatina -
                        0.0663612 * temAntiHip * X_pas_max +
                        0.1197879 * temEstatina * X_ct -
                        0.0819715 * X_id * X_ct +
                        0.0306769 * X_id * X_hdl -
                        0.0946348 * X_id * X_pas_max -
                        0.27057 * temDiab * X_id -
                        0.078715 * temFum * X_id -
                        0.1637806 * X_id * X_tfg_min
                } else if (temHbA1c && !temRac) {
                    // 2. Modelo Feminino com HbA1c
                    const f_hba1c =
                        temDiab === 1
                            ? 0.1338348 * (valorHba1c - 5.3)
                            : 0.1622409 * (valorHba1c - 5.3)
                    linearPredictor =
                        -3.306162 +
                        0.7858178 * X_id +
                        0.0194438 * X_ct -
                        0.1521964 * X_hdl -
                        0.2296681 * X_pas_min +
                        0.3465777 * X_pas_max +
                        0.5366241 * temDiab +
                        0.5411682 * temFum +
                        0.5931898 * X_tfg_min +
                        0.0472458 * X_tfg_max +
                        0.3158567 * temAntiHip -
                        0.1535174 * temEstatina -
                        0.0687752 * temAntiHip * X_pas_max +
                        0.1054746 * temEstatina * X_ct -
                        0.0761119 * X_id * X_ct +
                        0.0307469 * X_id * X_hdl -
                        0.0905966 * X_id * X_pas_max -
                        0.2241857 * temDiab * X_id -
                        0.080186 * temFum * X_id -
                        0.1667286 * X_id * X_tfg_min +
                        f_hba1c
                } else if (!temHbA1c && temRac) {
                    // 3. Modelo Feminino com RAC
                    linearPredictor =
                        -3.738341 +
                        0.7969249 * X_id +
                        0.0256635 * X_ct -
                        0.1588107 * X_hdl -
                        0.2255701 * X_pas_min +
                        0.3396649 * X_pas_max +
                        0.8047515 * temDiab +
                        0.5285338 * temFum +
                        0.4803511 * X_tfg_min +
                        0.0434472 * X_tfg_max +
                        0.2985207 * temAntiHip -
                        0.1497787 * temEstatina -
                        0.0742889 * temAntiHip * X_pas_max +
                        0.106756 * temEstatina * X_ct -
                        0.0778126 * X_id * X_ct +
                        0.0306768 * X_id * X_hdl -
                        0.0907168 * X_id * X_pas_max -
                        0.2705122 * temDiab * X_id -
                        0.0830564 * temFum * X_id -
                        0.1389249 * X_id * X_tfg_min +
                        0.1793037 * Math.log(valorRac)
                } else {
                    // 4. Modelo Feminino COMPLETO (HbA1c + RAC)
                    const f_hba1c_full =
                        temDiab === 1
                            ? 0.1298513 * (valorHba1c - 5.3)
                            : 0.1412555 * (valorHba1c - 5.3)

                    // SDI adjustment terms (from cvd.js official formula)
                    const sdiAdjustment = 0
                    // Note: SDI values would need to be added as input parameters
                    // For now, using 0 as placeholder since SDI is not in current UI

                    // Missing value adjustments
                    const sdiMissingAdjustment = 0.1804508 // SDI missing or empty
                    const uacrMissingAdjustment = rac === "" ? 0.0198413 : 0
                    const hba1cMissingAdjustment = hba1c === "" ? 0.0031658 : 0

                    linearPredictor =
                        -3.860385 +
                        0.7716794 * X_id +
                        0.0062109 * X_ct -
                        0.1547756 * X_hdl -
                        0.1933123 * X_pas_min +
                        0.3071217 * X_pas_max +
                        0.496753 * temDiab +
                        0.466605 * temFum +
                        0.4780697 * X_tfg_min +
                        0.0529077 * X_tfg_max +
                        0.3034892 * temAntiHip -
                        0.1556524 * temEstatina -
                        0.0667026 * temAntiHip * X_pas_max +
                        0.1061825 * temEstatina * X_ct -
                        0.0742271 * X_id * X_ct +
                        0.0288245 * X_id * X_hdl -
                        0.0875188 * X_id * X_pas_max -
                        0.2267102 * temDiab * X_id -
                        0.0676125 * temFum * X_id -
                        0.1493231 * X_id * X_tfg_min +
                        sdiAdjustment +
                        f_hba1c_full +
                        sdiMissingAdjustment +
                        uacrMissingAdjustment -
                        hba1cMissingAdjustment +
                        0.1645922 * Math.log(valorRac)
                }
            } else {
                // BLOCO MASCULINO
                if (!temHbA1c && !temRac) {
                    // 1. Modelo Masculino BASE
                    linearPredictor =
                        -3.031168 +
                        0.7688528 * X_id +
                        0.0736174 * X_ct -
                        0.0954431 * X_hdl -
                        0.4347345 * X_pas_min +
                        0.3362658 * X_pas_max +
                        0.7692857 * temDiab +
                        0.4386871 * temFum +
                        0.5378979 * X_tfg_min +
                        0.0164827 * X_tfg_max +
                        0.288879 * temAntiHip -
                        0.1337349 * temEstatina -
                        0.0475924 * temAntiHip * X_pas_max +
                        0.150273 * temEstatina * X_ct -
                        0.0517874 * X_id * X_ct +
                        0.0191169 * X_id * X_hdl -
                        0.1049477 * X_id * X_pas_max -
                        0.2251948 * temDiab * X_id -
                        0.0895067 * temFum * X_id -
                        0.1543702 * X_id * X_tfg_min
                } else if (temHbA1c && !temRac) {
                    // 2. Modelo Masculino com HbA1c
                    const m_hba1c =
                        temDiab === 1
                            ? 0.13159 * (valorHba1c - 5.3)
                            : 0.1295185 * (valorHba1c - 5.3)
                    linearPredictor =
                        -3.040901 +
                        0.7699177 * X_id +
                        0.0605093 * X_ct -
                        0.0888525 * X_hdl -
                        0.417713 * X_pas_min +
                        0.3288657 * X_pas_max +
                        0.4759471 * temDiab +
                        0.4385663 * temFum +
                        0.5334616 * X_tfg_min +
                        0.0206431 * X_tfg_max +
                        0.2917524 * temAntiHip -
                        0.1383313 * temEstatina -
                        0.0482622 * temAntiHip * X_pas_max +
                        0.1393796 * temEstatina * X_ct -
                        0.0463501 * X_id * X_ct +
                        0.0205926 * X_id * X_hdl -
                        0.1037717 * X_id * X_pas_max -
                        0.1737697 * temDiab * X_id -
                        0.0915839 * temFum * X_id -
                        0.1637039 * X_id * X_tfg_min +
                        m_hba1c
                } else if (!temHbA1c && temRac) {
                    // 3. Modelo Masculino com RAC
                    linearPredictor =
                        -3.510705 +
                        0.7768655 * X_id +
                        0.0659949 * X_ct -
                        0.0951111 * X_hdl -
                        0.420667 * X_pas_min +
                        0.3120151 * X_pas_max +
                        0.698521 * temDiab +
                        0.4314669 * temFum +
                        0.3841364 * X_tfg_min +
                        0.009384 * X_tfg_max +
                        0.2676494 * temAntiHip -
                        0.1390966 * temEstatina -
                        0.0579315 * temAntiHip * X_pas_max +
                        0.1383719 * temEstatina * X_ct -
                        0.0488332 * X_id * X_ct +
                        0.0200406 * X_id * X_hdl -
                        0.102454 * X_id * X_pas_max -
                        0.2236355 * temDiab * X_id -
                        0.089485 * temFum * X_id -
                        0.1321848 * X_id * X_tfg_min +
                        0.1887974 * Math.log(valorRac)
                } else {
                    // 4. Modelo Masculino COMPLETO (HbA1c + RAC)
                    const m_hba1c_full =
                        temDiab === 1
                            ? 0.1165698 * (valorHba1c - 5.3)
                            : 0.1048297 * (valorHba1c - 5.3)

                    // SDI adjustment terms (from cvd.js official formula)
                    const sdiAdjustment = 0
                    // Note: SDI values would need to be added as input parameters
                    // For now, using 0 as placeholder since SDI is not in current UI

                    // Missing value adjustments
                    const sdiMissingAdjustment = 0.144759 // SDI missing or empty
                    const uacrMissingAdjustment = rac === "" ? 0.1095674 : 0
                    const hba1cMissingAdjustment = hba1c === "" ? 0.0230072 : 0

                    linearPredictor =
                        -3.631387 +
                        0.7847578 * X_id +
                        0.0534485 * X_ct -
                        0.0911282 * X_hdl -
                        0.4921973 * X_pas_min +
                        0.2972415 * X_pas_max +
                        0.4527054 * temDiab +
                        0.3726641 * temFum +
                        0.3886854 * X_tfg_min +
                        0.0081661 * X_tfg_max +
                        0.2508052 * temAntiHip -
                        0.1538484 * temEstatina -
                        0.0474695 * temAntiHip * X_pas_max +
                        0.1415382 * temEstatina * X_ct -
                        0.0436455 * X_id * X_ct +
                        0.0199549 * X_id * X_hdl -
                        0.1022686 * X_id * X_pas_max -
                        0.1762507 * temDiab * X_id -
                        0.0715873 * temFum * X_id -
                        0.1428668 * X_id * X_tfg_min +
                        sdiAdjustment +
                        m_hba1c_full +
                        sdiMissingAdjustment +
                        uacrMissingAdjustment -
                        hba1cMissingAdjustment +
                        0.1772853 * Math.log(valorRac)
                }
            }

            riscoCalculado =
                (Math.exp(linearPredictor) / (1 + Math.exp(linearPredictor))) *
                100
        }

        // Calculate vascular age (tenYearRisk) based on cvd.js formula
        let idadeVascular = ""
        if (examesOk && nEventos === 0) {
            if (sexo === "F") {
                idadeVascular = Math.round(
                    45.03746 + 11.27498 * Math.log((riscoCalculado / 100) * 100)
                ).toString()
            } else {
                idadeVascular = Math.round(
                    41.55092 + 11.7171 * Math.log((riscoCalculado / 100) * 100)
                ).toString()
            }
        }

        // Estratificação clínica em 5 categorias (Risco Baixo → Extremo)
        const criterios: string[] = []
        let categoriaRisco = "Baixo"

        if (nEventos >= 2) {
            categoriaRisco = "Extremo"
            criterios.push("2 ou mais eventos cardiovasculares ateroscleróticos maiores")
        } else if (nEventos === 1 && nCondicoes >= 2) {
            categoriaRisco = "Extremo"
            criterios.push("1 evento cardiovascular aterosclerótico maior + 2 ou mais condições de alto risco")
        } else if (doencaAtero) {
            categoriaRisco = "Muito Alto"
            criterios.push("Carga significativa de doença aterosclerótica ou obstrução ≥ 50% em qualquer território arterial")
        } else if (cac === ">300") {
            categoriaRisco = "Muito Alto"
            criterios.push("Escore de cálcio coronariano (CAC) > 300 UA")
        } else if (temDiabetes && (nEar >= 3 || emar)) {
            categoriaRisco = "Muito Alto"
            criterios.push("DM2 com 3 ou mais estratificadores de alto risco (EAR) ou com EMAR")
        } else if (examesOk && riscoCalculado >= 20) {
            categoriaRisco = "Alto"
            criterios.push("Risco estimado ≥ 20% em 10 anos")
        } else if (examesOk && riscoCalculado >= 5 && agravante) {
            categoriaRisco = "Alto"
            criterios.push("Risco estimado entre 5 e <20% com fator agravante de risco")
        } else if (subclinica || cac === "100-300") {
            categoriaRisco = "Alto"
            criterios.push("Aterosclerose subclínica (placas, CAC entre 100-300 UA ou percentil > 75, aneurisma de aorta)")
        } else if (ldlMuitoAlto) {
            categoriaRisco = "Alto"
            criterios.push("LDL-c ≥ 190 mg/dL")
        } else if (lpaAlto) {
            categoriaRisco = "Alto"
            criterios.push("Lp(a) > 180 mg/dL (> 390 nmol/L)")
        } else if (temDiabetes && dm2AcimaLimiar) {
            categoriaRisco = "Alto"
            criterios.push(`DM2 com idade ≥ ${limiarDm2} anos`)
        } else if (temDiabetes && (nEar === 1 || nEar === 2) && !emar) {
            categoriaRisco = "Alto"
            criterios.push("DM2 com 1 a 2 estratificadores de alto risco (EAR), sem EMAR")
        } else if (examesOk && riscoCalculado < 5 && (agravante || ldlIntermediario)) {
            categoriaRisco = "Intermediário"
            criterios.push("Risco estimado < 5% com fator agravante de risco ou LDL-c 160-189 mg/dL")
        } else if (examesOk && riscoCalculado >= 5 && !agravante) {
            categoriaRisco = "Intermediário"
            criterios.push("Risco estimado entre 5 e <20% sem fator agravante de risco")
        } else if (temDiabetes && !dm2AcimaLimiar && nEar === 0 && !emar) {
            categoriaRisco = "Intermediário"
            criterios.push(`DM2 com idade < ${limiarDm2} anos, sem EAR ou EMAR`)
        } else if (examesOk) {
            categoriaRisco = "Baixo"
            criterios.push("Risco estimado < 5% em 10 anos, sem fator agravante, LDL-c < 160 mg/dL e ausência de DM2")
        } else {
            categoriaRisco = "Baixo"
            criterios.push("Mantém risco baixo conforme os dados informados")
        }

        let alvoLdl = "",
            alvoNaoHdl = "",
            alvoApoB = "",
            estatinaSugerida = "",
            seguimento = ""
        switch (categoriaRisco) {
            case "Extremo":
                alvoLdl = "< 40 mg/dL (redução ≥ 50% do basal)"
                alvoNaoHdl = "Não-HDL < 70 mg/dL"
                alvoApoB = "ApoB < 45 mg/dL"
                estatinaSugerida =
                    "Alta intensidade + ezetimiba e, se necessário, iPCSK9 ou inclisiran para atingir o alvo. Não reduzir intensidade."
                seguimento =
                    "Risco extremo: controle periódico do perfil lipídico, adesão estrita e reavaliação farmacológica até alcançar a meta."
                break
            case "Muito Alto":
                alvoLdl = "< 50 mg/dL (redução ≥ 50% do basal)"
                alvoNaoHdl = "Não-HDL < 80 mg/dL"
                alvoApoB = "ApoB < 55 mg/dL"
                estatinaSugerida = usoEstatinas
                    ? "Intensificar: alta intensidade (atorvastatina 40-80mg ou rosuvastatina 20-40mg) + ezetimiba 10mg se fora da meta."
                    : "Alta intensidade: atorvastatina 40-80mg OU rosuvastatina 20-40mg. Se não atingir alvo, associar ezetimiba 10mg."
                seguimento =
                    "Doença aterosclerótica ou DM2 de muito alto risco. Controle estrito de fatores metabólicos. Repetir perfil lipídico em 4 a 8 semanas."
                break
            case "Alto":
                alvoLdl = "< 70 mg/dL (redução ≥ 50% do basal)"
                alvoNaoHdl = "Não-HDL < 100 mg/dL"
                alvoApoB = "ApoB < 70 mg/dL"
                estatinaSugerida = usoEstatinas
                    ? "Manter terapia ou intensificar se fora da meta. Considerar atorvastatina 40-80mg ou rosuvastatina 20-40mg. Associar ezetimiba 10mg se necessário."
                    : "Alta intensidade: atorvastatina 40mg OU rosuvastatina 20mg."
                seguimento =
                    "Prevenção primária de alto risco ou critério clínico. Foco em atingir a meta terapêutica de LDL de forma agressiva."
                break
            case "Intermediário":
                alvoLdl = "< 100 mg/dL (redução ≥ 30% do basal)"
                alvoNaoHdl = "Não-HDL < 130 mg/dL"
                alvoApoB = "ApoB < 90 mg/dL"
                estatinaSugerida = usoEstatinas
                    ? "Manter esquema atual se LDL estiver dentro da meta (< 100 mg/dL). Se acima, titular dose ou trocar por mais potente."
                    : "Moderada intensidade: atorvastatina 10-20mg, rosuvastatina 5-10mg ou sinvastatina 20-40mg."
                seguimento =
                    "Discussão clínica compartilhada. Avaliar presença de fatores agravantes de risco para guiar a intensidade do tratamento."
                break
            default:
                alvoLdl = "< 115 mg/dL (redução ≥ 30% do basal)"
                alvoNaoHdl = "Não-HDL < 145 mg/dL"
                alvoApoB = "ApoB < 100 mg/dL"
                estatinaSugerida =
                    "Não indicado o início de estatinas (salvo se indicação prévia)."
                seguimento =
                    "Estimular hábitos de vida saudáveis. Reestratificação em 3 a 5 anos."
        }

        setResultado({
            risco10Anos:
                examesOk && nEventos === 0
                    ? `${riscoCalculado.toFixed(1)}%`
                    : "Não calculável",
            idadeVascular:
                examesOk && nEventos === 0 ? idadeVascular : "Não calculável",
            categoriaRisco,
            alvoLdl,
            alvoNaoHdl,
            alvoApoB,
            estatinaSugerida,
            seguimento,
            criterios,
        })
    }, [
        idade,
        sexo,
        pas,
        colTotal,
        hdl,
        tfg,
        hba1c,
        rac,
        ldl,
        lpa,
        cac,
        checklistEstrat,
        diabetes,
        fumante,
        antiHipertensivos,
        usoEstatinas,
        subclinica,
        doencaAtero,
    ])

    const updateIpss = useCallback((questionId: string, value: string) => {
        setIpssQuestions(prev => prev.map(q => q.id === questionId ? { ...q, value } : q))
    }, [])

    const updateGad7 = useCallback((questionId: string, value: string) => {
        setGad7Questions(prev => prev.map(q => q.id === questionId ? { ...q, value } : q))
    }, [])

    const updatePhq9 = useCallback((questionId: string, value: string) => {
        setPhq9Questions(prev => prev.map(q => q.id === questionId ? { ...q, value } : q))
    }, [])

    const updateFagerstrom = useCallback((questionId: string, value: string) => {
        setFagerstromQuestions(prev => prev.map(q => q.id === questionId ? { ...q, value } : q))
    }, [])

    const updateAudit = useCallback((questionId: string, value: string) => {
        setAuditQuestions(prev => prev.map(q => q.id === questionId ? { ...q, value } : q))
    }, [])

    const toolConfig: Record<string, ScoreToolConfig | null> = {
            ipss: {
                cargaKey: "ipss",
                title: "IPSS (International Prostate Symptom Score)",
                subtitle: "sobre os últimos 30 dias, quantas vezes teve:",
                questions: ipssQuestions, total: ipss.total, maxScore: ipss.maxScore,
                severity: ipssSeverity,
                ranges: [
                    { max: 7, label: "Leve", nivel: NIVEL.ok },
                    { max: 19, label: "Moderado", nivel: NIVEL.moderado },
                    { max: 35, label: "Grave", nivel: NIVEL.critico },
                ],
                interpretation: (t: number) => [
                    t <= 7 ? "Sintomas leves — observação clínica" : t <= 19 ? "Sintomas moderados — considerar tratamento" : "Sintomas graves — tratamento indicado",
                ],
                update: updateIpss,
                extra: ipssQolIdx >= 0 ? (
                    <div style={{ marginTop: "12px", padding: "10px 12px", borderRadius: "8px", background: "rgba(120,120,120,0.06)", border: "1px solid var(--prevent-border)" }}>
                        <div style={styles.condutaTitle}>Qualidade de Vida</div>
                        <div style={{ fontSize: "20px", fontWeight: 700, color: "var(--prevent-text)" }}>{ipssQolIdx} <span style={{ fontSize: "13px", fontWeight: 400, color: "var(--prevent-text-muted)" }}>/ 6</span></div>
                        {ipssQolIdx >= 4 && <div style={{ ...styles.condutaTitle, marginTop: "6px", color: "var(--danger)" }}>Paciente refere alta insatisfação</div>}
                    </div>
                ) : undefined,
            },
            gad7: {
                cargaKey: "gad7",
                title: "GAD-7 (Generalized Anxiety Disorder)",
                subtitle: "nas últimas 2 semanas, com que frequência:",
                questions: gad7Questions, total: gad7.total, maxScore: gad7.maxScore,
                severity: gad7Severity,
                ranges: [
                    { max: 4, label: "Mínimo", nivel: NIVEL.ok },
                    { max: 9, label: "Leve", nivel: NIVEL.leve },
                    { max: 14, label: "Moderado", nivel: NIVEL.moderado },
                    { max: 21, label: "Grave", nivel: NIVEL.critico },
                ],
                interpretation: (t: number) => [
                    t <= 4 ? "Ansiedade mínima — monitoramento" : t <= 9 ? "Ansiedade leve — considerar avaliação" : t <= 14 ? "Ansiedade moderada — tratamento indicado" : "Ansiedade grave — encaminhamento psiquiátrico",
                ],
                update: updateGad7,
            },
            phq9: {
                cargaKey: "phq9",
                title: "PHQ-9 (Patient Health Questionnaire)",
                subtitle: "nas últimas 2 semanas, com que frequência:",
                questions: phq9Questions, total: phq9.total, maxScore: phq9.maxScore,
                severity: phq9Severity,
                ranges: [
                    { max: 4, label: "Mínimo", nivel: NIVEL.ok },
                    { max: 9, label: "Leve", nivel: NIVEL.leve },
                    { max: 14, label: "Moderado", nivel: NIVEL.moderado },
                    { max: 19, label: "Mod.-grave", nivel: NIVEL.grave },
                    { max: 27, label: "Grave", nivel: NIVEL.critico },
                ],
                interpretation: (t: number) => {
                    const lines = [
                        t <= 4 ? "Depressão mínima" : t <= 9 ? "Depressão leve" : t <= 14 ? "Depressão moderada" : t <= 19 ? "Depressão moderadamente grave" : "Depressão grave",
                    ]
                    if (phq9Questions.find(q => q.id === "phq9_morte" && q.options.indexOf(q.value) >= 1)) {
                        lines.push("Atenção: avaliar risco suicida (item 9)")
                    }
                    return lines
                },
                update: updatePhq9,
            },
            fagerstrom: {
                cargaKey: "fagerstrom",
                title: "Fagerström (Dependência à Nicotina)",
                subtitle: "sobre seus hábitos com tabaco:",
                questions: fagerstromQuestions, total: fagerstrom.total, maxScore: fagerstrom.maxScore,
                severity: fagerstromSeverity,
                ranges: [
                    { max: 2, label: "Muito baixa", nivel: NIVEL.ok },
                    { max: 4, label: "Baixa", nivel: NIVEL.leve },
                    { max: 5, label: "Média", nivel: NIVEL.moderado },
                    { max: 7, label: "Alta", nivel: NIVEL.grave },
                    { max: 10, label: "Muito alta", nivel: NIVEL.critico },
                ],
                interpretation: (t: number) => [
                    t <= 2 ? "Dependência muito baixa — chance alta de sucesso ao parar" : t <= 4 ? "Dependência baixa — bom prognóstico para cessação" : t <= 5 ? "Dependência moderada — considerar suporte farmacológico" : t <= 7 ? "Dependência alta — intervenção farmacológica recomendada" : "Dependência muito alta — terapia combinada indicada",
                ],
                update: updateFagerstrom,
            },
            audit: {
                cargaKey: "audit",
                title: "AUDIT (Identificação de Problemas com Álcool)",
                subtitle: "nos últimos 12 meses:",
                questions: auditQuestions, total: audit.total, maxScore: audit.maxScore,
                severity: auditSeverity,
                ranges: [
                    { max: 7, label: "Baixo risco", nivel: NIVEL.ok },
                    { max: 15, label: "Consumo de risco", nivel: NIVEL.moderado },
                    { max: 19, label: "Consumo nocivo", nivel: NIVEL.grave },
                    { max: 40, label: "Possível dependência", nivel: NIVEL.critico },
                ],
                interpretation: (t: number) => [
                    t <= 7 ? "Consumo baixo risco — orientação padrão" : t <= 15 ? "Consumo de risco — aconselhamento breve" : t <= 19 ? "Consumo nocivo — intervenção breve indicada" : "Possível dependência — encaminhamento para tratamento especializado",
                ],
                update: updateAudit,
            },
        }
        const renderQuestionRows = (cfg: ScoreToolConfig | null) => {
        if (!cfg) return null
        if (cfg.questions.length === 0) {
            const estado = cargaQuestoes[cfg.cargaKey]
            return (
                <div
                    role={estado === "erro" ? "alert" : "status"}
                    style={{
                        gridColumn: "1 / -1",
                        padding: "16px",
                        borderRadius: "10px",
                        border: `1px solid ${estado === "erro" ? "var(--danger-line)" : "var(--prevent-border)"}`,
                        background: estado === "erro" ? "var(--danger-soft)" : "var(--prevent-input-bg)",
                        color: estado === "erro" ? "var(--danger)" : "var(--prevent-text-muted)",
                        fontSize: "14px",
                        lineHeight: 1.5,
                    }}
                >
                    {estado === "carregando" && <Spinner />}
                    {estado === "erro" && "Não foi possível carregar as perguntas deste instrumento."}
                    {estado === "vazio" && "Nenhuma pergunta encontrada para este instrumento."}
                    {estado !== "carregando" && (
                        <button
                            type="button"
                            onClick={() => carregarQuestoes(cfg.cargaKey)}
                            style={{
                                display: "block",
                                marginTop: "10px",
                                padding: "8px 16px",
                                borderRadius: "8px",
                                border: "1px solid var(--prevent-border)",
                                background: "var(--prevent-input-bg)",
                                color: "var(--prevent-text)",
                                fontSize: "13px",
                                fontWeight: 600,
                                fontFamily: "inherit",
                                cursor: "pointer",
                            }}
                        >
                            tentar de novo
                        </button>
                    )}
                </div>
            )
        }
        return (<>
                    {cfg.questions.map((q) => {
                        const idx = q.value !== "" ? q.options.indexOf(q.value) : -1
                        const hue = idx >= 0 ? Math.round(120 - (idx / (q.options.length - 1)) * 120) : 0
                        const accent = idx >= 0 ? `hsl(${hue}, 70%, 42%)` : "var(--prevent-text-muted)"
                        return (
                            <React.Fragment key={q.id}>
                                {q.section === "qualidade_de_vida" && cfg.questions.indexOf(q) === cfg.questions.findIndex((x) => x.section === "qualidade_de_vida") && (
                                    <div style={styles.sectionLabel}>Qualidade de Vida</div>
                                )}
                                <div className="ipss-slider-row">
                                    {q.options.length === 2 ? (<>
                                    <span id={`${uid}-${cfg.cargaKey}-${q.id}-label`} className="ipss-slider-label">{q.label}</span>
                                        <div className="prevent-chips-grid" role="group" aria-labelledby={`${uid}-${cfg.cargaKey}-${q.id}-label`}>
                                            {q.options.map((opt, i) => {
                                                const isSelected = idx === i
                                                const pontua = q.pesos[i] > 0
                                                const activeColor = pontua ? "var(--danger)" : "var(--ok)"
                                                const activeBg = pontua ? "var(--danger-soft)" : "var(--ok-soft)"
                                                return (
                                                    <div
                                                        key={i}
                                                        style={{
                                                            padding: "5px 14px",
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            justifyContent: "center",
                                                            lineHeight: 1.25,
                                                            borderRadius: "20px",
                                                            fontSize: "13px",
                                                            cursor: "pointer",
                                                            userSelect: "none",
                                                            background: isSelected ? activeBg : "var(--prevent-input-bg)",
                                                            border: `1px solid ${isSelected ? activeColor : "var(--prevent-border)"}`,
                                                            color: isSelected ? activeColor : "var(--prevent-text-muted)",
                                                            fontWeight: isSelected ? 600 : 400,
                                                            transition: "var(--transition-feedback)",
                                                        }}
                                                        onClick={() => cfg.update(q.id, q.value === opt ? "" : opt)}
                                                    >
                                                        {opt}
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </>) : (<>
                                    <label className="ipss-slider-label" htmlFor={`${uid}-${cfg.cargaKey}-${q.id}`}>{q.label}</label>
                                    <input
                                        id={`${uid}-${cfg.cargaKey}-${q.id}`}
                                        type="range"
                                        className="ipss-range"
                                        min={0}
                                        max={q.options.length - 1}
                                        step={1}
                                        value={idx >= 0 ? idx : 0}
                                        onChange={(e) => {
                                            const newIdx = parseInt(e.target.value)
                                            cfg.update(q.id, q.value === q.options[newIdx] ? "" : q.options[newIdx])
                                        }}
                                        style={{
                                            ["--ipss-accent" as string]: accent,
                                            background: idx >= 0
                                                ? `linear-gradient(to right, ${accent} 0%, ${accent} ${(idx / (q.options.length - 1)) * 100}%, var(--prevent-border) ${(idx / (q.options.length - 1)) * 100}%, var(--prevent-border) 100%)`
                                                : `var(--prevent-border)`,
                                        }}
                                    />
                                    <div className="ipss-slider-value" style={{ color: accent }}>
                                        {idx >= 0 ? q.options[idx] : "—"}
                                    </div>
                                    </>)}
                                </div>
                            </React.Fragment>
                        )
                    })}
        </>)
    }

    const renderEstagioSlider = () => {
        const idx = estagioIdx
        const hue = idx >= 0 ? Math.round((idx / (ESTAGIOS_MOTIVACAO.length - 1)) * 120) : 0
        const accent = idx >= 0 ? `hsl(${hue}, 70%, 42%)` : "var(--prevent-text-muted)"
        return (
            <div className="ipss-slider-row">
                <label className="ipss-slider-label" htmlFor={`${uid}-estagio-motivacao`}>Fase de mudança (Prochaska &amp; DiClemente)</label>
                <input
                    id={`${uid}-estagio-motivacao`}
                    type="range"
                    className="ipss-range"
                    min={0}
                    max={ESTAGIOS_MOTIVACAO.length - 1}
                    step={1}
                    value={idx >= 0 ? idx : 0}
                    onChange={(e) => setEstagioMotivacao(ESTAGIOS_MOTIVACAO[parseInt(e.target.value)])}
                    style={{
                        ["--ipss-accent" as string]: accent,
                        background: idx >= 0
                            ? `linear-gradient(to right, ${accent} 0%, ${accent} ${(idx / (ESTAGIOS_MOTIVACAO.length - 1)) * 100}%, var(--prevent-border) ${(idx / (ESTAGIOS_MOTIVACAO.length - 1)) * 100}%, var(--prevent-border) 100%)`
                            : `var(--prevent-border)`,
                    }}
                />
                <div className="ipss-slider-value" style={{ color: accent }}>
                    {idx >= 0 ? ESTAGIOS_MOTIVACAO[idx] : "—"}
                </div>
            </div>
        )
    }

    const renderScoreTool = (cfg: ScoreToolConfig | null, mostrarTitulo: boolean, grupoId: string) => {
        if (!cfg) return null
        if (cfg.questions.length === 0) {
            return (<>
                {mostrarTitulo && <div style={styles.title}>{cfg.title}</div>}
                {mostrarTitulo && <div style={styles.subtitle}>{cfg.subtitle}</div>}
                <div className="prevent-root">
                    <div className="prevent-fields-grid">{renderQuestionRows(cfg)}</div>
                </div>
            </>)
        }
        const currentRange = cfg.ranges.find((r) => cfg.total <= r.max) || cfg.ranges[cfg.ranges.length - 1]
        const pct = cfg.maxScore > 0 ? (cfg.total / cfg.maxScore) * 100 : 0
        return (<>
            {mostrarTitulo && <div style={styles.title}>{cfg.title}</div>}
            {mostrarTitulo && <div style={styles.subtitle}>{cfg.subtitle}</div>}
            <div className="prevent-root">
                <div className="prevent-fields-grid">
                    {renderQuestionRows(cfg)}
                </div>
                <div style={{ position: "sticky" as const, top: "48px" }}>
                    <div
                        className="prevent-result-card"
                        style={{
                            background: currentRange.nivel.suave,
                            border: `1px solid ${currentRange.nivel.linha}`,
                        }}
                    >
                        <div style={styles.resultHeader}>
                            <span className="prevent-badge-risco" style={{ background: currentRange.nivel.cor, color: currentRange.nivel.texto, border: `1px solid ${currentRange.nivel.cor}` }}>
                                {currentRange.label}
                            </span>
                            <BotaoCopiarResultado texto={getOutputRef.current(grupoId) || ""} />
                        </div>
                        <div style={styles.label}>Pontuação</div>
                        <div style={styles.scoreValue}>{cfg.total}<span style={{ fontSize: "16px", fontWeight: 400, color: "var(--prevent-text-muted)" }}> / {cfg.maxScore}</span></div>
                        <div style={{ marginTop: "8px", borderRadius: "6px", overflow: "hidden", height: "6px", background: "var(--prevent-border)" }}>
                            <div style={{ height: "100%", width: `${pct}%`, background: currentRange.nivel.cor, transition: "width 0.3s ease, background 0.3s ease" }} />
                        </div>
                        <div className="conduta-box">
                            <div style={styles.ldlAlvoBox}>
                                <div style={{ ...styles.condutaTitle, color: currentRange.nivel.cor }}>Interpretação</div>
                                {cfg.interpretation(cfg.total).map((line: string, i: number) => (
                                    <div key={i} style={{ fontSize: "14px", fontWeight: i === 0 ? 600 : 400, color: "var(--prevent-text)", marginTop: i > 0 ? "4px" : 0 }}>{line}</div>
                                ))}
                            </div>
                            {cfg.extra}
                        </div>
                    </div>
                </div>
            </div>
        </>)
    }

    const scoreToolsContent = activeTab === "tabagismo" ? (<>
        <div style={styles.title}>Tabagismo</div>
        <div className="prevent-root">
            <div className="prevent-fields-grid">
                <div style={styles.sectionLabel}>Carga tabágica</div>
                <div style={styles.inputGroup}>
                    <label htmlFor={`${uid}-cigarros-dia`} style={styles.label}>Cigarros por dia</label>
                    <input type="text" inputMode="decimal" placeholder="Ex: 20" id={`${uid}-cigarros-dia`} value={cigarrosDia} onChange={(e) => setCigarrosDia(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))} style={styles.input} />
                </div>
                <div style={styles.inputGroup}>
                    <label htmlFor={`${uid}-anos-tabagismo`} style={styles.label}>Anos de tabagismo</label>
                    <input type="text" inputMode="decimal" placeholder="Ex: 15" id={`${uid}-anos-tabagismo`} value={anosTabagismo} onChange={(e) => setAnosTabagismo(e.target.value.replace(/,/g, ".").replace(/[^0-9.]/g, "").slice(0, 4))} style={styles.input} />
                </div>
                <div style={styles.inputGroup}>
                    <label htmlFor={`${uid}-tempo-primeiro-cigarro`} style={styles.label}>Tempo até o 1º cigarro do dia (horas)</label>
                    <input type="text" inputMode="decimal" placeholder="Ex: 2" id={`${uid}-tempo-primeiro-cigarro`} value={tempoPrimeiroCigarro} onChange={(e) => setTempoPrimeiroCigarro(e.target.value.replace(/,/g, ".").replace(/[^0-9.]/g, "").slice(0, 4))} style={styles.input} />
                </div>

                <div style={{ ...styles.sectionLabel, marginTop: "20px" }}>Fagerström (Dependência à Nicotina)</div>
                {renderQuestionRows(toolConfig.fagerstrom)}

                <div style={{ ...styles.sectionLabel, marginTop: "20px" }}>Estágio de motivação para cessação</div>
                {renderEstagioSlider()}
            </div>
            <div style={{ position: "sticky" as const, top: "48px" }}>
                <div className="prevent-result-card" style={{ background: "var(--prevent-card-bg)", border: "1px solid var(--prevent-border)" }}>
                    <span className="prevent-badge-risco" style={{ background: "var(--danger)", color: "var(--text-on-accent)", border: "1px solid var(--danger)" }}>
                        Tabagismo ativo
                    </span>
                    <div style={styles.label}>Carga tabágica</div>
                    <div style={styles.scoreValue}>{cargaTabagicaStr ? `${cargaTabagicaStr} maços-ano` : "—"}</div>
                    <div style={{ ...styles.condutaTitle, color: "var(--danger)" }}>Primeiro cigarro do dia</div>
                    <div style={styles.condutaText}>{tempoPrimeiroCigarro ? `após ${tempoPrimeiroCigarro.replace(".", ",")} horas de acordar` : "informe o tempo até o 1º cigarro"}</div>
                    <div style={{ marginTop: "14px", paddingTop: "14px", borderTop: "1px solid var(--prevent-conduta-border)" }}>
                        <div style={styles.label}>Fagerström</div>
                        <div style={{ fontSize: "20px", fontWeight: 700, color: "var(--prevent-text)", marginBottom: "4px" }}>
                            {fagerstromQuestions.length > 0 ? <>{fagerstrom.total} <span style={{ fontSize: "12px", fontWeight: 400, color: "var(--prevent-text-muted)" }}>/{fagerstrom.maxScore}</span> · {fagerstromSeverity}</> : "—"}
                        </div>
                        {fagerstrom.total > 0 && <div style={{ fontSize: "12px", color: "var(--prevent-text-muted)", marginBottom: "12px" }}>
                            {fagerstrom.total <= 2 ? "Dependência muito baixa" : fagerstrom.total <= 4 ? "Dependência baixa" : fagerstrom.total <= 5 ? "Dependência moderada" : fagerstrom.total <= 7 ? "Dependência alta" : "Dependência muito alta"}
                        </div>}
                        <div style={styles.label}>Motivação</div>
                        <div style={styles.condutaText}>{estagioMotivacao ? `fase de ${estagioMotivacao.toLowerCase()}` : "não selecionada"}</div>
                    </div>
                </div>
            </div>
        </div>
    </>) : renderScoreTool(toolConfig[activeTab], true, activeTab)

    const markTouched = () => { touchedRef.current = true }

    return (
        <div className="prevent-container" style={{ ...styles.container, background: cor.bg, color: cor.text, ...style }} onFocus={markTouched}>
            <style dangerouslySetInnerHTML={{ __html: injectStyles }} />

            <div className="ui-tabs" role="group" aria-label="Instrumentos e calculadoras">
                {([["prevent", "PREVENT"], ["ipss", "IPSS"], ["gad7", "GAD-7"], ["phq9", "PHQ-9"], ["audit", "AUDIT"], ["tabagismo", "Tabagismo"]] as const).map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        className="ui-tab"
                        aria-pressed={activeTab === key}
                        onClick={() => setActiveTab(key)}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {activeTab === "prevent" ? (<>
            <div style={styles.title}>
                PREVENT, CKD-EPI, IMC, LDL
            </div>
            <div style={styles.subtitle} />

            <div className="prevent-root">
                <div className="prevent-fields-grid">
                    <div style={styles.sectionLabel}>Antropometria</div>

                    <div style={styles.inputGroup}>
                        <label style={styles.label} htmlFor={`${uid}-idade`}>
                            Idade (30-79 anos){" "}
                            <span style={{ color: "var(--danger)" }}>*</span>
                        </label>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex: 58"
                            id={`${uid}-idade`} value={idade}
                            onChange={(e) => setIdade(e.target.value.replace(/,/g, "."))}
                            onBlur={() =>
                                setCamposTocados({
                                    ...camposTocados,
                                    idade: true,
                                })
                            }
                            style={obterEstiloInputInvalido(
                                validarIdade(idade),
                                camposTocados.idade,
                                idade
                            )}
                        />
                    </div>
                    <div style={styles.inputGroup}>
                        <label style={styles.label} htmlFor={`${uid}-sexo`}>
                            Sexo Biológico{" "}
                            <span style={{ color: "var(--danger)" }}>*</span>
                        </label>
                        <select
                            id={`${uid}-sexo`} value={sexo}
                            onChange={(e) => setSexo(e.target.value)}
                            style={styles.select}
                        >
                            <option value="">Selecione</option>
                            <option value="F">F</option>
                            <option value="M">M</option>
                        </select>
                    </div>
                    <div style={styles.inputGroup}>
                        <label htmlFor={`${uid}-peso`} style={styles.label}>Peso (kg)</label>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex: 82,5"
                            id={`${uid}-peso`} value={peso}
                            onChange={(e) => { const valor = e.target.value.replace(/,/g, "."); setPeso(valor); broadcastFieldSync("escores", { peso: valor }) }}
                            onBlur={() =>
                                setCamposTocados({
                                    ...camposTocados,
                                    peso: true,
                                })
                            }
                            style={obterEstiloInputInvalido(
                                validarPeso(peso),
                                camposTocados.peso,
                                peso
                            )}
                        />
                    </div>
                    <div style={styles.inputGroup}>
                        <label htmlFor={`${uid}-altura`} style={styles.label}>Altura (cm)</label>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex: 175"
                            id={`${uid}-altura`} value={altura}
                            onChange={(e) => { const valor = e.target.value.replace(/[^0-9]/g, ""); setAltura(valor); broadcastFieldSync("escores", { altura: valor }) }}
                            onBlur={() =>
                                setCamposTocados({
                                    ...camposTocados,
                                    altura: true,
                                })
                            }
                            style={obterEstiloInputInvalido(
                                validarAltura(altura),
                                camposTocados.altura,
                                altura
                            )}
                        />
                    </div>
                    <div style={styles.inputGroup}>
                        <label htmlFor={`${uid}-imc`} style={styles.label}>IMC (kg/m²)</label>
                        <div style={{ position: "relative", width: "100%" }}>
                            <input
                                type="text"
                                inputMode="decimal"
                                placeholder="Calculado"
                                id={`${uid}-imc`} value={imc}
                                onChange={(e) => setImc(e.target.value.replace(/,/g, "."))}
                                onBlur={() =>
                                    setCamposTocados({
                                        ...camposTocados,
                                        imc: true,
                                    })
                                }
                                style={obterEstiloImc()}
                            />
                            {imc && (
                                <span
                                    style={{
                                        position: "absolute",
                                        right: "10px",
                                        top: "50%",
                                        transform: "translateY(-50%)",
                                        fontSize: "10px",
                                        fontWeight: 700,
                                        color: obterCorTextoImc(),
                                        textTransform: "uppercase",
                                        pointerEvents: "none",
                                        userSelect: "none",
                                    }}
                                >
                                    {obterClassificacaoImc()}
                                </span>
                            )}
                        </div>
                    </div>
                    <div style={styles.inputGroup}>
                        <label htmlFor={`${uid}-asc`} style={styles.label}>Sup. Corporal (m²)</label>
                        <input
                            type="text"
                            placeholder="Calculado"
                            id={`${uid}-asc`} value={asc}
                            readOnly
                            style={{
                                ...styles.input,
                                background: cor.inputBg,
                                color: cor.text,
                                fontWeight: asc ? 600 : 400,
                            }}
                        />
                    </div>

                    <div style={styles.sectionLabel}>Hemodinâmica</div>

                    <div style={styles.inputGroup}>
                        <label htmlFor={`${uid}-creatinina`} style={styles.label}>Creatinina (mg/dL)</label>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex: 0,95"
                            id={`${uid}-creatinina`} value={creatinina}
                            onChange={(e) => setCreatinina(e.target.value.replace(/,/g, "."))}
                            onBlur={() =>
                                setCamposTocados({
                                    ...camposTocados,
                                    creatinina: true,
                                })
                            }
                            style={obterEstiloInputInvalido(
                                validarCreatinina(creatinina),
                                camposTocados.creatinina,
                                creatinina
                            )}
                        />
                    </div>
                    <div style={styles.inputGroup}>
                        <label style={styles.label} htmlFor={`${uid}-tfg`}>
                            {peso && altura
                                ? "TFG Absoluta (mL/min)"
                                : "TFG (mL/min/1.73m²)"}
                        </label>
                        <div style={{ position: "relative", width: "100%" }}>
                            <input
                                type="text"
                                inputMode="decimal"
                                placeholder="Calculado"
                                id={`${uid}-tfg`} value={tfg}
                                onChange={(e) => setTfg(e.target.value.replace(/,/g, "."))}
                                style={obterEstiloTfg()}
                            />
                            {tfg && (
                                <span
                                    style={{
                                        position: "absolute",
                                        right: "10px",
                                        top: "50%",
                                        transform: "translateY(-50%)",
                                        fontSize: "11px",
                                        fontWeight: 700,
                                        color: obterCorTextoKdigo(),
                                        textTransform: "uppercase",
                                        pointerEvents: "none",
                                        userSelect: "none",
                                    }}
                                >
                                    {obterEstadiamentoKdigo()}
                                </span>
                            )}
                        </div>
                    </div>
                    <div style={styles.inputGroup}>
                        <label style={styles.label} htmlFor={`${uid}-pas`}>
                            PAS (mmHg){" "}
                            <span style={{ color: "var(--danger)" }}>*</span>
                        </label>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex: 138"
                            id={`${uid}-pas`} value={pas}
                            onChange={(e) => { const valor = e.target.value.replace(/,/g, "."); setPas(valor); broadcastFieldSync("escores", { pa: valor }) }}
                            onBlur={() =>
                                setCamposTocados({
                                    ...camposTocados,
                                    pas: true,
                                })
                            }
                            style={obterEstiloInputInvalido(
                                validarPas(pas),
                                camposTocados.pas,
                                pas
                            )}
                        />
                    </div>
                    <div style={styles.inputGroup}>
                        <label htmlFor={`${uid}-rac`} style={styles.label}>RAC (mg/g)</label>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex: 10"
                            id={`${uid}-rac`} value={rac}
                            onChange={(e) => setRac(e.target.value.replace(/,/g, "."))}
                            onBlur={() =>
                                setCamposTocados({
                                    ...camposTocados,
                                    rac: true,
                                })
                            }
                            style={obterEstiloInputInvalido(
                                validarRac(rac),
                                camposTocados.rac,
                                rac
                            )}
                        />
                    </div>

                    <div style={styles.sectionLabel}>Perfil Metabólico</div>

                    <div style={styles.inputGroup}>
                        <label style={styles.label} htmlFor={`${uid}-col-total`}>
                            Col. Total (mg/dL){" "}
                            <span style={{ color: "var(--danger)" }}>*</span>
                        </label>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex: 230"
                            id={`${uid}-col-total`} value={colTotal}
                            onChange={(e) => setColTotal(e.target.value.replace(/,/g, "."))}
                            onBlur={() =>
                                setCamposTocados({
                                    ...camposTocados,
                                    colTotal: true,
                                })
                            }
                            style={obterEstiloInputInvalido(
                                validarColTotal(colTotal),
                                camposTocados.colTotal,
                                colTotal
                            )}
                        />
                    </div>
                    <div style={styles.inputGroup}>
                        <label style={styles.label} htmlFor={`${uid}-hdl`}>
                            HDL (mg/dL){" "}
                            <span style={{ color: "var(--danger)" }}>*</span>
                        </label>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex: 42"
                            id={`${uid}-hdl`} value={hdl}
                            onChange={(e) => setHdl(e.target.value.replace(/,/g, "."))}
                            onBlur={() =>
                                setCamposTocados({
                                    ...camposTocados,
                                    hdl: true,
                                })
                            }
                            style={obterEstiloInputInvalido(
                                validarHdl(hdl),
                                camposTocados.hdl,
                                hdl
                            )}
                        />
                    </div>
                    <div style={styles.inputGroup}>
                        <label style={styles.label} htmlFor={`${uid}-triglicerideos`}>
                            Triglicerídeos (mg/dL)
                        </label>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex: 150"
                            id={`${uid}-triglicerideos`} value={triglicerideos}
                            onChange={(e) => setTriglicerideos(e.target.value.replace(/,/g, "."))}
                            onBlur={() =>
                                setCamposTocados({
                                    ...camposTocados,
                                    triglicerideos: true,
                                })
                            }
                            style={obterEstiloInputInvalido(
                                triglicerideos !== ""
                                    ? parseInt(triglicerideos) >= 30 &&
                                          parseInt(triglicerideos) <= 1000
                                    : false,
                                camposTocados.triglicerideos,
                                triglicerideos
                            )}
                        />
                    </div>
                    <div style={styles.inputGroup}>
                        <label htmlFor={`${uid}-ldl`} style={styles.label}>LDL-c (mg/dL)</label>
                        <input
                            type="text"
                            placeholder={
                                parseFloat(triglicerideos) >= 400
                                    ? "Dosagem Direta"
                                    : "Calculado"
                            }
                            id={`${uid}-ldl`} value={ldl}
                            readOnly
                            style={obterEstiloLdl()}
                        />
                    </div>
                    <div style={styles.inputGroup}>
                        <label htmlFor={`${uid}-hba1c`} style={styles.label}>HbA1c (%)</label>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex: 5,4"
                            id={`${uid}-hba1c`} value={hba1c}
                            onChange={(e) => setHba1c(e.target.value.replace(/,/g, "."))}
                            onBlur={() =>
                                setCamposTocados({
                                    ...camposTocados,
                                    hba1c: true,
                                })
                            }
                            style={obterEstiloInputInvalido(
                                validarHba1c(hba1c),
                                camposTocados.hba1c,
                                hba1c
                            )}
                        />
                    </div>

                    <div style={{ ...styles.sectionLabel, marginTop: "4px" }}>
                        Modificadores
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                        <div className="prevent-chips-grid">
                            <div
                                style={styles.chip(antiHipertensivos)}
                                onClick={() =>
                                    setAntiHipertensivos(!antiHipertensivos)
                                }
                            >
                                Uso de anti-hipertensivos
                            </div>
                            <div
                                style={styles.chip(usoEstatinas)}
                                onClick={() => setUsoEstatinas(!usoEstatinas)}
                            >
                                Uso de estatinas
                            </div>
                            <div
                                style={styles.chip(diabetes)}
                                onClick={() => setDiabetes(!diabetes)}
                            >
                                Diabetes Mellitus
                            </div>
                            <div
                                style={styles.chip(fumante)}
                                onClick={() => setFumante(!fumante)}
                            >
                                Tabagista Ativo
                            </div>
                        </div>
                    </div>
                    {diabetes ? (
<div style={{ gridColumn: "1 / -1" }}>
                            <div
                                style={{
                                    ...styles.legendaBox,
                                    marginTop: "10px",
                                }}
                            >
                                <div style={{ fontWeight: 700, color: "var(--prevent-text)", marginBottom: "4px" }}>
                                    Estratificadores de risco no DM2
                                </div>
                                {GRUPOS_DM2.map(function (g, i) {
                                    return renderGrupoEstrat(
                                        g,
                                        i === GRUPOS_DM2.length - 1
                                    )
                                })}
                            </div>
                        </div>
                    ) : null}

                    <div style={{ ...styles.sectionLabel, marginTop: "4px" }}>
                        Agravantes
                    </div>
                    <div style={styles.inputGroup}>
                        <label htmlFor={`${uid}-cac`} style={styles.label}>Escore CAC (UA)</label>
                        <select
                            id={`${uid}-cac`} value={cac}
                            onChange={(e) => setCac(e.target.value)}
                            style={styles.select}
                        >
                            <option value="">Não avaliado</option>
                            <option value="10-100">10 - 100</option>
                            <option value="100-300">100 - 300 (ou p &gt; 75)</option>
                            <option value=">300">&gt; 300</option>
                        </select>
                    </div>
                    <div style={styles.inputGroup}>
                        <label htmlFor={`${uid}-lpa`} style={styles.label}>Lp(a) (mg/dL)</label>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex: 20"
                            id={`${uid}-lpa`} value={lpa}
                            onChange={(e) => setLpa(e.target.value.replace(/,/g, "."))}
                            style={styles.input}
                        />
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                        <div className="prevent-chips-grid">
                            <div
                                style={styles.chip(subclinica)}
                                onClick={() => setSubclinica(!subclinica)}
                            >
                                Aterosclerose subclínica
                            </div>
                            <div
                                style={styles.chip(doencaAtero)}
                                onClick={() => setDoencaAtero(!doencaAtero)}
                            >
                                Carga aterosclerótica / obstrução ≥ 50%
                            </div>
                        </div>
                    </div>

                    <div style={{ gridColumn: "1 / -1" }}>
                        <div style={styles.legendaBox}>
                            {gruposVisiveis.map(function (item, i) {
                                return renderGrupoEstrat(
                                    item,
                                    i === gruposVisiveis.length - 1
                                )
                            })}
                        </div>
                    </div>
                </div>

                <div style={{ position: "sticky" as const, top: "48px" }}>
                    {!resultado ? (
                        <div style={styles.empty}>
                            Insira os dados clínicos essenciais*.
                        </div>
                    ) : (
                        <div
                            className="prevent-result-card"
                            style={{
                                background: CONFIG_RISCOS[resultado.categoriaRisco].nivel.suave,
                                border: `1px solid ${CONFIG_RISCOS[resultado.categoriaRisco].nivel.linha}`,
                            }}
                        >
                            <div style={styles.resultHeader}>
                                <span
                                    className="prevent-badge-risco"
                                    style={{
                                        background: CONFIG_RISCOS[resultado.categoriaRisco].nivel.cor,
                                        color: CONFIG_RISCOS[resultado.categoriaRisco].nivel.texto,
                                        border: `1px solid ${CONFIG_RISCOS[resultado.categoriaRisco].nivel.linha}`,
                                    }}
                                >
                                    Risco Global: {resultado.categoriaRisco}
                                </span>
                                <BotaoCopiarResultado texto={textoOutputRisco(resultado)} titulo="Copiar PREVENT" />
                            </div>
                            <div style={styles.label}>
                                Estimativa em 10 Anos
                            </div>
                            <div style={styles.scoreValue}>
                                {resultado.risco10Anos}
                            </div>
                            {resultado.idadeVascular &&
                                resultado.idadeVascular !==
                                    "Não calculável" && (
                                    <>
                                        <div style={styles.label}>
                                            Idade Vascular
                                        </div>
                                        <div style={styles.scoreValue}>
                                            {resultado.idadeVascular} anos
                                        </div>
                                    </>
                                )}
                            <div className="conduta-box">
                                <div style={styles.ldlAlvoBox}>
                                    <div
                                        style={{
                                            ...styles.condutaTitle,
                                            color: CONFIG_RISCOS[resultado.categoriaRisco].nivel.cor,
                                        }}
                                    >
                                        Alvo de LDL-c
                                    </div>
                                    <div
                                        style={{
                                            fontSize: "16px",
                                            fontWeight: 700,
                                            color: "var(--prevent-text)",
                                        }}
                                    >
                                        {resultado.alvoLdl}
                                    </div>
                                </div>
                                <div
                                    style={{
                                        display: "flex",
                                        gap: "8px",
                                        marginBottom: "12px",
                                        flexWrap: "wrap",
                                    }}
                                >
                                    <div style={styles.alvoSecundario}>
                                        {resultado.alvoNaoHdl}
                                    </div>
                                    <div style={styles.alvoSecundario}>
                                        {resultado.alvoApoB}
                                    </div>
                                </div>
                                <div style={styles.condutaTitle}>
                                    Critérios que definem o risco
                                </div>
                                {resultado.criterios.map(function (c, i) {
                                    return (
                                        <div
                                            key={i}
                                            style={{
                                                fontSize: "13px",
                                                color: "var(--prevent-text)",
                                                marginBottom: "4px",
                                                lineHeight: "1.4",
                                            }}
                                        >
                                            • {c}
                                        </div>
                                    )
                                })}
                                <div style={styles.condutaTitle}>
                                    Esquema terapêutico
                                </div>
                                <div style={styles.condutaText}>
                                    {resultado.estatinaSugerida}
                                </div>
                                <div style={styles.condutaTitle}>
                                    Seguimento
                                </div>
                                <div style={styles.condutaText}>
                                    {resultado.seguimento}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            </>) : (<>
            {scoreToolsContent}
            </>)}
        </div>
    )
})

export default CalculadoraPREVENT
