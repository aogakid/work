/* ── paletas.ts ────────────────────────────────────────────────────────
   Fonte única das cores de dado (clínicas e categóricas).

   Diferente de styles/tokens.css, que veste a interface, aqui ficam as
   cores que carregam significado: gravidade, z-score, trimestre, tipo de
   risco. Elas são tema-dependentes e por isso apontam para var(--…),
   mantendo claro/escuro em um só lugar.

   Regra: escala de gravidade usa sempre NIVEL (0 = melhor, 5 = pior).
   Nunca criar uma rampa paralela no componente.
   ──────────────────────────────────────────────────────────────────── */

/** Mistura uma cor com transparência sem concatenar alfa (funciona com var()). */
export function alfa(cor: string, percentual: number): string {
  return `color-mix(in srgb, ${cor} ${percentual}%, transparent)`
}

export interface CorNivel {
  /** Cor cheia: preenchimento, borda forte, texto de destaque. */
  cor: string
  /** Fundo tintado (≈12%). */
  suave: string
  /** Borda/linha (≈35%). */
  linha: string
  /** Tinta legível sobre `cor`. */
  texto: string
}

function nivel(indice: number): CorNivel {
  const cor = `var(--nivel-${indice})`
  return {
    cor,
    suave: alfa(cor, 12),
    linha: alfa(cor, 35),
    texto: `var(--nivel-${indice}-on)`,
  }
}

export const NIVEL = {
  ok: nivel(0),
  leve: nivel(1),
  moderado: nivel(2),
  grave: nivel(3),
  critico: nivel(4),
  extremo: nivel(5),
}

export const ESCALA_NIVEL: CorNivel[] = [
  NIVEL.ok,
  NIVEL.leve,
  NIVEL.moderado,
  NIVEL.grave,
  NIVEL.critico,
  NIVEL.extremo,
]

/** Escolhe um degrau da rampa; aceita 0..5 e satura nas pontas. */
export function nivelPorGravidade(grau: number): CorNivel {
  const indice = Math.max(0, Math.min(ESCALA_NIVEL.length - 1, Math.round(grau)))
  return ESCALA_NIVEL[indice]
}

export interface CorCategoria {
  cor: string
  suave: string
  linha: string
}

function categoria(nome: string): CorCategoria {
  const cor = `var(--dado-${nome})`
  return { cor, suave: alfa(cor, 14), linha: alfa(cor, 35) }
}

/** Cores categóricas: identificam grupos, não medem gravidade. */
export const DADO = {
  verde: categoria("verde"),
  azul: categoria("azul"),
  roxo: categoria("roxo"),
  rosa: categoria("rosa"),
  turquesa: categoria("turquesa"),
  ambar: categoria("ambar"),
  vermelho: categoria("vermelho"),
}

function secao(nome: string): CorCategoria {
  const cor = `var(--sec-${nome})`
  return { cor, suave: alfa(cor, 6), linha: alfa(cor, 18) }
}

/** Cores das seções da nota (D/M/L/S/O/A/P), espelhando tokens.css (--dado-ambar em Medicamentos). */
export const SECAO = {
  dadosBase: secao("dados-base"),
  medicamentos: { cor: DADO.ambar.cor, suave: alfa(DADO.ambar.cor, 6), linha: alfa(DADO.ambar.cor, 18) },
  listaProblemas: secao("lista-problemas"),
  subjetivo: secao("subjetivo"),
  objetivo: secao("objetivo"),
  avaliacao: secao("avaliacao"),
  plano: secao("plano"),
}

/* ── Preceptoria (always-on display preto) ─────────────────────────────
   Este painel é preto por design e não segue o tema. Por isso a paleta é
   fixa e em hex: os tokens de seção do tema claro ficariam ilegíveis ali. */
export const PRECEPTORIA = {
  subjetivo: { cor: "#3b82f6", suave: "rgba(59,130,246,0.12)", linha: "rgba(59,130,246,0.35)" },
  objetivo: { cor: "#22c55e", suave: "rgba(34,197,94,0.12)", linha: "rgba(34,197,94,0.35)" },
  avaliacao: { cor: "#d9a707", suave: "rgba(234,179,8,0.12)", linha: "rgba(234,197,94,0.35)" },
  plano: { cor: "#f97316", suave: "rgba(249,115,22,0.12)", linha: "rgba(249,115,22,0.35)" },
  burocracia: { cor: "#8b5cf6", suave: "rgba(139,92,246,0.12)", linha: "rgba(139,92,246,0.35)" },
  alerta: { cor: "#ef4444", suave: "rgba(239,68,68,0.12)", linha: "rgba(239,68,68,0.35)" },
  fundo: "#000000",
  painel: "#0d0d0d",
  painelFundo: "#0a0a0a",
  painelBorda: "#262626",
  divisoria: "#1f1f1f",
  texto: "#ffffff",
  textoForte: "#f5f5f4",
  textoMedio: "#b8afa4",
  textoApagado: "#a8a29e",
  limiteFundo: "rgba(69,10,10,0.9)",
  limiteBorda: "#7f1d1d",
  limiteTexto: "#fca5a5",
} as const

/** Cor da seção pela letra usada no painel da preceptoria. */
export function corPreceptoria(letra: string): string {
  if (letra === "S") return PRECEPTORIA.subjetivo.cor
  if (letra === "O") return PRECEPTORIA.objetivo.cor
  if (letra === "A") return PRECEPTORIA.avaliacao.cor
  if (letra === "P") return PRECEPTORIA.plano.cor
  if (letra === "B") return PRECEPTORIA.burocracia.cor
  return PRECEPTORIA.alerta.cor
}
