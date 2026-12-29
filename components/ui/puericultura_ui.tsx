import * as React from "react"
import { forwardRef, useImperativeHandle, useState, useEffect, useCallback, useMemo, useRef } from "react"
import type { CompanionActions } from "../companions/registry"
import { broadcastFieldSync, getFieldSyncSnapshot, listenFieldSync } from "../companions/field-sync"
import { NIVEL, alfa, type CorNivel } from "../../lib/paletas"
import { escreverClipboard } from "../../lib/clipboard"
import { Spinner } from "./spinner"
import { buscarJsonCacheado } from "../../lib/json-cacheado"

import {
  Indicator,
  Sex,
  INDICATOR_LABEL,
  MIN_AGE_DAYS,
  MAX_AGE_MONTHS,
  STANDARD_Z_LINES,
  buildCurve,
  evaluate,
  monthsToDays,
  lengthOrHeightLabel,
} from "../../lib/who-growth"

const injectStyles = `
  .puericultura-container {
    --puericultura-bg: var(--surface);
    --puericultura-text: var(--text);
    --puericultura-text-muted: var(--text-muted);
    --puericultura-input-bg: var(--field-bg);
    --puericultura-border: var(--border-subtle);
    --puericultura-card-bg: var(--fill-subtle);
    --growth-fg: var(--text);
    --growth-fg-muted: var(--text-muted);
    --growth-bg: var(--surface);
    --growth-axis: var(--border-strong);
    --growth-grid: var(--border);
    --growth-grid-subtle: var(--border-subtle);
  }

  .puericultura-root {
    display: grid;
    grid-template-columns: 1fr;
    gap: 24px;
    align-items: start;
  }
  
  @media (min-width: 900px) {
    .puericultura-root {
      grid-template-columns: 1.2fr 1fr;
    }
  }

  .puericultura-fields-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 12px;
    width: 100%;
    min-width: 0;
  }

  .puericultura-result-card {
    border-radius: 12px;
    padding: 20px;
    box-sizing: border-box;
    transition: background 0.3s ease, border 0.3s ease;
    min-width: 0;
    overflow: hidden;
  }

  .puericultura-badge {
    display: inline-block;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    padding: 4px 10px;
    border-radius: 6px;
    letter-spacing: 0.04em;
    margin-bottom: 12px;
  }

  .puericultura-chips-grid {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 8px;
    grid-column: 1 / -1;
  }

  .puericultura-form-section {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
    grid-column: 1 / -1;
    background: rgba(120, 120, 120, 0.04);
    padding: 14px;
    border-radius: 12px;
    border: 1px dashed var(--puericultura-border);
    margin-top: 12px;
    min-width: 0;
  }

  @media (min-width: 600px) {
    .puericultura-form-section {
      grid-template-columns: 1fr 1fr;
    }
  }

  .puericultura-graph-container {
    grid-column: 1 / -1;
    background: rgba(120, 120, 120, 0.04);
    padding: 16px;
    border-radius: 12px;
    border: 1px solid var(--puericultura-border);
    margin-top: 12px;
  }

  @media (max-width: 600px) {
    .puericultura-form-section {
      grid-template-columns: 1fr;
    }
  }
`

const styles = {
  container: {
    background: "var(--puericultura-bg)",
    color: "var(--puericultura-text)",
    fontFamily: "var(--font-sans)",
    padding: "24px",
    borderRadius: "16px",
    width: "100%",
    boxSizing: "border-box" as const,
    overflowX: "hidden" as const,
    maxWidth: "100%",
  },
  title: {
    fontSize: "20px",
    fontWeight: 700,
    marginBottom: "4px",
    color: "var(--puericultura-text)",
  },
  subtitle: {
    fontSize: "13px",
    color: "var(--puericultura-text-muted)",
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
    color: "var(--puericultura-text-muted)",
    fontWeight: 600,
    whiteSpace: "nowrap" as const,
    overflow: "hidden",
    textOverflow: "ellipsis",
    maxWidth: "100%",
  },
  sectionLabel: {
    fontSize: "10px",
    textTransform: "uppercase" as const,
    letterSpacing: "0.07em",
    color: "var(--puericultura-text-muted)",
    fontWeight: 700,
    gridColumn: "1 / -1",
    marginTop: "12px",
    paddingBottom: "4px",
    borderBottom: "1px solid var(--puericultura-border)",
  },
  select: (severityBg?: string, severityBorder?: string) => ({
    background: severityBg || "var(--puericultura-input-bg)",
    border: `1px solid ${severityBorder || "var(--puericultura-border)"}`,
    borderRadius: "10px",
    padding: "10px 14px",
    color: "var(--puericultura-text)",
    fontSize: "14px",
    outline: "none",
    cursor: "pointer",
    height: "42px",
    boxSizing: "border-box" as const,
    width: "100%",
    transition: "var(--transition-feedback)",
  }),
  input: (severityBg?: string, severityBorder?: string) => ({
    background: severityBg || "var(--puericultura-input-bg)",
    border: `1px solid ${severityBorder || "var(--puericultura-border)"}`,
    borderRadius: "10px",
    padding: "10px 14px",
    color: "var(--puericultura-text)",
    fontSize: "14px",
    outline: "none",
    height: "42px",
    boxSizing: "border-box" as const,
    width: "100%",
    appearance: "none" as const,
    transition: "var(--transition-feedback)",
  }),
  textarea: (severityBg?: string, severityBorder?: string) => ({
    background: severityBg || "var(--puericultura-input-bg)",
    border: `1px solid ${severityBorder || "var(--puericultura-border)"}`,
    borderRadius: "10px",
    padding: "10px 14px",
    color: "var(--puericultura-text)",
    fontSize: "14px",
    outline: "none",
    minHeight: "80px",
    boxSizing: "border-box" as const,
    width: "100%",
    transition: "var(--transition-feedback)",
    resize: "vertical" as const,
  }),
  chip: (active: boolean, activeColor = "var(--danger)", activeBg = "var(--danger-soft)") => ({
    fontFamily: "inherit",
    padding: "5px 14px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    lineHeight: 1.25,
    borderRadius: "20px",
    fontSize: "13px",
    cursor: "pointer",
    userSelect: "none" as const,
    background: active ? activeBg : "var(--puericultura-input-bg)",
    border: `1px solid ${active ? activeColor : "var(--puericultura-border)"}`,
    color: active ? activeColor : "var(--puericultura-text-muted)",
    fontWeight: active ? 600 : 400,
    transition: "var(--transition-feedback)",
  }),
  ageDisplay: {
    fontSize: "24px",
    fontWeight: 800,
    color: "var(--puericultura-text)",
    padding: "12px",
    borderRadius: "12px",
    background: "var(--ok-soft)",
    border: "1px solid var(--ok-line)",
    textAlign: "center" as const,
    marginTop: "8px",
  },
  copyButton: {
    background: "var(--puericultura-input-bg)",
    border: "1px solid var(--puericultura-border)",
    borderRadius: "10px",
    padding: "12px 20px",
    color: "var(--puericultura-text)",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    width: "100%",
    transition: "var(--transition-feedback)",
    marginTop: "12px",
  },
  markdownOutput: {
    background: "var(--puericultura-input-bg)",
    border: "1px solid var(--puericultura-border)",
    borderRadius: "10px",
    padding: "16px",
    color: "var(--puericultura-text)",
    fontSize: "13px",
    fontFamily: "var(--font-mono)",
    whiteSpace: "pre-wrap" as const,
    overflowX: "auto" as const,
    marginTop: "12px",
    maxHeight: "300px",
    overflowY: "auto" as const,
  },
  descriptionTableWrap: {
    gridColumn: "1 / -1",
    overflowX: "auto" as const,
    width: "100%",
    marginTop: "10px",
  },
  descriptionTable: {
    borderCollapse: "collapse" as const,
    width: "100%",
    fontSize: "12px",
    color: "var(--puericultura-text)",
  },
  descriptionTableHeader: {
    textAlign: "left" as const,
    fontWeight: 500,
    color: "var(--puericultura-text-muted)",
    padding: "6px 12px 6px 0",
    borderBottom: "1px solid var(--puericultura-border)",
    whiteSpace: "nowrap" as const,
  },
  descriptionTableCell: {
    padding: "6px 12px 6px 0",
    borderBottom: "1px solid var(--puericultura-border)",
    verticalAlign: "top" as const,
  },
}

type FieldType = "single_choice" | "multiple_choice" | "text_required" | "text_optional" | "divider";

interface DescriptionTable {
  columns: string[]
  rows: string[][]
}

interface FormField {
  id: string
  label: string
  labelMd?: string        // texto pro markdown; se ausente, usa `label`
  type: FieldType
  options?: string[]
  optionsMd?: string[]    // textos alternativos pro markdown, na mesma ordem de `options`
  value?: string | string[]
  section?: string
  invertido?: boolean
  descriptionTable?: DescriptionTable
  seguimento?: { pergunta: string; aux?: string }
}

interface AgeGroupForm {
  ageRange: string
  fields: FormField[]
}

interface AgeBracket {
  ageRange: string
  maxMonths: number
}

interface Props {
  style?: React.CSSProperties
}

interface InterpretacaoMchat {
  nivel: CorNivel
  titulo: string
  texto: string
}

function interpretarMchat(total: number): InterpretacaoMchat {
  if (total <= 2) {
    return {
      nivel: NIVEL.ok,
      titulo: "Baixo risco",
      texto: "Não é necessária nenhuma outra medida, a não ser que a vigilância indique risco de TEA. Se a criança tiver menos de 24 meses, repetir o M-CHAT-R aos 24 meses.",
    }
  }
  if (total <= 7) {
    return {
      nivel: NIVEL.moderado,
      titulo: "Risco moderado",
      texto: "Administrar a Entrevista de Seguimento (M-CHAT-R/F). Se a pontuação do seguimento for igual ou superior a 2, encaminhar para avaliação diagnóstica e avaliação da necessidade de intervenção; se for 0–1, repetir o rastreio nas próximas consultas de rotina.",
    }
  }
  return {
    nivel: NIVEL.critico,
    titulo: "Alto risco",
    texto: "Pode-se prescindir da Entrevista de Seguimento: encaminhar a criança para avaliação diagnóstica e para avaliação da necessidade de intervenção.",
  }
}

// Inlined GrowthChart component
interface GrowthChartProps {
  indicator?: Indicator;
  sex?: Sex;
  ageMonths?: number;
  value?: number;
  heightCm?: number;
  className?: string;
  style?: React.CSSProperties;
  maxMonths?: number;
  dotColor?: string;
}

const GrowthChart: React.FC<GrowthChartProps> = ({
  indicator = "weight",
  sex = "M",
  ageMonths = 12,
  value,
  heightCm,
  className,
  style,
  maxMonths = 60,
  dotColor = "var(--accent)",
}) => {
  const Z_COLORS: Record<number, string> = {
    "-3": NIVEL.critico.cor,
    "-2": NIVEL.grave.cor,
    "-1": NIVEL.moderado.cor,
    "0": NIVEL.ok.cor,
    "1": NIVEL.moderado.cor,
    "2": NIVEL.grave.cor,
    "3": NIVEL.critico.cor,
  }

  const W = 720
  const H = 420
  const PAD_L = 56
  const PAD_R = 20
  const PAD_T = 20
  const PAD_B = 44

  const ageDays = Math.max(monthsToDays(ageMonths), MIN_AGE_DAYS);

  const effectiveValue =
    indicator === "bmi" && value != null && heightCm
      ? value
      : value;

  const bmiValue =
    indicator === "bmi" && heightCm && value != null
      ? value / Math.pow(heightCm / 100, 2)
      : undefined;

  const finalValue = indicator === "bmi" && bmiValue != null ? bmiValue : effectiveValue;

  const dataMinDays = 0
  const chartMaxMonths = Math.min(maxMonths, MAX_AGE_MONTHS[indicator])
  const dataMaxDays = monthsToDays(chartMaxMonths)

  const curves = React.useMemo(
    () =>
      STANDARD_Z_LINES.map((z) => ({
        z,
        points: buildCurve(indicator, sex, z, dataMinDays, dataMaxDays, 500),
      })),
    [indicator, sex, dataMinDays, dataMaxDays]
  )

  // 24-month zoom window, centered on the patient's age
  const ZOOM_MONTHS = 24
  const viewCenterMonths = Math.min(Math.max(12, ageMonths), chartMaxMonths)
  const viewMinMonths = Math.max(0, Math.min(viewCenterMonths - 12, chartMaxMonths - ZOOM_MONTHS))
  const viewMaxMonths = Math.min(viewMinMonths + ZOOM_MONTHS, chartMaxMonths)
  const viewMinDays = Math.floor(monthsToDays(viewMinMonths))
  const viewMaxDays = Math.ceil(monthsToDays(viewMaxMonths))

  const allValues = curves.flatMap((c) => c.points.map((p) => p.value))
  const yMin = Math.min(...allValues)
  const yMax = Math.max(...allValues)
  const yPad = (yMax - yMin) * 0.06
  const yLo = Math.max(0, yMin - yPad)
  const yHi = yMax + yPad

  const xScale = (days: number) =>
    PAD_L + ((days - viewMinDays) / (viewMaxDays - viewMinDays)) * (W - PAD_L - PAD_R)
  const yScale = (v: number) =>
    H - PAD_B - ((v - yLo) / (yHi - yLo)) * (H - PAD_T - PAD_B)

  const pathFor = (points: { ageDays: number; value: number }[]) =>
    points
      .map((p, i) => `${i === 0 ? "M" : "L"}${xScale(p.ageDays).toFixed(2)},${yScale(p.value).toFixed(2)}`)
      .join(" ")

  const result =
    finalValue != null ? evaluate(indicator, sex, ageDays, finalValue) : null

  const monthTicks = React.useMemo(() => {
    const step = 3
    const ticks: number[] = []
    for (let m = viewMinMonths; m <= viewMaxMonths; m += step) ticks.push(m)
    return ticks
  }, [viewMinMonths, viewMaxMonths])

  const unitLabel =
    indicator === "length_height" ? lengthOrHeightLabel(ageDays) : null;

  return (
    <div
      className={className}
      style={{
        fontFamily:
          "var(--font-sans)",
        color: "var(--growth-fg)",
        background: "var(--growth-bg, transparent)",
        ...style,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginBottom: 8,
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <div style={{ fontWeight: 600, fontSize: 15 }}>
          {unitLabel || INDICATOR_LABEL[indicator]} — {sex === "M" ? "Masculino" : "Feminino"}
        </div>
        {result && (
          <div style={{ fontSize: 13, display: "flex", gap: 14 }}>
            <span>
              <strong>Z:</strong> {result.z.toFixed(2)}
            </span>
            <span>
              <strong>Percentil:</strong> {result.percentile.toFixed(1)}
            </span>
          </div>
        )}
        {!result && ageMonths > 0 && (
          <div style={{ fontSize: 12, color: "var(--growth-fg-muted)" }}>
            Referência OMS indisponível para este indicador nesta idade.
          </div>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="auto" role="img" style={{ borderRadius: "10px", display: "block", maxWidth: "100%", overflow: "hidden" }}>
        <rect width={W} height={H} fill="var(--growth-bg, white)" />
        <defs>
          <clipPath id={`plot-clip-${indicator}`}>
            <rect x={PAD_L} y={PAD_T} width={W - PAD_L - PAD_R} height={H - PAD_T - PAD_B} />
          </clipPath>
        </defs>
        <line
          x1={PAD_L}
          y1={H - PAD_B}
          x2={W - PAD_R}
          y2={H - PAD_B}
          stroke="var(--growth-axis)"
        />
        <line
          x1={PAD_L}
          y1={PAD_T}
          x2={PAD_L}
          y2={H - PAD_B}
          stroke="var(--growth-axis)"
        />

        {Array.from({ length: 5 }, (_, i) => {
          const v = yLo + ((yHi - yLo) * i) / 4;
          const y = yScale(v);
          return (
            <g key={i}>
              <line
                x1={PAD_L}
                y1={y}
                x2={W - PAD_R}
                y2={y}
                stroke="var(--growth-grid)"
              />
              <text x={PAD_L - 8} y={y + 4} fontSize={10} textAnchor="end" fill="var(--growth-fg-muted)">
                {v.toFixed(indicator === "bmi" ? 1 : indicator === "weight" ? 1 : 0)}
              </text>
            </g>
          );
        })}

        {monthTicks.map((m) => {
          const x = xScale(monthsToDays(m));
          return (
            <g key={m}>
              <line x1={x} y1={PAD_T} x2={x} y2={H - PAD_B} stroke="var(--growth-grid-subtle)" />
              <text x={x} y={H - PAD_B + 16} fontSize={10} textAnchor="middle" fill="var(--growth-fg-muted)">
                {m}
              </text>
            </g>
          );
        })}
        <text x={(W + PAD_L - PAD_R) / 2} y={H - 4} fontSize={11} textAnchor="middle" fill="var(--growth-fg-muted)">
          Idade (meses)
        </text>

        {curves.map(({ z, points }) => (
          <g key={z} clipPath="none">
            <path
              d={pathFor(points)}
              fill="none"
              stroke={Z_COLORS[z]}
              strokeWidth={z === 0 ? 2 : 1.1}
              strokeDasharray={z === 0 ? undefined : "4 3"}
              opacity={z === 0 ? 1 : 0.75}
              clipPath={`url(#plot-clip-${indicator})`}
            />
            <text
              x={W - PAD_R + 2}
              y={
                (() => {
                  const p = [...points].reverse().find(p => p.ageDays <= viewMaxDays)
                  return yScale(p ? p.value : points[points.length - 1].value) + 3
                })()
              }
              fontSize={9.5}
              fill={Z_COLORS[z]}
            >
              {z > 0 ? `+${z}` : z}
            </text>
          </g>
        ))}

        {result && finalValue != null && (
          <g>
            <circle
              cx={xScale(ageDays)}
              cy={yScale(finalValue)}
              r={5.5}
              fill={dotColor}
              stroke="white"
              strokeWidth={1.5}
            />
            <line
              x1={xScale(ageDays)}
              y1={PAD_T}
              x2={xScale(ageDays)}
              y2={H - PAD_B}
              stroke={dotColor}
              strokeDasharray="2 3"
              opacity={0.35}
            />
          </g>
        )}
      </svg>
    </div>
  );
};

export default forwardRef<CompanionActions, Props>(function PuericulturaUI({ style }: Props, ref) {
  const AGE_BRACKETS: AgeBracket[] = useMemo(() => [
    { ageRange: "1m",     maxMonths: 1 },
    { ageRange: "2m",     maxMonths: 2 },
    { ageRange: "3-4m",   maxMonths: 4 },
    { ageRange: "5-6m",   maxMonths: 6 },
    { ageRange: "7-9m",   maxMonths: 9 },
    { ageRange: "10-12m", maxMonths: 12 },
    { ageRange: "13-15m", maxMonths: 15 },
    { ageRange: "16-18m", maxMonths: 18 },
    { ageRange: "19-24m", maxMonths: 24 },
    { ageRange: "25-30m", maxMonths: 30 },
    { ageRange: "31-36m", maxMonths: 36 },
    { ageRange: "37-42m", maxMonths: 42 },
    { ageRange: "43-48m", maxMonths: 48 },
    { ageRange: "49-54m", maxMonths: 54 },
    { ageRange: "55-60m", maxMonths: 60 },
    { ageRange: "61-66m", maxMonths: 66 },
    { ageRange: "67-72m", maxMonths: 72 },
    { ageRange: "6-10y",  maxMonths: 120 },
    { ageRange: "11-14y",  maxMonths: 168 },
    { ageRange: "15-20y",  maxMonths: 240 },
  ], [])

  const resolveFaixaEtaria = useCallback((totalMeses: number): string => {
    const bracket = AGE_BRACKETS.find(b => totalMeses <= b.maxMonths)
    return bracket?.ageRange ?? AGE_BRACKETS[AGE_BRACKETS.length - 1].ageRange
  }, [AGE_BRACKETS])

  const resolveLabelClinico = useCallback((diffDays: number, totalMeses: number): string => {
    if (diffDays <= 28) return "neonato"
    if (totalMeses <= 24) return "lactente"
    if (totalMeses <= 84) return "pré-escolar"
    if (totalMeses <= 120) return "escolar"
    return "adolescente"
  }, [])

  const secoes = useMemo(() => [
    { id: "geral", label: "Geral" },
    { id: "desenvolvimento", label: "Desenvolvimento" },
    { id: "crescimento", label: "Crescimento" }
  ], [])

  const [ageGroupForms, setAgeGroupForms] = useState<AgeGroupForm[]>([])
  const [dataNascimento, setDataNascimento] = useState<string>("")
  const [idadeAnos, setIdadeAnos] = useState<string>("")
  const [idadeMeses, setIdadeMeses] = useState<string>("")
  const [idadeCalculada, setIdadeCalculada] = useState<string>("")
  const [faixaEtaria, setFaixaEtaria] = useState<string>("")
  const [formFields, setFormFields] = useState<FormField[]>([])
  const [markdownOutput, setMarkdownOutput] = useState<string>("")
  const [copiado, setCopiado] = useState<"idle" | "ok" | "erro">("idle")
  const [copiadoMchat, setCopiadoMchat] = useState<"idle" | "ok" | "erro">("idle")
  const [erroCarga, setErroCarga] = useState(false)
  const [erroMchat, setErroMchat] = useState(false)
  const [labelClinico, setLabelClinico] = useState<string>("")
  const [sexo, setSexo] = useState<"M" | "F">("M")
  const [mobile, setMobile] = useState(true)
  const mdTextareaRef = useRef<HTMLTextAreaElement>(null)
  const copiadoTimerRef = useRef<number | null>(null)
  const puericulturaRef = useRef<AgeGroupForm[] | null>(null)
  const [activeTab, setActiveTab] = useState<"puericultura" | "mchat">("puericultura")
  const [mchatFields, setMchatFields] = useState<FormField[]>([])
  const [mchatMarkdown, setMchatMarkdown] = useState<string>("")
  const mchatMdRef = useRef<HTMLTextAreaElement>(null)
  const mchatRef = useRef<FormField[] | null>(null)
  const [fuRespostas, setFuRespostas] = useState<Record<string, string>>({})

  /* Receive idade/sexo from the Identificação section or from a sibling companion. */
  const syncPuericulturaRef = useRef(false)
  useEffect(() => {
    const sincronizarMedidas = (values: Record<string, string | undefined>) => {
      if (values.peso === undefined && values.altura === undefined) return
      setFormFields(prev => {
        let updated = prev.map(field => {
          if (values.peso !== undefined && field.id === "peso") return { ...field, value: values.peso }
          if (values.altura !== undefined && field.id === "altura") return { ...field, value: values.altura }
          return field
        })
        const peso = Number.parseFloat(String(updated.find(f => f.id === "peso")?.value || "").replace(",", "."))
        const altura = Number.parseFloat(String(updated.find(f => f.id === "altura")?.value || "").replace(",", "."))
        if (peso > 0 && altura > 0) updated = updated.map(field => field.id === "imc" ? { ...field, value: (peso / ((altura / 100) ** 2)).toFixed(2) } : field)
        return updated
      })
    }
    const aplicar = (idade: string | undefined, sexoRecebido: string | undefined) => {
      let mudou = false
      if (idade !== undefined && idade.trim()) {
        const idadeAnosDecimal = Number.parseFloat(idade.trim())
        if (Number.isFinite(idadeAnosDecimal) && idadeAnosDecimal >= 0) {
          let anos = Math.floor(idadeAnosDecimal)
          let meses = Math.round((idadeAnosDecimal - anos) * 12)
          if (meses >= 12) { anos += 1; meses = 0 }
          const anosTexto = String(anos)
          const mesesTexto = meses ? String(meses) : ""
          if (anosTexto !== idadeAnos || mesesTexto !== idadeMeses) {
            setIdadeAnos(anosTexto)
            setIdadeMeses(mesesTexto)
            mudou = true
          }
        }
      }
      if ((sexoRecebido === "M" || sexoRecebido === "F") && sexoRecebido !== sexo) {
        setSexo(sexoRecebido)
        mudou = true
      }
      if (!mudou) return
      syncPuericulturaRef.current = true
      setTimeout(() => { syncPuericulturaRef.current = false }, 0)
    }

    const snap = getFieldSyncSnapshot()
    if (snap.idade !== undefined || snap.sexo !== undefined) aplicar(snap.idade, snap.sexo)
    sincronizarMedidas(snap)

    return listenFieldSync(({ source, values }) => {
      if (source === "puericultura") return
      aplicar(values.idade, values.sexo)
      sincronizarMedidas(values)
    })
  }, [idadeAnos, idadeMeses, sexo])

  useEffect(() => {
    const snapshot = getFieldSyncSnapshot()
    setFormFields(prev => {
      if (!prev.length || (snapshot.peso === undefined && snapshot.altura === undefined)) return prev
      let updated = prev.map(field => field.id === "peso" && snapshot.peso !== undefined ? { ...field, value: snapshot.peso } : field.id === "altura" && snapshot.altura !== undefined ? { ...field, value: snapshot.altura } : field)
      const peso = Number.parseFloat(String(updated.find(f => f.id === "peso")?.value || "").replace(",", "."))
      const altura = Number.parseFloat(String(updated.find(f => f.id === "altura")?.value || "").replace(",", "."))
      if (peso > 0 && altura > 0) updated = updated.map(field => field.id === "imc" ? { ...field, value: (peso / ((altura / 100) ** 2)).toFixed(2) } : field)
      return updated
    })
  }, [faixaEtaria])

  useEffect(() => {
    const check = () => setMobile(window.innerWidth <= 600)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  useEffect(() => {
    return () => {
      if (copiadoTimerRef.current !== null) window.clearTimeout(copiadoTimerRef.current)
    }
  }, [])

  // Auto-resize textarea ao conteúdo
  useEffect(() => {
    const el = mdTextareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
  }, [markdownOutput])

  function loadPuericultura() {
    setErroCarga(false)
    buscarJsonCacheado<AgeGroupForm[]>("/contents/puericultura.json")
      .then(function(data) {
        if (!Array.isArray(data) || data.length === 0) throw new Error("puericultura.json vazio")
        puericulturaRef.current = data
        setAgeGroupForms(data)
      })
      .catch(function() { setErroCarga(true) })
  }
  useEffect(loadPuericultura, [])

  function loadMchat() {
    setErroMchat(false)
    buscarJsonCacheado<FormField[]>("/contents/mchat.json")
      .then(function(data) {
        if (!Array.isArray(data) || data.length === 0) throw new Error("mchat.json vazio")
        mchatRef.current = data
        setMchatFields(data.map((f: FormField) => ({ ...f })))
      })
      .catch(function() { setErroMchat(true) })
  }
  useEffect(loadMchat, [])

  useEffect(() => {
    if (!dataNascimento) {
      if (!idadeAnos && !idadeMeses) {
        setIdadeCalculada("")
        setFaixaEtaria("")
        setLabelClinico("")
        setFormFields([])
      }
      return
    }

    // Parsear como data local (evita offset UTC deslocar o dia)
    const [ano, mes, dia] = dataNascimento.split("-").map(Number)
    const nascimento = new Date(ano, mes - 1, dia)
    const hoje = new Date()
    hoje.setHours(0, 0, 0, 0)

    const diffTime = hoje.getTime() - nascimento.getTime()
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24))

    // Meses completos por calendário, sem arredondamento por média de dias/mês (evita erro de faixa etária)
    let anosCalc = hoje.getFullYear() - nascimento.getFullYear()
    let mesesCalc = hoje.getMonth() - nascimento.getMonth()
    const diasCalc = hoje.getDate() - nascimento.getDate()
    if (diasCalc < 0) mesesCalc -= 1
    if (mesesCalc < 0) {
      anosCalc -= 1
      mesesCalc += 12
    }
    const totalMeses = anosCalc * 12 + mesesCalc
    const mesesTotais = totalMeses
    const anosDisplay = anosCalc
    const mesesDisplay = mesesCalc

    let idadeTexto = ""
    if (diffDays <= 28) {
      idadeTexto = `${diffDays} ${diffDays === 1 ? 'dia' : 'dias'}`
      setFaixaEtaria("0-28d")
      setLabelClinico(resolveLabelClinico(diffDays, totalMeses))
    } else if (mesesTotais === 0) {
      // 29-30 dias: ainda menos de 1 mês completo
      idadeTexto = `${diffDays} dias`
      setFaixaEtaria(resolveFaixaEtaria(totalMeses))
      setLabelClinico(resolveLabelClinico(diffDays, totalMeses))
    } else if (anosDisplay < 1) {
      idadeTexto = `${mesesTotais} ${mesesTotais === 1 ? 'mês' : 'meses'}`
      setFaixaEtaria(resolveFaixaEtaria(totalMeses))
      setLabelClinico(resolveLabelClinico(diffDays, totalMeses))
    } else {
      const anosTexto = anosDisplay === 1 ? 'ano' : 'anos'
      const mesesTexto = mesesDisplay === 1 ? 'mês' : 'meses'
      idadeTexto = `${anosDisplay} ${anosTexto}${mesesDisplay > 0 ? `, ${mesesDisplay} ${mesesTexto}` : ''}`
      setFaixaEtaria(resolveFaixaEtaria(totalMeses))
      setLabelClinico(resolveLabelClinico(999, totalMeses))
    }

    setIdadeCalculada(idadeTexto)
  }, [dataNascimento, idadeAnos, idadeMeses, resolveFaixaEtaria, resolveLabelClinico])

  useEffect(() => {
    if (!idadeAnos && !idadeMeses) {
      if (!dataNascimento) {
        setIdadeCalculada("")
        setFaixaEtaria("")
        setLabelClinico("")
        setFormFields([])
      }
      return
    }

    const anosNum = parseInt(idadeAnos) || 0
    const mesesNum = parseInt(idadeMeses) || 0
    const totalMeses = anosNum * 12 + mesesNum

    let idadeTexto = ""
    if (anosNum === 0 && mesesNum === 0) {
      idadeTexto = ""
      setFaixaEtaria("")
      setLabelClinico("")
    } else if (anosNum === 0) {
      idadeTexto = `${mesesNum} ${mesesNum === 1 ? 'mês' : 'meses'}`
      setFaixaEtaria(resolveFaixaEtaria(totalMeses))
      setLabelClinico(resolveLabelClinico(999, totalMeses))
    } else {
      const anosTexto = anosNum === 1 ? 'ano' : 'anos'
      const mesesTexto = mesesNum === 1 ? 'mês' : 'meses'
      idadeTexto = `${anosNum} ${anosTexto}${mesesNum > 0 ? `, ${mesesNum} ${mesesTexto}` : ''}`
      setFaixaEtaria(resolveFaixaEtaria(totalMeses))
      setLabelClinico(resolveLabelClinico(999, totalMeses))
    }

    setIdadeCalculada(idadeTexto)
  }, [idadeAnos, idadeMeses, dataNascimento, resolveFaixaEtaria, resolveLabelClinico])

  useEffect(() => {
    if (!faixaEtaria) {
      setFormFields([])
      return
    }

    const formConfig = ageGroupForms.find((f) => f.ageRange === faixaEtaria)
    if (formConfig) {
      setFormFields(formConfig.fields.map((field) => ({ ...field })))
    }
  }, [faixaEtaria, ageGroupForms])

    
  
  // Gerar markdown de uma seção específica
  const generateSectionMarkdown = useCallback((sectionId: string, sectionLabel: string): string | null => {
    if (formFields.length === 0) return null

    const getLabelMd = (field: FormField) => field.labelMd || field.label
    const getValueMd = (field: FormField): string | null => {
      const value = field.value
      if (!value || (Array.isArray(value) && value.length === 0)) {
        if (field.type === "text_optional" || field.type === "multiple_choice") return null
        return " "
      }
      return Array.isArray(value) ? value.map(v => v).join(", ") : value
    }

    const zFieldMap: Record<string, Indicator> = {
      peso: "weight",
      altura: "length_height",
      imc: "bmi",
      pc: "head_circ",
    }

    let ageDays = 0
    if (idadeAnos || idadeMeses) {
      const anosNum = parseInt(idadeAnos) || 0
      const mesesNum = parseInt(idadeMeses) || 0
      ageDays = monthsToDays(anosNum * 12 + mesesNum)
    } else if (dataNascimento) {
      const [ano, mes, dia] = dataNascimento.split("-").map(Number)
      const nasc = new Date(ano, mes - 1, dia)
      const hoje = new Date()
      hoje.setHours(0, 0, 0, 0)
      const diffDays = Math.round((hoje.getTime() - nasc.getTime()) / (1000 * 60 * 60 * 24))
      ageDays = Math.max(0, diffDays)
    }

    const campos = formFields.filter(f => (f.section || "geral") === sectionId && f.type !== "divider")
    if (campos.length === 0) return null

    let md = `- ${sectionLabel}\n`
    campos.forEach(field => {
      const valueMd = getValueMd(field)
      if (valueMd === null) return
      let line = `  - ${getLabelMd(field)}: ${valueMd}`
      const ind = zFieldMap[field.id]
      if (ind && ageDays > 0) {
        const numVal = parseFloat(valueMd as string)
        if (!isNaN(numVal) && numVal > 0) {
          const r = evaluate(ind, sexo, ageDays, numVal)
          if (r) line += ` (Z ${r.z > 0 ? "+" : ""}${r.z.toFixed(1)})`
        }
      }
      md += line + "\n"
    })

    return md.trimEnd()
  }, [formFields, sexo, idadeAnos, idadeMeses, dataNascimento])

  // Gerar markdown agrupado por seções (para clipboard)
  const generateMarkdown = useCallback(() => {
    return secoes
      .map(s => generateSectionMarkdown(s.id, s.label))
      .filter(Boolean)
      .join("\n\n")
  }, [secoes, generateSectionMarkdown])

  const getOutputRef = useRef<(groupId: string) => string | null>(() => null)
  getOutputRef.current = (groupId: string): string | null => {
    if (groupId === "mchat") return generateMchatMarkdown() || null
    if (groupId === "resultado") return generateMarkdown() || null
    const secao = secoes.find(s => s.id === groupId)
    if (!secao) return null
    return generateSectionMarkdown(groupId, secao.label)
  }

  useImperativeHandle(ref, () => ({
    getOutput: (groupId: string) => getOutputRef.current(groupId),
    reset() {
      setDataNascimento(""); setIdadeAnos(""); setIdadeMeses(""); setIdadeCalculada(""); setFaixaEtaria(""); setLabelClinico("")
      setSexo("M"); setCopiado("idle"); setCopiadoMchat("idle"); setMarkdownOutput(""); setFormFields([])
      setActiveTab("puericultura"); setMchatMarkdown(""); setFuRespostas({})
      if (mchatRef.current) setMchatFields(mchatRef.current.map(f => ({ ...f })))
      else loadMchat()
      if (puericulturaRef.current) setAgeGroupForms(puericulturaRef.current)
      else loadPuericultura()
    },
  }), [])

  // Auto-generate markdown on field changes (com todas as dependências do hook arrumadas)
  useEffect(() => {
    if (formFields.length > 0) {
      setMarkdownOutput(generateMarkdown())
    }
  }, [formFields, idadeCalculada, generateMarkdown])

  const IconeCopiar = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )

  const IconeCheck = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )

  const IconeErro = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )

  // Medidas numericas: so nelas a virgula decimal vira ponto. Texto livre
  // (alimentacao, internacao, HEADSS etc.) fica intacto.
  const CAMPOS_NUMERICOS = new Set(["peso", "altura", "imc", "pc", "peso_nascimento", "comp_nascimento", "pc_nascimento", "apgar1", "apgar5"])
  const updateFieldValue = (fieldId: string, newValue: string | string[]) => {
    const normalized = typeof newValue === "string" && CAMPOS_NUMERICOS.has(fieldId) ? newValue.replace(/,/g, ".") : newValue
    if (fieldId === "peso" || fieldId === "altura") broadcastFieldSync("puericultura", { [fieldId]: String(normalized) })

    setFormFields(prev => {
      let updated = prev.map(field =>
        field.id === fieldId ? { ...field, value: normalized } : field
      )

      if (fieldId === "peso" || fieldId === "altura") {
        const pesoField = updated.find(f => f.id === "peso")
        const alturaField = updated.find(f => f.id === "altura")

        const peso = parseFloat(((pesoField?.value as string) || "0").replace(/,/g, "."))
        const alturaCm = parseFloat(((alturaField?.value as string) || "0").replace(/,/g, "."))

        if (peso > 0 && alturaCm > 0) {
          const alturaM = alturaCm / 100
          const imc = peso / (alturaM * alturaM)
          updated = updated.map(f =>
            f.id === "imc" ? { ...f, value: imc.toFixed(2) } : f
          )
        }
      }

      return updated
    })
  }

  const toggleMultipleChoice = (fieldId: string, option: string) => {
    setFormFields(prev =>
      prev.map(field => {
        if (field.id !== fieldId || field.type !== "multiple_choice") return field

        const currentValues = field.value as string[] || []
        const newValues = currentValues.includes(option)
          ? currentValues.filter(v => v !== option)
          : [...currentValues, option]

        return { ...field, value: newValues }
      })
    )
  }

  const updateMchatField = (id: string, value: string) => {
    setMchatFields(prev => prev.map(f => f.id === id ? { ...f, value } : f))
  }

  const mchatAnswered = mchatFields.filter(f => f.value)
  const mchatTotal = mchatFields.reduce((acc, f) => {
    if (!f.value) return acc
    const falhou = f.invertido ? f.value === "Sim" : f.value === "Não"
    return acc + (falhou ? 1 : 0)
  }, 0)
  const mchatInterp = interpretarMchat(mchatTotal)

  const mchatFails = mchatFields.filter(f => f.value && (f.invertido ? f.value === "Sim" : f.value === "Não"))
  const showFollowUp = mchatTotal >= 3 && mchatTotal <= 7 && mchatFails.length > 0
  const fuTotais = mchatFails.length
  const fuFails = mchatFails.filter(f => fuRespostas[f.id] === "Falha").length
  const fuPositivo = fuFails >= 2

  const updateSegField = (id: string, resposta: string) => {
    setFuRespostas(prev => {
      const atual = prev[id] || ""
      if (atual === resposta) {
        const novo = { ...prev }
        delete novo[id]
        return novo
      }
      return { ...prev, [id]: resposta }
    })
  }

  const generateMchatMarkdown = useCallback(() => {
    if (mchatFields.length === 0 || mchatAnswered.length === 0) return ""
    const hoje = new Date()
    const data = hoje.getDate().toString().padStart(2, "0") + "/" +
      (hoje.getMonth() + 1).toString().padStart(2, "0") + "/" + hoje.getFullYear()
    return "- M-CHAT-R (" + data + "): " + mchatTotal + "/20 (" + mchatInterp.titulo.toLowerCase() + ")"
  }, [mchatFields, mchatAnswered, mchatTotal, mchatInterp])

  const copiarMchat = async () => {
    const md = generateMchatMarkdown()
    if (!md) { setCopiadoMchat("erro"); return }
    const ok = await escreverClipboard(md)
    setCopiadoMchat(ok ? "ok" : "erro")
    setTimeout(() => setCopiadoMchat("idle"), ok ? 2000 : 4000)
  }

  useEffect(() => {
    if (mchatFields.length > 0) {
      setMchatMarkdown(generateMchatMarkdown())
    }
  }, [mchatFields, mchatTotal, generateMchatMarkdown])

  useEffect(() => {
    const el = mchatMdRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
  }, [mchatMarkdown])

  const copyToClipboard = async () => {
    const md = generateMarkdown()
    if (!md) { setCopiado("erro"); return }
    const ok = await escreverClipboard(md)
    setCopiado(ok ? "ok" : "erro")
    setTimeout(() => setCopiado("idle"), ok ? 2000 : 4000)
  }

  const renderField = (field: FormField) => {
    switch (field.type) {
      case "divider":
        return (
          <div key={field.id} style={{
            gridColumn: "1 / -1",
            borderTop: "1px solid var(--puericultura-border)",
            margin: "4px 0",
            opacity: 0.6,
          }} />
        )
      case "single_choice": {
        const isLong = (field.label?.length ?? 0) > 22
        const isDevPaNv =
          field.section === "desenvolvimento" &&
          field.options?.every(o => ["P", "A", "NV"].includes(o))
        const val = field.value as string | undefined
        const severityBg =
          !isDevPaNv ? undefined
          : val === "P" ? NIVEL.ok.suave
          : val === "A" ? NIVEL.critico.suave
          : val === "NV" ? NIVEL.moderado.suave
          : undefined
        const severityBorder =
          !isDevPaNv ? undefined
          : val === "P" ? NIVEL.ok.linha
          : val === "A" ? NIVEL.critico.linha
          : val === "NV" ? NIVEL.moderado.linha
          : undefined
        const severityColor =
          !isDevPaNv ? undefined
          : val === "P" ? "var(--ok)"
          : val === "A" ? "var(--danger)"
          : val === "NV" ? "var(--warn)"
          : undefined
        return (
          <div
            key={field.id}
            style={{
              ...styles.inputGroup,
              ...(isLong ? { gridColumn: "1 / -1" } : {}),
            }}
          >
            <label style={{ ...styles.label, ...(severityColor ? { color: severityColor } : {}) }}>
              {field.label}
            </label>
            <select
              value={val || ""}
              onChange={(e) => updateFieldValue(field.id, e.target.value)}
              style={{
                ...styles.select(severityBg, severityBorder),
                ...(severityColor ? { color: severityColor, fontWeight: 600 } : {}),
              }}
            >
              <option value="">Selecione</option>
              {field.options?.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>
        )
      }

      case "multiple_choice":
        return (
          <div key={field.id} style={{ gridColumn: "1 / -1" }}>
            <label style={styles.label}>{field.label}</label>
            <div className="puericultura-chips-grid" style={{ marginTop: "8px" }}>
              {field.options?.map(opt => {
                const isSelected = (field.value as string[] || []).includes(opt)
                return (
                  <button
                    type="button"
                    key={opt}
                    aria-pressed={isSelected}
                    style={styles.chip(isSelected, "var(--ok)", "var(--ok-soft)")}
                    onClick={() => toggleMultipleChoice(field.id, opt)}
                  >
                    {opt}
                  </button>
                )
              })}
            </div>
            {field.descriptionTable && (
              <div style={styles.descriptionTableWrap}>
                <table style={styles.descriptionTable}>
                  <thead>
                    <tr>
                      {field.descriptionTable.columns.map(column => (
                        <th key={column} style={styles.descriptionTableHeader}>{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {field.descriptionTable.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex} style={styles.descriptionTableCell}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )

      case "text_required":
      case "text_optional": {
        const isLong = (field.label?.length ?? 0) > 28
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
              value={field.value as string || ""}
              onChange={(e) => updateFieldValue(field.id, e.target.value)}
              placeholder={field.type === "text_optional" ? "Opcional" : "Obrigatório"}
              style={styles.input()}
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
    fields.forEach(field => {
      const section = field.section || "geral"
      if (!groups[section]) groups[section] = []
      groups[section].push(field)
    })
    return secoes
      .filter(s => groups[s.id]?.length)
      .map(s => ({ ...s, fields: groups[s.id] }))
  }

  return (
    <div className="puericultura-container" style={{ ...styles.container, ...style }}>
      <style dangerouslySetInnerHTML={{ __html: injectStyles }} />

      <div style={styles.title}>checklist da puericultura</div>
      <div style={styles.subtitle}>baseado na caderneta da criança</div>

      <div className="ui-tabs" role="group" aria-label="Seções da puericultura">
        {([["puericultura", "Puericultura"], ["mchat", "M-CHAT-R"]] as const).map(([key, label]) => (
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

      <div className="puericultura-root" style={activeTab === "mchat" ? { display: "none" } : undefined}>
        <div className="puericultura-fields-grid">
          {ageGroupForms.length === 0 && !erroCarga && (
            <Spinner style={{ gridColumn: "1 / -1" }} />
          )}
          {erroCarga && (
            <div role="alert" style={{ gridColumn: "1 / -1", fontSize: "13px", color: "var(--danger)", display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <span>Não foi possível carregar o checklist da puericultura.</span>
              <button type="button" onClick={loadPuericultura} style={{ fontFamily: "inherit", fontSize: "13px", fontWeight: 600, cursor: "pointer", padding: "6px 12px", borderRadius: "8px", border: "1px solid var(--danger)", background: "transparent", color: "var(--danger)" }}>
                Tentar de novo
              </button>
            </div>
          )}

          <div style={styles.sectionLabel}>dados iniciais</div>

          {/* Grid principal dividido igualmente (50% / 50%) para Data e Idade Manual */}
          <div style={{
            gridColumn: "1 / -1",
            display: "grid",
            gridTemplateColumns: mobile ? "1fr" : "auto minmax(140px, 1fr) auto minmax(0, 1fr)",
            gap: "10px",
            alignItems: "end",
            minWidth: 0,
          }}>

            {/* Sexo */}
            <div style={styles.inputGroup}>
              <label style={{ ...styles.label, fontSize: "10px" }}>sexo</label>
              <select
                value={sexo}
                onChange={(e) => setSexo(e.target.value as "M" | "F")}
                style={styles.select()}
              >
                <option value="M">M</option>
                <option value="F">F</option>
              </select>
            </div>

            {/* Coluna da Esquerda: Data de Nascimento */}
            <div style={styles.inputGroup}>
              <label style={{ ...styles.label, fontSize: "10px" }}>data de nascimento</label>
              <input
                type="date"
                value={dataNascimento}
                onChange={(e) => {
                  setDataNascimento(e.target.value)
                  setIdadeAnos("")
                  setIdadeMeses("")
                }}
                style={{ ...styles.input(), minWidth: 0, width: "100%" }}
              />
            </div>

            <span style={{
              fontSize: "12px",
              fontWeight: 600,
              color: "var(--puericultura-text-muted)",
              paddingBottom: mobile ? "0" : "14px",
              textAlign: "center" as const,
            }}>ou</span>

            {/* Coluna da Direita: Campos de Idade Manual divididos igualmente internamente */}
            <div style={styles.inputGroup}>
              <label style={{ ...styles.label, fontSize: "10px" }}>idade</label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <input
                    type="number"
                    placeholder="0"
                    value={idadeAnos}
                    onChange={(e) => {
                      setIdadeAnos(e.target.value)
                      setDataNascimento("")
                    }}
                    style={{ ...styles.input(), minWidth: "0" }}
                  />
                  <span style={{ fontSize: "12px", color: "var(--puericultura-text-muted)" }}>anos</span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <input
                    type="number"
                    placeholder="0"
                    value={idadeMeses}
                    onChange={(e) => {
                      setIdadeMeses(e.target.value)
                      setDataNascimento("")
                    }}
                    style={{ ...styles.input(), minWidth: "0" }}
                  />
                  <span style={{ fontSize: "12px", color: "var(--puericultura-text-muted)" }}>meses</span>
                </div>
              </div>
            </div>

          </div>

          {idadeCalculada && (
            <>
              {formFields.length > 0 && (
                <>
                  {groupFieldsBySection(formFields).map(({ id, label, fields }) => (
                    <React.Fragment key={id}>
                      <div style={styles.sectionLabel}>{label}</div>
                      <div className="puericultura-form-section">
                        {fields.map(field => renderField(field))}
                      </div>
                    </React.Fragment>
                  ))}
                </>
              )}
            </>
          )}

        </div>

        {/* Coluna direita: card de idade + card de resultado */}
        {(idadeCalculada || formFields.length > 0) && (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>

            {idadeCalculada && (
              <div style={{
                ...styles.ageDisplay,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                textAlign: "initial",
              }}>
                <span style={{ fontSize: "16px", fontWeight: 700, color: "var(--puericultura-text)" }}>
                  {faixaEtaria ? `${labelClinico}` : ""}
                </span>
                <span style={{ fontSize: "24px", fontWeight: 800, color: "var(--puericultura-text)" }}>
                  {idadeCalculada}
                </span>
              </div>
            )}

            {formFields.length > 0 && (
              <div
                className="puericultura-result-card"
                style={{
                  background: "var(--puericultura-card-bg)",
                  border: "1px solid var(--puericultura-border)",
                }}
              >
                <div
                  className="puericultura-card-header"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: "12px",
                    marginBottom: "4px"
                  }}
                >
                  <div
                    className="puericultura-badge"
                    style={{
                      background: NIVEL.ok.suave,
                      color: NIVEL.ok.cor,
                    }}
                  >
                    Resultado
                  </div>
                  <button
                    type="button"
                    onClick={copyToClipboard}
                    aria-label={copiado === "erro" ? "Erro ao copiar" : copiado === "ok" ? "Copiado" : "Copiar"}
                    style={{
                      flexShrink: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      minWidth: "34px",
                      height: "34px",
                      borderRadius: "8px",
                      border: "1px solid var(--puericultura-border)",
                      background: copiado === "ok" ? "var(--ok-soft)" : "var(--puericultura-input-bg)",
                      color: copiado === "erro" ? "var(--danger)" : copiado === "ok" ? "var(--ok)" : "var(--puericultura-text-muted)",
                      cursor: "pointer",
                      transition: "var(--transition-feedback)",
                      padding: copiado === "erro" ? "0 10px" : "0",
                      borderColor: copiado === "erro" ? "var(--danger)" : copiado === "ok" ? "var(--ok-line)" : undefined,
                      fontFamily: "inherit",
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                    title={copiado === "erro" ? "Erro ao copiar — copie manualmente do texto abaixo" : copiado === "ok" ? "Copiado!" : "Copiar"}
                  >
                    {copiado === "erro" ? "erro ao copiar" : copiado === "ok" ? <IconeCheck /> : <IconeCopiar />}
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
                      overflow: "hidden",
                      display: "block",
                      width: "100%",
                      minHeight: "unset",
                      maxHeight: "unset",
                      height: "auto",
                      boxSizing: "border-box",
                      marginTop: "12px",
                    }}
                    spellCheck={false}
                  />
                )}
              </div>
            )}

            {(() => {
              const devFields = formFields.filter(
                f => f.section === "desenvolvimento" &&
                  f.options?.every(o => ["P", "A", "NV"].includes(o))
              )
              if (devFields.length === 0) return null
              const allP = devFields.every(f => f.value === "P")
              const anyA = devFields.some(f => f.value === "A")

              return (
                <div
                  className="puericultura-result-card"
                  style={{
                    background: "var(--puericultura-card-bg)",
                    border: "1px solid var(--puericultura-border)",
                  }}
                >
                  <div style={styles.sectionLabel}>Desenvolvimento</div>
                  <div style={{
                    background: allP ? NIVEL.ok.suave : anyA ? NIVEL.moderado.suave : "var(--puericultura-card-bg)",
                    border: allP ? `1px solid ${NIVEL.ok.linha}` : anyA ? `1px solid ${NIVEL.moderado.linha}` : "1px solid var(--puericultura-border)",
                    borderRadius: "12px",
                    padding: allP || anyA ? "12px 16px" : "12px",
                    marginTop: "12px",
                  }}>
                    {allP ? (
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase" as const, letterSpacing: "0.5px", marginBottom: 2, color: NIVEL.ok.cor }}>
                          Marcos
                        </div>
                        <div style={{ fontSize: 13, color: "var(--puericultura-text-muted)" }}>
                          Adequados para idade
                        </div>
                      </div>
                    ) : anyA ? (
                      <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                        <span style={{ fontSize: "16px", lineHeight: 1 }}>⚠️</span>
                        <div>
                          <div style={{
                            fontSize: "12px",
                            fontWeight: 700,
                            color: "var(--warn)",
                            marginBottom: "2px",
                            textTransform: "uppercase",
                            letterSpacing: "0.04em",
                          }}>Alerta para o desenvolvimento</div>
                          <div style={{
                            fontSize: "13px",
                            color: "var(--puericultura-text)",
                          }}>Marcar consulta de retorno em 30 dias e orientar cuidador sobre estimulação da criança e sinais de alerta para retorno.</div>
                        </div>
                      </div>
                    ) : (
                      <div style={{
                        fontSize: "13px",
                        color: "var(--puericultura-text-muted)",
                        textAlign: "center" as const,
                        padding: "20px 0",
                      }}>
                        —
                      </div>
                    )}
                  </div>
                </div>
              )
            })()}

            {formFields.length > 0 && (() => {
              const pesoField = formFields.find(f => f.id === "peso")
              const alturaField = formFields.find(f => f.id === "altura")
              const imcField = formFields.find(f => f.id === "imc")
              const pcField = formFields.find(f => f.id === "pc")

              const peso = parseFloat((pesoField?.value as string) || "0")
              const alturaCm = parseFloat((alturaField?.value as string) || "0")
              const imc = parseFloat((imcField?.value as string) || "0")
              const pc = parseFloat((pcField?.value as string) || "0")
              const anyGrowth = peso > 0 || alturaCm > 0 || imc > 0 || pc > 0

              let ageMonths = 0
              if (idadeAnos || idadeMeses) {
                const anosNum = parseInt(idadeAnos) || 0
                const mesesNum = parseInt(idadeMeses) || 0
                ageMonths = anosNum * 12 + mesesNum
              } else if (dataNascimento) {
                const [ano, mes, dia] = dataNascimento.split("-").map(Number)
                const nasc = new Date(ano, mes - 1, dia)
                const hoje = new Date()
                hoje.setHours(0, 0, 0, 0)
                const diffDays = Math.floor((hoje.getTime() - nasc.getTime()) / (1000 * 60 * 60 * 24))
                ageMonths = Math.max(0, diffDays) / 30.4375
              }

              const ageDays = monthsToDays(ageMonths)
              const bmiValue = peso > 0 && alturaCm > 0 ? peso / Math.pow(alturaCm / 100, 2) : 0

              const results: { indicator: string; value: number; z: number; percentile: number; classification: string }[] = []
              const addResult = (ind: Indicator, val: number) => {
                const r = val > 0 ? evaluate(ind, sexo, ageDays, val) : null
                if (r) results.push({ indicator: ind, value: val, ...r })
              }
              addResult("weight", peso)
              addResult("length_height", alturaCm)
              addResult("bmi", bmiValue)
              addResult("head_circ", pc)

              const { abs } = Math
              const zColor = (z: number): string => {
                const a = abs(z)
                if (a <= 1) return NIVEL.ok.cor
                if (a <= 2) return NIVEL.moderado.cor
                if (a <= 3) return NIVEL.grave.cor
                return NIVEL.critico.cor
              }
              const resultMap: Record<string, typeof results[0]> = {}
              results.forEach(r => { resultMap[r.indicator] = r })
              const rc = (ind: Indicator) => {
                const r = resultMap[ind]
                return r ? zColor(r.z) : "var(--accent)"
              }
              const cardContainer: React.CSSProperties = {
                background: "var(--puericultura-card-bg)",
                border: "1px solid var(--puericultura-border)",
                borderRadius: "10px",
                padding: "12px",
                marginTop: "12px",
              }

              const copiarCrescimento = async () => {
                const texto = getOutputRef.current("crescimento")
                if (!texto) return
                const ok = await escreverClipboard(texto)
                if (copiadoTimerRef.current !== null) window.clearTimeout(copiadoTimerRef.current)
                setCopiado(ok ? "ok" : "erro")
                if (ok) copiadoTimerRef.current = window.setTimeout(() => setCopiado("idle"), 1600)
              }

              return (
                <div
                  className="puericultura-result-card"
                  style={{
                    background: "var(--puericultura-card-bg)",
                    border: "1px solid var(--puericultura-border)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
                    <div style={{ ...styles.sectionLabel, marginTop: 0, paddingBottom: 0, borderBottom: "none" }}>Crescimento</div>
                    <button
                      type="button"
                      onClick={copiarCrescimento}
                      style={{
                        flexShrink: 0,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: "34px",
                        height: "34px",
                        borderRadius: "10px",
                        border: `1px solid ${copiado === "ok" ? "var(--ok-line)" : copiado === "erro" ? "var(--danger)" : "var(--puericultura-border)"}`,
                        background: copiado === "ok" ? "var(--ok-soft)" : copiado === "erro" ? "var(--danger-soft)" : "var(--puericultura-input-bg)",
                        color: copiado === "ok" ? "var(--ok)" : copiado === "erro" ? "var(--danger)" : "var(--puericultura-text-muted)",
                        cursor: "pointer",
                        transition: "var(--transition-feedback)",
                        padding: "0",
                        fontFamily: "inherit",
                      }}
                      title={copiado === "ok" ? "Copiado!" : copiado === "erro" ? "erro ao copiar" : "Copiar crescimento"}
                      aria-label={copiado === "ok" ? "copiado" : copiado === "erro" ? "erro ao copiar" : "Copiar crescimento"}
                    >
                      {copiado === "ok" ? <IconeCheck /> : copiado === "erro" ? <IconeErro /> : <IconeCopiar />}
                      <span aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>
                        {copiado === "ok" ? "copiado" : copiado === "erro" ? "erro ao copiar" : ""}
                      </span>
                    </button>
                  </div>
                  {results.length > 0 && (
                    <div style={cardContainer}>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                        {results.map(r => {
                          const accent = zColor(r.z)
                          return (
                            <div key={r.indicator} style={{
                              background: alfa(accent, 8),
                              border: `1px solid ${alfa(accent, 30)}`,
                              borderRadius: "12px",
                              padding: "12px 16px",
                            }}>
                              <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase" as const, letterSpacing: "0.5px", marginBottom: 2, color: accent }}>
                                {r.indicator === "length_height" ? lengthOrHeightLabel(ageDays) : INDICATOR_LABEL[r.indicator as Indicator]}
                              </div>
                              <div style={{ fontSize: 13, color: "var(--puericultura-text-muted)" }}>
                                {r.classification}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  {peso > 0 && (
                    <div style={cardContainer}>
                      <GrowthChart
                        indicator="weight"
                        sex={sexo}
                        ageMonths={ageMonths}
                        value={peso}
                        maxMonths={ageMonths > 60 ? ageMonths + 12 : 60}
                        dotColor={rc("weight")}
                      />
                    </div>
                  )}
                  {alturaCm > 0 && (
                    <div style={cardContainer}>
                      <GrowthChart
                        indicator="length_height"
                        sex={sexo}
                        ageMonths={ageMonths}
                        value={alturaCm}
                        maxMonths={ageMonths > 60 ? ageMonths + 12 : 60}
                        dotColor={rc("length_height")}
                      />
                    </div>
                  )}
                  {imc > 0 && (
                    <div style={cardContainer}>
                      <GrowthChart
                        indicator="bmi"
                        sex={sexo}
                        ageMonths={ageMonths}
                        value={peso}
                        heightCm={alturaCm}
                        maxMonths={ageMonths > 60 ? ageMonths + 12 : 60}
                        dotColor={rc("bmi")}
                      />
                    </div>
                  )}
                  {pc > 0 && (
                    <div style={cardContainer}>
                      <GrowthChart
                        indicator="head_circ"
                        sex={sexo}
                        ageMonths={ageMonths}
                        value={pc}
                        maxMonths={ageMonths > 60 ? ageMonths + 12 : 60}
                        dotColor={rc("head_circ")}
                      />
                    </div>
                  )}
                  {!anyGrowth && (
                    <div style={cardContainer}>
                      <div style={{
                        fontSize: "13px",
                        color: "var(--puericultura-text-muted)",
                        textAlign: "center" as const,
                        padding: "20px 0",
                      }}>
                        —
                      </div>
                    </div>
                  )}
                </div>
              )
            })()}

          </div>
        )}
      </div>

    {activeTab === "mchat" && (
      <div className="puericultura-root">
        <div className="puericultura-fields-grid">
          <div style={styles.sectionLabel}>M-CHAT-R — triagem de autismo (16 a 30 meses)</div>
          {mchatFields.length === 0 && !erroMchat && (
            <Spinner style={{ gridColumn: "1 / -1" }} />
          )}
          {erroMchat && (
            <div role="alert" style={{ gridColumn: "1 / -1", fontSize: "13px", color: "var(--danger)", display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <span>Não foi possível carregar o M-CHAT-R.</span>
              <button type="button" onClick={loadMchat} style={{ fontFamily: "inherit", fontSize: "13px", fontWeight: 600, cursor: "pointer", padding: "6px 12px", borderRadius: "8px", border: "1px solid var(--danger)", background: "transparent", color: "var(--danger)" }}>
                Tentar de novo
              </button>
            </div>
          )}
          {mchatFields.map(f => (
            <div key={f.id} style={{ ...styles.inputGroup, gridColumn: "1 / -1" }}>
              <label style={styles.label}>{f.label}</label>
              <div className="puericultura-chips-grid" style={{ marginTop: "8px" }}>
                {f.options?.map(opt => {
                  const isSelected = f.value === opt
                  const risco = isSelected && (f.invertido ? opt === "Sim" : opt === "Não")
                  return (
                    <button
                      type="button"
                      key={opt}
                      aria-pressed={isSelected}
                      style={styles.chip(isSelected, risco ? NIVEL.critico.cor : NIVEL.ok.cor, risco ? NIVEL.critico.suave : NIVEL.ok.suave)}
                      onClick={() => updateMchatField(f.id, isSelected ? "" : opt)}
                    >
                      {opt}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}

              {showFollowUp && (
                <>
                  <div style={styles.sectionLabel}>Seguimento (M-CHAT-R/F) — faça para cada item que falhou</div>
                  {mchatFails.map(f => (
                    <div key={"seg-" + f.id} style={{ ...styles.inputGroup, gridColumn: "1 / -1" }}>
                      <label style={styles.label}>{f.seguimento?.pergunta || f.label}</label>
                      {f.seguimento?.aux && (
                        <div style={{ fontSize: "12px", color: "var(--puericultura-text-muted)", lineHeight: 1.5, marginTop: "2px" }}>
                          {f.seguimento.aux}
                        </div>
                      )}
                      <div className="puericultura-chips-grid" style={{ marginTop: "8px" }}>
                        {["Passa", "Falha"].map(opt => {
                          const isSelected = fuRespostas[f.id] === opt
                          return (
                            <button
                              type="button"
                              key={opt}
                              aria-pressed={isSelected}
                              style={styles.chip(
                                isSelected,
                                opt === "Falha" ? NIVEL.critico.cor : NIVEL.ok.cor,
                                isSelected ? (opt === "Falha" ? NIVEL.critico.suave : NIVEL.ok.suave) : undefined
                              )}
                              onClick={() => updateSegField(f.id, opt)}
                            >
                              {opt}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </>
              )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div
            className="puericultura-result-card"
            style={{
              background: "var(--puericultura-card-bg)",
              border: "1px solid var(--puericultura-border)",
            }}
          >
            <div
              className="puericultura-card-header"
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "4px",
              }}
            >
              <div
                className="puericultura-badge"
                style={{
                  background: mchatInterp.nivel.suave,
                  color: mchatInterp.nivel.cor,
                }}
              >
                M-CHAT-R
              </div>
              <button
                type="button"
                onClick={copiarMchat}
                aria-label={copiadoMchat === "erro" ? "Erro ao copiar" : copiadoMchat === "ok" ? "Copiado" : "Copiar"}
                style={{
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minWidth: "34px",
                  height: "34px",
                  borderRadius: "8px",
                  border: "1px solid var(--puericultura-border)",
                  background: copiadoMchat === "ok" ? "var(--ok-soft)" : "var(--puericultura-input-bg)",
                  color: copiadoMchat === "erro" ? "var(--danger)" : copiadoMchat === "ok" ? "var(--ok)" : "var(--puericultura-text-muted)",
                  cursor: "pointer",
                  transition: "var(--transition-feedback)",
                  padding: copiadoMchat === "erro" ? "0 10px" : "0",
                  borderColor: copiadoMchat === "erro" ? "var(--danger)" : copiadoMchat === "ok" ? "var(--ok-line)" : undefined,
                  fontFamily: "inherit",
                  fontSize: "12px",
                  fontWeight: 600,
                }}
                title={copiadoMchat === "erro" ? "Erro ao copiar — copie manualmente do texto abaixo" : copiadoMchat === "ok" ? "Copiado!" : "Copiar"}
              >
                {copiadoMchat === "erro" ? "erro ao copiar" : copiadoMchat === "ok" ? <IconeCheck /> : <IconeCopiar />}
              </button>
            </div>
            {mchatAnswered.length > 0 ? (
              <div style={{ marginTop: "12px" }}>
                <div style={{ fontWeight: 700, fontSize: "24px", color: mchatInterp.nivel.cor, marginBottom: "4px" }}>
                  {mchatTotal} / 20
                </div>
                <div style={{ fontSize: "13px", color: "var(--puericultura-text)" }}>
                  <b>{mchatInterp.titulo}</b> — itens com resposta de risco.
                </div>
<div style={{ fontSize: "12.5px", color: "var(--puericultura-text-muted)", lineHeight: 1.55, marginTop: "6px" }}>
                    {mchatInterp.texto}
                  </div>
                  {showFollowUp && (
                    <div style={{ marginTop: "10px", paddingTop: "10px", borderTop: "1px solid var(--puericultura-border)" }}>
                      <div style={{ fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--puericultura-text-muted)", fontWeight: 700, marginBottom: "6px" }}>
                        Seguimento M-CHAT-R/F
                      </div>
                      <div style={{ fontSize: "13px", color: "var(--puericultura-text)" }}>
                        {fuFails} falha(s) em {fuTotais} item(ns) do seguimento
                      </div>
                      {fuPositivo ? (
                        <div style={{ fontSize: "12.5px", color: "var(--danger)", lineHeight: 1.5, marginTop: "4px" }}>
                          Triagem positiva — encaminhar para avaliação diagnóstica e avaliação da necessidade de intervenção.
                        </div>
                      ) : fuFails <= 1 && fuTotais > 0 && mchatFails.every(f => fuRespostas[f.id]) ? (
                        <div style={{ fontSize: "12.5px", color: "var(--ok)", lineHeight: 1.5, marginTop: "4px" }}>
                          Triagem negativa — repetir o rastreio nas consultas de rotina.
                        </div>
                      ) : (
                        <div style={{ fontSize: "12.5px", color: "var(--puericultura-text-muted)", lineHeight: 1.5, marginTop: "4px" }}>
                          Faça o seguimento (Passa/Falha) dos itens ao lado para definir o resultado — positiva com 2 ou mais falhas.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
              <div style={{ marginTop: "12px", fontSize: "13px", color: "var(--puericultura-text-muted)" }}>
                Responda as 20 perguntas ao lado para visualizar o rastreio.
              </div>
            )}
            {mchatMarkdown && (
              <textarea
                ref={mchatMdRef}
                value={mchatMarkdown}
                onChange={(e) => setMchatMarkdown(e.target.value)}
                style={{
                  ...styles.markdownOutput,
                  resize: "none",
                  overflow: "hidden",
                  display: "block",
                  width: "100%",
                  minHeight: "unset",
                  maxHeight: "unset",
                  height: "auto",
                  boxSizing: "border-box",
                  marginTop: "12px",
                }}
                spellCheck={false}
              />
            )}
          </div>
        </div>
      </div>
    )}
    </div>
  )
})
