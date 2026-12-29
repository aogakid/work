import * as React from "react"
import { forwardRef, useImperativeHandle, useState, useEffect, useCallback, useRef, useId } from "react"
import type { CompanionActions } from "../companions/registry"
import { NIVEL, type CorNivel } from "../../lib/paletas"
import { escreverClipboard } from "../../lib/clipboard"
import { Spinner } from "./spinner"
import { buscarJsonCacheado } from "../../lib/json-cacheado"

interface BotaoCopiarCardProps {
  texto: string
}

function BotaoCopiarCard({ texto }: BotaoCopiarCardProps) {
  const [estado, setEstado] = useState<"idle" | "ok" | "erro">("idle")
  const timerRef = useRef<number | null>(null)

  useEffect(function () {
    return function () {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  function copiar() {
    if (!texto) return
    escreverClipboard(texto).then(function (ok) {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      if (ok) {
        setEstado("ok")
        timerRef.current = window.setTimeout(function () { setEstado("idle") }, 1600)
        return
      }
      setEstado("erro")
    })
  }

  const rotulo = estado === "ok" ? "copiado" : estado === "erro" ? "erro ao copiar" : "copiar"
  const cor = estado === "ok" ? "var(--ok)" : estado === "erro" ? "var(--danger)" : "var(--geriatria-text-muted)"
  const bg = estado === "ok" ? "var(--ok-soft)" : estado === "erro" ? "var(--danger-soft)" : "var(--geriatria-input-bg)"
  const borda = estado === "ok" ? "var(--ok-line)" : estado === "erro" ? "var(--danger)" : "var(--geriatria-border)"

  return (
    <button
      type="button"
      onClick={copiar}
      title={rotulo}
      aria-label={rotulo}
      style={{
        flexShrink: 0,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: "34px",
        height: "34px",
        borderRadius: "10px",
        border: `1px solid ${borda}`,
        background: bg,
        color: cor,
        cursor: texto ? "pointer" : "default",
        transition: "var(--transition-feedback)",
        padding: "0",
        fontFamily: "inherit",
      }}
    >
      {estado === "ok" ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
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

const injectStyles = `
  .geriatria-container {
    --geriatria-bg: var(--surface);
    --geriatria-text: var(--text);
    --geriatria-text-muted: var(--text-muted);
    --geriatria-input-bg: var(--field-bg);
    --geriatria-border: var(--border-subtle);
    --geriatria-card-bg: var(--fill-subtle);
  }

  .geriatria-root {
    display: grid;
    grid-template-columns: 1fr;
    gap: 24px;
    align-items: start;
  }

  @media (min-width: 900px) {
    .geriatria-root {
      grid-template-columns: 1.2fr 1fr;
      min-height: calc(100vh - 80px);
    }
  }
  .geriatria-fields-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 12px;
    width: 100%;
    min-width: 0;
  }

  .geriatria-result-card {
    border-radius: 12px;
    padding: 20px;
    box-sizing: border-box;
    transition: background 0.3s ease, border 0.3s ease;
    min-width: 0;
  }

  @media (min-width: 900px) {
    .geriatria-result-card {
      position: sticky;
      top: 48px;
    }
    .geriatria-result-stack {
      max-height: calc(100vh - 80px);
      overflow-y: auto;
    }
  }

  .geriatria-result-stack {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .geriatria-badge {
    display: inline-block;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    padding: 4px 10px;
    border-radius: 6px;
    letter-spacing: 0.04em;
    margin-bottom: 12px;
  }

  .geriatria-chips-grid {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 8px;
    grid-column: 1 / -1;
  }

  .geriatria-form-section {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    grid-column: 1 / -1;
    background: rgba(120, 120, 120, 0.04);
    padding: 14px;
    border-radius: 12px;
    border: 1px dashed var(--geriatria-border);
    margin-top: 12px;
    min-width: 0;
  }

  .kl-slider-row {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 0 4px 0;
    grid-column: 1 / -1;
  }
  .kl-slider-label {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--geriatria-text-muted);
    font-weight: 600;
  }
  .kl-slider-value {
    font-size: 14px;
    font-weight: 600;
    text-align: center;
    min-height: 20px;
    transition: color 0.2s ease;
  }
  .kl-range {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 16px;
    border-radius: 10px;
    outline: none;
    cursor: pointer;
    transition: background 0.2s ease;
  }
  .kl-range::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid var(--text-on-accent);
    box-shadow: 0 1px 4px rgba(0,0,0,0.25);
    cursor: pointer;
    background: var(--kl-accent, var(--geriatria-text-muted));
  }
  .kl-range::-moz-range-thumb {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid var(--text-on-accent);
    box-shadow: 0 1px 4px rgba(0,0,0,0.25);
    cursor: pointer;
    background: var(--kl-accent, var(--geriatria-text-muted));
  }

  @media (min-width: 600px) {
    .geriatria-form-section {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }
  }

  @media (max-width: 600px) {
    .geriatria-form-section {
      grid-template-columns: minmax(0, 1fr);
    }
  }
`

const styles = {
  container: {
    background: "var(--geriatria-bg)",
    color: "var(--geriatria-text)",
    fontFamily: "var(--font-sans)",
    padding: "24px",
    borderRadius: "16px",
    width: "100%",
    boxSizing: "border-box" as const,
    maxWidth: "100%",
  },
  title: {
    fontSize: "20px",
    fontWeight: 700,
    marginBottom: "4px",
    color: "var(--geriatria-text)",
  },
  subtitle: {
    fontSize: "13px",
    color: "var(--geriatria-text-muted)",
    marginBottom: "20px",
  },
  inputGroup: {
    display: "flex",
    flexDirection: "column" as const,
    gap: "6px",
    minWidth: 0,
    overflow: "hidden",
  },
  label: {
    fontSize: "11px",
    textTransform: "uppercase" as const,
    letterSpacing: "0.05em",
    color: "var(--geriatria-text-muted)",
    fontWeight: 600,
    lineHeight: 1.4,
    whiteSpace: "normal" as const,
    maxWidth: "100%",
  },
  sectionLabel: {
    fontSize: "10px",
    textTransform: "uppercase" as const,
    letterSpacing: "0.07em",
    color: "var(--geriatria-text-muted)",
    fontWeight: 700,
    gridColumn: "1 / -1",
    marginTop: "12px",
    paddingBottom: "4px",
    borderBottom: "1px solid var(--geriatria-border)",
  },
  select: (severityBg?: string, severityBorder?: string) => ({
    background: severityBg || "var(--geriatria-input-bg)",
    border: `1px solid ${severityBorder || "var(--geriatria-border)"}`,
    borderRadius: "10px",
    padding: "10px 14px",
    color: "var(--geriatria-text)",
    fontSize: "14px",
    outline: "none",
    cursor: "pointer",
    height: "42px",
    boxSizing: "border-box" as const,
    width: "100%",
    transition: "var(--transition-feedback)",
  }),
  input: (severityBg?: string, severityBorder?: string) => ({
    background: severityBg || "var(--geriatria-input-bg)",
    border: `1px solid ${severityBorder || "var(--geriatria-border)"}`,
    borderRadius: "10px",
    padding: "10px 14px",
    color: "var(--geriatria-text)",
    fontSize: "14px",
    outline: "none",
    height: "42px",
    boxSizing: "border-box" as const,
    width: "100%",
    appearance: "none" as const,
    transition: "var(--transition-feedback)",
  }),
  chip: (active: boolean, activeColor = "var(--danger)", activeBg = "var(--danger-soft)") => ({
    padding: "5px 14px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    lineHeight: 1.25,
    borderRadius: "20px",
    fontSize: "13px",
    fontFamily: "inherit",
    textAlign: "center" as const,
    appearance: "none" as const,
    cursor: "pointer",
    userSelect: "none" as const,
    background: active ? activeBg : "var(--geriatria-input-bg)",
    border: `1px solid ${active ? activeColor : "var(--geriatria-border)"}`,
    color: active ? activeColor : "var(--geriatria-text-muted)",
    fontWeight: active ? 600 : 400,
    transition: "var(--transition-feedback)",
  }),
  copyButton: {
    background: "var(--geriatria-input-bg)",
    border: "1px solid var(--geriatria-border)",
    borderRadius: "10px",
    padding: "12px 20px",
    color: "var(--geriatria-text)",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    width: "100%",
    transition: "var(--transition-feedback)",
    marginTop: "12px",
  },
  markdownOutput: {
    background: "var(--geriatria-input-bg)",
    border: "1px solid var(--geriatria-border)",
    borderRadius: "10px",
    padding: "16px",
    color: "var(--geriatria-text)",
    fontSize: "13px",
    fontFamily: "var(--font-mono)",
    whiteSpace: "pre-wrap" as const,
    overflowX: "auto" as const,
    marginTop: "12px",
    maxHeight: "300px",
    overflowY: "auto" as const,
  },
}

type FieldType = "single_choice" | "multiple_choice" | "text_required" | "text_optional" | "divider"

interface FormField {
  id: string
  label: string
  labelMd?: string
  type: FieldType
  options?: string[]
  value?: string | string[]
  section?: string
}

interface Props {
  style?: React.CSSProperties
}

const secoes = [
  { id: "cuidados", label: "Cuidados" },
  { id: "quedas", label: "Prevenção de Quedas" },
  { id: "medicamentos", label: "Medicamentos" },
  { id: "bucal", label: "Saúde Bucal" },
  { id: "vacinacao", label: "Vacinação" },
  { id: "ivcf20", label: "IVCF-20" },
  { id: "riscos", label: "Riscos Individuais" },
  { id: "continencia", label: "Incontinências" },
  { id: "sono", label: "Sono" },
  { id: "ambiental", label: "Avaliação Ambiental" },
  { id: "suporte", label: "Suporte Sociofamiliar" },
  { id: "katzlawton", label: "Katz/Lawton" },
  { id: "cage", label: "CAGE" },
  { id: "gds15", label: "GDS-15" },
  { id: "cfs", label: "CFS" },
  { id: "cdr", label: "CDR" },
]

const IVCF_SCORE_MAP: Record<string, (val: string) => number> = {
  ivcf_idade: (v) => v === "≥ 85 anos" ? 3 : v === "75 a 84 anos" ? 1 : 0,
  ivcf_autopercepcao_saude: (v) => v === "regular/ruim" ? 1 : 0,
  ivcf_compras: (v) => v === "sim" ? 2 : 0,
  ivcf_dinheiro: (v) => v === "sim" ? 2 : 0,
  ivcf_domesticos: (v) => v === "sim" ? 2 : 0,
  ivcf_banho: (v) => v === "sim" ? 4 : 0,
  ivcf_esquecimento_familiar: (v) => v === "sim" ? 1 : 0,
  ivcf_esquecimento_piorando: (v) => v === "sim" ? 1 : 0,
  ivcf_esquecimento_atividades: (v) => v === "sim" ? 2 : 0,
  ivcf_desanimo: (v) => v === "sim" ? 2 : 0,
  "ivcf_an Hedonia": (v) => v === "sim" ? 2 : 0,
  ivcf_elevar_bracos: (v) => v === "sim" ? 1 : 0,
  ivcf_manusear: (v) => v === "sim" ? 1 : 0,
  ivcf_dificuldade_andar: (v) => v === "sim" ? 2 : 0,
  ivcf_quedas_duas: (v) => v === "sim" ? 2 : 0,
  ivcf_incontinencia: (v) => v === "sim" ? 2 : 0,
  ivcf_visao: (v) => v === "sim" ? 2 : 0,
  ivcf_audicao: (v) => v === "sim" ? 2 : 0,
}

const computeIVCFTotal = (fields: FormField[]): number => {
  let total = 0
  const condicoesField = fields.find(f => f.id === "ivcf_condicoes_perda")
  const condicoesVal = condicoesField?.value as string[] || []
  if (condicoesVal.length > 0) total += 2

  const comorbField = fields.find(f => f.id === "ivcf_comorbidades")
  const comorbVal = comorbField?.value as string[] || []
  if (comorbVal.length > 0) total += 4

  fields.forEach(f => {
    const scoreFn = IVCF_SCORE_MAP[f.id]
    if (scoreFn && typeof f.value === "string") {
      total += scoreFn(f.value)
    }
  })

  return total
}

const AVALIACAO_NEGATIVO: Record<string, string[]> = {
  mora_sozinho: ["sim"],
  ilpi_residente: ["sim"],
  companheiro: ["não"],
  viuvez_recente: ["sim"],
  cuidador_disponivel: ["não"],
  visitas_regulares: ["não"],
  responsavel_dependentes: ["sim"],
  ler_escrever: ["não"],
  bpc_bolsa_familia: ["não"],
  queda_ano_passado: ["sim"],
  bengala_andador: ["sim"],
  instabilidade_andar: ["sim"],
  apoia_moveis: ["sim"],
  preocupacao_quedas: ["sim"],
  apoio_levantar: ["sim"],
  dificuldade_meio_fio: ["sim"],
  urgencia_urinaria: ["sim"],
  hipoestesia_pes: ["sim"],
  medicamentos_tontura: ["sim"],
  hipnoticos_ansioliticos: ["sim"],
  tristeza_depressao: ["sim"],
  med_abrir_fechar: ["sim", "às vezes"],
  med_ler_rotulo: ["sim", "às vezes"],
  med_lembrar: ["sim", "às vezes"],
  med_varios_comprimidos: ["sim", "às vezes"],
  med_conseguir: ["sim", "às vezes"],
  med_automudanca: ["sim", "às vezes"],
  polifarmacia: ["sim"],
  fumante: ["sim"],
  alcool: ["sim"],
  restrito_leito: ["sim"],
  restrito_domicilio: ["sim"],
  feridas_cronicas: ["sim"],
  desidratacao: ["sim"],
  desnutricao: ["sim"],
  dificuldade_engolir: ["sim"],
  perda_peso_nao_intencional: ["sim"],
  dor_cronica: ["sim"],
  odontalgia: ["sim"],
  vacinacao_atualizada: ["não"],
  incontinencia_urinaria: ["sim"],
  incontinencia_fecal: ["sim"],
  sono_reparador: ["não"],
  cansaço_matinal: ["sim"],
  sono_impacto_outros: ["sim"],
  amb_circulacao_livre: ["não"],
  amb_barras_apoio: ["não"],
  amb_pisos_uniformes: ["não"],
  amb_iluminacao: ["não"],
  amb_interruptores: ["não"],
  amb_antiderrapante: ["não"],
  amb_box_abertura: ["não"],
  amb_armarios_altura: ["não"],
  amb_escadas: ["sim"],
  amb_piso_antiderrapante: ["não"],
  amb_corrimao: ["não"],
  moradia_propria: ["não"],
  moradia_boas_condicoes: ["não"],
  renda_suficiente: ["não"],
  atividade_extradomiciliar: ["não"],
  atividade_coletiva_lazer: ["não"],
}

const opcaoRisco = (field: FormField, opt: string): boolean => {
  if (field.section === "ivcf20") {
    if (field.id === "ivcf_condicoes_perda" || field.id === "ivcf_comorbidades") return true
    const scoreFn = IVCF_SCORE_MAP[field.id]
    return scoreFn ? scoreFn(opt) > 0 : false
  }
  if (field.section === "cage") return opt === "sim"
  if (field.section === "gds15") {
    return GDS_REVERSE.has(field.id) ? opt === "não" : opt === "sim"
  }
  const neg = AVALIACAO_NEGATIVO[field.id]
  return !!neg && neg.includes(opt)
}

const KATZ_SCORE_MAP: Record<string, number> = {
  independente: 1,
  "com ajuda": 0.5,
  dependente: 0,
}

const LAWTON_SCORE_MAP: Record<string, number> = {
  sozinho: 1,
  "com ajuda": 0.5,
  "não consegue": 0,
}

const KATZ_IDS = ["katz_banho", "katz_vestir", "katz_toileting", "katz_transferencia", "katz_continencia", "katz_alimentacao"]
const LAWTON_IDS = ["lawton_telefone", "lawton_compras", "lawton_refeicoes", "lawton_casa", "lawton_roupa", "lawton_transporte", "lawton_medicamentos", "lawton_financas"]

const computeKatzTotal = (fields: FormField[]): number => {
  let total = 0
  fields.forEach(f => {
    if (KATZ_IDS.includes(f.id) && typeof f.value === "string" && f.value) {
      total += KATZ_SCORE_MAP[f.value] ?? 0
    }
  })
  return total
}

const computeLawtonTotal = (fields: FormField[]): number => {
  let total = 0
  fields.forEach(f => {
    if (LAWTON_IDS.includes(f.id) && typeof f.value === "string" && f.value) {
      total += LAWTON_SCORE_MAP[f.value] ?? 0
    }
  })
  return total
}

const computeCAGETotal = (fields: FormField[]): number => {
  let total = 0
  fields.filter(f => f.section === "cage" && f.type === "single_choice").forEach(f => {
    if (f.value === "sim") total += 1
  })
  return total
}

const GDS_REVERSE = new Set(["gds15_01", "gds15_05", "gds15_07", "gds15_11", "gds15_13"])

const computeGDSTotal = (fields: FormField[]): number => {
  let total = 0
  fields.filter(f => f.section === "gds15" && f.type === "single_choice").forEach(f => {
    const answered = f.value === "sim" || f.value === "não"
    if (!answered) return
    if (GDS_REVERSE.has(f.id)) {
      if (f.value === "não") total += 1
    } else {
      if (f.value === "sim") total += 1
    }
  })
  return total
}

const CFS_ABVD = ["vestir-se", "tomar banho", "alimentar-se", "caminhar", "entrar/sair da cama"]
const CFS_AIVD = ["usar telefone", "fazer compras", "preparar refeições", "tarefas domésticas", "tomar medicações", "cuidar das finanças"]
const CFS_LABELS: Record<number, string> = {
  1: "Muito Ativo", 2: "Ativo", 3: "Bem, sem Fragilidade",
  4: "Fragilidade Muito Leve", 5: "Fragilidade Leve", 6: "Fragilidade Moderada",
  7: "Fragilidade Grave", 8: "Fragilidade Muito Grave", 9: "Fase Terminal",
}

function CFSWizard(props: {
  terminal: "sim" | "não" | null
  setTerminal: (v: "sim" | "não" | null) => void
  abvd: Set<string>
  setAbvd: (fn: (prev: Set<string>) => Set<string>) => void
  aivd: Set<string>
  setAivd: (fn: (prev: Set<string>) => Set<string>) => void
  chronic: string
  setChronic: (v: string) => void
  health: "excelente" | "muito_boa" | "boa" | "regular_ruim" | null
  setHealth: (v: "excelente" | "muito_boa" | "boa" | "regular_ruim" | null) => void
  effort: "todo_tempo" | "as_vezes" | "raramente_nunca" | null
  setEffort: (v: "todo_tempo" | "as_vezes" | "raramente_nunca" | null) => void
  sports: "sim" | "não" | null
  setSports: (v: "sim" | "não" | null) => void
}) {
  const { terminal, setTerminal, abvd, setAbvd, aivd, setAivd, chronic, setChronic, health, setHealth, effort, setEffort, sports, setSports } = props
  const showAbvd = terminal !== null
  const showAivd = terminal === "não" && abvd.size === 0
  const showChronic = showAivd && aivd.size === 0
  const showHealth = showChronic && chronic === "0-9"
  const showEffort = showHealth && health !== null && health !== "regular_ruim"
  const showSports = showEffort && effort !== null && effort !== "todo_tempo"

  const toggleAbvd = (item: string) => {
    setAbvd(prev => {
      const next = new Set(prev)
      if (next.has(item)) next.delete(item)
      else next.add(item)
      return next
    })
  }
  const toggleAivd = (item: string) => {
    setAivd(prev => {
      const next = new Set(prev)
      if (next.has(item)) next.delete(item)
      else next.add(item)
      return next
    })
  }

  const selectHealth = (opt: string) => {
    setHealth(opt as "excelente" | "muito_boa" | "boa" | "regular_ruim")
    setEffort(null)
    setSports(null)
  }
  const selectEffort = (opt: string) => {
    setEffort(opt as "todo_tempo" | "as_vezes" | "raramente_nunca")
    setSports(null)
  }

  const resetCfs = (terminal: "sim" | "não") => {
    setTerminal(terminal)
    setAbvd(() => new Set<string>())
    setAivd(() => new Set<string>())
    setChronic("")
    setHealth(null)
    setEffort(null)
    setSports(null)
  }

  const chipStyle = (active: boolean, red?: boolean) => ({
    padding: "5px 14px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    lineHeight: 1.25,
    minHeight: "32px",
    borderRadius: "20px",
    fontSize: "13px",
    fontFamily: "inherit",
    textAlign: "center" as const,
    appearance: "none" as const,
    cursor: "pointer",
    userSelect: "none" as const,
    background: active ? (red ? "var(--danger-soft)" : "var(--ok-soft)") : "var(--geriatria-input-bg)",
    border: `1px solid ${active ? (red ? "var(--danger)" : "var(--ok)") : "var(--geriatria-border)"}`,
    color: active ? (red ? "var(--danger)" : "var(--ok)") : "var(--geriatria-text-muted)",
    fontWeight: active ? 600 : 400,
    transition: "var(--transition-feedback)",
  })

  const stepCard = (num: number, title: string, children: React.ReactNode) => (
    <div key={num} style={{
      gridColumn: "1 / -1",
      background: "rgba(120, 120, 120, 0.04)",
      padding: "14px",
      borderRadius: "12px",
      border: "1px dashed var(--geriatria-border)",
      marginTop: "8px",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
        <span style={{
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          width: "22px", height: "22px", borderRadius: "50%",
          background: "var(--ok-soft)", color: "var(--ok)",
          fontSize: "11px", fontWeight: 700, flexShrink: 0,
        }}>{num}</span>
        <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--geriatria-text)" }}>{title}</span>
      </div>
      {children}
    </div>
  )

  return (
    <>
      {stepCard(1, "Paciente em fase terminal?", (
        <div style={{ display: "flex", gap: "8px" }}>
          <button type="button" aria-pressed={terminal === "sim"} style={chipStyle(terminal === "sim", true)} onClick={() => resetCfs("sim")}>sim</button>
          <button type="button" aria-pressed={terminal === "não"} style={chipStyle(terminal === "não")} onClick={() => resetCfs("não")}>não</button>
        </div>
      ))}

      {showAbvd && stepCard(2, `ABVDs com ajuda de outra pessoa (${abvd.size}/5)`, (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {CFS_ABVD.map(item => (
            <button type="button" key={item} aria-pressed={abvd.has(item)} style={chipStyle(abvd.has(item), true)} onClick={() => toggleAbvd(item)}>
              {item}{abvd.has(item) ? " ✕" : ""}
            </button>
          ))}
        </div>
      ))}

      {showAivd && stepCard(3, `AIVDs com ajuda de outra pessoa (${aivd.size}/6)`, (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {CFS_AIVD.map(item => (
            <button type="button" key={item} aria-pressed={aivd.has(item)} style={chipStyle(aivd.has(item), true)} onClick={() => toggleAivd(item)}>
              {item}{aivd.has(item) ? " ✕" : ""}
            </button>
          ))}
        </div>
      ))}

      {showChronic && stepCard(4, "Número de condições crônicas", (
        <div style={{ display: "flex", gap: "8px" }}>
          <button type="button" aria-pressed={chronic === "0-9"} style={chipStyle(chronic === "0-9")} onClick={() => setChronic("0-9")}>0–9</button>
          <button type="button" aria-pressed={chronic === "10+"} style={chipStyle(chronic === "10+", true)} onClick={() => setChronic("10+")}>≥ 10</button>
        </div>
      ))}

      {showHealth && stepCard(5, "Autopercepção de saúde", (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {(["excelente", "muito_boa", "boa", "regular_ruim"] as const).map(opt => (
            <button type="button" key={opt} aria-pressed={health === opt} style={chipStyle(health === opt, opt === "regular_ruim")} onClick={() => selectHealth(opt)}>
              {opt === "muito_boa" ? "muito boa" : opt === "regular_ruim" ? "regular/ruim" : opt}
            </button>
          ))}
        </div>
      ))}

      {showEffort && stepCard(6, "\"Tudo exige esforço\"?", (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {(["todo_tempo", "as_vezes", "raramente_nunca"] as const).map(opt => (
            <button type="button" key={opt} aria-pressed={effort === opt} style={chipStyle(effort === opt, opt === "todo_tempo")} onClick={() => selectEffort(opt)}>
              {opt === "todo_tempo" ? "o tempo todo" : opt === "as_vezes" ? "às vezes" : "raramente/nunca"}
            </button>
          ))}
        </div>
      ))}

      {showSports && stepCard(7, "Pratica atividades esportivas ou recreativas moderadas/intensas?", (
        <div style={{ display: "flex", gap: "8px" }}>
          <button type="button" aria-pressed={sports === "sim"} style={chipStyle(sports === "sim")} onClick={() => setSports("sim")}>sim</button>
          <button type="button" aria-pressed={sports === "não"} style={chipStyle(sports === "não", true)} onClick={() => setSports("não")}>não</button>
        </div>
      ))}
    </>
  )
}

interface CdrDomain {
  id: string
  label: string
  anchors: Record<number, string>
}

const CDR_LEVELS = [0, 0.5, 1, 2, 3]

const CDR_DOMAINS: CdrDomain[] = [
  {
    id: "memoria",
    label: "Memória",
    anchors: {
      0: "Sem perda de memória (esquecimentos leves e inconsistentes)",
      0.5: "Esquecimento leve e consistente; recordação parcial de eventos",
      1: "Perda moderada, mais evidente para eventos recentes; interfere no cotidiano",
      2: "Perda grave; retém apenas material muito aprendido",
      3: "Perda muito grave; apenas fragmentos",
    },
  },
  {
    id: "orientacao",
    label: "Orientação",
    anchors: {
      0: "Totalmente orientado",
      0.5: "Totalmente orientado, exceto leve dificuldade com relações temporais",
      1: "Dificuldade moderada; desorientação no tempo",
      2: "Dificuldade grave; geralmente desorientado (tempo, espaço e pessoas)",
      3: "Apenas orientação pessoal",
    },
  },
  {
    id: "julgamento",
    label: "Julgamento e resolução de problemas",
    anchors: {
      0: "Resolve bem problemas do cotidiano; bom julgamento",
      0.5: "Leve dificuldade na solução de problemas e semelhanças/diferenças",
      1: "Dificuldade moderada; julgamento socialmente inapropriado",
      2: "Prejuízo grave no julgamento; incapaz de resolver problemas",
      3: "Sem capacidade de julgamento ou solução de problemas",
    },
  },
  {
    id: "comunidade",
    label: "Vida em comunidade",
    anchors: {
      0: "Função independente em trabalho, compras e relações sociais",
      0.5: "Leve dificuldade nessas atividades",
      1: "Incapaz de função independente, embora possa participar de algumas",
      2: "Sem função independente fora de casa",
      3: "Sem função comunitária; isolado",
    },
  },
  {
    id: "casa",
    label: "Casa e passatempos",
    anchors: {
      0: "Vida em casa, hobbies e interesses intelectuais preservados",
      0.5: "Vida em casa, hobbies e interesses levemente comprometidos",
      1: "Comprometimento leve mas evidente; tarefas mais difíceis abandonadas",
      2: "Apenas tarefas simples; interesses muito restritos e mal mantidos",
      3: "Sem função significativa em casa",
    },
  },
  {
    id: "cuidado",
    label: "Cuidado pessoal",
    anchors: {
      0: "Totalmente capaz de cuidar de si",
      0.5: "Necessita de lembretes ocasionais",
      1: "Necessita de auxílio para vestir, higiene e pertences",
      2: "Requer muita ajuda no cuidado pessoal; incontinência frequente",
      3: "Totalmente dependente para o cuidado pessoal",
    },
  },
]

const CDR_GLOBAL_LABELS: Record<number, string> = {
  0: "Sem demência",
  0.5: "Demência questionável (muito leve)",
  1: "Demência leve",
  2: "Demência moderada",
  3: "Demência grave",
}

function cdrLevelNivel(level: number): CorNivel {
  if (level === 0) return NIVEL.ok
  if (level === 0.5) return NIVEL.leve
  if (level === 1) return NIVEL.moderado
  if (level === 2) return NIVEL.grave
  return NIVEL.critico
}

function cdrColorFor(value: number | null | undefined): string {
  if (value === null || value === undefined) return "var(--geriatria-text-muted)"
  return cdrLevelNivel(value).cor
}

function cdrBgFor(value: number | null | undefined): string {
  if (value === null || value === undefined) return "var(--geriatria-input-bg)"
  return cdrLevelNivel(value).suave
}

function cdrMode(vals: number[]): number {
  const seen: number[] = []
  const counts: number[] = []
  for (const v of vals) {
    const i = seen.indexOf(v)
    if (i >= 0) counts[i] += 1
    else {
      seen.push(v)
      counts.push(1)
    }
  }
  let best = seen[0]
  let bestCount = 0
  for (let i = 0; i < seen.length; i += 1) {
    if (counts[i] > bestCount) {
      bestCount = counts[i]
      best = seen[i]
    }
  }
  return best
}

function computeCDR(values: Record<string, number | null>): { global: number; sb: number } | null {
  const mem = values["memoria"]
  const ori = values["orientacao"]
  const jul = values["julgamento"]
  const com = values["comunidade"]
  const casa = values["casa"]
  const cuid = values["cuidado"]
  if (mem == null || ori == null || jul == null || com == null || casa == null || cuid == null) return null

  const sec = [ori, jul, com, casa, cuid]
  const secLeft: number[] = []
  const secRight: number[] = []
  let sumSame = 0
  let sumGreater = 0
  let sumLesser = 0
  let sumGE1 = 0
  let sumImpairment = 0

  for (const s of sec) {
    if (s === mem) sumSame += 1
    else if (s > mem) {
      sumGreater += 1
      secRight.push(s)
    } else {
      sumLesser += 1
      secLeft.push(s)
    }
    if (s >= 1) sumGE1 += 1
    if (s >= 0.5) sumImpairment += 1
  }

  let cdr = -1

  if (sumSame >= 3) cdr = mem

  const totsumDiff = sumGreater + sumLesser
  if (totsumDiff >= 3) {
    if (sumGreater > sumLesser) cdr = cdrMode(secRight)
    else if (sumLesser > sumGreater) cdr = cdrMode(secLeft)
  }

  const threeTwo = totsumDiff === 5 && (sumGreater === 2 || sumGreater === 3) && (sumLesser === 2 || sumLesser === 3)
  if (threeTwo) cdr = mem

  if (mem === 0.5 && sumGE1 >= 3) cdr = 1
  if (mem === 0.5 && cdr === 0) cdr = 0.5

  if (mem === 0) cdr = 0
  if (mem === 0 && sumImpairment >= 2) cdr = 0.5

  if (sumLesser === 4) {
    const uniq = [...new Set(secLeft)]
    if (uniq.length === 2) {
      const firstCount = secLeft.filter(v => v === uniq[0]).length
      if (firstCount === 2) cdr = Math.max(uniq[0], uniq[1])
    }
  }

  if (sumGreater === 4) {
    const uniq = [...new Set(secRight)]
    if (uniq.length === 2) {
      const firstCount = secRight.filter(v => v === uniq[0]).length
      if (firstCount === 2) cdr = Math.min(uniq[0], uniq[1])
    }
  }

  if (sumSame === 1 || sumSame === 2) {
    if (sumLesser <= 2 && sumGreater <= 2) cdr = mem
  }

  if (mem >= 1 && cdr === 0 && cdrMode(sec) === 0) cdr = 0.5

  const sb = mem + ori + jul + com + casa + cuid
  return { global: cdr, sb }
}

function CDRWizard(props: {
  values: Record<string, number | null>
  onChange: (id: string, value: number | null) => void
}) {
  const { values, onChange } = props
  const handleChange = (id: string, level: number | null) => {
    onChange(id, level)
  }
  return (
    <>
      {CDR_DOMAINS.map(domain => (
        <div
          key={domain.id}
          style={{
            gridColumn: "1 / -1",
            background: "rgba(120, 120, 120, 0.04)",
            padding: "14px",
            borderRadius: "12px",
            border: "1px dashed var(--geriatria-border)",
            marginTop: "8px",
            minWidth: 0,
          }}
        >
          <div className="kl-slider-label" style={{ marginBottom: "8px" }}>{domain.label}</div>
          <select
            value={values[domain.id] === null || values[domain.id] === undefined ? "" : String(values[domain.id])}
            onChange={e => handleChange(domain.id, e.target.value === "" ? null : Number(e.target.value))}
            style={{
              ...styles.select(cdrBgFor(values[domain.id]), cdrColorFor(values[domain.id])),
              marginBottom: "8px",
            }}
          >
            <option value="">Selecione…</option>
            {CDR_LEVELS.map(level => (
              <option key={level} value={level}>{domain.anchors[level]}</option>
            ))}
          </select>
        </div>
      ))}
    </>
  )
}

export default forwardRef<CompanionActions, Props>(function GeriatriaUI({ style }: Props, ref) {
  const [formFields, setFormFields] = useState<FormField[]>([])
  const uid = useId().replace(/:/g, "")
  const [estadoCarga, setEstadoCarga] = useState<"carregando" | "ok" | "erro" | "vazio">("carregando")
  const [markdownOutput, setMarkdownOutput] = useState<string>("")
  const [estadoCopia, setEstadoCopia] = useState<"idle" | "ok" | "erro">("idle")
  const copiaTimerRef = useRef<number | null>(null)
  useEffect(() => () => {
    if (copiaTimerRef.current) window.clearTimeout(copiaTimerRef.current)
  }, [])
  const [activeTab, setActiveTab] = useState<"avaliacao" | "ivcf20" | "katzlawton" | "cage" | "gds15" | "cfs" | "cdr">("avaliacao")
  const mdTextareaRef = useRef<HTMLTextAreaElement>(null)

  const [cdrValues, setCdrValues] = useState<Record<string, number | null>>({})
  const cdrResult = computeCDR(cdrValues)

  const [cfsTerminal, setCfsTerminal] = useState<"sim" | "não" | null>(null)
  const [cfsAbvd, setCfsAbvd] = useState<Set<string>>(new Set())
  const [cfsAivd, setCfsAivd] = useState<Set<string>>(new Set())
  const [cfsChronic, setCfsChronic] = useState("")
  const [cfsHealth, setCfsHealth] = useState<"excelente" | "muito_boa" | "boa" | "regular_ruim" | null>(null)
  const [cfsEffort, setCfsEffort] = useState<"todo_tempo" | "as_vezes" | "raramente_nunca" | null>(null)
  const [cfsSports, setCfsSports] = useState<"sim" | "não" | null>(null)
  const originalDataRef = useRef<FormField[] | null>(null)
  const carregarFormulario = useCallback(() => {
    const caminhos = ["/contents/geriatria.json", "contents/geriatria.json", "public/contents/geriatria.json"]
    setEstadoCarga("carregando")
    function tentar(i: number): void {
      if (i >= caminhos.length) {
        setEstadoCarga("erro")
        return
      }
      buscarJsonCacheado<FormField[]>(caminhos[i])
        .then(function(data: FormField[]) {
          if (!Array.isArray(data)) { throw new Error("formato inesperado") }
          originalDataRef.current = data
          setFormFields(data.map(function(f) { return { ...f, value: Array.isArray(f.value) ? [...f.value] : f.value ?? "" } }))
          setEstadoCarga(data.length === 0 ? "vazio" : "ok")
        })
        .catch(function() { tentar(i + 1) })
    }
    tentar(0)
  }, [])

  useEffect(() => {
    carregarFormulario()
  }, [carregarFormulario])

  useEffect(() => {
    const el = mdTextareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
  }, [markdownOutput])

  const computeCFS = (): number | null => {
    if (cfsTerminal === null) return null
    const abvd = cfsAbvd.size
    if (cfsTerminal === "sim") return abvd <= 2 ? 9 : 8
    if (abvd >= 3) return 7
    if (abvd >= 1) return 6
    const aivd = cfsAivd.size
    if (aivd >= 5) return 6
    if (aivd >= 1) return 5
    if (cfsChronic === "") return null
    if (cfsChronic === "10+") return 4
    if (cfsHealth === null) return null
    if (cfsHealth === "regular_ruim") return 4
    if (cfsEffort === null) return null
    if (cfsEffort === "todo_tempo") return 4
    if (cfsHealth === "excelente") {
      if (cfsSports === null) return null
      return cfsSports === "sim" ? 1 : 2
    }
    if (cfsSports === null) return null
    return cfsSports === "sim" ? 2 : 3
  }
  const cfsScore = computeCFS()

  const generateSectionMarkdown = useCallback((sectionId: string, sectionLabel: string): string | null => {
    const todayBR = new Date().toLocaleDateString("pt-BR")

    if (sectionId === "cfs") {
      if (cfsScore === null) return null
      return `CFS (${todayBR}): ${cfsScore}/9 — ${CFS_LABELS[cfsScore]}`
    }

    if (sectionId === "cdr") {
      if (cdrResult === null) return null
      return `CDR (${todayBR}): ${cdrResult.global} — ${CDR_GLOBAL_LABELS[cdrResult.global]} (CDR-SB: ${cdrResult.sb}/18)`
    }

    const campos = formFields.filter(f => (f.section || "geral") === sectionId && f.type !== "divider")
    if (campos.length === 0) return null

    const getLabelMd = (field: FormField) => field.labelMd || field.label
    const getValueMd = (field: FormField): string | null => {
      const value = field.value
      if (!value || (Array.isArray(value) && value.length === 0)) {
        if (field.type === "text_optional" || field.type === "multiple_choice" || field.type === "single_choice") return null
        return " "
      }
      return Array.isArray(value) ? value.join(", ") : value
    }

    let md = `- ${sectionLabel}\n`
    campos.forEach(field => {
      const valueMd = getValueMd(field)
      if (valueMd === null) return
      md += `  - ${getLabelMd(field)}: ${valueMd}\n`
    })

    if (sectionId === "ivcf20") {
      const ivcfFilled = formFields.some(f => f.section === "ivcf20" && f.type !== "divider" && f.id !== "ivcf_total" && f.value && (typeof f.value === "string" ? f.value !== "" : (f.value as string[]).length > 0))
      if (!ivcfFilled) return null
      const total = computeIVCFTotal(formFields)
      return `IVCF-20 (${todayBR}): ${total}/40`
    }

    if (sectionId === "cage") {
      const cageFilled = formFields.some(f => f.section === "cage" && f.type === "single_choice" && f.value && f.value !== "")
      if (!cageFilled) return null
      const total = computeCAGETotal(formFields)
      return `CAGE (${todayBR}): ${total}/4`
    }

    if (sectionId === "gds15") {
      const gdsFilled = formFields.some(f => f.section === "gds15" && f.type === "single_choice" && f.value && f.value !== "")
      if (!gdsFilled) return null
      const total = computeGDSTotal(formFields)
      return `GDS-15 (${todayBR}): ${total}/15`
    }

    if (sectionId === "katzlawton") {
      const klFilled = formFields.some(f => f.section === "katzlawton" && f.type === "single_choice" && f.value && f.value !== "")
      if (!klFilled) return null
      const katz = computeKatzTotal(formFields)
      const lawton = computeLawtonTotal(formFields)
      const katzCount = formFields.filter(f => KATZ_IDS.includes(f.id) && typeof f.value === "string" && f.value !== "").length
      const lawtonCount = formFields.filter(f => LAWTON_IDS.includes(f.id) && typeof f.value === "string" && f.value !== "").length
      let md = `(${todayBR})`
      if (katzCount > 0) md += ` Katz: ${katz}/6`
      if (lawtonCount > 0) md += `${katzCount > 0 ? " |" : ""} Lawton: ${lawton}/8`
      return md
    }

    return md.trimEnd()
  }, [formFields, cfsScore, cdrResult])

  const generateMarkdown = useCallback(() => {
    return secoes
      .filter(s => s.id !== "ivcf20" && s.id !== "cage" && s.id !== "gds15" && s.id !== "cfs" && s.id !== "katzlawton" && s.id !== "cdr")
      .map(s => generateSectionMarkdown(s.id, s.label))
      .filter(Boolean)
      .join("\n\n")
  }, [generateSectionMarkdown])

  const getOutputRef = useRef<(groupId: string) => string | null>(() => null)
  getOutputRef.current = (groupId: string): string | null => {
    if (groupId === "tudo") {
      return secoes
        .filter(s => s.id !== "ivcf20" && s.id !== "cage" && s.id !== "gds15" && s.id !== "cfs" && s.id !== "katzlawton" && s.id !== "cdr")
        .map(s => generateSectionMarkdown(s.id, s.label))
        .filter(Boolean)
        .join("\n\n") || null
    }
    const secao = secoes.find(s => s.id === groupId)
    if (!secao) return null
    return generateSectionMarkdown(groupId, secao.label)
  }

  useImperativeHandle(ref, () => ({
    getOutput: (groupId: string) => getOutputRef.current(groupId),
    reset() {
      setEstadoCopia("idle")
      setCdrValues({})
      setCfsTerminal(null)
      setCfsAbvd(new Set())
      setCfsAivd(new Set())
      setCfsChronic("")
      setCfsHealth(null)
      setCfsEffort(null)
      setCfsSports(null)
      if (originalDataRef.current) {
        setFormFields(originalDataRef.current.map(f => ({ ...f, value: Array.isArray(f.value) ? [...f.value] : f.value ?? "" })))
      }
    },
  }), [])

  useEffect(() => {
    if (formFields.length > 0) {
      setMarkdownOutput(generateMarkdown())
    }
  }, [formFields, generateMarkdown])

  const updateFieldValue = (fieldId: string, newValue: string | string[]) => {
    const normalized = typeof newValue === "string" ? newValue.replace(/,/g, ".") : newValue

    setFormFields(prev => {
      let updated = prev.map(field =>
        field.id === fieldId ? { ...field, value: normalized } : field
      )

      if (fieldId.startsWith("ivcf_") && fieldId !== "ivcf_total") {
        const total = computeIVCFTotal(updated)
        updated = updated.map(f =>
          f.id === "ivcf_total" ? { ...f, value: String(total) } : f
        )
      }

      return updated
    })
  }

  const toggleMultipleChoice = (fieldId: string, option: string) => {
    setFormFields(prev =>
      prev.map(field => {
        if (field.id !== fieldId || field.type !== "multiple_choice") return field
        const currentValues = (field.value as string[]) || []
        const newValues = currentValues.includes(option)
          ? currentValues.filter(v => v !== option)
          : [...currentValues, option]

        return { ...field, value: newValues }
      })
    )
  }

  function updateCDRValue(id: string, value: number | null): void {
    setCdrValues(prev => ({ ...prev, [id]: value }))
  }

  const copyToClipboard = async () => {
    const md = generateMarkdown()
    const ok = md ? await escreverClipboard(md) : false
    setEstadoCopia(ok ? "ok" : "erro")
    if (copiaTimerRef.current) window.clearTimeout(copiaTimerRef.current)
    copiaTimerRef.current = window.setTimeout(() => setEstadoCopia("idle"), ok ? 2000 : 4000)
  }

  const renderField = (field: FormField) => {
    switch (field.type) {
      case "divider":
        return (
          <div key={field.id} style={{
            gridColumn: "1 / -1",
            borderTop: "1px solid var(--geriatria-border)",
            margin: "4px 0",
            opacity: 0.6,
          }} />
        )
      case "single_choice": {
        const isLong = (field.label?.length ?? 0) > 22
        const isKL = field.section === "katzlawton"
        if (isKL && field.options && field.options.length >= 3) {
          const idx = field.value ? field.options.indexOf(field.value as string) : -1
          const hue = idx >= 0 ? Math.round(120 - (idx / (field.options.length - 1)) * 120) : 0
          const accent = idx >= 0 ? `hsl(${hue}, 70%, 42%)` : "var(--geriatria-text-muted)"
          return (
            <div key={field.id} className="kl-slider-row">
              <label className="kl-slider-label">{field.label}</label>
              <input
                type="range"
                className="kl-range"
                min={0}
                max={field.options.length - 1}
                step={1}
                value={idx >= 0 ? idx : 0}
                onChange={(e) => {
                  const newIdx = parseInt(e.target.value)
                  updateFieldValue(field.id, field.value === field.options![newIdx] ? "" : field.options![newIdx])
                }}
                style={{
                  ["--kl-accent" as string]: accent,
                  background: idx >= 0
                    ? `linear-gradient(to right, ${accent} 0%, ${accent} ${(idx / (field.options.length - 1)) * 100}%, var(--geriatria-border) ${(idx / (field.options.length - 1)) * 100}%, var(--geriatria-border) 100%)`
                    : `var(--geriatria-border)`,
                }}
              />
              <div className="kl-slider-value" style={{ color: accent }}>
                {idx >= 0 ? field.options[idx] : "—"}
              </div>
            </div>
          )
        }
        return (
          <div
            key={field.id}
            style={{
              ...styles.inputGroup,
              ...(isLong ? { gridColumn: "1 / -1" } : {}),
            }}
          >
            <span id={`${uid}-${field.id}-label`} style={styles.label}>{field.label}</span>
            <div className="geriatria-chips-grid" style={{ marginTop: "8px" }} role="group" aria-labelledby={`${uid}-${field.id}-label`}>
              {field.options?.map(opt => {
                const isSelected = (field.value as string) === opt
                const risco = isSelected && opcaoRisco(field, opt)
                return (
                  <button
                    type="button"
                    key={opt}
                    aria-pressed={isSelected}
                    style={styles.chip(isSelected, risco ? "var(--danger)" : "var(--ok)", risco ? "var(--danger-soft)" : "var(--ok-soft)")}
                    onClick={() => updateFieldValue(field.id, isSelected ? "" : opt)}
                  >
                    {opt}
                  </button>
                )
              })}
            </div>
          </div>
        )
      }
      case "multiple_choice":
        return (
          <div key={field.id} style={{ gridColumn: "1 / -1", minWidth: 0, overflow: "hidden" }}>
            <span id={`${uid}-${field.id}-label`} style={styles.label}>{field.label}</span>
            <div className="geriatria-chips-grid" style={{ marginTop: "8px" }} role="group" aria-labelledby={`${uid}-${field.id}-label`}>
              {field.options?.map(opt => {
                const isSelected = ((field.value as string[]) || []).includes(opt)
                const risco = isSelected && opcaoRisco(field, opt)
                return (
                  <button
                    type="button"
                    key={opt}
                    aria-pressed={isSelected}
                    style={styles.chip(isSelected, risco ? "var(--danger)" : "var(--ok)", risco ? "var(--danger-soft)" : "var(--ok-soft)")}
                    onClick={() => toggleMultipleChoice(field.id, opt)}
                  >
                    {opt}
                  </button>
                )
              })}
            </div>
          </div>
        )
      case "text_required":
      case "text_optional": {
        const isLong = (field.label?.length ?? 0) > 28
        const isIvcfTotal = field.id === "ivcf_total"
        return (
          <div
            key={field.id}
            style={{ ...styles.inputGroup, ...(isLong ? { gridColumn: "1 / -1" } : {}) }}
          >
            <label style={styles.label}>
              {field.label}
              {field.type === "text_required" && " *"}
            </label>
            <input
              type="text"
              value={(field.value as string) || ""}
              onChange={(e) => updateFieldValue(field.id, e.target.value)}
              placeholder={field.type === "text_optional" ? "Opcional" : "Obrigatório"}
              style={styles.input()}
              readOnly={isIvcfTotal}
            />
          </div>
        )
      }
      default:
        return null
    }
  }

  const groupFieldsBySection = (fields: FormField[]) => {
    const groups: Record<string, FormField[]> = {}
    fields.filter(f => f.id !== "ivcf_total").forEach(field => {
      const section = field.section || "geral"
      if (!groups[section]) groups[section] = []
      groups[section].push(field)
    })
    return secoes
      .filter(s => groups[s.id]?.length)
      .map(s => ({ ...s, fields: groups[s.id] }))
  }

  const ivcfTotal = computeIVCFTotal(formFields)
  const cageTotal = computeCAGETotal(formFields)
  const cageFilled = formFields.some(f => f.section === "cage" && f.type === "single_choice" && f.value && f.value !== "")
  const gds15Total = computeGDSTotal(formFields)
  const gds15Filled = formFields.some(f => f.section === "gds15" && f.type === "single_choice" && f.value && f.value !== "")
  const katzTotal = computeKatzTotal(formFields)
  const lawtonTotal = computeLawtonTotal(formFields)
  const klFilled = formFields.some(f => f.section === "katzlawton" && f.type === "single_choice" && f.value && f.value !== "")
  const katzPreenchido = formFields.some(f => KATZ_IDS.includes(f.id) && typeof f.value === "string" && f.value !== "")
  const lawtonPreenchido = formFields.some(f => LAWTON_IDS.includes(f.id) && typeof f.value === "string" && f.value !== "")

  const nivelCAGE = cageTotal >= 2 ? NIVEL.critico : NIVEL.ok
  const nivelGDS = gds15Total <= 4 ? NIVEL.ok : gds15Total <= 9 ? NIVEL.moderado : NIVEL.critico
  const nivelCFS = cfsScore === null ? NIVEL.ok : cfsScore <= 3 ? NIVEL.ok : cfsScore <= 5 ? NIVEL.moderado : cfsScore <= 7 ? NIVEL.critico : NIVEL.extremo
  const nivelIVCF = ivcfTotal === 0 ? NIVEL.ok : ivcfTotal <= 6 ? NIVEL.ok : ivcfTotal <= 14 ? NIVEL.moderado : NIVEL.critico
  const nivelCDR = cdrResult === null ? NIVEL.ok : cdrLevelNivel(cdrResult.global)
  const nivelKatz = katzTotal >= 5 ? NIVEL.ok : katzTotal >= 3 ? NIVEL.moderado : NIVEL.critico
  const nivelLawton = lawtonTotal >= 6 ? NIVEL.ok : lawtonTotal >= 3 ? NIVEL.moderado : NIVEL.critico
  const nivelKL = katzPreenchido && lawtonPreenchido
    ? (katzTotal < 3 || lawtonTotal < 3 ? NIVEL.critico : katzTotal < 5 || lawtonTotal < 6 ? NIVEL.moderado : NIVEL.ok)
    : katzPreenchido
      ? nivelKatz
      : nivelLawton
  const severidades = [
    cageFilled ? (cageTotal >= 2 ? 2 : 0) : -1,
    gds15Filled ? (gds15Total <= 4 ? 0 : gds15Total <= 9 ? 1 : 2) : -1,
    cfsScore !== null ? (cfsScore <= 3 ? 0 : cfsScore <= 5 ? 1 : 2) : -1,
    cdrResult !== null ? (cdrResult.global <= 0 ? 0 : cdrResult.global <= 1 ? 1 : 2) : -1,
    katzPreenchido ? (katzTotal >= 5 ? 0 : katzTotal >= 3 ? 1 : 2) : -1,
    lawtonPreenchido ? (lawtonTotal >= 6 ? 0 : lawtonTotal >= 3 ? 1 : 2) : -1,
  ]
  const temEscala = severidades.some(s => s >= 0)
  const piorSeveridade = Math.max(...severidades.filter(s => s >= 0), 0)
  const nivelGeral = !temEscala ? NIVEL.ok : piorSeveridade === 2 ? NIVEL.critico : piorSeveridade === 1 ? NIVEL.moderado : NIVEL.ok

  const ivcfClassificacao = ivcfTotal === 0
    ? ""
    : ivcfTotal <= 6
      ? "baixa"
      : ivcfTotal <= 14
        ? "moderada"
        : "alta"

  return (
    <div className="geriatria-container" style={{ ...styles.container, ...style }}>
      <style dangerouslySetInnerHTML={{ __html: injectStyles }} />

      <div style={styles.title}>checklist da geriatria</div>
      <div style={styles.subtitle}>baseado na caderneta da pessoa idosa</div>

      <div className="ui-tabs" role="group" aria-label="Seções da avaliação geriátrica">
        {([["avaliacao", "Avaliação"], ["ivcf20", "IVCF-20"], ["katzlawton", "Katz/Lawton"], ["cage", "CAGE"], ["gds15", "GDS-15"], ["cfs", "CFS"], ["cdr", "CDR"]] as const).map(([key, label]) => (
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

      <div className="geriatria-root">
        <div className="geriatria-fields-grid">
          {activeTab === "cdr" ? (
            <CDRWizard
              values={cdrValues}
              onChange={updateCDRValue}
            />
          ) : activeTab === "cfs" ? (
            <CFSWizard
              terminal={cfsTerminal} setTerminal={setCfsTerminal}
              abvd={cfsAbvd} setAbvd={setCfsAbvd}
              aivd={cfsAivd} setAivd={setCfsAivd}
              chronic={cfsChronic} setChronic={setCfsChronic}
              health={cfsHealth} setHealth={setCfsHealth}
              effort={cfsEffort} setEffort={setCfsEffort}
              sports={cfsSports} setSports={setCfsSports}
            />
          ) : formFields.length > 0 ? (
            <>
              {groupFieldsBySection(
                activeTab === "ivcf20"
                  ? formFields.filter(f => f.section === "ivcf20")
                  : activeTab === "cage"
                    ? formFields.filter(f => f.section === "cage")
                    : activeTab === "gds15"
                      ? formFields.filter(f => f.section === "gds15")
                      : activeTab === "katzlawton"
                        ? formFields.filter(f => f.section === "katzlawton")
                        : formFields.filter(f => f.section !== "cage" && f.section !== "gds15" && f.section !== "katzlawton" && f.section !== "ivcf20" && f.section !== "cdr")
              ).map(({ id, label, fields }) => (
                <React.Fragment key={id}>
                  <div style={styles.sectionLabel}>{label}</div>
                  <div className="geriatria-form-section">
                    {fields.map(field => renderField(field))}
                  </div>
                </React.Fragment>
              ))}
            </>
          ) : (
            <div
              role={estadoCarga === "erro" ? "alert" : "status"}
              style={{
                gridColumn: "1 / -1",
                padding: "16px",
                borderRadius: "10px",
                border: `1px solid ${estadoCarga === "erro" ? "var(--danger-line)" : "var(--geriatria-border)"}`,
                background: estadoCarga === "erro" ? "var(--danger-soft)" : "var(--geriatria-input-bg)",
                color: estadoCarga === "erro" ? "var(--danger)" : "var(--geriatria-text-muted)",
                fontSize: "14px",
                lineHeight: 1.5,
              }}
            >
              {estadoCarga === "carregando" && <Spinner />}
              {estadoCarga === "erro" && "Não foi possível carregar a avaliação geriátrica."}
              {estadoCarga === "vazio" && "Nenhum campo encontrado na avaliação geriátrica."}
              {estadoCarga !== "carregando" && (
                <button
                  type="button"
                  onClick={carregarFormulario}
                  style={{
                    display: "block",
                    marginTop: "10px",
                    padding: "8px 16px",
                    borderRadius: "8px",
                    border: "1px solid var(--geriatria-border)",
                    background: "var(--geriatria-input-bg)",
                    color: "var(--geriatria-text)",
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
          )}
        </div>

        <div style={{ minWidth: 0 }}>
          <div className="geriatria-result-stack">
          {(formFields.length > 0 || activeTab === "cfs" || activeTab === "cdr") && (
            <>

              {activeTab === "avaliacao" ? (
              <div
                className="geriatria-result-card"
                style={{
                  background: "var(--geriatria-card-bg)",
                  border: "1px solid var(--geriatria-border)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: "12px",
                    marginBottom: "4px"
                  }}
                >
                  <div
                    className="geriatria-badge"
                    style={{
                      background: nivelGeral.cor,
                      color: nivelGeral.texto,
                    }}
                  >
                    Resultado
                  </div>
                  <button
                    type="button"
                    onClick={copyToClipboard}
                    style={{
                      flexShrink: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "34px",
                      height: "34px",
                      borderRadius: "8px",
                      border: "1px solid var(--geriatria-border)",
                      background: estadoCopia === "ok" ? "var(--ok-soft)" : estadoCopia === "erro" ? "var(--danger-soft)" : "var(--geriatria-input-bg)",
                      color: estadoCopia === "ok" ? "var(--ok)" : estadoCopia === "erro" ? "var(--danger)" : "var(--geriatria-text-muted)",
                      cursor: "pointer",
                      transition: "var(--transition-feedback)",
                      padding: "0",
                      fontFamily: "inherit",
                      borderColor: estadoCopia === "ok" ? "var(--ok-line)" : estadoCopia === "erro" ? "var(--danger)" : undefined
                    }}
                    title={estadoCopia === "ok" ? "Copiado!" : estadoCopia === "erro" ? "erro ao copiar" : "Copiar markdown"}
                    aria-label={estadoCopia === "ok" ? "copiado" : estadoCopia === "erro" ? "erro ao copiar" : "copiar avaliação"}
                  >
                    {estadoCopia === "ok" ? (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    ) : estadoCopia === "erro" ? (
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
                      {estadoCopia === "ok" ? "copiado" : estadoCopia === "erro" ? "erro ao copiar" : ""}
                    </span>
                  </button>
                </div>
                {markdownOutput && (
                  <textarea
                    ref={mdTextareaRef}
                    value={markdownOutput}
                    onChange={(e) => setMarkdownOutput(e.target.value)}
                    style={{
                      ...styles.markdownOutput,
                      resize: "none",
                      overflowY: "auto",
                      display: "block",
                      width: "100%",
                      minHeight: "unset",
                      maxHeight: "300px",
                      height: "auto",
                      boxSizing: "border-box",
                      marginTop: "12px",
                    }}
                    spellCheck={false}
                  />
                )}
              </div>
              ) : activeTab === "cage" ? (
              <div
                className="geriatria-result-card"
                style={{
                  background: cageTotal >= 2 ? NIVEL.critico.suave : "var(--geriatria-card-bg)",
                  border: `1px solid ${cageTotal >= 2 ? NIVEL.critico.linha : "var(--geriatria-border)"}`,
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
                  <div className="geriatria-badge" style={{ background: nivelCAGE.cor, color: nivelCAGE.texto, marginBottom: 0 }}>
                    CAGE
                  </div>
                  <BotaoCopiarCard texto={getOutputRef.current("cage") || ""} />
                </div>
                <div style={{ marginTop: "12px", fontSize: "14px", color: "var(--geriatria-text)", lineHeight: "1.5" }}>
                  {cageFilled ? (
                    <>
                      <div style={{ fontWeight: 700, fontSize: "24px", color: nivelCAGE.cor, marginBottom: "4px" }}>
                        {cageTotal} / 4
                      </div>
                      <div style={{ fontSize: "13px", color: "var(--geriatria-text-muted)" }}>
                        {cageTotal >= 2 ? "Resultado positivo — considerar avaliação para uso de álcool/substâncias" : "Resultado negativo — baixo risco"}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: "var(--geriatria-text-muted)", fontSize: "13px" }}>
                      Responda as perguntas do CAGE ao lado.
                    </div>
                  )}
                </div>
              </div>
              ) : activeTab === "cfs" ? (
              <div
                className="geriatria-result-card"
                style={{
                  background: cfsScore === null ? "var(--geriatria-card-bg)" : nivelCFS.suave,
                  border: `1px solid ${cfsScore === null ? "var(--geriatria-border)" : nivelCFS.linha}`,
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
                  <div className="geriatria-badge" style={{ background: nivelCFS.cor, color: nivelCFS.texto, marginBottom: 0 }}>
                    CFS
                  </div>
                  <BotaoCopiarCard texto={getOutputRef.current("cfs") || ""} />
                </div>
                <div style={{ marginTop: "12px", fontSize: "14px", color: "var(--geriatria-text)", lineHeight: "1.5" }}>
                  {cfsScore !== null ? (
                    <>
                      <div style={{ fontWeight: 700, fontSize: "24px", color: nivelCFS.cor, marginBottom: "4px" }}>
                        {cfsScore} — {CFS_LABELS[cfsScore]}
                      </div>
                      <div style={{ fontSize: "13px", color: "var(--geriatria-text-muted)" }}>
                        {cfsScore <= 3 ? "Sem fragilidade significativa" : cfsScore <= 5 ? "Fragilidade leve a muito leve — acompanhamento" : cfsScore <= 7 ? "Fragilidade moderada a grave — intervenção indicada" : "Fragilidade muito grave / fase terminal"}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: "var(--geriatria-text-muted)", fontSize: "13px" }}>
                      Siga a árvore de classificação ao lado.
                    </div>
                  )}
                </div>
              </div>
              ) : activeTab === "katzlawton" ? (
              <div
                className="geriatria-result-card"
                style={{
                  background: "var(--geriatria-card-bg)",
                  border: "1px solid var(--geriatria-border)",
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
                  <div className="geriatria-badge" style={{ background: nivelKL.cor, color: nivelKL.texto, marginBottom: 0 }}>
                    Katz/Lawton
                  </div>
                  <BotaoCopiarCard texto={getOutputRef.current("katzlawton") || ""} />
                </div>
                <div style={{ marginTop: "12px", fontSize: "14px", color: "var(--geriatria-text)", lineHeight: "1.5" }}>
                  {klFilled ? (
                    <>
                      {formFields.some(f => KATZ_IDS.includes(f.id) && typeof f.value === "string" && f.value !== "") && (
                        <div style={{ marginBottom: "8px" }}>
                          <div style={{ fontWeight: 700, fontSize: "20px", color: nivelKatz.cor, marginBottom: "2px" }}>
                            Katz ADL: {katzTotal} / 6
                          </div>
                          <div style={{ fontSize: "13px", color: "var(--geriatria-text-muted)" }}>
                            {katzTotal >= 5 ? "Independente nas AVDs básicas" : katzTotal >= 3 ? "Dependência parcial — algumas AVDs comprometidas" : "Dependência significativa na maioria das AVDs"}
                          </div>
                        </div>
                      )}
                      {formFields.some(f => LAWTON_IDS.includes(f.id) && typeof f.value === "string" && f.value !== "") && (
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "20px", color: nivelLawton.cor, marginBottom: "2px" }}>
                            Lawton IADL: {lawtonTotal} / 8
                          </div>
                          <div style={{ fontSize: "13px", color: "var(--geriatria-text-muted)" }}>
                            {lawtonTotal >= 6 ? "Independente nas AIVDs" : lawtonTotal >= 3 ? "Ajudas pontuais — algumas AIVDs comprometidas" : "Muita dependência — maioria das AIVDs comprometidas"}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={{ color: "var(--geriatria-text-muted)", fontSize: "13px" }}>
                      Responda as escalas ao lado.
                    </div>
                  )}
                </div>
              </div>
              ) : activeTab === "ivcf20" ? (
              <div
                className="geriatria-result-card"
                style={{
                  background: ivcfTotal === 0 ? "var(--geriatria-card-bg)" : nivelIVCF.suave,
                  border: `1px solid ${ivcfTotal === 0 ? "var(--geriatria-border)" : nivelIVCF.linha}`,
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
                  <div className="geriatria-badge" style={{ background: nivelIVCF.cor, color: nivelIVCF.texto, marginBottom: 0 }}>
                    IVCF-20
                  </div>
                  <BotaoCopiarCard texto={getOutputRef.current("ivcf20") || ""} />
                </div>
                <div style={{ marginTop: "12px", fontSize: "14px", color: "var(--geriatria-text)", lineHeight: "1.5" }}>
                  {ivcfTotal > 0 ? (
                    <>
                      <div style={{ fontWeight: 700, fontSize: "24px", color: nivelIVCF.cor, marginBottom: "4px" }}>
                        {ivcfTotal} / 40
                      </div>
                      <div style={{ fontSize: "13px", color: "var(--geriatria-text-muted)" }}>
                        {ivcfClassificacao === "baixa" ? "Risco baixo de vulnerabilidade clínico-funcional" : ivcfClassificacao === "moderada" ? "Risco moderado — considerar acompanhamento" : "Risco alto — intervenção multidisciplinar indicada"}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: "var(--geriatria-text-muted)", fontSize: "13px" }}>
                      Responda as perguntas do IVCF-20 ao lado.
                    </div>
                  )}
                </div>
              </div>
              ) : activeTab === "cdr" ? (
              <div
                className="geriatria-result-card"
                style={{
                  background: cdrResult === null ? "var(--geriatria-card-bg)" : cdrLevelNivel(cdrResult.global).suave,
                  border: `1px solid ${cdrResult === null ? "var(--geriatria-border)" : cdrLevelNivel(cdrResult.global).linha}`,
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
                  <div className="geriatria-badge" style={{ background: nivelCDR.cor, color: nivelCDR.texto, marginBottom: 0 }}>
                    CDR
                  </div>
                  <BotaoCopiarCard texto={getOutputRef.current("cdr") || ""} />
                </div>
                <div style={{ marginTop: "12px", fontSize: "14px", color: "var(--geriatria-text)", lineHeight: "1.5" }}>
                  {cdrResult !== null ? (
                    <>
                      <div style={{ fontWeight: 700, fontSize: "24px", color: nivelCDR.cor, marginBottom: "4px" }}>
                        CDR {cdrResult.global} — {CDR_GLOBAL_LABELS[cdrResult.global]}
                      </div>
                      <div style={{ fontSize: "13px", color: "var(--geriatria-text-muted)", marginBottom: "4px" }}>
                        CDR-SB (soma das caixas): {cdrResult.sb}/18
                      </div>
                      <div style={{ fontSize: "13px", color: "var(--geriatria-text-muted)" }}>
                        {cdrResult.global === 0 ? "Sem evidência de demência" : cdrResult.global === 0.5 ? "Comprometimento questionável — monitorar evolução" : cdrResult.global === 1 ? "Demência leve — acompanhamento ambulatorial" : cdrResult.global === 2 ? "Demência moderada — encaminhamento especializado" : "Demência grave — suporte e cuidados intensivos"}
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
              ) : (
              <div
                className="geriatria-result-card"
                style={{
                  background: gds15Total <= 4 ? "var(--geriatria-card-bg)" : nivelGDS.suave,
                  border: `1px solid ${gds15Total <= 4 ? "var(--geriatria-border)" : nivelGDS.linha}`,
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
                  <div className="geriatria-badge" style={{ background: nivelGDS.cor, color: nivelGDS.texto, marginBottom: 0 }}>
                    GDS-15
                  </div>
                  <BotaoCopiarCard texto={getOutputRef.current("gds15") || ""} />
                </div>
                <div style={{ marginTop: "12px", fontSize: "14px", color: "var(--geriatria-text)", lineHeight: "1.5" }}>
                  {gds15Filled ? (
                    <>
                      <div style={{ fontWeight: 700, fontSize: "24px", color: nivelGDS.cor, marginBottom: "4px" }}>
                        {gds15Total} / 15
                      </div>
                      <div style={{ fontSize: "13px", color: "var(--geriatria-text-muted)" }}>
                        {gds15Total <= 4 ? "Normal — sem indicativos de depressão" : gds15Total <= 9 ? "Depressão leve — considerar avaliação complementar" : "Depressão moderada a grave — encaminhamento indicado"}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: "var(--geriatria-text-muted)", fontSize: "13px" }}>
                      Responda as perguntas da GDS-15 ao lado.
                    </div>
                  )}
                </div>
              </div>
              )}
            </>
          )}
          </div>
        </div>
      </div>
    </div>
  )
})
