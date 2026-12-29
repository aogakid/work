import * as React from "react"
import {
    ANTECEDENTES_CAMPOS,
    DADOS_BASE_VAZIO,
    HABITOS_CAMPOS,
    LISTA_PROBLEMAS_VAZIO,
    MEDICAMENTOS_CAMPOS,
    MEDICAMENTOS_VAZIO,
    compositarDadosBase,
    compositarListaProblemas,
    compositarMedicamentos,
    parseDadosBase,
    parseListaProblemas,
    parseMedicamentos,
    type Antecedentes,
    type DadosBase,
    type Habitos,
    type ListaProblemas,
    type Medicamentos,
} from "../../lib/dados-base"
import {
    OPCOES_ESCOLARIDADE,
    OPCOES_ESTADO_CIVIL,
    OPCOES_SEXO,
    compositarIdentificacao,
    definirSexoContexto,
    parseIdentificacao,
    type IdentificacaoCampos,
} from "../../lib/contexto-paciente"
import { broadcastFieldSync, getFieldSyncSnapshot, listenFieldSync } from "../companions/field-sync"
import { CaixaParagrafos, dadosCampo } from "./caixa_paragrafos"
import { CaixaTextoAuto } from "./caixa_texto_auto"
import { INSERCOES_NEGA_DADOS_BASE, NEGA } from "../../lib/negas"
import { DADO } from "../../lib/paletas"

/* ── Identificação fields (owned by Dados base, stored as the "- Id:" line) ── */

const CAMPOS_ID: { chave: keyof IdentificacaoCampos; rotulo: string; largo: boolean; sempreVisivel?: boolean }[] = [
    { chave: "nome", rotulo: "Nome", largo: true, sempreVisivel: true },
    { chave: "idade", rotulo: "Idade", largo: false, sempreVisivel: true },
    { chave: "sexo", rotulo: "Sexo", largo: false, sempreVisivel: true },
    { chave: "acs", rotulo: "ACS", largo: false, sempreVisivel: true },
    { chave: "estadoCivil", rotulo: "Estado civil", largo: false },
    { chave: "composicao", rotulo: "Composição familiar", largo: true },
    { chave: "religiao", rotulo: "Religião", largo: false },
    { chave: "escolaridade", rotulo: "Escolaridade", largo: true },
    { chave: "ocupacao", rotulo: "Ocupação", largo: true },
    { chave: "naturalidade", rotulo: "Naturalidade", largo: false },
    { chave: "residencia", rotulo: "Residência", largo: true },
    { chave: "procedencia", rotulo: "Procedência", largo: true },
]

/* ── Shared styles ─────────────────────────────────────────────────── */

const estiloRotuloCampo: React.CSSProperties = {
    fontSize: "var(--text-2xs)",
    fontWeight: 600,
    color: "var(--editor-text)",
    fontFamily: 'var(--font-sans)',
}

const estiloCampo = {
    fontSize: "15px",
    fontWeight: 400,
    fontFamily: 'var(--font-sans)',
    color: "var(--editor-text)",
    background: "var(--editor-bg)",
    border: "1px solid var(--editor-border)",
    borderRadius: "var(--radius-sm)",
    padding: "6px 8px",
    width: "100%",
    boxSizing: "border-box",
} as React.CSSProperties

const COR_IDENTIFICACAO = DADO.rosa.cor
const COR_ANTECEDENTES = DADO.roxo.cor
const COR_HABITOS = DADO.azul.cor

const estiloHabitoAuto = { ...estiloCampo, overflowY: "hidden", resize: "none", minHeight: "34px", lineHeight: "20px" } as React.CSSProperties

function handleHabitoKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter") e.preventDefault()
}

function idadeEmAnos(campos: IdentificacaoCampos): string {
    const idade = Number.parseInt(campos.idade.trim(), 10)
    if (!Number.isFinite(idade)) return ""
    const anos = campos.idadeUnidade === "D" ? idade / 365.25 : campos.idadeUnidade === "M" ? idade / 12 : idade
    return String(Number(anos.toFixed(4)))
}

interface BlocoProps {
    rotulo: string
    cor: string
    children: React.ReactNode
    sempreVisivelChildren?: React.ReactNode
    colapsavel?: boolean
    abertoInicial?: boolean
    forcarAbertura?: number
    forcarFechamento?: number
    semBordaSuperior?: boolean
}

/* Sections the user never touched start folded away, so the left column opens
   straight onto Identificação instead of a wall of empty inputs. */
function Bloco({ rotulo, cor, children, sempreVisivelChildren, colapsavel = false, abertoInicial = true, forcarAbertura, forcarFechamento, semBordaSuperior = false }: BlocoProps) {
    const [aberto, setAberto] = React.useState(abertoInicial)
    const alternar = () => setAberto(prev => !prev)
    React.useEffect(() => {
        if (forcarAbertura === undefined) return
        setAberto(true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [forcarAbertura])
    React.useEffect(() => {
        if (forcarFechamento === undefined) return
        setAberto(false)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [forcarFechamento])

    const cabecalho = (
        <>
            <svg width="9" height="11" viewBox="0 0 9 11" aria-hidden="true" style={{ display: "inline-block", flexShrink: 0 }}>
                <path d="M1.5 0.75h6v9.5L4.5 8.1l-3 2.15z" fill={cor} />
            </svg>
            <span style={{ flex: "1 1 auto", textAlign: "left" }}>{rotulo}</span>
            {colapsavel ? (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, transform: aberto ? "rotate(0deg)" : "rotate(-90deg)", transition: "var(--transition-transform)" }}>
                    <path d="m6 9 6 6 6-6" />
                </svg>
            ) : null}
        </>
    )

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: aberto ? "10px" : "8px", paddingTop: semBordaSuperior ? "0" : "12px", marginTop: semBordaSuperior ? "0" : "4px", ...(semBordaSuperior ? {} : { borderTop: "1px solid var(--editor-border)" }) }}>
            {colapsavel ? (
                <button
                    type="button"
                    onClick={alternar}
                    aria-expanded={aberto}
                    style={{ display: "flex", alignItems: "center", gap: "6px", width: "100%", minHeight: "40px", margin: "-13px 0", position: "relative", zIndex: 1, background: "transparent", border: "none", padding: "0", cursor: "pointer", fontSize: "var(--text-xs)", fontWeight: 600, color: cor, fontFamily: 'var(--font-sans)' }}
                >
                    {cabecalho}
                </button>
            ) : (
                <span style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "var(--text-xs)", fontWeight: 600, color: cor, fontFamily: 'var(--font-sans)' }}>
                    {cabecalho}
                </span>
            )}
            {sempreVisivelChildren}
            {aberto || !colapsavel ? children : null}
        </div>
    )
}

function SubGrupo({ rotulo, children }: CampoRotuloProps) {
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", paddingLeft: "10px", borderLeft: "2px solid var(--editor-border)" }}>
            <span style={{ fontSize: "var(--text-2xs)", fontWeight: 600, color: "var(--meta-text)", fontFamily: 'var(--font-sans)' }}>{rotulo}</span>
            {children}
        </div>
    )
}

interface CampoRotuloProps {
    rotulo: string
    children: React.ReactNode
    onNega?: () => void
    onCheck?: () => void
}

function BotaoNega({ onClick }: { onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            title="Registrar nega"
            aria-label="Registrar nega"
            style={{ width: "40px", height: "40px", margin: "-10px -10px -10px 0", position: "relative", zIndex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0, border: "none", borderRadius: "var(--radius-sm)", background: "transparent", color: "var(--meta-text)", opacity: 0.75, cursor: "pointer", flexShrink: 0 }}
        >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="m5.6 5.6 12.8 12.8" />
            </svg>
        </button>
    )
}

function BotaoCheck({ onClick }: { onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            title="Marcar como atualizada"
            aria-label="Marcar como atualizada"
            style={{ width: "40px", height: "40px", margin: "-10px -10px -10px 0", position: "relative", zIndex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0, border: "none", borderRadius: "var(--radius-sm)", background: "transparent", color: "var(--meta-text)", opacity: 0.75, cursor: "pointer", flexShrink: 0 }}
        >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="m8 12 3 3 5-6" />
            </svg>
        </button>
    )
}

function CampoRotulado({ rotulo, children, onNega, onCheck }: CampoRotuloProps) {
    const temAcao = !!onNega || !!onCheck
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: temAcao ? "20px" : undefined }}>
                <span style={estiloRotuloCampo}>{rotulo}</span>
                {onCheck ? <BotaoCheck onClick={onCheck} /> : onNega ? <BotaoNega onClick={onNega} /> : null}
            </div>
            {children}
        </div>
    )
}

/* ── Dados base ────────────────────────────────────────────────────── */

export interface DadosBaseFormProps {
    value: string
    onChange: (v: string) => void
    idade?: number | null
    onSexoChange?: (sexo: "M" | "F" | "") => void
    expandirNaoVazios?: number
    recolherCampos?: number
}

/* The whole "## Dados base" block lives in `value` as template-shaped text.
   Every edit re-parses it, patches one field and re-composites, so the stored
   text always mirrors the current consulta agendada template.
   Sexo is the one exception: it is never serialised, so it lives in state and is
   only published to the companion bus. */
export function DadosBaseForm({ value, onChange, idade = null, onSexoChange, expandirNaoVazios, recolherCampos }: DadosBaseFormProps) {
    const [campos, setCampos] = React.useState<DadosBase>(DADOS_BASE_VAZIO)
    const [idCampos, setIdCampos] = React.useState<IdentificacaoCampos>(parseIdentificacao(""))
    const emitidoRef = React.useRef<string | null>(null)
    const idEmitidoRef = React.useRef<string | null>(null)

    React.useEffect(() => {
        if (emitidoRef.current === value) return
        emitidoRef.current = value
        setCampos(parseDadosBase(value))
    }, [value])

    /* Re-parse the id line only when it changed from outside this form. The line is
       a lossy, heuristic serialisation ("cat" alone is not recognisable as religião),
       so re-parsing our own output on every keystroke moves a half-typed value into
       whichever field the regexes happen to match. */
    React.useEffect(() => {
        if (idEmitidoRef.current === campos.id) return
        idEmitidoRef.current = campos.id
        setIdCampos(prev => ({ ...parseIdentificacao(campos.id), sexo: prev.sexo }))
    }, [campos.id])

    const aplicar = React.useCallback((proximo: DadosBase) => {
        setCampos(proximo)
        const linha = compositarDadosBase(proximo)
        emitidoRef.current = linha
        onChange(linha)
    }, [onChange])

    /* Publish idade/sexo so escores, exames, rastreios and puericultura receive them.
       Only once both are known, otherwise clearing a field would push an empty value
       into the shared snapshot and wipe the siblings. */
    const publicarContexto = React.useCallback((idade: string, sexo: string) => {
        broadcastFieldSync("id", { idade, sexo }, true)
    }, [])

    const commitId = React.useCallback((novo: IdentificacaoCampos) => {
        setIdCampos(novo)
        const linha = compositarIdentificacao(novo)
        const base = { ...campos, id: linha }
        setCampos(base)
        const texto = compositarDadosBase(base)
        emitidoRef.current = texto
        idEmitidoRef.current = linha
        onChange(texto)
    }, [onChange, campos])

    const alterarIdCampo = React.useCallback((chave: keyof IdentificacaoCampos, novo: string) => {
        const anterior = idCampos
        const atualizado: IdentificacaoCampos = { ...anterior, [chave]: novo }
        commitId(atualizado)
        publicarContexto(idadeEmAnos(atualizado), atualizado.sexo)
    }, [commitId, idCampos, publicarContexto])

    const alterarUnidadeIdade = React.useCallback((unidade: "D" | "M" | "A") => {
        const atualizado = { ...idCampos, idadeUnidade: unidade }
        commitId(atualizado)
        publicarContexto(idadeEmAnos(atualizado), atualizado.sexo)
    }, [commitId, idCampos, publicarContexto])

    const alterarSexo = React.useCallback((bruto: string) => {
        const sexo: "M" | "F" | "" = bruto === "M" || bruto === "F" ? bruto : ""
        const anterior = idCampos
        setIdCampos({ ...anterior, sexo })
        definirSexoContexto(sexo)
        if (onSexoChange) onSexoChange(sexo)
        publicarContexto(idadeEmAnos(anterior), sexo)
    }, [idCampos, onSexoChange, publicarContexto])

    const handleChangeCampo = React.useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const attr = e.target.getAttribute("data-campo")
        if (!attr) return
        alterarIdCampo(attr as keyof IdentificacaoCampos, e.target.value)
    }, [alterarIdCampo])

    const handleSexo = React.useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
        alterarSexo(e.target.value)
    }, [alterarSexo])

    const handleEstadoCivil = React.useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
        alterarIdCampo("estadoCivil", e.target.value)
    }, [alterarIdCampo])

    const handleEscolaridade = React.useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
        alterarIdCampo("escolaridade", e.target.value)
    }, [alterarIdCampo])

    /* Adopt idade/sexo coming from a sibling companion (escores, exames, rastreios). */
    React.useEffect(() => {
        /* Remounted companions replay a snapshot on mount. Ignore it while this
           consultation has already been filled in, otherwise the form would
           re-adopt stale values after a reset/reload. */
        if (value.trim()) return
        if (idCampos.idade.trim() || idCampos.sexo) return

        const aplicarRecebido = (idade: string | undefined, sexo: string | undefined) => {
            let mudou = false
            const novo: IdentificacaoCampos = { ...idCampos }
            if (idade !== undefined && idade.trim() && idade.trim() !== novo.idade.trim()) {
                novo.idade = idade.trim()
                novo.idadeUnidade = "A"
                mudou = true
            }
            if (sexo === "M" || sexo === "F") {
                if (sexo !== novo.sexo) {
                    novo.sexo = sexo
                    mudou = true
                }
            }
            if (!mudou) return
            commitId(novo)
            if (novo.sexo !== sexo) {
                definirSexoContexto(novo.sexo === "M" || novo.sexo === "F" ? novo.sexo : "")
                if (onSexoChange) onSexoChange(novo.sexo === "M" || novo.sexo === "F" ? novo.sexo : "")
            }
        }

        const snap = getFieldSyncSnapshot()
        if (snap.idade !== undefined || snap.sexo !== undefined) {
            aplicarRecebido(snap.idade, snap.sexo)
        }

        return listenFieldSync(({ source, values }) => {
            if (source === "id") return
            aplicarRecebido(values.idade, values.sexo)
        })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [idCampos, commitId, onSexoChange])

    const alterarHabito = React.useCallback((chave: keyof Habitos, novo: string) => {
        const limpo = novo.replace(/[\r\n]+/g, " ")
        aplicar({ ...campos, habitos: { ...campos.habitos, [chave]: limpo } })
    }, [aplicar, campos])

    const habitosCampos = campos.habitos

    /* Open state for the collapse-on-paste trigger, derived from the serialised
       value so it is fresh on the same render the trigger arrives. */
    const dadosValue = React.useMemo(() => parseDadosBase(value), [value])
    const temIdentificacao = dadosValue.id.trim() !== ""
    const temHabitos = Object.values(dadosValue.habitos).some(v => String(v).trim() !== "")

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "4px", padding: "8px 0 12px 0" }}>
            <Bloco
                rotulo="Identificação"
                cor={COR_IDENTIFICACAO}
                colapsavel
                abertoInicial={temIdentificacao}
                forcarAbertura={expandirNaoVazios}
                forcarFechamento={recolherCampos}
                semBordaSuperior
                sempreVisivelChildren={
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 8px" }}>
                        {CAMPOS_ID.filter(c => c.sempreVisivel).map(campo => (
                            <div key={campo.chave} style={{ display: "flex", flexDirection: "column", gap: "3px", flex: campo.chave === "nome" ? "1 1 100%" : campo.chave === "idade" ? "0 0 auto" : campo.chave === "sexo" ? "0 1 74px" : campo.chave === "acs" ? "1 1 64px" : campo.largo ? "1 1 180px" : "0 1 118px", minWidth: campo.chave === "nome" ? "100%" : campo.chave === "idade" ? 0 : campo.chave === "sexo" ? "64px" : campo.chave === "acs" ? "56px" : "104px" }}>
                                <span style={estiloRotuloCampo}>{campo.rotulo}</span>
                                {campo.chave === "sexo" ? (
                                    <select
                                        data-campo={campo.chave}
                                        value={idCampos.sexo}
                                        onChange={handleSexo}
                                        style={estiloCampo}
                                    >
                                        <option value="">...</option>
                                        {OPCOES_SEXO.map(op => (
                                            <option key={op.valor} value={op.valor}>{op.rotulo}</option>
                                        ))}
                                    </select>
                                ) : campo.chave === "idade" ? (
                                    <div style={{ display: "flex", alignItems: "stretch", gap: "3px", minWidth: 0 }}>
                                        <input
                                            type="number"
                                            min="0"
                                            step="1"
                                            data-campo={campo.chave}
                                            value={idCampos.idade}
                                            onChange={handleChangeCampo}
                                            style={{ ...estiloCampo, fontWeight: 700, flex: "0 0 42px", width: "42px", minWidth: 0, paddingLeft: "6px", paddingRight: "4px" }}
                                        />
                                        <div role="group" aria-label="Unidade da idade" style={{ display: "flex", alignItems: "center", padding: "2px", borderRadius: "var(--radius-sm)", border: "1px solid var(--editor-border)", background: "var(--meta-bg)" }}>
                                            {([ ["D", "D"], ["M", "M"], ["A", "A"] ] as const).map(([unidade, label]) => (
                                                <button key={unidade} type="button" onClick={() => alterarUnidadeIdade(unidade)} aria-pressed={idCampos.idadeUnidade === unidade} title={unidade === "D" ? "Dias" : unidade === "M" ? "Meses" : "Anos"} style={{ width: "22px", height: "24px", display: "inline-flex", alignItems: "center", justifyContent: "center", border: "none", borderRadius: "calc(var(--radius-sm) - 2px)", background: idCampos.idadeUnidade === unidade ? DADO.rosa.suave : "transparent", color: idCampos.idadeUnidade === unidade ? COR_IDENTIFICACAO : "var(--meta-text)", fontSize: "var(--text-2xs)", fontWeight: idCampos.idadeUnidade === unidade ? 600 : 500, cursor: "pointer", padding: 0 }}>{label}</button>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <input
                                        data-campo={campo.chave}
                                        value={idCampos[campo.chave]}
                                        onChange={handleChangeCampo}
                                        style={campo.chave === "nome" ? { ...estiloCampo, fontWeight: 700 } : estiloCampo}
                                    />
                                )}
                            </div>
                        ))}
                    </div>
                }
            >
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 8px" }}>
                    {CAMPOS_ID.filter(c => !c.sempreVisivel).map(campo => (
                        <div key={campo.chave} style={{ display: "flex", flexDirection: "column", gap: "3px", flex: campo.largo ? "1 1 180px" : "0 1 118px", minWidth: "104px" }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: "20px" }}>
                                <span style={estiloRotuloCampo}>{campo.rotulo}</span>
                                <div style={{ display: "flex", alignItems: "center", gap: "2px" }}>
                                    {campo.chave === "residencia" ? (
                                        <button type="button" onClick={() => alterarIdCampo("residencia", idCampos.naturalidade)} title="Usar a naturalidade como residência" aria-label="Usar a naturalidade como residência" style={{ width: "40px", height: "40px", margin: "-10px -10px -10px 0", position: "relative", zIndex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", border: "none", borderRadius: "var(--radius-sm)", background: "transparent", color: "var(--meta-text)", cursor: "pointer", padding: 0 }}>
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 8h14M5 16h14"/></svg>
                                        </button>
                                    ) : null}
                                    {campo.chave === "composicao" || campo.chave === "ocupacao" ? (
                                        <BotaoNega onClick={() => alterarIdCampo(campo.chave, campo.chave === "composicao" ? INSERCOES_NEGA_DADOS_BASE.composicao : INSERCOES_NEGA_DADOS_BASE.ocupacao)} />
                                    ) : null}
                                </div>
                            </div>
                            {campo.chave === "estadoCivil" ? (
                                <select
                                    data-campo={campo.chave}
                                    value={idCampos.estadoCivil}
                                    onChange={handleEstadoCivil}
                                    style={estiloCampo}
                                >
                                    <option value="">Selecionar...</option>
                                    {OPCOES_ESTADO_CIVIL.map(op => (
                                        <option key={op} value={op}>{op}</option>
                                    ))}
                                </select>
                            ) : campo.chave === "escolaridade" ? (
                                <select
                                    data-campo={campo.chave}
                                    value={idCampos.escolaridade}
                                    onChange={handleEscolaridade}
                                    style={estiloCampo}
                                >
                                    <option value="">Selecionar...</option>
                                    {OPCOES_ESCOLARIDADE.map(op => (
                                        <option key={op} value={op}>{op}</option>
                                    ))}
                                </select>
                            ) : campo.chave === "residencia" ? (
                                <input data-campo={campo.chave} value={idCampos.residencia} onChange={handleChangeCampo} style={estiloCampo} />
                            ) : (
                                <input
                                    data-campo={campo.chave}
                                    value={idCampos[campo.chave]}
                                    onChange={handleChangeCampo}
                                    style={estiloCampo}
                                />
                            )}
                        </div>
                    ))}
                </div>
            </Bloco>

            <Bloco
                rotulo="Hábitos"
                cor={COR_HABITOS}
                colapsavel
                abertoInicial={temHabitos}
                forcarAbertura={expandirNaoVazios}
                forcarFechamento={recolherCampos}
                sempreVisivelChildren={
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                        {HABITOS_CAMPOS.filter(c => c.sempreVisivel && (idade === null || idade >= 15 || !["etilismo", "tabagismo"].includes(c.chave))).map(campo => (
                            <CampoRotulado key={campo.chave} rotulo={campo.rotulo} onNega={() => alterarHabito(campo.chave, NEGA)}>
                                <CaixaTextoAuto
                                    rows={1}
                                    data-campo={campo.chave}
                                    value={habitosCampos[campo.chave]}
                                    onChange={e => alterarHabito(campo.chave, e.target.value)}
                                    onKeyDown={handleHabitoKeyDown}
                                    style={estiloHabitoAuto}
                                />
                            </CampoRotulado>
                        ))}
                    </div>
                }
            >
                <SubGrupo rotulo="Outros hábitos">
                    {HABITOS_CAMPOS.filter(c => !c.sempreVisivel).map(campo => (
                        <CampoRotulado
                            key={campo.chave}
                            rotulo={campo.rotulo}
                            onNega={campo.chave in INSERCOES_NEGA_DADOS_BASE ? () => alterarHabito(campo.chave, INSERCOES_NEGA_DADOS_BASE[campo.chave as keyof typeof INSERCOES_NEGA_DADOS_BASE]) : undefined}
                        >
                            <CaixaTextoAuto
                                rows={1}
                                data-campo={campo.chave}
                                value={habitosCampos[campo.chave]}
                                onChange={e => alterarHabito(campo.chave, e.target.value)}
                                onKeyDown={handleHabitoKeyDown}
                                style={estiloHabitoAuto}
                            />
                        </CampoRotulado>
                    ))}
                </SubGrupo>
            </Bloco>
        </div>
    )
}

/* ── Medicamentos (seção própria) ────────────────────────────────────── */

export function MedicamentosForm({ value, onChange }: { value: string; onChange: (v: string) => void }) {
    const [campos, setCampos] = React.useState<Medicamentos>(MEDICAMENTOS_VAZIO)
    const emitidoRef = React.useRef<string | null>(null)

    React.useEffect(() => {
        if (emitidoRef.current === value) return
        emitidoRef.current = value
        setCampos(parseMedicamentos(value))
    }, [value])

    const alterarMedicamento = React.useCallback((chave: keyof Medicamentos, novo: string) => {
        const proximo = { ...campos, [chave]: novo }
        setCampos(proximo)
        const texto = compositarMedicamentos(proximo)
        emitidoRef.current = texto
        onChange(texto)
    }, [onChange, campos])

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "8px 0 12px 0" }}>
            {MEDICAMENTOS_CAMPOS.map(campo => {
                if (!campo.multilinha) {
                    return (
                        <CampoRotulado key={campo.chave} rotulo={campo.rotulo} onNega={() => alterarMedicamento(campo.chave, NEGA)}>
                            <input
                                data-campo={campo.chave}
                                value={campos[campo.chave]}
                                onChange={e => alterarMedicamento(campo.chave, e.target.value)}
                                style={estiloCampo}
                            />
                        </CampoRotulado>
                    )
                }
                return (
                    <CampoRotulado key={campo.chave} rotulo={campo.rotulo} onNega={() => alterarMedicamento(campo.chave, NEGA)}>
                        <CaixaParagrafos
                            dados={dadosCampo(campo.chave)}
                            value={campos[campo.chave]}
                            onChange={valor => alterarMedicamento(campo.chave, valor)}
                        />
                    </CampoRotulado>
                )
            })}
        </div>
    )
}

/* ── Lista de Condições (Ativas + Antecedentes) ───────────────────────── */

export interface ListaProblemasFormProps {
    value: string
    onChange: (v: string) => void
    onSendToAssessment: (texto: string) => void
    sexo?: string
    idade?: number | null
    expandirNaoVazios?: number
    recolherCampos?: number
}

export function ListaProblemasForm({ value, onChange, onSendToAssessment, sexo, idade = null, expandirNaoVazios, recolherCampos }: ListaProblemasFormProps) {
    const [campos, setCampos] = React.useState<ListaProblemas>(LISTA_PROBLEMAS_VAZIO)
    const emitidoRef = React.useRef<string | null>(null)

    React.useEffect(() => {
        if (emitidoRef.current === value) return
        emitidoRef.current = value
        setCampos(parseListaProblemas(value))
    }, [value])

    const aplicar = React.useCallback((proximo: ListaProblemas) => {
        setCampos(proximo)
        const linha = compositarListaProblemas(proximo)
        emitidoRef.current = linha
        onChange(linha)
    }, [onChange])

    const alterar = React.useCallback((novo: string) => {
        aplicar({ ...campos, texto: novo })
    }, [aplicar, campos])

    const alterarAntecedente = React.useCallback((chave: keyof Antecedentes, novo: string) => {
        aplicar({ ...campos, antecedentes: { ...campos.antecedentes, [chave]: novo } })
        if (chave === "dum") broadcastFieldSync("dados_base", { dum: novo }, true)
    }, [aplicar, campos])

    React.useEffect(() => listenFieldSync(({ source, values }) => {
        if (source !== "prenatal" || values.dum === undefined) return
        if (campos.antecedentes.dum === values.dum) return
        aplicar({ ...campos, antecedentes: { ...campos.antecedentes, dum: values.dum } })
    }), [aplicar, campos])

    const initialDum = React.useRef(parseListaProblemas(value).antecedentes.dum)
    React.useEffect(() => {
        const dum = initialDum.current
        if (dum) broadcastFieldSync("dados_base", { dum }, true)
    }, [])

    const antecedentesCampos = campos.antecedentes
    const temAntecedentesValor = Object.values(antecedentesCampos).some(v => String(v).trim() !== "")

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "4px", padding: "8px 0 12px 0" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: "20px" }}>
                <span style={estiloRotuloCampo}>Ativas</span>
                <BotaoNega onClick={() => alterar(NEGA)} />
            </div>
            <CaixaParagrafos
                dados={{ "data-categoria": "texto" }}
                value={campos.texto}
                onChange={alterar}
            />
            <button
                type="button"
                onClick={() => onSendToAssessment(campos.texto)}
                disabled={!campos.texto.trim()}
                style={{ alignSelf: "flex-end", display: "inline-flex", alignItems: "center", gap: "6px", minHeight: "40px", border: "1px solid var(--warn-line)", borderRadius: "var(--radius-sm)", padding: "6px 12px", background: "var(--warn-soft)", color: "var(--warn)", fontSize: "var(--text-sm)", fontWeight: 600, fontFamily: 'var(--font-sans)', cursor: campos.texto.trim() ? "pointer" : "default", opacity: campos.texto.trim() ? 1 : 0.45 }}
            >
                Avaliação
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>
            </button>

            <Bloco
                rotulo="Antecedentes"
                cor={COR_ANTECEDENTES}
                colapsavel
                abertoInicial={temAntecedentesValor}
                forcarAbertura={expandirNaoVazios}
                forcarFechamento={recolherCampos}
                sempreVisivelChildren={sexo === "F" && (idade === null || idade >= 15) ? (
                    <CampoRotulado rotulo="DUM">
                        <input
                            data-campo="dum"
                            type="date"
                            value={antecedentesCampos.dum}
                            onChange={e => alterarAntecedente("dum", e.target.value)}
                            style={estiloCampo}
                        />
                    </CampoRotulado>
                ) : null}
            >
                <SubGrupo rotulo="Pessoais">
                    {ANTECEDENTES_CAMPOS.map(campo => {
                        if (!campo.multilinha) {
                            return (
                                <CampoRotulado
                                    key={campo.chave}
                                    rotulo={campo.rotulo}
                                    onCheck={campo.chave === "vacinacao" ? () => alterarAntecedente(campo.chave, "Atualizada") : undefined}
                                >
                                    <input
                                        data-campo={campo.chave}
                                        value={antecedentesCampos[campo.chave]}
                                        onChange={e => alterarAntecedente(campo.chave, e.target.value)}
                                        style={estiloCampo}
                                    />
                                </CampoRotulado>
                            )
                        }
                        return (
                            <CampoRotulado key={campo.chave} rotulo={campo.rotulo} onNega={campo.chave === "hospitalar" ? () => alterarAntecedente(campo.chave, NEGA) : undefined}>
                                <CaixaParagrafos
                                    dados={dadosCampo(campo.chave)}
                                    value={antecedentesCampos[campo.chave]}
                                    onChange={valor => alterarAntecedente(campo.chave, valor)}
                                />
                            </CampoRotulado>
                        )
                    })}
                    {sexo === "F" && (
                        <>
                            <CampoRotulado rotulo="Obstétrico">
                                <CaixaParagrafos
                                    dados={{ "data-campo": "obstetrico" }}
                                    value={antecedentesCampos.obstetrico}
                                    onChange={valor => alterarAntecedente("obstetrico", valor)}
                                />
                            </CampoRotulado>
                        </>
                    )}
                </SubGrupo>
                <CampoRotulado rotulo="Familiares" onNega={() => alterarAntecedente("familiares", NEGA)}>
                    <CaixaParagrafos
                        dados={{ "data-campo": "familiares" }}
                        value={antecedentesCampos.familiares}
                        onChange={valor => alterarAntecedente("familiares", valor)}
                    />
                </CampoRotulado>
            </Bloco>
        </div>
    )
}
