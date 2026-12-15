import * as React from "react"
import { useEffect, useState } from "react"
import { useEscala } from "../../lib/escala/estado"
import { inconsistenciasGlobais } from "../../lib/escala/consultas"
import { anoResidencia, compararMeses, mesNaJanela, nomeResidenteLista } from "../../lib/escala/tipos"
import { entrarComUsuario, perfilAtual, sairEscala, type PerfilEscala } from "../../lib/escala/supabase"
import { ESTILOS_ESCALA } from "../escala/estilos"
import { Aviso, Vazio } from "../escala/comum"
import PainelResidente, { type AbaResidente } from "../escala/painel-residente"
import PainelCoordenacao, { type AbaCoordenacao } from "../escala/painel-coordenacao"

type Modo = "residente" | "coordenacao"
type AbaCoordUi = AbaCoordenacao | "visao-residente"

const ABAS_RESIDENTE: { id: AbaResidente; rotulo: string }[] = [
    { id: "minha-escala", rotulo: "Minha escala" },
    { id: "opcoes", rotulo: "Encontrar opções" },
    { id: "visao-geral", rotulo: "Visão geral" },
    { id: "controle", rotulo: "Requisitos" },
]

const ABAS_COORDENACAO: { id: AbaCoordUi; rotulo: string }[] = [
    { id: "pendencias", rotulo: "Pendências" },
    { id: "ambulatorios", rotulo: "Ambulatórios" },
    { id: "trocas", rotulo: "Trocas" },
    { id: "catalogo", rotulo: "Catálogo" },
    { id: "registro", rotulo: "Residentes" },
    { id: "visao-residente", rotulo: "Por residente" },
    { id: "controle", rotulo: "Controle" },
    { id: "nao-alocados", rotulo: "Não alocados" },
    { id: "inconsistencias", rotulo: "Inconsistências" },
    { id: "auditoria", rotulo: "Auditoria" },
]

function SeletorEntrada({ onEscolher }: { onEscolher: (modo: Modo) => void }) {
    return (
        <section className="escala-acesso escala-acesso-simples" aria-label="Escolha de perfil">
            <div className="escala-acesso-cartao">
                <h2 className="escala-secao-titulo">Entrar na escala</h2>
                <div className="escala-grade-2">
                    <button type="button" className="escala-cartao escala-cartao-destaque" onClick={() => onEscolher("residente")} style={{ textAlign: "left", cursor: "pointer" }}>
                        <h3 className="escala-cartao-titulo">Sou residente</h3>
                    </button>
                    <button type="button" className="escala-cartao" onClick={() => onEscolher("coordenacao")} style={{ textAlign: "left", cursor: "pointer" }}>
                        <h3 className="escala-cartao-titulo">Sou coordenador</h3>
                    </button>
                </div>
            </div>
        </section>
    )
}

function AcessoResidente({ residentes, residenteId, onSelecionar, onEntrar, onVoltar }: {
    residentes: import("../../lib/escala/tipos").Residente[]
    residenteId: string
    onSelecionar: (id: string) => void
    onEntrar: () => void
    onVoltar: () => void
}) {
    const ativos = residentes.filter((r) => r.cohort === "R1" || r.cohort === "R2" || r.cohort === "R3").slice().sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"))
    return (
        <section className="escala-acesso escala-acesso-simples" aria-label="Acesso do residente">
            <div className="escala-acesso-cartao">
                <h2 className="escala-secao-titulo">Sou residente</h2>
                <label className="escala-campo-grupo">
                    <span className="escala-campo-rotulo">Quem é você?</span>
                    <select className="escala-campo" value={residenteId} onChange={(evento) => onSelecionar(evento.target.value)} autoFocus>
                        <option value="">Selecione seu nome</option>
                        {ativos.map((item) => (
                            <option key={item.id} value={item.id}>{nomeResidenteLista(item, ativos)}</option>
                        ))}
                    </select>
                </label>
                <div className="escala-linha">
                    <button type="button" className="escala-botao" onClick={onVoltar}>Voltar</button>
                    <button type="button" className="escala-botao escala-botao-primario" onClick={onEntrar} disabled={!residenteId}>Entrar</button>
                </div>
            </div>
        </section>
    )
}

function AcessoCoordenacao({ onLiberar, onVoltar }: { onLiberar: () => void; onVoltar: () => void }) {
    const [usuario, setUsuario] = useState("")
    const [senha, setSenha] = useState("")
    const [erro, setErro] = useState("")
    const [carregando, setCarregando] = useState(false)
    const [podeAssumir, setPodeAssumir] = useState(false)

    const podeEnviar = Boolean(usuario.trim() && senha.trim()) && !carregando

    async function entrar() {
        setErro("")
        setCarregando(true)
        try {
            const falha = await entrarComUsuario(usuario, senha)
            if (falha) {
                setErro(falha)
                setCarregando(false)
                return
            }
            const perfil = await perfilAtual()
            if (perfil && perfil.role === "coordinator") {
                setCarregando(false)
                onLiberar()
                return
            }
            const assumiu = await reivindicarCoordenacao()
            setCarregando(false)
            if (assumiu) {
                onLiberar()
                return
            }
            setErro("Esta conta não tem acesso de coordenação.")
        } catch {
            setCarregando(false)
            setErro("Não foi possível entrar. Tente novamente.")
        }
    }

    async function assumir() {
        setCarregando(true)
        const assumiu = await reivindicarCoordenacao()
        setCarregando(false)
        if (assumiu) { onLiberar(); return }
        setPodeAssumir(false)
        setErro("Não foi possível assumir a coordenação com esta conta.")
    }

    function aoEnviar(evento: React.FormEvent<HTMLFormElement>) {
        evento.preventDefault()
        entrar()
    }

    return (
        <section className="escala-acesso escala-acesso-simples" aria-label="Acesso da coordenação">
            <form className="escala-acesso-cartao" onSubmit={aoEnviar}>
                <h2 className="escala-secao-titulo">Sou coordenador</h2>
                <label className="escala-campo-grupo">
                    <span className="escala-campo-rotulo">Usuário</span>
                    <input className="escala-campo" type="text" autoComplete="username" value={usuario} onChange={(evento) => setUsuario(evento.target.value)} autoFocus />
                </label>
                <label className="escala-campo-grupo">
                    <span className="escala-campo-rotulo">Senha</span>
                    <input className="escala-campo" type="password" autoComplete="current-password" value={senha} onChange={(evento) => setSenha(evento.target.value)} />
                </label>
                {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
                <button type="submit" className="escala-botao escala-botao-primario" disabled={!podeEnviar}>
                    {carregando ? "Entrando..." : "Entrar"}
                </button>
            </form>
        </section>
    )
}

export default function EscalaUI() {
    const { acervo, acoes, carregandoFonte, recarregando, avisoFonte, falhas, dispensarFalha, limparFalhas, recarregar } = useEscala()
    const [modo, setModo] = useState<Modo | null>(null)
    const [acessoLiberado, setAcessoLiberado] = useState(false)
    const [residenteConfirmado, setResidenteConfirmado] = useState(false)
    const [coordenador, setCoordenador] = useState<PerfilEscala | null>(null)
    const [residenteId, setResidenteId] = useState("")
    const [mesId, setMesId] = useState("")
    const [abaResidente, setAbaResidente] = useState<AbaResidente>("minha-escala")
    const [abaCoordenacao, setAbaCoordenacao] = useState<AbaCoordUi>("pendencias")

    const meses = acervo.meses.slice().sort(compararMeses)
    const mesPadrao = meses.find((mes) => mes.ano === 2026 && mes.mes === 12) || meses[0]
    const mesEfetivo = acervo.meses.find((mes) => mes.id === mesId)?.id || (mesPadrao ? mesPadrao.id : "")

    const residenteEfetivo = acervo.residentes.find((residente) => residente.id === residenteId)?.id || ""

    useEffect(() => {
        const params = new URLSearchParams(window.location.search)
        const papelUrl = params.get("papel")
        if (papelUrl === "coordenacao" || papelUrl === "residente") setPapel(papelUrl)
        const abaR = params.get("aba")
        if (ABAS_RESIDENTE.some((a) => a.id === abaR)) setAbaResidente(abaR as AbaResidente)
        if (ABAS_COORDENACAO.some((a) => a.id === abaR)) setAbaCoordenacao(abaR as AbaCoordenacao)
        const mesUrl = params.get("mes"); if (mesUrl) setMesId(mesUrl)
        const residenteUrl = params.get("residente") || window.localStorage.getItem("escala-residente") || ""
        if (residenteUrl) setResidenteId(residenteUrl)
    }, [])

    useEffect(() => {
        const params = new URLSearchParams(window.location.search)
        params.set("papel", papel)
        params.set("aba", papel === "residente" ? abaResidente : abaCoordenacao)
        if (mesEfetivo) params.set("mes", mesEfetivo)
        if (residenteEfetivo) { params.set("residente", residenteEfetivo); window.localStorage.setItem("escala-residente", residenteEfetivo) }
        window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`)
    }, [papel, abaResidente, abaCoordenacao, mesEfetivo, residenteEfetivo])

    useEffect(() => {
        let ativo = true
        perfilAtual().then((perfil) => {
            if (!ativo || !perfil) return
            if (perfil.role === "coordinator") {
                setCoordenador(perfil)
                setAcessoLiberado(true)
            }
        })
        return () => {
            ativo = false
        }
    }, [])

    const liberarAcesso = () => {
        perfilAtual().then((perfil) => {
            if (perfil && perfil.role === "coordinator") setCoordenador(perfil)
        })
        setAcessoLiberado(true)
        recarregar()
    }
    async function sair() {
        await sairEscala()
        setCoordenador(null)
        setAcessoLiberado(false)
        setModo(null)
        setAbaCoordenacao("pendencias")
        setResidenteConfirmado(false)
        setResidenteId("")
        setAbaResidente("minha-escala")
        recarregar()
    }
    function sairResidente() {
        setResidenteConfirmado(false)
        setResidenteId("")
        setModo(null)
        setAbaResidente("minha-escala")
    }

    const trocarResidente = (id: string) => setResidenteId(id)
    const trocarMes = (id: string) => setMesId(id)
    const trocarAbaResidente = (aba: AbaResidente) => setAbaResidente(aba)
    const recarregarEDescartar = () => {
        limparFalhas()
        recarregar()
    }

    const verResidente = (id: string) => {
        setResidenteId(id)
        setAbaResidente("minha-escala")
        setAbaCoordenacao("visao-residente")
    }

    const trocarAbaCoordenacao = (aba: AbaCoordUi) => {
        setAbaCoordenacao(aba)
        if (aba === "visao-residente") {
            setAbaResidente("minha-escala")
            if (!residenteId) {
                const primeiro = acervo.residentes.find((item) => item.ativo && (item.cohort === "R1" || item.cohort === "R2" || item.cohort === "R3"))
                if (primeiro) setResidenteId(primeiro.id)
            }
        }
    }

    const pendentes = acervo.pedidos.filter((pedido) => pedido.estado === "pending").length
    const totalInconsistencias = inconsistenciasGlobais(acervo).total

    const abasCoordenacao = ABAS_COORDENACAO.map((aba) => ({
        ...aba,
        rotulo: aba.id === "trocas" && pendentes > 0
            ? `${aba.rotulo} (${pendentes})`
            : aba.id === "inconsistencias" && totalInconsistencias > 0
                ? `${aba.rotulo} (${totalInconsistencias})`
                : aba.rotulo,
    }))

    const semDados = !carregandoFonte && meses.length === 0

    return (
        <div className="escala-app">
            <style dangerouslySetInnerHTML={{ __html: ESTILOS_ESCALA }} />

            <header className="escala-cabecalho">
                <div className="escala-marca">
                    <span className="escala-marca-kicker">MFC-CE · Residência em Medicina de Família e Comunidade</span>
                    <h1 className="escala-titulo">Escala ambulatorial</h1>
                </div>
                <div className="escala-cabecalho-acoes">
                    {modo === "residente" && residenteConfirmado ? (
                        <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={sairResidente}>
                            Trocar perfil
                        </button>
                        <button type="button" className="escala-papel-botao" aria-pressed={papel === "coordenacao"} onClick={comoCoordenacao}>
                            Coordenação
                        </button>
                    </div>
                    {coordenador ? (
                        <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={sair}>
                            Sair
                        </button>
                    ) : null}
                </div>
            </header>

            {avisoFonte ? <Aviso tom="erro">{avisoFonte}</Aviso> : null}

            {falhas.length > 0 ? (
                <Aviso tom="erro">
                    <div className="escala-linha">
                        <span>{falhas.length} alteraç{falhas.length === 1 ? "ão" : "ões"} não foi salva{falhas.length === 1 ? "" : "s"}.</span>
                        <button type="button" className="escala-botao escala-botao-pequeno" onClick={recarregarEDescartar}>Recarregar</button>
                        <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={limparFalhas}>Fechar</button>
                    </div>
                    <ul className="escala-lista-limpa">
                        {falhas.slice(0, 3).map((falha) => (
                            <li key={falha.id} className="escala-linha-pessoa">
                                <span>{falha.acao}{falha.detalhe ? ` · ${falha.detalhe}` : ""}</span>
                                <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => dispensarFalha(falha.id)}>Ignorar</button>
                            </li>
                        ))}
                    </ul>
                </Aviso>
            ) : null}

            {carregandoFonte ? (
                <div className="escala-carregando" role="status" aria-label="Carregando"><span /></div>
            ) : null}

            {recarregando && !carregandoFonte ? (
                <div className="escala-carregando escala-carregando-inline" role="status" aria-label="Atualizando"><span /></div>
            ) : null}

            {semDados ? (
                <section>
                    <Vazio titulo={avisoFonte ? "Escala indisponível" : "Sem meses cadastrados"} texto="" />
                    {avisoFonte ? <button type="button" className="escala-botao escala-botao-primario" onClick={recarregar}>Tentar novamente</button> : null}
                </section>
            ) : null}

            {!carregandoFonte && !semDados && modo === null ? (
                <SeletorEntrada onEscolher={setModo} />
            ) : null}

            {!carregandoFonte && !semDados && modo === "residente" && !residenteConfirmado ? (
                <AcessoResidente
                    residentes={acervo.residentes}
                    residenteId={residenteId}
                    onSelecionar={trocarResidente}
                    onEntrar={() => setResidenteConfirmado(true)}
                    onVoltar={() => { setModo(null); setResidenteId("") }}
                />
            ) : null}

            {!carregandoFonte && !semDados && modo === "residente" && residenteConfirmado ? (
                <>
                    <nav className="ui-tabs" aria-label="Seções do residente">
                        {ABAS_RESIDENTE.map((aba) => (
                            <button
                                key={aba.id}
                                type="button"
                                className="ui-tab"
                                aria-pressed={abaResidente === aba.id}
                                onClick={() => trocarAbaResidente(aba.id)}
                            >
                                {aba.rotulo}
                            </button>
                        ))}
                    </nav>
                    <PainelResidente
                        acervo={acervo}
                        residenteId={residenteEfetivo}
                        setResidenteId={trocarResidente}
                        mesId={mesEfetivo}
                        setMesId={trocarMes}
                        aba={abaResidente}
                        setAba={trocarAbaResidente}
                        acoes={acoes}
                    />
                </>
            ) : null}

            {!carregandoFonte && !semDados && modo === "coordenacao" && !acessoLiberado ? (
                <AcessoCoordenacao onLiberar={liberarAcesso} onVoltar={() => setModo(null)} />
            ) : null}

            {!carregandoFonte && !semDados && modo === "coordenacao" && acessoLiberado ? (
                <>
                    <nav className="ui-tabs escala-abas-grupos" aria-label="Seções da coordenação">
                        {abasCoordenacao.map((aba, indice) => (
                            <React.Fragment key={aba.id}>
                                {indice === 0 ? <span className="escala-aba-grupo-rotulo">Operação</span> : null}
                                {indice === 5 ? <span className="escala-aba-grupo-rotulo">Administração</span> : null}
                            <button
                                key={aba.id}
                                type="button"
                                className="ui-tab"
                                aria-pressed={abaCoordenacao === aba.id}
                                onClick={() => trocarAbaCoordenacao(aba.id)}
                            >
                                {aba.rotulo}
                            </button>
                            </React.Fragment>
                        ))}
                    </nav>
                    {abaCoordenacao === "visao-residente" ? (
                        <>
                            <nav className="ui-tabs" aria-label="Seções da ficha do residente">
                                {ABAS_RESIDENTE.map((aba) => (
                                    <button
                                        key={aba.id}
                                        type="button"
                                        className="ui-tab"
                                        aria-pressed={abaResidente === aba.id}
                                        onClick={() => trocarAbaResidente(aba.id)}
                                    >
                                        {aba.rotulo}
                                    </button>
                                ))}
                            </nav>
                            <PainelResidente
                                acervo={acervo}
                                residenteId={residenteEfetivo}
                                setResidenteId={trocarResidente}
                                mesId={mesEfetivo}
                                setMesId={trocarMes}
                                aba={abaResidente}
                                setAba={trocarAbaResidente}
                                acoes={acoes}
                                mostrarSeletor
                            />
                        </>
                    ) : (
                        <PainelCoordenacao
                            acervo={acervo}
                            mesId={mesEfetivo}
                            setMesId={trocarMes}
                            aba={abaCoordenacao}
                            setAba={trocarAbaCoordenacao}
                            acoes={acoes}
                            falhas={falhas}
                            onVerResidente={verResidente}
                        />
                    )}
                </>
            ) : null}

            <footer className="escala-secao escala-secao-plana" aria-label="Notas da escala">
                <hr className="escala-divisor" />
            </footer>
        </div>
    )
}
