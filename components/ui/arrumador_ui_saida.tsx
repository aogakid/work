import * as React from "react"
import { forwardRef, useImperativeHandle } from "react"
import { useApp } from "../contexts/AppContext"
import { AVISO_CLIPBOARD_BLOQUEADO, escreverClipboard, lerClipboard } from "../../lib/clipboard"
import { anonimizarTexto } from "../../lib/anonimizar"

const WORKER_URL = "https://soapformatter.aogakid.workers.dev"

const SYSTEM_PROMPT = `Você é um formatador de prontuários médicos

Objetivo:
Transformar o texto em estrutura SOAP preservando o máximo possível do conteúdo original

Regras obrigatórias:
- Preservar todos os níveis e itens das listas: não achatar nem omitir subitens
- Item de primeiro nível sem subitens: escrever como "- Item"
- Item de primeiro nível com subitens: escrever o texto sem hífen; seus itens filhos começam na linha seguinte como "- Item filho"
- Terceiro nível: usar dois espaços antes de "- "; níveis seguintes acrescentam dois espaços por nível
- Em campos multilinha, cada quebra de linha vira um item com hífen no mesmo nível do primeiro item
- Inserir uma linha em branco antes de um grupo de primeiro nível com subitens quando ele não for o primeiro item após o cabeçalho "##"
- Inserir "---" em uma linha própria imediatamente antes de "## Subjetivo", separando Dados base/Medicamentos/Lista de Condições das seções SOAP
- "## Dados base" contém somente "- Id:" e o grupo "Hábitos" (valores de hábitos em uma única linha, sem quebras de linha)
- Medicamentos ficam na seção própria "## Medicamentos" (nunca dentro de Dados base ou Antecedentes), com "- Em uso", "- Uso prévio" e "- Alergias:"
- Condições/problemas ativos ficam direto em "## Lista de Condições" como itens "- ", e o grupo "Antecedentes" vem depois deles, dentro de "## Lista de Condições"
- Não resumir ou omitir informações: aquelas que não encaixar em nenhum tópico devem ser colocadas no final do subjetivo
- Não sintetizar sintomas, inferir diagnósticos ou definir condutas
- Não inventar conteúdo
- Marcadores entre colchetes ([nome], [cpf], [telefone] etc.) são dados omitidos por privacidade: manter exatamente como estão, no mesmo lugar, nunca inventar um valor para eles
- A identificação deve ficar na seção "## Dados base" subseção "- Id:", e nunca dentro do Subjetivo
- A linha de identificação deve ser única e sequencial, com os dados separados por vírgula, na ordem: nome, idade, estado civil, composição familiar, acompanhante, religião, escolaridade, ocupação, naturalidade, residência, procedência, ACS
- Preservar a unidade de idade informada: manter "anos", "meses" ou "dias" conforme a entrada (por exemplo, "34 anos", "8 meses" ou "12 dias"); não converter meses ou dias para anos
- O sexo nunca deve ser escrito na linha de identificação: é um dado da interface e fica fora do texto salvo. Se o original trouxer "M" ou "F" isolado, omitir
- O estado civil deve usar um destes valores: solteiro(a), casado(a), união estável, separado(a), divorciado(a), viúvo(a). Se casado, escrever "casado com <nome>"
- A escolaridade deve usar um destes valores: creche, ensino infantil, analfabeto, alfabetizado, ensino fundamental incompleto, ensino fundamental completo, ensino médio incompleto, ensino médio completo, ensino superior incompleto, ensino superior completo, pós-graduação
- O acompanhante deve ser escrito como "acompanhante: <nome e parentesco>", por exemplo "acompanhante: filha Maria"
- Omitir a linha de acompanhante quando não houver informação; não deixar placeholder vazio
- A naturalidade deve ser escrita como "natural de <lugar>", a residência como "residente em <lugar>" e a procedência como "procedente de <cidade>"
- Quando naturalidade e residência forem iguais, escrever "natural e residente em <lugar>"
- Não reescrever nem reinterpretar a identificação original: apenas reordenar os dados em uma linha
- Agrupar na HDA queixas relacionadas em parágrafos
- Não trazer dados do Objetivo para o Subjetivo, nem duplicar informações já presentes
- As informações de Avaliação/Análise e Plano/Conduta devem ser concisas
- Campos sem informação: $
- Output apenas em markdown puro, sem negritos

CAPITALIZAÇÃO
- Deve seguir a norma culta do português obrigatoriamente: capitalizar a primeira letra de frases, listas e nomes próprios
- Siglas clínicas clássicas e abreviações devem manter o padrão usado no texto original

Exames laboratoriais quando presentes devem seguir o formato:
(DD/MM/AAAA): Hb 99 // Ht 99 // etc.

Modelo de output:

# Consulta Agendada

## Dados base
- Id: 

Hábitos
- Etilismo: 
- Tabagismo: 
- Drogas: 
- Exercício: 
- Dieta: 
- Hidratação: 
- Evacuações: 
- Diurese: 
- Sono: 
- Humor: 
- Lazer: 

## Medicamentos
- Em uso
  - $
- Uso prévio
  - $
- Alergias: $

## Lista de Condições
- $

Antecedentes
- Pessoais
  - Hospitalar
    - $
  - Vacinação: $
  - Obstétrico
    - $
  - DUM: $
- Familiares: $

---

## Subjetivo

Motivo
- 

## Objetivo
Exame físico
- SSVV: 
- Ect: 
- AC: 
- AR: 
- Ext: 

Complementar
- Laboratório
  - 
- Imagem
  - 
- Escores
  - 
- Rastreios
  - $

## Avaliação
- 

## Plano
- `

export interface FormularioOutputActions {
    executarPrompt(): void
    copiarOutput(): void
    colarNoInput(): void
    limparTudo(): void
}

const FormularioOutput = forwardRef<FormularioOutputActions>(function FormularioOutput(_props, ref) {
    const app = useApp()
    const [rawMarkdown, setRawMarkdown] = React.useState("")
    const [isStreaming, setIsStreaming] = React.useState(false)
    /* Erro fora da caixa copiável (item 9): "deu erro" dentro da saída podia
       ir parar no prontuário. */
    const [erro, setErro] = React.useState("")
    const [copiado, setCopiado] = React.useState(false)
    const controladorRef = React.useRef<AbortController | null>(null)
    const copiadoTimerRef = React.useRef<number | null>(null)

    const isStreamingRef = React.useRef(isStreaming)
    const rawMarkdownRef = React.useRef(rawMarkdown)

    React.useEffect(() => {
        isStreamingRef.current = isStreaming
    }, [isStreaming])

    React.useEffect(() => {
        rawMarkdownRef.current = rawMarkdown
    }, [rawMarkdown])

    const parar = React.useCallback(() => {
        controladorRef.current?.abort()
        controladorRef.current = null
    }, [])

    const dispararRequisicao = React.useCallback(async () => {
        if (isStreamingRef.current) return
        const textoOriginal = app.textoInput?.trim()
        if (!textoOriginal) {
            setErro("cole o prontuário antes de arrumar")
            return
        }

        setErro("")
        setCopiado(false)
        setIsStreaming(true)
        app.isStreaming = true
        setRawMarkdown("")
        const controlador = new AbortController()
        controladorRef.current = controlador

        /* Borda do envio: anonimiza aqui (não no colar) pra restaurar depois. */
        const anonimo = anonimizarTexto(textoOriginal)
        try {
            const res = await fetch(WORKER_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    model: "openai/gpt-oss-120b",
                    messages: [
                        { role: "system", content: SYSTEM_PROMPT },
                        { role: "user", content: anonimo.texto },
                    ],
                    temperature: 0,
                    max_tokens: 5000,
                    stream: true,
                }),
                signal: controlador.signal,
            })
            if (!res.ok) throw new Error(`HTTP ${res.status}`)

            const reader = res.body?.getReader()
            const decoder = new TextDecoder()
            let buffer = ""
            let acumulado = ""
            if (!reader) throw new Error("sem stream")

            while (true) {
                const { done, value } = await reader.read()
                if (done) break
                buffer += decoder.decode(value, { stream: true })
                const lines = buffer.split("\n")
                buffer = lines.pop() || ""

                for (const line of lines) {
                    if (!line.startsWith("data: ")) continue
                    const raw = line.slice(6).trim()
                    if (!raw || raw === "[DONE]") continue
                    try {
                        const json = JSON.parse(raw)
                        const part = json.choices?.[0]?.delta?.content
                        if (part) {
                            acumulado += part
                            setRawMarkdown(anonimo.restaurar(acumulado))
                        }
                    } catch {}
                }
            }
            if (!acumulado.trim()) throw new Error("o arrumador devolveu um texto vazio")
        } catch (e) {
            if (!(e instanceof DOMException && e.name === "AbortError")) {
                setErro("não foi possível arrumar agora — tente de novo")
            } else if (rawMarkdownRef.current.trim()) {
                setErro("geração interrompida — o texto abaixo está parcial")
            }
        } finally {
            if (controladorRef.current === controlador) controladorRef.current = null
            setIsStreaming(false)
            app.isStreaming = false
        }
    }, [app])

    const copiarOutput = React.useCallback(async () => {
        const textoLimpo = rawMarkdownRef.current
            .replaceAll("$.", " ")
            .replaceAll("$", " ")
        if (!textoLimpo.trim()) {
            setErro("nada para copiar ainda")
            return
        }
        const ok = await escreverClipboard(textoLimpo)
        if (!ok) {
            setErro("erro ao copiar — o conteúdo antigo continua na área de transferência")
            return
        }
        setErro("")
        setCopiado(true)
        if (copiadoTimerRef.current) window.clearTimeout(copiadoTimerRef.current)
        copiadoTimerRef.current = window.setTimeout(() => setCopiado(false), 2000)
    }, [])

    const colarNoInput = React.useCallback(async () => {
        const txt = await lerClipboard()
        if (txt === null) {
            setErro(AVISO_CLIPBOARD_BLOQUEADO)
            return
        }
        setErro("")
        app.setTextoInput(txt)
    }, [app])

    const limparTudo = React.useCallback(() => {
        /* Apaga entrada E saída (item 8): confirma quando há conteúdo. */
        const temConteudo = !!(app.textoInput?.trim() || rawMarkdownRef.current.trim())
        if (temConteudo && !window.confirm("limpar o prontuário de entrada e o texto arrumado?")) return
        parar()
        app.setTextoInput("")
        setRawMarkdown("")
        setErro("")
        setCopiado(false)
    }, [app, parar])

    React.useEffect(() => {
        app.executarPrompt = () => dispararRequisicao()
        app.copiarOutput = () => { void copiarOutput() }
        app.colarNoInput = () => { void colarNoInput() }
        app.limparTudo = limparTudo

        const lidarComExecutarOuvinte = () => {
            app.executarPrompt?.()
        }
        window.addEventListener("framerExecutarArrumadorSaida", lidarComExecutarOuvinte)

        const lidarComCopiarOuvinte = () => {
            app.copiarOutput?.()
        }
        window.addEventListener("framerCopiarArrumadorSaida", lidarComCopiarOuvinte)

        const lidarComColarOuvinte = () => {
            app.colarNoInput?.()
        }
        window.addEventListener("framerColarArrumadorSaida", lidarComColarOuvinte)

        const lidarComLimparOuvinte = () => {
            app.limparTudo?.()
        }
        window.addEventListener("framerLimparArrumadorSaida", lidarComLimparOuvinte)

        return () => {
            app.executarPrompt = undefined
            app.copiarOutput = undefined
            app.colarNoInput = undefined
            app.limparTudo = undefined
            window.removeEventListener("framerExecutarArrumadorSaida", lidarComExecutarOuvinte)
            window.removeEventListener("framerCopiarArrumadorSaida", lidarComCopiarOuvinte)
            window.removeEventListener("framerColarArrumadorSaida", lidarComColarOuvinte)
            window.removeEventListener("framerLimparArrumadorSaida", lidarComLimparOuvinte)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [app, dispararRequisicao, copiarOutput, colarNoInput, limparTudo])

    // Expose actions via useImperativeHandle
    useImperativeHandle(ref, () => ({
        executarPrompt: () => dispararRequisicao(),
        copiarOutput: () => { void copiarOutput() },
        colarNoInput: () => { void colarNoInput() },
        limparTudo,
    }), [dispararRequisicao, copiarOutput, colarNoInput, limparTudo])

    const markdownExibido = rawMarkdown.replaceAll("$.", "").replaceAll("$", "")
    const totalOutput = rawMarkdown.length

    return (
        <div
            className="framer-arrumador-saida"
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                boxSizing: "border-box",
            }}
        >
            <style>{`
                .framer-arrumador-saida {
                    --output-bg: var(--surface);
                    --output-border: var(--border);
                    --output-text: var(--text);
                    --output-placeholder: var(--text-placeholder);
                    --output-streaming-focus: var(--accent);
                    --counter-bg: var(--overlay-strong);
                    --counter-text: var(--text-muted);
                }

                .framer-custom-plain-output {
                    width: 100% !important;
                    height: 100% !important;
                    background: var(--output-bg) !important;
                    border: 1px solid var(--output-border) !important;
                    border-radius: var(--radius-lg) !important;
                    padding: 16px !important;
                    font-size: var(--text-md) !important;
                    line-height: var(--leading-relaxed) !important;
                    color: var(--output-text) !important;
                    box-sizing: border-box !important;
                    font-family: var(--font-sans) !important;
                    white-space: pre-wrap !important;
                    overflow-y: auto !important;
                    transition: var(--transition-colors);
                }
                .framer-arrumador-saida .framer-counter-tag {
                    position: absolute !important;
                    bottom: 12px !important;
                    right: 14px !important;
                    font-size: var(--text-2xs) !important;
                    color: var(--counter-text) !important;
                    background: var(--counter-bg) !important;
                    padding: 2px 6px !important;
                    border-radius: var(--radius-sm) !important;
                    pointer-events: none !important;
                    z-index: var(--z-sticky) !important;
                    font-family: var(--font-sans) !important;
                    transition: var(--transition-colors);
                }
                .framer-arrumador-saida .streaming-border { border-color: var(--output-streaming-focus) !important; }
            `}</style>

            <div
                className={`framer-custom-plain-output ${isStreaming ? "streaming-border" : ""}`}
                role="region"
                aria-label="prontuário arrumado"
            >
                {markdownExibido ? (
                    markdownExibido
                ) : (
                    <span
                        style={{
                            color: "var(--output-placeholder)",
                            fontStyle: "italic",
                        }}
                    >
                        {isStreaming
                            ? "arrumando..."
                            : "o prontuário perfeito vai aparecer aqui"}
                    </span>
                )}
            </div>

            {isStreaming && (
                <button type="button" onClick={parar} style={{ position: "absolute", top: "12px", right: "14px", fontSize: "11px", fontWeight: 700, color: "var(--danger)", background: "var(--danger-soft)", border: "1px solid var(--danger-line)", borderRadius: "999px", padding: "5px 12px", cursor: "pointer", zIndex: 2, fontFamily: "var(--font-sans)" }}>
                    parar
                </button>
            )}
            {erro ? (
                <div role="alert" style={{ position: "absolute", bottom: "12px", left: "14px", maxWidth: "calc(100% - 120px)", fontSize: "11px", fontWeight: 600, color: "var(--danger)", background: "var(--danger-soft)", border: "1px solid var(--danger-line)", borderRadius: "6px", padding: "6px 10px", zIndex: 2, fontFamily: "var(--font-sans)" }}>
                    {erro}
                </div>
            ) : copiado ? (
                <div aria-live="polite" style={{ position: "absolute", bottom: "12px", left: "14px", fontSize: "11px", fontWeight: 700, color: "var(--ok)", background: "var(--ok-soft)", border: "1px solid var(--ok-line)", borderRadius: "6px", padding: "6px 10px", zIndex: 2, fontFamily: "var(--font-sans)" }}>
                    copiado ✓
                </div>
            ) : null}
            {totalOutput > 0 && (
                <div className="framer-counter-tag">
                    {totalOutput.toLocaleString("pt-BR")} caract
                </div>
            )}
        </div>
    )
})

export default FormularioOutput
