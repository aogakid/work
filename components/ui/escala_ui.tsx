import * as React from "react"
import { useEffect, useState } from "react"
import { useEscala } from "../../lib/escala/estado"
import { inconsistenciasGlobais, normalizarBusca } from "../../lib/escala/consultas"
import { anoResidencia, compararMeses, nomeResidenteLista } from "../../lib/escala/tipos"
import { entrarComUsuario, perfilAtual, sairEscala, type PerfilEscala } from "../../lib/escala/supabase"
import { ESTILOS_ESCALA } from "../escala/estilos"
import { Aviso, Vazio } from "../escala/comum"
import PainelResidente, { VisaoGeral, type AbaResidente } from "../escala/painel-residente"
import { NavegadorMes } from "../escala/comum"
import type { AbaCoordenacao } from "../escala/painel-coordenacao"
import { Spinner } from "./spinner"

// Painel de coordenação só baixa pra quem entra como coordenador;
// residente (a maioria) não carrega esse código.
const PainelCoordenacao = React.lazy(() => import("../escala/painel-coordenacao"))

type Modo = "residente" | "coordenacao"
type AbaCoordUi = AbaCoordenacao | "visao-residente"

const ABAS_RESIDENTE: { id: AbaResidente; rotulo: string }[] = [
    { id: "minha-escala", rotulo: "Minha escala" },
    { id: "visao-geral", rotulo: "Tabela" },
    { id: "opcoes", rotulo: "Encontrar opções" },
    { id: "controle", rotulo: "Requisitos" },
]

const ABAS_COORDENACAO: { id: AbaCoordUi; rotulo: string }[] = [
    { id: "tabela", rotulo: "Tabela" },
    { id: "pendencias", rotulo: "Pendências" },
    { id: "ambulatorios", rotulo: "Ambulatórios" },
    { id: "registro", rotulo: "Residentes" },
    { id: "controle", rotulo: "Controle" },
    { id: "auditoria", rotulo: "Auditoria" },
]

function slugResidente(nome: string): string {
    const partes = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/\s+/).filter((parte) => parte && parte !== "de")
    return partes.length > 1 ? `${partes[0]}-${partes[partes.length - 1]}` : partes[0] || ""
}

function AcessoResidente({ residentes, residenteId, onSelecionar, onEntrar, onVoltar }: {
    residentes: import("../../lib/escala/tipos").Residente[]
    residenteId: string
    onSelecionar: (id: string) => void
    onEntrar: () => void
    onVoltar: () => void
}) {
    const [busca, setBusca] = useState("")
    const ativos = residentes.filter((r) => r.cohort === "R1" || r.cohort === "R2" || r.cohort === "R3").slice().sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR"))
    const termo = normalizarBusca(busca)
    const filtrados = ativos.filter((item) => normalizarBusca(`${item.nomeCompleto} ${item.cohort}`).includes(termo))

    function aoBuscar(valor: string) {
        setBusca(valor)
        const selecionado = ativos.find((item) => item.id === residenteId)
        if (selecionado && !normalizarBusca(`${selecionado.nomeCompleto} ${selecionado.cohort}`).includes(normalizarBusca(valor))) onSelecionar("")
    }

    function aoTeclarBusca(evento: React.KeyboardEvent<HTMLInputElement>) {
        if (evento.key === "Enter" && residenteId) onEntrar()
    }

    return (
        <section className="escala-acesso escala-acesso-simples" aria-label="Acesso do residente">
            <div className="escala-acesso-cartao">
                <h2 className="escala-secao-titulo">Sou residente</h2>
                <label className="escala-campo-grupo">
                    <span className="escala-campo-rotulo">Nome</span>
                    <input className="escala-campo" type="search" inputMode="search" autoComplete="off" placeholder="Buscar nome" value={busca} onChange={(evento) => aoBuscar(evento.target.value)} onKeyDown={aoTeclarBusca} autoFocus />
                </label>
                <label className="escala-campo-grupo">
                    <span className="escala-campo-rotulo">Residente</span>
                    <select className="escala-campo" value={residenteId} onChange={(evento) => onSelecionar(evento.target.value)}>
                        <option value="">Selecione</option>
                        {filtrados.map((item) => (
                            <option key={item.id} value={item.id}>{nomeResidenteLista(item, ativos)}</option>
                        ))}
                        {filtrados.length === 0 ? <option value="" disabled>Nenhum nome encontrado</option> : null}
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
            setCarregando(false)
            setErro("Esta conta não tem acesso de coordenação.")
        } catch {
            setCarregando(false)
            setErro("Não foi possível entrar. Tente novamente.")
        }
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
                <button type="button" className="escala-botao escala-botao-fantasma" onClick={onVoltar}>Voltar</button>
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
    const [abaCoordenacao, setAbaCoordenacao] = useState<AbaCoordUi>("tabela")
    const [abaOrigemFicha, setAbaOrigemFicha] = useState<AbaCoordUi | null>(null)

    const meses = acervo.meses.slice().sort(compararMeses)
    const agora = new Date()
    const mesPadrao = meses.find((mes) => mes.ano === agora.getFullYear() && mes.mes === agora.getMonth() + 1)
        || meses.find((mes) => mes.ano > agora.getFullYear() || (mes.ano === agora.getFullYear() && mes.mes > agora.getMonth() + 1))
        || meses[meses.length - 1]
    const mesEfetivo = acervo.meses.find((mes) => mes.id === mesId)?.id || (mesPadrao ? mesPadrao.id : "")

    const residenteEfetivo = acervo.residentes.find((residente) => residente.id === residenteId)?.id || ""

    useEffect(() => {
        const params = new URLSearchParams(window.location.search)
        const papelUrl = params.get("p") || params.get("papel")
        if (papelUrl === "coordenacao" || papelUrl === "residente") setModo(papelUrl)
        const abaR = params.get("a") || params.get("aba")
        if (ABAS_RESIDENTE.some((a) => a.id === abaR)) setAbaResidente(abaR as AbaResidente)
        if (ABAS_COORDENACAO.some((a) => a.id === abaR)) setAbaCoordenacao(abaR as AbaCoordUi)
    }, [])

    useEffect(() => {
        if (acervo.meses.length === 0) return
        const params = new URLSearchParams(window.location.search)
        const mesUrl = params.get("m") || params.get("mes") || ""
        const mes = acervo.meses.find((item) => item.id === mesUrl || `${item.ano}-${String(item.mes).padStart(2, "0")}` === mesUrl)
        if (mes) setMesId(mes.id)
        const residenteUrl = params.get("r") || params.get("residente") || window.localStorage.getItem("escala-residente") || ""
        const residente = acervo.residentes.find((item) => item.id === residenteUrl || item.codigo === residenteUrl || slugResidente(item.nomeCompleto) === residenteUrl)
        if (residente) setResidenteId(residente.id)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [acervo.meses.length, acervo.residentes.length])

    useEffect(() => {
        const params = new URLSearchParams()
        if (modo) params.set("p", modo)
        params.set("a", modo === "coordenacao" ? abaCoordenacao : abaResidente)
        const mes = acervo.meses.find((item) => item.id === mesEfetivo)
        if (mes) params.set("m", `${mes.ano}-${String(mes.mes).padStart(2, "0")}`)
        const residente = acervo.residentes.find((item) => item.id === residenteEfetivo)
        if (residente) { params.set("r", residente.codigo || slugResidente(residente.nomeCompleto)); window.localStorage.setItem("escala-residente", residente.id) }
        window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`)
    }, [modo, abaResidente, abaCoordenacao, mesEfetivo, residenteEfetivo, acervo.meses, acervo.residentes])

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

    useEffect(() => {
        const aoTeclar = (evento: KeyboardEvent) => {
            const cmdK = (evento.key === "k" || evento.key === "K") && (evento.metaKey || evento.ctrlKey) && !evento.altKey
            if (!cmdK) {
                if (evento.key !== "/" || evento.ctrlKey || evento.metaKey || evento.altKey) return
                const alvo = evento.target as HTMLElement | null
                if (alvo) {
                    const tag = alvo.tagName
                    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || alvo.isContentEditable) return
                }
            }
            const campos = document.querySelectorAll('input[data-escala-busca="true"]')
            if (campos.length === 0) return
            const campo = campos[campos.length - 1] as HTMLInputElement
            evento.preventDefault()
            campo.focus()
            campo.select()
        }
        window.addEventListener("keydown", aoTeclar)
        return () => {
            window.removeEventListener("keydown", aoTeclar)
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
        setAbaCoordenacao("tabela")
        setAbaOrigemFicha(null)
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
        if (abaCoordenacao !== "visao-residente") setAbaOrigemFicha(abaCoordenacao)
        setResidenteId(id)
        setAbaResidente("minha-escala")
        setAbaCoordenacao("visao-residente")
    }

    const abaOrigemEfetiva: AbaCoordUi = abaOrigemFicha && abaOrigemFicha !== "visao-residente" ? abaOrigemFicha : "registro"
    const rotuloAbaOrigem = ABAS_COORDENACAO.find((aba) => aba.id === abaOrigemEfetiva)?.rotulo || "Residentes"
    const voltarDaFicha = () => setAbaCoordenacao(abaOrigemEfetiva)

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
        rotulo: aba.id === "pendencias" && pendentes + totalInconsistencias > 0
            ? `${aba.rotulo} (${pendentes + totalInconsistencias})`
            : aba.rotulo,
    }))

    const semDados = !carregandoFonte && meses.length === 0
    const mesesJanela = meses.filter(anoResidencia)
    const mesVisao = acervo.meses.find((item) => item.id === mesEfetivo)
    const indiceMesVisao = mesVisao ? mesesJanela.findIndex((item) => item.id === mesVisao.id) : -1
    const abaLarga = (!carregandoFonte && !semDados) && (
        modo === null
        || (modo === "residente" && residenteConfirmado && abaResidente === "visao-geral")
        || (modo === "coordenacao" && acessoLiberado && (
            abaCoordenacao === "tabela"
            || abaCoordenacao === "ambulatorios"
            || abaCoordenacao === "catalogo"
            || abaCoordenacao === "registro"
            || abaCoordenacao === "controle"
            || (abaCoordenacao === "visao-residente" && abaResidente === "visao-geral")
        ))
    )

    const irMesAnteriorVisao = () => {
        const anterior = indiceMesVisao > 0 ? mesesJanela[indiceMesVisao - 1] : undefined
        if (anterior) setMesId(anterior.id)
    }
    const irMesProximoVisao = () => {
        const proximo = indiceMesVisao >= 0 ? mesesJanela[indiceMesVisao + 1] : undefined
        if (proximo) setMesId(proximo.id)
    }

    return (
        <div className={`escala-app${abaLarga ? " escala-app-larga" : ""}`}>
            <style dangerouslySetInnerHTML={{ __html: ESTILOS_ESCALA }} />

            <header className="escala-cabecalho">
                <div className="escala-marca">
                    <span className="escala-marca-kicker">MFC-CE</span>
                    <h1 className="escala-titulo">Escala ambulatorial</h1>
                </div>
                <div className="escala-cabecalho-acoes">
                    {modo === null && !carregandoFonte && !semDados ? (
                        <>
                            <button type="button" className="escala-botao escala-botao-suave escala-botao-pequeno" onClick={() => setModo("residente")}>
                                Sou residente
                            </button>
                            <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={() => setModo("coordenacao")}>
                                Sou coordenador
                            </button>
                        </>
                    ) : null}
                    {modo === "residente" && residenteConfirmado ? (
                        <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={sairResidente}>
                            Trocar perfil
                        </button>
                    ) : null}
                    {coordenador && modo === "coordenacao" ? (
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
                <>
                    {mesVisao ? (
                        <>
                            <section className="escala-secao escala-secao-plana escala-sticky-mes" aria-label="Mês da visão geral">
                                <NavegadorMes
                                    mes={mesVisao}
                                    meses={mesesJanela}
                                    onSelecionarMes={trocarMes}
                                    onAnterior={irMesAnteriorVisao}
                                    onProximo={irMesProximoVisao}
                                />
                            </section>
                            <VisaoGeral acervo={acervo} mesId={mesEfetivo} />
                        </>
                    ) : null}
                </>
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
                        {abasCoordenacao.map((aba) => (
                            <button
                                key={aba.id}
                                type="button"
                                className="ui-tab"
                                aria-pressed={abaCoordenacao === aba.id || (abaCoordenacao === "visao-residente" && aba.id === abaOrigemEfetiva)}
                                onClick={() => trocarAbaCoordenacao(aba.id)}
                            >
                                {aba.rotulo}
                            </button>
                        ))}
                    </nav>
                    {abaCoordenacao === "visao-residente" ? (
                        <>
                            <div className="escala-linha">
                                <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={voltarDaFicha}>
                                    ← Voltar para {rotuloAbaOrigem}
                                </button>
                            </div>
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
                        <React.Suspense fallback={<Spinner />}>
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
                        </React.Suspense>
                    )}
                </>
            ) : null}

        </div>
    )
}
