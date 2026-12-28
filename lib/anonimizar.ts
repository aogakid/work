/* Anonimização de texto clínico antes do envio pra IA (auditoria 2026-12-28,
   item 2). Roda local, no navegador, na borda do envio: identificadores viram
   marcadores estáveis ([nome], [cpf], [telefone]…) e a resposta da IA é
   restaurada localmente antes de exibir/copiar — o worker nunca vê o valor
   real. A estrutura do texto não muda: o marcador entra no lugar do valor,
   então a linha "- Id:" e os demais campos seguem no formato que os prompts
   esperam.

   Cobertura: nome do paciente (linha Id, "<nome>, <idade> anos", rótulo
   nome/paciente) e propagação das ocorrências do nome completo; acompanhante,
   "casado com <nome>", ACS e cônjuge; CPF formatado e cru (com dígito
   verificador), CNS, RG rotulado, telefone, e-mail, data de nascimento
   rotulada, endereço rotulado e logradouro com nome, CEP.

   Risco residual (honesto): nome solto no meio do texto livre sem padrão
   ("filho da dona Maria do 302" só é pego pelo "dona Maria"), apelido,
   identificador escrito por extenso ou com erro de digitação escapam. Por
   isso o aviso no ponto de uso continua valendo mesmo com a anonimização. */

export const AVISO_IA = "ao gerar, o texto é enviado a um serviço de ia, sem nome do paciente"

export interface TextoAnonimizado {
    /** Texto seguro pra enviar: identificadores substituídos por marcadores. */
    texto: string
    /** Restaura os valores reais num texto devolvido pela IA. */
    restaurar: (texto: string) => string
    /** marcador -> valor original (só pra conferência/teste; nunca enviar). */
    substituicoes: ReadonlyMap<string, string>
}

const PARENTESCOS = "filha|filho|mãe|pai|esposa|marido|cônjuge|conjuge|irmã|irmão|irma|irmao|neta|neto|vizinha|vizinho|cuidadora|cuidador|companheira|companheiro|sobrinha|sobrinho|tia|tio|avó|avô|avo"

/* Nome capitalizado ("Maria Clara de Souza") ou em caixa alta ("MARIA SOUZA"),
   como vem dos prontuários colados. Conectores só no meio. */
const NOME_CAP = String.raw`[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]+(?:[ \t]+(?:(?:de|da|do|das|dos|e)[ \t]+)?[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]+){0,4}`
const NOME_CAPS = String.raw`[A-ZÀ-ÖØ-Þ]{2,}(?:[ \t]+(?:DE|DA|DO|DAS|DOS|E|[A-ZÀ-ÖØ-Þ]{2,})){0,4}`
const NOME = String.raw`(?:${NOME_CAP}|${NOME_CAPS})`

const DATA = String.raw`(?:\d{2}[/.-]\d{2}[/.-]\d{4}|\d{4}-\d{2}-\d{2})`

/* Valores que já são marcador/placeholder: não registrar nem restaurar. */
const JA_ANONIMIZADO = /^(?:\[.*\]|nome do paciente|paciente|n\/a|-+)$/i

/* Primeiras palavras que denunciam que o segmento capturado não é nome
   (estado civil, idade solta, campo clínico) — a linha Id pode começar
   direto pela idade quando o nome não foi informado. */
const NAO_E_NOME = /^(?:\d|solteir|casad|união|uniao|separad|divorciad|viúv|viuv|mora|residente|natural|procedente|acompanhante|acs\b|ensino|analfabet|alfabetizad|católic|catolic|evangélic|evangelic|espírita|espirita|sem religião|do lar|aposentad|desempregad)/i

function escaparRegex(texto: string): string {
    return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/* CPF cru só vira [cpf] com dígito verificador válido — 11 dígitos soltos
   também podem ser telefone, e número de exame não pode ser mascarado. */
function cpfValido(digitos: string): boolean {
    if (!/^\d{11}$/.test(digitos) || /^(\d)\1{10}$/.test(digitos)) return false
    for (const tamanho of [9, 10]) {
        let soma = 0
        for (let i = 0; i < tamanho; i++) soma += Number(digitos[i]) * (tamanho + 1 - i)
        const resto = (soma * 10) % 11
        if ((resto === 10 ? 0 : resto) !== Number(digitos[tamanho])) return false
    }
    return true
}

export function anonimizarTexto(original: string): TextoAnonimizado {
    const entrada = original || ""
    /* Se o texto já traz marcadores literais, os nossos ganham um sufixo pra
       restauração não trocar o que já estava lá. */
    const sufixo = /\[(?:nome|cpf|cns|rg|telefone|email|nascimento|endereco|cep)(?: \d+)?\]/i.test(entrada) ? "·" : ""

    const porValor = new Map<string, string>()
    const porMarcador = new Map<string, string>()
    const contagem = new Map<string, number>()
    const nomesConhecidos: string[] = []

    const registrar = (tipo: string, valorBruto: string): string => {
        const valor = valorBruto.trim().replace(/[.,;]+$/, "").trim()
        if (!valor || JA_ANONIMIZADO.test(valor)) return valorBruto
        const chave = tipo + "|" + valor.toLowerCase()
        const existente = porValor.get(chave)
        if (existente) return existente
        const n = (contagem.get(tipo) || 0) + 1
        contagem.set(tipo, n)
        const marcador = n === 1 ? `[${tipo}${sufixo}]` : `[${tipo}${sufixo} ${n}]`
        porValor.set(chave, marcador)
        porMarcador.set(marcador, valor)
        if (tipo === "nome" && valor.includes(" ")) nomesConhecidos.push(valor)
        return marcador
    }

    /* Nome capturado por padrão: valida antes de mascarar. */
    const registrarNome = (valor: string): string | null => {
        const limpo = valor.trim().replace(/[.,;]+$/, "").replace(/[ \t]+(?:de|da|do|das|dos|e)$/i, "").trim()
        if (limpo.length < 2 || NAO_E_NOME.test(limpo) || JA_ANONIMIZADO.test(limpo)) return null
        if (!/[A-Za-zÀ-ÖØ-öø-ÿ]/.test(limpo)) return null
        return registrar("nome", limpo)
    }

    let texto = entrada

    /* ── Documentos e contatos rotulados ─────────────────────────────── */
    texto = texto.replace(/\b(cpf\s*[:nº°.]?\s*)(\d{3}\.?\d{3}\.?\d{3}-?\d{2})\b/gi,
        (_m, rotulo: string, valor: string) => rotulo + registrar("cpf", valor))
    texto = texto.replace(/\b((?:cns|cart[aã]o\s+(?:nacional\s+)?(?:do\s+)?sus)\s*[:nº°.]?\s*)(\d[\d .-]{12,}\d)/gi,
        (m, rotulo: string, valor: string) => valor.replace(/\D/g, "").length === 15 ? rotulo + registrar("cns", valor) : m)
    texto = texto.replace(/\b(rg\s*[:nº°.]?\s*)([\d][\d.-]{5,}\d)\b/gi,
        (_m, rotulo: string, valor: string) => rotulo + registrar("rg", valor))
    texto = texto.replace(/\b((?:telefone|celular|whatsapp|contato|fone|tel)\s*[:=]?\s*)(\+?[\d()\s-]{8,}\d)/gi,
        (_m, rotulo: string, valor: string) => rotulo + registrar("telefone", valor))
    texto = texto.replace(new RegExp(String.raw`\b((?:data\s+de\s+)?nascimento|nascid[oa]\s+em|dn)(\s*[:=]?\s*)(${DATA})`, "gi"),
        (_m, rotulo: string, separador: string, valor: string) => rotulo + separador + registrar("nascimento", valor))
    texto = texto.replace(/\b(endere[cç]o|logradouro)\s*[:=]\s*([^\n;]+)/gi,
        (_m, rotulo: string, valor: string) => rotulo + ": " + registrar("endereco", valor))

    /* ── Nomes por padrão ────────────────────────────────────────────── */
    /* Linha de identificação: primeiro segmento é o nome (quando não é idade
       nem outro campo). */
    texto = texto.replace(/^([ \t]*(?:[-*][ \t]*)?id[ \t]*:[ \t]*)([^,\n]+)(,.*)?$/gim,
        (m, prefixo: string, segmento: string, resto: string | undefined) => {
            const marcador = registrarNome(segmento)
            return marcador ? prefixo + marcador + (resto || "") : m
        })
    /* Rótulo nome/paciente. */
    texto = texto.replace(/^([ \t]*(?:[-*][ \t]*)?(?:nome(?:[ \t]+do[ \t]+paciente)?|paciente)[ \t]*[:=][ \t]*)([^,\n;]+)/gim,
        (m, prefixo: string, segmento: string) => {
            const marcador = registrarNome(segmento)
            return marcador ? prefixo + marcador : m
        })
    /* "<nome>, <idade> anos/meses/dias" em qualquer linha. */
    texto = texto.replace(new RegExp(String.raw`^([ \t]*(?:[-*][ \t]*)?)(${NOME})([ \t]*,[ \t]*\d{1,3}[ \t]*(?:anos?|meses|m[eê]s|dias?)\b)`, "gim"),
        (m, prefixo: string, nome: string, idade: string) => {
            const marcador = registrarNome(nome)
            return marcador ? prefixo + marcador + idade : m
        })
    /* Acompanhante, com ou sem parentesco antes do nome. */
    const trocarAcompanhante = (m: string, prefixo: string, parentesco: string | undefined, nome: string) => {
        const marcador = registrarNome(nome)
        return marcador ? prefixo + (parentesco || "") + marcador : m
    }
    texto = texto.replace(new RegExp(String.raw`\b(acompanhante[ \t]*[:=][ \t]*)((?:${PARENTESCOS})[ \t]+)?(${NOME})`, "gi"), trocarAcompanhante)
    texto = texto.replace(new RegExp(String.raw`\b(acompanhad[oa][ \t]+(?:por|pela|pelo)[ \t]+(?:a[ \t]+|o[ \t]+)?)((?:${PARENTESCOS})[ \t]+)?(${NOME})`, "gi"), trocarAcompanhante)
    /* "casado com <nome>" e cônjuge rotulado. */
    texto = texto.replace(new RegExp(String.raw`\b(casad[oa][ \t]+com[ \t]+)(${NOME})`, "gi"),
        (m, prefixo: string, nome: string) => {
            const marcador = registrarNome(nome)
            return marcador ? prefixo + marcador : m
        })
    texto = texto.replace(/^([ \t]*(?:[-*][ \t]*)?(?:esposa|marido|cônjuge|conjuge|companheira|companheiro)[ \t]*[:=][ \t]*)([^,\n;]+)/gim,
        (m, prefixo: string, segmento: string) => {
            const marcador = registrarNome(segmento)
            return marcador ? prefixo + marcador : m
        })
    /* ACS / agente comunitário. */
    texto = texto.replace(new RegExp(String.raw`\b((?:acs|agente[ \t]+comunit[aá]ri[oa](?:[ \t]+de[ \t]+sa[uú]de)?)[ \t]*[:=]?[ \t]+)(${NOME})`, "gi"),
        (m, prefixo: string, nome: string) => {
            const marcador = registrarNome(nome)
            return marcador ? prefixo + marcador : m
        })
    /* "dona Maria", "seu João", "sra. Ana" — primeiro nome com tratamento. */
    texto = texto.replace(new RegExp(String.raw`\b((?:dona|seu|senhora|senhor|sra\.?|sr\.?)[ \t]+)(${NOME_CAP}|${NOME_CAPS})`, "gi"),
        (m, prefixo: string, nome: string) => {
            const marcador = registrarNome(nome)
            return marcador ? prefixo + marcador : m
        })

    /* ── Documentos e contatos sem rótulo ────────────────────────────── */
    texto = texto.replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, valor => registrar("cpf", valor))
    texto = texto.replace(/\b[12789]\d{2}[ .-]?\d{4}[ .-]?\d{4}[ .-]?\d{4}\b/g,
        valor => valor.replace(/\D/g, "").length === 15 ? registrar("cns", valor) : valor)
    texto = texto.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, valor => registrar("email", valor))
    texto = texto.replace(/(?:\+55[ \t]?)?(?:\(\d{2}\)[ \t]?|\b\d{2}[ \t])9\d{4}[- ]\d{4}\b/g,
        valor => registrar("telefone", valor))
    texto = texto.replace(/\(\d{2}\)[ \t]?[2-5]\d{3}[- ]\d{4}\b/g, valor => registrar("telefone", valor))
    texto = texto.replace(/\b9\d{4}-\d{4}\b/g, valor => registrar("telefone", valor))
    /* 11 dígitos crus: CPF válido ganha do telefone; senão, formato de
       celular com DDD vira telefone. */
    texto = texto.replace(/\b\d{11}\b/g, valor => {
        if (cpfValido(valor)) return registrar("cpf", valor)
        if (/^[1-9]\d9\d{8}$/.test(valor)) return registrar("telefone", valor)
        return valor
    })
    texto = texto.replace(/\b\d{5}-\d{3}\b/g, valor => registrar("cep", valor))
    /* Logradouro com nome próprio, com ou sem número. */
    texto = texto.replace(new RegExp(String.raw`\b(rua|avenida|av\.|travessa|alameda|estrada|rodovia|beco|pra[cç]a)[ \t]+(${NOME})((?:[ \t]*,[ \t]*(?:n[º°.]?[ \t]*)?\d+[^\n;,]*)?)`, "gi"),
        (_m, tipo: string, nome: string, resto: string) => tipo + " " + registrar("endereco", nome + (resto || "")))

    /* ── Propagação: ocorrências do nome completo conhecido ──────────── */
    for (const nome of nomesConhecidos) {
        const marcador = porValor.get("nome|" + nome.toLowerCase())
        if (!marcador) continue
        texto = texto.replace(new RegExp(String.raw`(?<![A-Za-zÀ-ÖØ-öø-ÿ])${escaparRegex(nome)}(?![A-Za-zÀ-ÖØ-öø-ÿ])`, "gi"), marcador)
    }

    const restaurar = (saida: string): string => {
        let resultado = saida || ""
        const marcadores = Array.from(porMarcador.keys()).sort((a, b) => b.length - a.length)
        for (const marcador of marcadores) {
            const valor = porMarcador.get(marcador)
            if (!valor) continue
            resultado = resultado.replace(new RegExp(escaparRegex(marcador), "gi"), valor)
        }
        return resultado
    }

    return { texto, restaurar, substituicoes: porMarcador }
}
