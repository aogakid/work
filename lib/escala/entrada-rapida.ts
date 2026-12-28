/* ── entrada-rapida.ts ─────────────────────────────────────────────────
   Parser local de palavras-chave para a barra de entrada rápida da
   escala (ex.: "artur dor cronica sexta tarde janeiro").
   ──────────────────────────────────────────────────────────────────── */

import type { AcervoEscala, Alocacao, Mes, Residente, Slot, Turno } from "./tipos"
import { anoResidencia, compararMeses, rotuloDiaSemana, rotuloTurno } from "./tipos"
import { normalizarBusca, ocupacaoDoMes, type SituacaoSlot } from "./consultas"

export interface ResultadoEntradaRapida {
    texto: string
    residente: Residente | null
    slot: Slot | null
    mes: Mes | null
    diaSemana: number | null
    turno: Turno | null
    situacaoVaga: SituacaoSlot | null
    livres: number
    capacidade: number
    alocacoesAtuaisResidente: Alocacao[]
    candidatosSlot: Slot[]
    candidatosResidente: Residente[]
    temIntencaoEdicao: boolean
}

const MESES_ALIAS: { chaves: string[]; mes: number }[] = [
    { chaves: ["janeiro", "jan"], mes: 1 },
    { chaves: ["fevereiro", "fev"], mes: 2 },
    { chaves: ["marco", "mar"], mes: 3 },
    { chaves: ["abril", "abr"], mes: 4 },
    { chaves: ["maio", "mai"], mes: 5 },
    { chaves: ["junho", "jun"], mes: 6 },
    { chaves: ["julho", "jul"], mes: 7 },
    { chaves: ["agosto", "ago"], mes: 8 },
    { chaves: ["setembro", "set"], mes: 9 },
    { chaves: ["outubro", "out"], mes: 10 },
    { chaves: ["novembro", "nov"], mes: 11 },
    { chaves: ["dezembro", "dez"], mes: 12 },
]

const DIAS_ALIAS: { chaves: string[]; dia: number }[] = [
    { chaves: ["segunda", "seg", "2a", "2f"], dia: 1 },
    { chaves: ["terca", "ter", "3a", "3f"], dia: 2 },
    { chaves: ["quarta", "qua", "4a", "4f"], dia: 3 },
    { chaves: ["quinta", "qui", "5a", "5f"], dia: 4 },
    { chaves: ["sexta", "sex", "6a", "6f"], dia: 5 },
]

const TURNOS_ALIAS: { chaves: string[]; turno: Turno }[] = [
    { chaves: ["manha", "matutino", "m"], turno: "morning" },
    { chaves: ["tarde", "vespertino", "t"], turno: "afternoon" },
]

const STOPWORDS = new Set(["de", "da", "do", "dos", "das", "no", "na", "em", "para", "pro", "pra", "com", "e"])

function tokenizar(texto: string): string[] {
    return normalizarBusca(texto)
        .split(/[\s,;·|—–\-]+/)
        .filter((parte) => parte.length > 0 && !STOPWORDS.has(parte))
}

function extrairMes(tokens: string[], meses: Mes[]): { mes: Mes | null; usados: Set<number> } {
    const usados = new Set<number>()
    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i]
        const comAno = token.match(/^([a-z]+)\/(\d{2,4})$/)
        if (comAno) {
            const alias = MESES_ALIAS.find((item) => item.chaves.includes(comAno[1]))
            if (alias) {
                const anoNum = comAno[2].length === 2 ? 2000 + Number(comAno[2]) : Number(comAno[2])
                const achado = meses.find((m) => m.mes === alias.mes && m.ano === anoNum)
                if (achado) {
                    usados.add(i)
                    return { mes: achado, usados }
                }
            }
        }
        const alias = MESES_ALIAS.find((item) => item.chaves.includes(token))
        if (alias) {
            const achado = meses.find((m) => m.mes === alias.mes)
            if (achado) {
                usados.add(i)
                return { mes: achado, usados }
            }
        }
    }
    return { mes: null, usados }
}

function extrairDia(tokens: string[], usados: Set<number>): number | null {
    for (let i = 0; i < tokens.length; i += 1) {
        if (usados.has(i)) continue
        const token = tokens[i]
        const alias = DIAS_ALIAS.find((item) => item.chaves.includes(token))
        if (alias) {
            usados.add(i)
            return alias.dia
        }
    }
    return null
}

function extrairTurno(tokens: string[], usados: Set<number>): Turno | null {
    for (let i = 0; i < tokens.length; i += 1) {
        if (usados.has(i)) continue
        const token = tokens[i]
        const alias = TURNOS_ALIAS.find((item) => item.chaves.includes(token))
        if (alias) {
            usados.add(i)
            return alias.turno
        }
    }
    return null
}

function pontuarResidente(residente: Residente, tokensLivres: string[]): number {
    if (tokensLivres.length === 0) return 0
    const palavrasNome = normalizarBusca(residente.nomeCompleto).split(/\s+/).filter(Boolean)
    const nomeInteiro = palavrasNome.join(" ")
    const codigo = normalizarBusca(residente.codigo || "")
    let pontos = 0
    let matches = 0
    tokensLivres.forEach((token) => {
        if (token.length < 2) return
        if (codigo && codigo === token) {
            pontos += 6
            matches += 1
            return
        }
        if (palavrasNome.some((p) => p === token)) {
            pontos += 5
            matches += 1
            return
        }
        if (palavrasNome.some((p) => p.startsWith(token) && token.length >= 3)) {
            pontos += 3.5
            matches += 1
            return
        }
        if (token.length >= 4 && nomeInteiro.includes(token)) {
            pontos += 2
            matches += 1
        }
    })
    if (matches === 0) return 0
    if (matches >= 2) pontos += 2
    return pontos
}

function pontuarSlot(
    slot: Slot,
    tokensLivres: string[],
    diaSemana: number | null,
    turno: Turno | null,
): number {
    const base = normalizarBusca([slot.servico, slot.nome, slot.preceptor || "", slot.local || ""].join(" "))
    const palavras = base.split(/[\s,;·|—–\-/()]+/).filter(Boolean)
    let pontos = 0
    let matchesTexto = 0

    tokensLivres.forEach((token) => {
        if (token.length < 2) return
        if (palavras.some((p) => p === token)) {
            pontos += 4
            matchesTexto += 1
            return
        }
        if (palavras.some((p) => p.startsWith(token) && token.length >= 3)) {
            pontos += 2.8
            matchesTexto += 1
            return
        }
        if (token.length >= 4 && base.includes(token)) {
            pontos += 1.6
            matchesTexto += 1
        }
    })

    const casaDia = diaSemana !== null && slot.diaSemana === diaSemana
    const casaTurno = turno !== null && slot.turno === turno
    if (matchesTexto === 0 && !casaDia && !casaTurno) return 0
    if (diaSemana !== null) {
        if (casaDia) pontos += 3.5
        else pontos -= 2.5
    }
    if (turno !== null) {
        if (casaTurno) pontos += 2.5
        else pontos -= 1.8
    }
    return pontos
}

export function interpretarEntradaRapida(
    texto: string,
    acervo: AcervoEscala,
    mesPadraoId: string,
): ResultadoEntradaRapida | null {
    const bruto = texto.trim()
    if (!bruto) return null
    const tokens = tokenizar(bruto)
    if (tokens.length === 0) return null

    const mesesJanela = acervo.meses.filter(anoResidencia).slice().sort(compararMeses)
    const { mes: mesParseado, usados } = extrairMes(tokens, mesesJanela)
    const diaSemana = extrairDia(tokens, usados)
    const turno = extrairTurno(tokens, usados)
    const tokensLivres = tokens.filter((_, indice) => !usados.has(indice))

    const residentesAtivos = acervo.residentes.filter((r) => (
        r.ativo && (r.cohort === "R1" || r.cohort === "R2" || r.cohort === "R3")
    ))

    const residentesPontuados = residentesAtivos
        .map((residente) => ({ residente, pontos: pontuarResidente(residente, tokensLivres) }))
        .filter((item) => item.pontos >= 3.5)
        .sort((a, b) => b.pontos - a.pontos || a.residente.nomeCompleto.localeCompare(b.residente.nomeCompleto, "pt-BR"))

    const residente = residentesPontuados.length > 0 ? residentesPontuados[0].residente : null
    const candidatosResidente = residentesPontuados.slice(0, 4).map((item) => item.residente)

    // Evita que tokens exclusivos do primeiro nome do residente poluam demais o slot,
    // mas mantém a lista original para casos ambíguos (ex.: nome igual ao de um preceptor).
    const tokensResidente = new Set(
        residente ? normalizarBusca(residente.nomeCompleto).split(/\s+/).filter(Boolean) : [],
    )
    const tokensParaSlot = tokensLivres.filter((t) => !(
        residente
        && tokensLivres.length > 1
        && Array.from(tokensResidente).some((pr) => pr === t || (t.length >= 3 && pr.startsWith(t)))
        && acervo.slots.every((s) => !normalizarBusca(s.servico).split(/\s+/).some((ps) => ps === t || (t.length >= 3 && ps.startsWith(t))))
    ))

    const slotsAtivos = acervo.slots.filter((s) => s.ativo)
    const slotsPontuados = slotsAtivos
        .map((slot) => ({ slot, pontos: pontuarSlot(slot, tokensParaSlot, diaSemana, turno) }))
        .filter((item) => item.pontos >= 2.5)
        .sort((a, b) => (
            b.pontos - a.pontos
            || a.slot.diaSemana - b.slot.diaSemana
            || a.slot.turno.localeCompare(b.slot.turno)
            || a.slot.servico.localeCompare(b.slot.servico, "pt-BR")
        ))

    const slot = slotsPontuados.length > 0 ? slotsPontuados[0].slot : null
    const candidatosSlot = slotsPontuados.slice(0, 5).map((item) => item.slot)

    const mes = mesParseado
        || acervo.meses.find((item) => item.id === mesPadraoId)
        || mesesJanela[0]
        || null

    let situacaoVaga: SituacaoSlot | null = null
    let livres = 0
    let capacidade = 0
    if (slot && mes) {
        const ocupacao = ocupacaoDoMes(acervo, mes.id).find((item) => item.slot.id === slot.id)
        if (ocupacao) {
            situacaoVaga = ocupacao.situacao
            livres = ocupacao.livres
            capacidade = ocupacao.capacidade
        }
    }

    const alocacoesAtuaisResidente = residente && mes
        ? acervo.alocacoes.filter((item) => item.residenteId === residente.id && item.mesId === mes.id)
        : []

    const temIntencaoEdicao = Boolean(slot && mes && (residente || mesParseado || diaSemana !== null || turno !== null))

    return {
        texto: bruto,
        residente,
        slot,
        mes,
        diaSemana,
        turno,
        situacaoVaga,
        livres,
        capacidade,
        alocacoesAtuaisResidente,
        candidatosSlot,
        candidatosResidente,
        temIntencaoEdicao,
    }
}

export function descreverSlotCurto(slot: Slot): string {
    return `${slot.servico} · ${rotuloDiaSemana(slot.diaSemana).slice(0, 3)} ${rotuloTurno(slot.turno) === "manhã" ? "M" : "T"}`
}
