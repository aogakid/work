import * as React from "react"
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react"
import type { CompanionActions } from "../companions/registry"
import { lerTextoDoBloco } from "../companions/bloco-texto"
import { executarEncaminhamento } from "../../lib/encaminhar"
import { escreverClipboard } from "../../lib/clipboard"
import { AVISO_IA } from "../../lib/anonimizar"

/* ── Companion "Encaminhar" ────────────────────────────────────────────
   Gera o encaminhamento a partir do texto que já está no bloco (título +
   seções), sem campo de texto: o prontuário é o próprio prontuário. Mesmo
   prompt, modelo e streaming do encaminhador antigo — só muda a origem do
   texto. Não tem outputGroup, então o bloco não oferece "↑ encaminhamento":
   o resultado é copiado, nunca escrito de volta na nota. */

const PREFIXO = "encaminhar-bloco"

/* Aceite do aviso de ia vale só pra sessão da aba (sessionStorage, mesma
   chave do arrumador): o próximo usuário do posto não herda o aceite. */
const CHAVE_ACEITE_IA = "bloco-ia-aceito"
const CHAVE_ACEITE_ANTIGA = "arrumador-ia-aceito"

function lerAceiteIA(): boolean {
    try {
        const jaAceito = window.sessionStorage.getItem(CHAVE_ACEITE_IA) === "1"
        window.localStorage.removeItem(CHAVE_ACEITE_ANTIGA)
        return jaAceito
    } catch {
        return false
    }
}

const ESTILOS = `
.${PREFIXO}-root { --${PREFIXO}-accent: var(--accent); --${PREFIXO}-accent-forte: var(--accent-strong); --${PREFIXO}-accent-suave: var(--accent-soft); --${PREFIXO}-borda: var(--accent-border); display: flex; flex-direction: column; gap: 10px; padding: 12px 0 4px 0; }

.${PREFIXO}-linha { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }

.${PREFIXO}-rotulo { font-size: var(--text-sm); font-weight: 600; color: var(--meta-text); white-space: nowrap; }

.${PREFIXO}-input { flex: 1 1 220px; min-width: 0; height: 38px; box-sizing: border-box; padding: 0 10px; border-radius: var(--radius-md); border: 1px solid var(--editor-border); background: var(--editor-bg); color: var(--editor-text); font-family: var(--font-sans); font-size: var(--text-md); outline: none; transition: border-color 0.15s ease; }
.${PREFIXO}-input::placeholder { color: var(--meta-text); }
.${PREFIXO}-input:focus { border-color: var(--text-strong); }
.${PREFIXO}-input:disabled { opacity: 0.6; }

/* Os três botões (encaminhar, copiar, limpar) são irmãos: mesma caixa roxa. */
.${PREFIXO}-botao { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 38px; min-width: 38px; box-sizing: border-box; padding: 0 12px; border-radius: var(--radius-pill); border: 1px solid var(--${PREFIXO}-borda); background: var(--${PREFIXO}-accent-suave); color: var(--${PREFIXO}-accent); font-family: var(--font-sans); font-size: var(--text-base); font-weight: 600; cursor: pointer; white-space: nowrap; transition: background-color 0.15s ease, color 0.15s ease, opacity 0.15s ease; }
.${PREFIXO}-botao:disabled { opacity: 0.4; cursor: not-allowed; }
.${PREFIXO}-botao:hover:enabled { background: var(--accent-border); }

.${PREFIXO}-botao-primario { background: var(--${PREFIXO}-accent); border-color: var(--${PREFIXO}-accent); color: var(--text-on-accent); }
.${PREFIXO}-botao-primario:hover:enabled { background: var(--${PREFIXO}-accent-forte); border-color: var(--${PREFIXO}-accent-forte); }

.${PREFIXO}-botao-ok { background: var(--ok-soft); border-color: var(--ok); color: var(--ok); }
.${PREFIXO}-botao-ok:hover:enabled { background: var(--ok-line); }

.${PREFIXO}-saida { width: 100%; min-height: 150px; box-sizing: border-box; padding: 14px; border-radius: var(--radius-lg); border: 1px solid var(--${PREFIXO}-borda); background: var(--editor-bg); color: var(--editor-text); font-family: var(--font-sans); font-size: var(--text-md); line-height: 1.85; resize: vertical; outline: none; transition: border-color 0.15s ease; }
.${PREFIXO}-saida:focus { border-color: var(--text-strong); }

.${PREFIXO}-aviso { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: var(--text-sm); color: var(--editor-text); background: var(--accent-soft); border: 1px solid var(--accent-border); border-radius: var(--radius-sm); padding: 10px 12px; }
.${PREFIXO}-aviso-texto { flex: 1 1 220px; }

.${PREFIXO}-erro { font-size: var(--text-sm); font-weight: 600; color: var(--danger); background: var(--danger-soft); border: 1px solid var(--danger-line); border-radius: var(--radius-sm); padding: 6px 10px; }
`

interface Props {
    style?: React.CSSProperties
}

const EncaminharBlocoUI = forwardRef<CompanionActions, Props>(function EncaminharBlocoUI({ style }, ref) {
    const [especialidade, setEspecialidade] = useState("")
    const [saida, setSaida] = useState("")
    const [rodando, setRodando] = useState(false)
    const [copiado, setCopiado] = useState(false)
    const [erro, setErro] = useState("")
    /* Aviso de ia só na primeira vez da sessão: depois do aceite ele some
       e não volta como texto permanente. */
    const [aceito, setAceito] = useState<boolean | null>(null)

    const saidaRef = useRef<HTMLTextAreaElement | null>(null)
    const controladorRef = useRef<AbortController | null>(null)
    const vivoRef = useRef(true)
    const copiadoTimerRef = useRef<number | null>(null)

    const aceitarIA = () => {
        try { window.sessionStorage.setItem(CHAVE_ACEITE_IA, "1") } catch { /* sem persistência, vale pra esta abertura */ }
        setAceito(true)
    }

    useEffect(() => {
        vivoRef.current = true
        setAceito(lerAceiteIA())
        return () => {
            vivoRef.current = false
            if (copiadoTimerRef.current) window.clearTimeout(copiadoTimerRef.current)
            if (controladorRef.current) controladorRef.current.abort()
        }
    }, [])

    const aoReceberParte = (acumulado: string) => {
        if (vivoRef.current) setSaida(acumulado)
    }

    /* Streaming visível: acompanha o texto chegando na caixa de saída. */
    useEffect(() => {
        if (rodando && saidaRef.current) saidaRef.current.scrollTop = saidaRef.current.scrollHeight
    }, [saida, rodando])

    const gerar = async () => {
        if (rodando) return
        /* Relê o aceite: pode ter sido dado no arrumador nesta sessão. */
        if (aceito !== true && !lerAceiteIA()) return
        if (aceito !== true) setAceito(true)
        const destino = especialidade.trim()
        const texto = lerTextoDoBloco().trim()
        if (!destino) {
            setErro("escreva para qual especialidade é o encaminhamento")
            return
        }
        if (!texto) {
            setErro("o bloco está vazio — escreva o prontuário antes de encaminhar")
            return
        }
        setErro("")
        setSaida("")
        setCopiado(false)
        const controlador = new AbortController()
        controladorRef.current = controlador
        setRodando(true)
        try {
            await executarEncaminhamento({ especialidade: destino, texto, aoReceber: aoReceberParte, signal: controlador.signal })
        } catch {
            if (controlador.signal.aborted) return
            if (vivoRef.current) setErro("não foi possível gerar o encaminhamento agora")
        } finally {
            if (controladorRef.current === controlador) controladorRef.current = null
            if (vivoRef.current) setRodando(false)
        }
    }

    const parar = () => {
        if (controladorRef.current) {
            controladorRef.current.abort()
            controladorRef.current = null
        }
        setRodando(false)
        setErro(saida.trim() ? "geração interrompida — o texto abaixo está parcial" : "")
    }

    const limpar = () => {
        /* Apaga especialidade E o encaminhamento gerado (item 8): com texto
           gerado na tela, confirma antes — é o que pode ir pro prontuário. */
        if (saida.trim() && !window.confirm("limpar a especialidade e o encaminhamento gerado?")) return
        if (controladorRef.current) {
            controladorRef.current.abort()
            controladorRef.current = null
        }
        setEspecialidade("")
        setSaida("")
        setErro("")
        setCopiado(false)
        setRodando(false)
    }

    const copiar = async () => {
        const ok = await escreverClipboard(saida)
        if (!vivoRef.current) return
        if (!ok) {
            setErro("não foi possível copiar — copie o texto da caixa")
            return
        }
        setErro("")
        setCopiado(true)
        if (copiadoTimerRef.current) window.clearTimeout(copiadoTimerRef.current)
        copiadoTimerRef.current = window.setTimeout(() => { setCopiado(false) }, 2000)
    }

    /* Só refs e setters aqui, para o handle não ser recriado a cada render. */
    useImperativeHandle(ref, () => ({
        /* Sem outputGroup: o encaminhamento não volta para o bloco. */
        getOutput: () => null,
        reset: () => {
            if (controladorRef.current) {
                controladorRef.current.abort()
                controladorRef.current = null
            }
            setRodando(false)
            setEspecialidade("")
            setSaida("")
            setErro("")
            setCopiado(false)
        },
    }), [])

    const aoMudarEspecialidade = (e: React.ChangeEvent<HTMLInputElement>) => {
        setEspecialidade(e.target.value)
        setErro("")
    }

    /* Saída já restaurada (marcadores resolvidos na lib): editar é só
       texto local antes de copiar, não reenvia nada. */
    const aoMudarSaida = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setSaida(e.target.value)
        setCopiado(false)
    }

    const podeLimpar = especialidade.length > 0 || saida.length > 0 || rodando
    const executar = () => { if (rodando) parar(); else void gerar() }
    const copiarSaida = () => { void copiar() }
    const limparTudo = () => { limpar() }
    const aoTeclarEncaminhar = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") executar()
    }

    /* A saída aparece desde o primeiro trecho do streaming e fica editável
       quando a geração termina (ou é parada). */
    const temSaida = saida.length > 0
    const podeCopiar = !rodando && saida.trim().length > 0

    return (
        <>
            <style dangerouslySetInnerHTML={{ __html: ESTILOS }} />
            <div className={`${PREFIXO}-root`} style={style}>
                <div className={`${PREFIXO}-linha`}>
                    <label htmlFor={`${PREFIXO}-especialidade`} className={`${PREFIXO}-rotulo`}>Para:</label>
                    <input
                        id={`${PREFIXO}-especialidade`}
                        className={`${PREFIXO}-input`}
                        data-encaminhar-especialidade="especialidade"
                        value={especialidade}
                        onChange={aoMudarEspecialidade}
                        onKeyDown={aoTeclarEncaminhar}
                        placeholder="ex.: cardiologia"
                        disabled={rodando}
                    />
                    <button
                        type="button"
                        className={`${PREFIXO}-botao ${PREFIXO}-botao-primario`}
                        data-encaminhar-executar="executar"
                        onClick={executar}
                        disabled={!rodando && aceito !== true}
                        title={rodando ? "parar geração" : "encaminhar"}
                        aria-label={rodando ? "parar geração" : "encaminhar"}
                    >
                        {rodando
                            ? <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
                            : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4 20-7z" /></svg>}
                        <span>{rodando ? "parar" : "encaminhar"}</span>
                    </button>
                    <button
                        type="button"
                        className={`${PREFIXO}-botao ${copiado ? `${PREFIXO}-botao-ok` : ""}`}
                        onClick={copiarSaida}
                        disabled={!podeCopiar}
                        title={copiado ? "copiado" : "copiar encaminhamento"}
                        aria-label="copiar encaminhamento"
                    >
                        {copiado
                            ? <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                            : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" /></svg>}
                    </button>
                    <button
                        type="button"
                        className={`${PREFIXO}-botao`}
                        onClick={limparTudo}
                        disabled={!podeLimpar}
                        title="limpar especialidade e encaminhamento gerado"
                        aria-label="limpar especialidade e encaminhamento gerado"
                    >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="m19 6-1 14H6L5 6" /><path d="M10 11v5M14 11v5" /></svg>
                    </button>
                </div>
                {aceito === false ? (
                    <div role="alert" className={`${PREFIXO}-aviso`}>
                        <span className={`${PREFIXO}-aviso-texto`}>{AVISO_IA}</span>
                        <button type="button" className={`${PREFIXO}-botao ${PREFIXO}-botao-primario`} onClick={aceitarIA}>entendi</button>
                    </div>
                ) : null}
                {temSaida ? (
                    <textarea
                        ref={saidaRef}
                        className={`${PREFIXO}-saida`}
                        value={saida}
                        onChange={aoMudarSaida}
                        readOnly={rodando}
                        aria-label="encaminhamento gerado"
                        spellCheck={false}
                    />
                ) : null}
                {erro ? <div className={`${PREFIXO}-erro`} role="alert">{erro}</div> : null}
            </div>
        </>
    )
})

export default EncaminharBlocoUI
