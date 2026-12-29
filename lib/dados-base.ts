export interface Antecedentes {
    hospitalar: string
    vacinacao: string
    obstetrico: string
    dum: string
    familiares: string
}

export interface Medicamentos {
    lista: string
    usoPrevio: string
    alergias: string
}

export interface Habitos {
    etilismo: string
    tabagismo: string
    drogas: string
    exercicio: string
    dieta: string
    hidratacao: string
    evacuacoes: string
    diurese: string
    sono: string
    humor: string
    lazer: string
}

export interface DadosBase {
    id: string
    antecedentes: Antecedentes
    medicamentos: Medicamentos
    habitos: Habitos
}

export interface ListaProblemas {
    texto: string
    antecedentes: Antecedentes
}

export const ANTECEDENTES_VAZIO: Antecedentes = {
    hospitalar: "",
    vacinacao: "",
    obstetrico: "",
    dum: "",
    familiares: "",
}

export const MEDICAMENTOS_VAZIO: Medicamentos = {
    lista: "",
    usoPrevio: "",
    alergias: "",
}

export const HABITOS_VAZIO: Habitos = {
    etilismo: "",
    tabagismo: "",
    drogas: "",
    exercicio: "",
    dieta: "",
    hidratacao: "",
    evacuacoes: "",
    diurese: "",
    sono: "",
    humor: "",
    lazer: "",
}

export const DADOS_BASE_VAZIO: DadosBase = {
    id: "",
    antecedentes: { ...ANTECEDENTES_VAZIO },
    medicamentos: { ...MEDICAMENTOS_VAZIO },
    habitos: { ...HABITOS_VAZIO },
}

export const LISTA_PROBLEMAS_VAZIO: ListaProblemas = {
    texto: "",
    antecedentes: { ...ANTECEDENTES_VAZIO },
}

export const HABITOS_CAMPOS: { chave: keyof Habitos; rotulo: string; sempreVisivel: boolean }[] = [
    { chave: "etilismo", rotulo: "Etilismo", sempreVisivel: true },
    { chave: "tabagismo", rotulo: "Tabagismo", sempreVisivel: true },
    { chave: "drogas", rotulo: "Drogas", sempreVisivel: false },
    { chave: "exercicio", rotulo: "Exercício", sempreVisivel: false },
    { chave: "dieta", rotulo: "Dieta", sempreVisivel: false },
    { chave: "hidratacao", rotulo: "Hidratação", sempreVisivel: false },
    { chave: "evacuacoes", rotulo: "Evacuações", sempreVisivel: false },
    { chave: "diurese", rotulo: "Diurese", sempreVisivel: false },
    { chave: "sono", rotulo: "Sono", sempreVisivel: false },
    { chave: "humor", rotulo: "Humor", sempreVisivel: false },
    { chave: "lazer", rotulo: "Lazer", sempreVisivel: false },
]

export const ANTECEDENTES_CAMPOS: { chave: Exclude<keyof Antecedentes, "familiares" | "obstetrico" | "dum">; rotulo: string; multilinha: boolean }[] = [
    { chave: "hospitalar", rotulo: "Hospitalar", multilinha: true },
    { chave: "vacinacao", rotulo: "Vacinação", multilinha: false },
]

export const MEDICAMENTOS_CAMPOS: { chave: keyof Medicamentos; rotulo: string; multilinha: boolean }[] = [
    { chave: "lista", rotulo: "Em uso", multilinha: true },
    { chave: "usoPrevio", rotulo: "Uso prévio", multilinha: true },
    { chave: "alergias", rotulo: "Alergias", multilinha: false },
]

/* ── Line parsing helpers ─────────────────────────────────────────── */

const limpar = (texto: string) => (texto || "").replace(/\u00A0/g, " ").replace(/\u200B/g, "")
const paraLinhas = (texto: string) => limpar(texto).split("\n")
const recuo = (linha: string) => (linha.match(/^\s*/)?.[0]?.length ?? 0)

const normalizar = (texto: string): string =>
    (texto || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim()

const umaLinha = (valor: string): string =>
    limpar(valor).replace(/\s*\n\s*/g, " ").replace(/[ \t]{2,}/g, " ").trim()

const temBullet = (linha: string): boolean => /^\s*[-*](\s+|$)/.test(linha)

const corpoSemMarcador = (linha: string): string =>
    limpar(linha).replace(/^\s*#+\s*/, "").replace(/^\s*[-*]\s*/, "").replace(/\*/g, "").trim()

const chaveRotulo = (corpo: string): string => {
    const limpo = corpo.replace(/\*/g, "").trim()
    const idx = limpo.indexOf(":")
    return normalizar(idx >= 0 ? limpo.slice(0, idx) : limpo)
}

const valorAposDoisPontos = (corpo: string): string => {
    const idx = corpo.indexOf(":")
    return idx >= 0 ? corpo.slice(idx + 1).trim() : ""
}

const ehCabecalhoBloco = (linha: string, chaves: string[]): boolean => {
    const corpo = corpoSemMarcador(linha)
    return chaves.includes(chaveRotulo(corpo)) && valorAposDoisPontos(corpo) === ""
}

const ehSeparador = (linha: string): boolean => /^\s*-{3,}\s*$/.test(linha) || /^\s*#/.test(linha)

const ROTULOS_LISTA_MED = ["em uso", "lista", "medicamentos em uso"]
const ROTULOS_USO_PREVIO_MED = ["uso previo"]
const ROTULOS_ALERGIAS_MED = ["alergias"]
const ehRotuloListaMed = (chave: string) => ROTULOS_LISTA_MED.includes(chave)
const ehRotuloUsoPrevioMed = (chave: string) => ROTULOS_USO_PREVIO_MED.includes(chave)
const ehRotuloAlergiasMed = (chave: string) => ROTULOS_ALERGIAS_MED.includes(chave)
const ehRotuloMed = (chave: string) => ehRotuloListaMed(chave) || ehRotuloUsoPrevioMed(chave) || ehRotuloAlergiasMed(chave)

const CHAVES_HABITOS = HABITOS_CAMPOS.map(c => chaveRotulo(c.rotulo))
const ROTULOS_ANT_MAP: Record<keyof Antecedentes, string[]> = {
    hospitalar: ["hospitalar", "cirurgias"],
    vacinacao: ["vacinacao"],
    obstetrico: ["obstetrico"],
    dum: ["dum"],
    familiares: ["familiares"],
}
const chaveCampoAntecedente = (chave: string): keyof Antecedentes | null => {
    for (const k of Object.keys(ROTULOS_ANT_MAP) as (keyof Antecedentes)[]) {
        if (ROTULOS_ANT_MAP[k].includes(chave)) return k
    }
    return null
}

const SUBROTULOS_ANTECEDENTES = [
    "pessoais",
    "condicoes",
    "alergias",
    ...Object.values(ROTULOS_ANT_MAP).flat(),
]

/* Labels that belong to sibling groups outside Medicamentos — never swallowed
   by a Medicamentos block. */
const ROTULOS_EXTERNOS_MED = new Set([
    "id",
    "identificacao",
    "dados base",
    "pessoais",
    "condicoes",
    "habitos",
    "antecedentes",
    ...CHAVES_HABITOS,
    ...SUBROTULOS_ANTECEDENTES.filter(c => c !== "alergias"),
    ...Object.keys(ROTULOS_ANT_MAP),
])

const ehLabelCampoOuBloco = (chave: string): boolean =>
    chave === "id"
    || chave === "antecedentes"
    || chave === "pessoais"
    || chave === "condicoes"
    || chave === "medicamentos"
    || chave === "habitos"
    || chave === "identificacao"
    || ehRotuloMed(chave)
    || chaveCampoAntecedente(chave) !== null
    || CHAVES_HABITOS.includes(chave)

/* Exclusive non-blank end of an Antecedentes block starting at linhas[idx]. */
function limitesBlocoAntecedentes(linhas: string[], idx: number): number {
    const linhaCab = linhas[idx]
    const nivel = recuo(linhaCab)
    const cabTemBullet = temBullet(linhaCab)
    let ultimoUtil = idx
    for (let i = idx + 1; i < linhas.length; i += 1) {
        const l = linhas[i]
        const t = l.trim()
        if (!t) continue
        if (ehSeparador(l)) return ultimoUtil + 1
        if (ehCabecalhoBloco(l, ["habitos"])) return ultimoUtil + 1
        const nivelL = recuo(l)
        const corpo = corpoSemMarcador(l)
        const chave = chaveRotulo(corpo)
        if (ehCabecalhoBloco(l, ["medicamentos"]) && nivelL <= nivel) return ultimoUtil + 1
        if (ehCabecalhoBloco(l, ["antecedentes"]) && nivelL <= nivel) return ultimoUtil + 1
        if (temBullet(l) && nivelL <= nivel && !SUBROTULOS_ANTECEDENTES.includes(chave) && !ehRotuloListaMed(chave) && !ehRotuloUsoPrevioMed(chave)) {
            if (cabTemBullet || CHAVES_HABITOS.includes(chave) || chave === "id") return ultimoUtil + 1
        }
        ultimoUtil = i
    }
    return ultimoUtil + 1
}

/* Exclusive non-blank end of a Medicamentos block starting at linhas[idx]. */
function limitesBlocoMedicamentos(linhas: string[], idx: number): number {
    const nivel = recuo(linhas[idx])
    let ultimoUtil = idx
    for (let i = idx + 1; i < linhas.length; i += 1) {
        const l = linhas[i]
        const t = l.trim()
        if (!t) continue
        if (ehSeparador(l)) return ultimoUtil + 1
        if (ehCabecalhoBloco(l, ["habitos"])) return ultimoUtil + 1
        if (ehCabecalhoBloco(l, ["antecedentes"]) && (recuo(l) <= nivel || !temBullet(l))) return ultimoUtil + 1
        const corpo = corpoSemMarcador(l)
        const chave = chaveRotulo(corpo)
        const nivelL = recuo(l)
        if (ehCabecalhoBloco(l, ["medicamentos"]) && nivelL <= nivel) return ultimoUtil + 1
        if (nivelL <= nivel && temBullet(l) && !ehRotuloMed(chave)) {
            if (ROTULOS_EXTERNOS_MED.has(chave) || nivelL < nivel || chave === "medicamentos") return ultimoUtil + 1
        }
        ultimoUtil = i
    }
    return ultimoUtil + 1
}

interface AntecedentesExtraidos {
    antecedentes: Antecedentes
    condicoes: string
    medicamentos: Medicamentos
}

function parseBlocoAntecedentes(linhas: string[]): AntecedentesExtraidos {
    const b: Record<keyof Antecedentes, string[]> = {
        hospitalar: [],
        vacinacao: [],
        obstetrico: [],
        dum: [],
        familiares: [],
    }
    const med: Record<keyof Medicamentos, string[]> = { lista: [], usoPrevio: [], alergias: [] }
    const condicoes: string[] = []
    let campo: keyof Antecedentes | null = null
    let emCondicoes = false
    let emMedicamentos = false
    let campoMed: keyof Medicamentos = "lista"

    for (const l of linhas) {
        if (!l.trim() || ehSeparador(l)) continue
        const corpo = corpoSemMarcador(l)
        if (!corpo) continue
        const chave = chaveRotulo(corpo)
        const inline = valorAposDoisPontos(corpo)
        if (chave === "habitos") break

        if (chave === "medicamentos" && !inline) {
            emMedicamentos = true
            campoMed = "lista"
            campo = null
            emCondicoes = false
            continue
        }

        if (emMedicamentos) {
            const retomaAnt = chave === "pessoais" || chave === "condicoes" || chaveCampoAntecedente(chave) !== null
            if (!retomaAnt) {
                if (ehRotuloListaMed(chave)) campoMed = "lista"
                else if (ehRotuloUsoPrevioMed(chave)) campoMed = "usoPrevio"
                else if (ehRotuloAlergiasMed(chave)) campoMed = "alergias"
                if (ehRotuloMed(chave)) {
                    if (inline) med[campoMed].push(inline)
                } else {
                    med[campoMed].push(corpo)
                }
                continue
            }
            emMedicamentos = false
        }

        if (chave === "alergias") {
            emMedicamentos = true
            campoMed = "alergias"
            campo = null
            emCondicoes = false
            if (inline) med.alergias.push(inline)
            continue
        }

        const campoAnt = chaveCampoAntecedente(chave)
        if (campoAnt) {
            campo = campoAnt
            emCondicoes = false
            if (inline) b[campoAnt].push(inline)
            continue
        }
        if (chave === "pessoais" || chave === "antecedentes") {
            campo = null
            emCondicoes = false
            if (inline) b.hospitalar.push(inline)
            continue
        }
        if (chave === "condicoes") {
            campo = null
            emCondicoes = true
            if (inline) condicoes.push(inline)
            continue
        }

        if (emCondicoes) condicoes.push(corpo)
        else if (campo === "dum") {
            if (!b.dum.length) b.dum.push(corpo)
        } else if (campo) b[campo].push(corpo)
        else b.hospitalar.push(corpo)
    }

    const join = (arr: string[]) => arr.map(s => s.trim()).filter(Boolean).join("\n")
    return {
        antecedentes: {
            hospitalar: join(b.hospitalar),
            vacinacao: join(b.vacinacao),
            obstetrico: join(b.obstetrico),
            dum: join(b.dum),
            familiares: join(b.familiares),
        },
        condicoes: join(condicoes),
        medicamentos: {
            lista: join(med.lista),
            usoPrevio: join(med.usoPrevio),
            alergias: join(med.alergias),
        },
    }
}

function parseBlocoMedicamentos(linhas: string[]): Medicamentos {
    const b: Record<keyof Medicamentos, string[]> = { lista: [], usoPrevio: [], alergias: [] }
    let campo: keyof Medicamentos = "lista"
    let emOutroGrupo = false

    for (const l of linhas) {
        if (!l.trim() || ehSeparador(l)) continue
        const corpo = corpoSemMarcador(l)
        if (!corpo) continue
        const chave = chaveRotulo(corpo)
        const inline = valorAposDoisPontos(corpo)

        if (ehCabecalhoBloco(l, ["habitos", "antecedentes"]) && !ehRotuloMed(chave)) break
        if (chave === "medicamentos") {
            emOutroGrupo = false
            campo = "lista"
            if (inline) b.lista.push(inline)
            continue
        }
        if (ehRotuloListaMed(chave)) {
            campo = "lista"
            emOutroGrupo = false
            if (inline) b.lista.push(inline)
            continue
        }
        if (ehRotuloUsoPrevioMed(chave)) {
            campo = "usoPrevio"
            emOutroGrupo = false
            if (inline) b.usoPrevio.push(inline)
            continue
        }
        if (ehRotuloAlergiasMed(chave)) {
            campo = "alergias"
            emOutroGrupo = false
            if (inline) b.alergias.push(inline)
            continue
        }
        if (chave === "pessoais" || chave === "condicoes" || chaveCampoAntecedente(chave) !== null || CHAVES_HABITOS.includes(chave)) {
            emOutroGrupo = true
            continue
        }
        if (emOutroGrupo) continue
        b[campo].push(corpo)
    }

    const join = (arr: string[]) => arr.map(s => s.trim()).filter(Boolean).join("\n")
    return {
        lista: join(b.lista),
        usoPrevio: join(b.usoPrevio),
        alergias: join(b.alergias),
    }
}

/* ── Fusão sem perda ──────────────────────────────────────────────── */

export function fundirTextosSemPerda(a: string, b: string): string {
    const linhasA = (a || "").split("\n").map(l => l.trim()).filter(Boolean)
    const linhasB = (b || "").split("\n").map(l => l.trim()).filter(Boolean)
    if (!linhasA.length) return linhasB.join("\n")
    if (!linhasB.length) return linhasA.join("\n")
    const vistas = new Set(linhasA.map(l => normalizar(l)))
    const extras = linhasB.filter(l => {
        const chave = normalizar(l)
        if (vistas.has(chave)) return false
        vistas.add(chave)
        return true
    })
    return [...linhasA, ...extras].join("\n")
}

export function fundirAntecedentes(a: Antecedentes, b: Antecedentes): Antecedentes {
    const base = a || ANTECEDENTES_VAZIO
    const outro = b || ANTECEDENTES_VAZIO
    return {
        hospitalar: fundirTextosSemPerda(base.hospitalar, outro.hospitalar),
        vacinacao: fundirTextosSemPerda(base.vacinacao, outro.vacinacao),
        obstetrico: fundirTextosSemPerda(base.obstetrico, outro.obstetrico),
        dum: fundirTextosSemPerda(base.dum, outro.dum),
        familiares: fundirTextosSemPerda(base.familiares, outro.familiares),
    }
}

export function fundirMedicamentos(a: Medicamentos, b: Medicamentos): Medicamentos {
    const base = a || MEDICAMENTOS_VAZIO
    const outro = b || MEDICAMENTOS_VAZIO
    return {
        lista: fundirTextosSemPerda(base.lista, outro.lista),
        usoPrevio: fundirTextosSemPerda(base.usoPrevio || "", outro.usoPrevio || ""),
        alergias: fundirTextosSemPerda(base.alergias, outro.alergias),
    }
}

/* ── Dados base ───────────────────────────────────────────────────── */

interface AnaliseDadosBase {
    dados: DadosBase
    condicoes: string
    resto: string
}

function analisarDadosBase(texto: string): AnaliseDadosBase {
    const linhas = paraLinhas(texto)
    const removida = linhas.map(() => false)
    const marcarFaixa = (inicio: number, fim: number) => {
        for (let i = inicio; i < fim; i += 1) removida[i] = true
    }

    let antecedentes: Antecedentes = { ...ANTECEDENTES_VAZIO }
    let medicamentos: Medicamentos = { ...MEDICAMENTOS_VAZIO }
    let condicoes = ""

    for (let i = 0; i < linhas.length; i += 1) {
        if (removida[i] || !ehCabecalhoBloco(linhas[i], ["antecedentes"])) continue
        const fim = limitesBlocoAntecedentes(linhas, i)
        marcarFaixa(i, fim)
        const extraido = parseBlocoAntecedentes(linhas.slice(i + 1, fim))
        antecedentes = fundirAntecedentes(antecedentes, extraido.antecedentes)
        medicamentos = fundirMedicamentos(medicamentos, extraido.medicamentos)
        condicoes = fundirTextosSemPerda(condicoes, extraido.condicoes)
        i = fim - 1
    }

    for (let i = 0; i < linhas.length; i += 1) {
        if (removida[i] || !ehCabecalhoBloco(linhas[i], ["medicamentos"])) continue
        const fim = limitesBlocoMedicamentos(linhas, i)
        marcarFaixa(i, fim)
        medicamentos = fundirMedicamentos(medicamentos, parseBlocoMedicamentos(linhas.slice(i + 1, fim)))
        i = fim - 1
    }

    const idxId = linhas.findIndex(l => {
        if (ehSeparador(l)) return false
        const corpo = corpoSemMarcador(l)
        return chaveRotulo(corpo) === "id" && corpo.includes(":")
    })
    const partesId: string[] = []
    if (idxId >= 0) {
        partesId.push(valorAposDoisPontos(corpoSemMarcador(linhas[idxId])))
        const nivelId = recuo(linhas[idxId])
        for (let i = idxId + 1; i < linhas.length; i += 1) {
            const l = linhas[i]
            if (removida[i]) continue
            if (!l.trim()) break
            const corpo = corpoSemMarcador(l)
            const chave = chaveRotulo(corpo)
            if (!temBullet(l) || recuo(l) > nivelId || ehLabelCampoOuBloco(chave)) break
            partesId.push(corpo)
            removida[i] = true
        }
    }

    const habitos: Habitos = { ...HABITOS_VAZIO }
    let inicioHab = -1
    let fimHab = linhas.length
    for (let i = 0; i < linhas.length; i += 1) {
        if (removida[i]) continue
        if (inicioHab === -1) {
            if (ehCabecalhoBloco(linhas[i], ["habitos"])) {
                inicioHab = i
                fimHab = linhas.length
            }
            continue
        }
        if (ehSeparador(linhas[i]) || ehCabecalhoBloco(linhas[i], ["antecedentes", "medicamentos"])) {
            fimHab = i
            break
        }
    }

    const buscarHabitosEm = (inicio: number, fim: number) => {
        for (const c of HABITOS_CAMPOS) {
            const chaveAlvo = chaveRotulo(c.rotulo)
            for (let i = inicio; i < fim; i += 1) {
                if (removida[i] || !linhas[i].trim() || ehSeparador(linhas[i])) continue
                const corpo = corpoSemMarcador(linhas[i])
                if (chaveRotulo(corpo) !== chaveAlvo) continue
                const inline = valorAposDoisPontos(corpo)
                if (inline) {
                    habitos[c.chave] = umaLinha(inline)
                    break
                }
                const filhos: string[] = []
                for (let j = i + 1; j < fim; j += 1) {
                    if (removida[j] || !linhas[j].trim()) continue
                    const corpoJ = corpoSemMarcador(linhas[j])
                    if (ehLabelCampoOuBloco(chaveRotulo(corpoJ)) || CHAVES_HABITOS.includes(chaveRotulo(corpoJ))) break
                    filhos.push(corpoJ)
                }
                if (filhos.length) habitos[c.chave] = umaLinha(filhos.join(" "))
                break
            }
        }
    }
    if (inicioHab >= 0) buscarHabitosEm(inicioHab + 1, fimHab)
    else buscarHabitosEm(0, linhas.length)

    const resto = linhas
        .filter((_, i) => !removida[i])
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()

    return {
        dados: {
            id: umaLinha(partesId.join(" ")),
            antecedentes,
            medicamentos,
            habitos,
        },
        condicoes,
        resto,
    }
}

export function parseDadosBase(texto: string): DadosBase {
    return analisarDadosBase(texto).dados
}

export interface MigracaoDadosBaseLegado {
    resto: string
    antecedentes: Antecedentes
    medicamentos: Medicamentos
    condicoes: string
}

export function migrarDadosBaseLegado(texto: string): MigracaoDadosBaseLegado {
    const analise = analisarDadosBase(texto)
    return {
        resto: analise.resto,
        antecedentes: analise.dados.antecedentes,
        medicamentos: analise.dados.medicamentos,
        condicoes: analise.condicoes,
    }
}

export function parseMedicamentos(texto: string): Medicamentos {
    const limpo = limpar(texto)
    if (!limpo.trim()) return { ...MEDICAMENTOS_VAZIO }
    const linhas = limpo.split("\n")
    const idxCab = linhas.findIndex(l => ehCabecalhoBloco(l, ["medicamentos"]))
    if (idxCab < 0) return parseBlocoMedicamentos(linhas)
    const fim = limitesBlocoMedicamentos(linhas, idxCab)
    return parseBlocoMedicamentos(linhas.slice(idxCab + 1, fim))
}

export function extrairLinhaId(texto: string): string {
    return parseDadosBase(texto).id
}

const linhasItens = (rotulo: string, valor: string, nivel: number): string[] => {
    const pad = " ".repeat(nivel)
    const val = limpar(valor)
    if (!val.trim()) return []
    const itens = val.split("\n").map(l => l.replace(/^\s*-\s*/, "")).filter(l => l.trim())
    if (!itens.length) return []
    return [`${pad}- ${rotulo}`, ...itens.map(i => `${pad}  - ${i}`)]
}

const linhaCampo = (rotulo: string, valor: string, nivel: number): string[] => {
    const pad = " ".repeat(nivel)
    const val = limpar(valor)
    if (!val.trim()) return []
    return val.split("\n").map(l => l.replace(/^\s*-\s*/, "").trim()).filter(Boolean)
        .map((item, i) => `${pad}- ${i === 0 ? `${rotulo}: ` : ""}${item}`)
}

const linhasCampoInline = (rotulo: string, valor: string, nivel: number): string[] => {
    const pad = " ".repeat(nivel)
    const val = limpar(valor)
    if (!val.trim()) return []
    const itens = val.split("\n").map(l => l.replace(/^\s*-\s*/, "").trim()).filter(Boolean)
    return itens.map((item, i) => `${pad}- ${i === 0 ? `${rotulo}: ` : ""}${item}`)
}

export function compositarBlocoAntecedentes(a: Antecedentes): string {
    const ant = a || ANTECEDENTES_VAZIO
    const hasAntecedentes = ANTECEDENTES_CAMPOS.some(c => (ant[c.chave] || "").trim()) || (ant.obstetrico || "").trim() || (ant.dum || "").trim() || (ant.familiares || "").trim()
    if (!hasAntecedentes) return ""
    const partes: string[] = ["Antecedentes"]
    const hasPessoais = ANTECEDENTES_CAMPOS.some(c => (ant[c.chave] || "").trim()) || (ant.obstetrico || "").trim() || (ant.dum || "").trim()
    if (hasPessoais) partes.push("- Pessoais")
    ANTECEDENTES_CAMPOS.forEach(c => {
        const valor = ant[c.chave] || ""
        if (c.multilinha && hasPessoais) partes.push(...linhasItens(c.rotulo, valor, 2))
        else if (!c.multilinha) partes.push(...linhaCampo(c.rotulo, valor, 2))
    })
    partes.push(...linhasItens("Obstétrico", ant.obstetrico || "", 2))
    partes.push(...linhaCampo("DUM", ant.dum || "", 2))
    partes.push(...linhasCampoInline("Familiares", ant.familiares || "", 0))
    return partes.join("\n")
}

/* Dados base só guarda Identificação (- Id) e Hábitos; antecedentes e
   medicamentos legados só são lidos por parseDadosBase/migrarDadosBaseLegado. */
export function compositarDadosBase(d: DadosBase): string {
    const partes: string[] = []
    if ((d.id || "").trim()) partes.push(...linhaCampo("Id", umaLinha(d.id), 0))
    const habitos = d.habitos || HABITOS_VAZIO
    const hasHabitos = HABITOS_CAMPOS.some(c => (habitos[c.chave] || "").trim())
    if (hasHabitos) {
        if (partes.length) partes.push("")
        partes.push("Hábitos")
        HABITOS_CAMPOS.forEach(c => {
            partes.push(...linhaCampo(c.rotulo, umaLinha(habitos[c.chave] || ""), 0))
        })
    }
    return partes.join("\n")
}

export function compositarMedicamentos(m: Medicamentos): string {
    const med = m || MEDICAMENTOS_VAZIO
    const partes: string[] = []
    partes.push(...linhasItens("Em uso", med.lista || "", 0))
    partes.push(...linhasItens("Uso prévio", med.usoPrevio || "", 0))
    partes.push(...linhaCampo("Alergias", med.alergias || "", 0))
    return partes.join("\n")
}

/* ── Lista de Condições (Ativas + Antecedentes) ────────────────────── */

const CHAVES_GRUPO_PROBLEMAS = ["ativos", "latentes", "resolvidos"]

export function parseListaProblemas(texto: string): ListaProblemas {
    const limpo = limpar(texto)
    if (!limpo.trim()) return { texto: "", antecedentes: { ...ANTECEDENTES_VAZIO } }

    const linhas = limpo.split("\n")
    const idxAnt = linhas.findIndex(l => ehCabecalhoBloco(l, ["antecedentes"]))
    const linhasAtivas = idxAnt >= 0 ? linhas.slice(0, idxAnt) : linhas
    const itens: string[] = []
    for (const l of linhasAtivas) {
        if (!l.trim() || ehSeparador(l)) continue
        const corpo = corpoSemMarcador(l)
        if (!corpo) continue
        const chave = chaveRotulo(corpo)
        if (CHAVES_GRUPO_PROBLEMAS.includes(chave)) {
            const inline = valorAposDoisPontos(corpo)
            if (inline) itens.push(inline)
            continue
        }
        itens.push(corpo)
    }

    if (idxAnt >= 0) {
        const fim = limitesBlocoAntecedentes(linhas, idxAnt)
        const extraido = parseBlocoAntecedentes(linhas.slice(idxAnt + 1, fim))
        const textoBase = fundirTextosSemPerda(itens.join("\n"), extraido.condicoes)
        return { texto: textoBase, antecedentes: extraido.antecedentes }
    }

    return { texto: itens.join("\n"), antecedentes: { ...ANTECEDENTES_VAZIO } }
}

export function compositarListaProblemas(l: ListaProblemas): string {
    const val = limpar(l.texto || "").trim()
    const itens = val.split("\n").map(x => x.replace(/^\s*-\s*/, "").trim()).filter(Boolean)
    const ativas = itens.map(x => `- ${x}`).join("\n")
    const antecedentes = compositarBlocoAntecedentes(l.antecedentes || ANTECEDENTES_VAZIO)
    return [ativas, antecedentes].filter(Boolean).join("\n\n")
}
