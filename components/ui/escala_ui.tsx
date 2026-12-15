import * as React from "react"
import { useEffect, useState } from "react"
import { useEscala } from "../../lib/escala/estado"
import { inconsistenciasGlobais } from "../../lib/escala/consultas"
import { compararMeses } from "../../lib/escala/tipos"
import { entrarComUsuario, perfilAtual, reivindicarCoordenacao, sairEscala, type PerfilEscala } from "../../lib/escala/supabase"
import { ESTILOS_ESCALA } from "../escala/estilos"
import { Aviso, Vazio } from "../escala/comum"
import PainelResidente, { type AbaResidente } from "../escala/painel-residente"
import PainelCoordenacao, { type AbaCoordenacao } from "../escala/painel-coordenacao"

type Papel = "residente" | "coordenacao"

const ABAS_RESIDENTE: { id: AbaResidente; rotulo: string }[] = [
    { id: "minha-escala", rotulo: "Minha escala" },
    { id: "opcoes", rotulo: "Encontrar opções" },
    { id: "visao-geral", rotulo: "Visão geral" },
]

const ABAS_COORDENACAO: { id: AbaCoordenacao; rotulo: string }[] = [
    { id: "nao-alocados", rotulo: "Não alocados" },
    { id: "inconsistencias", rotulo: "Inconsistências" },
    { id: "trocas", rotulo: "Trocas" },
    { id: "ambulatorios", rotulo: "Ambulatórios" },
    { id: "externos", rotulo: "Externos" },
    { id: "catalogo", rotulo: "Catálogo" },
    { id: "registro", rotulo: "Residentes" },
    { id: "controle", rotulo: "Controle" },
    { id: "auditoria", rotulo: "Auditoria" },
]


function AcessoCoordenacao({ onLiberar }: { onLiberar: () => void }) {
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
            setCarregando(false)
            setPodeAssumir(true)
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
                <h2 className="escala-secao-titulo">Coordenação</h2>
                <label className="escala-campo-grupo">
                    <span className="escala-campo-rotulo">Usuário</span>
                    <input className="escala-campo" type="text" autoComplete="username" value={usuario} onChange={(evento) => setUsuario(evento.target.value)} autoFocus />
                </label>
                <label className="escala-campo-grupo">
                    <span className="escala-campo-rotulo">Senha</span>
                    <input className="escala-campo" type="password" autoComplete="current-password" value={senha} onChange={(evento) => setSenha(evento.target.value)} />
                </label>
                {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
                {podeAssumir ? (
                    <>
                        <Aviso tom="neutro">Esta conta ainda não é da coordenação. Assumir concede acesso total à gestão da escala.</Aviso>
                        <button type="button" className="escala-botao escala-botao-primario" disabled={carregando} onClick={assumir}>
                            {carregando ? "Assumindo..." : "Assumir coordenação"}
                        </button>
                    </>
                ) : null}
                <button type="submit" className="escala-botao escala-botao-primario" disabled={!podeEnviar}>
                    {carregando ? "Entrando..." : "Entrar"}
                </button>
            </form>
        </section>
    )
}

export default function EscalaUI() {
    const { acervo, acoes, carregandoFonte, avisoFonte, recarregar } = useEscala()
    const [papel, setPapel] = useState<Papel>("residente")
    const [acessoLiberado, setAcessoLiberado] = useState(false)
    const [coordenador, setCoordenador] = useState<PerfilEscala | null>(null)
    const [residenteId, setResidenteId] = useState("")
    const [mesId, setMesId] = useState("")
    const [abaResidente, setAbaResidente] = useState<AbaResidente>("minha-escala")
    const [abaCoordenacao, setAbaCoordenacao] = useState<AbaCoordenacao>("nao-alocados")

    const meses = acervo.meses.slice().sort(compararMeses)
    const agora = new Date()
    const mesPadrao = meses.find((mes) => mes.ano === agora.getFullYear() && mes.mes === agora.getMonth() + 1)
        || meses.find((mes) => mes.ano > agora.getFullYear() || (mes.ano === agora.getFullYear() && mes.mes > agora.getMonth() + 1))
        || meses[meses.length - 1]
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

    const definirPapel = (novo: Papel) => setPapel(novo)
    const comoResidente = () => definirPapel("residente")
    const comoCoordenacao = () => definirPapel("coordenacao")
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
        setPapel("residente")
        recarregar()
    }

    const trocarResidente = (id: string) => setResidenteId(id)
    const trocarMes = (id: string) => setMesId(id)
    const trocarAbaResidente = (aba: AbaResidente) => setAbaResidente(aba)
    const trocarAbaCoordenacao = (aba: AbaCoordenacao) => setAbaCoordenacao(aba)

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
                    <div className="escala-papel" role="group" aria-label="Perfil de acesso">
                        <button type="button" className="escala-papel-botao" aria-pressed={papel === "residente"} onClick={comoResidente}>
                            Residente
                        </button>
                        <button type="button" className="escala-papel-botao" aria-pressed={papel === "coordenacao"} onClick={comoCoordenacao}>
                            Coordenação
                        </button>
                    </div>
                    {coordenador && papel === "coordenacao" ? (
                        <button type="button" className="escala-botao escala-botao-fantasma escala-botao-pequeno" onClick={sair}>
                            Sair
                        </button>
                    ) : null}
                </div>
            </header>

            {avisoFonte ? <Aviso tom="erro">{avisoFonte}</Aviso> : null}

            {carregandoFonte ? (
                <Vazio titulo="Carregando escala" texto="Buscando os dados no Supabase..." />
            ) : null}

            {semDados ? (
                <section>
                    <Vazio
                        titulo={avisoFonte ? "Escala indisponível" : "Nenhum mês no Supabase"}
                        texto={avisoFonte ? "Tente novamente quando a conexão com o Supabase estiver disponível." : "Nenhum mês está disponível no banco de dados."}
                    />
                    {avisoFonte ? <button type="button" className="escala-botao escala-botao-primario" onClick={recarregar}>Tentar novamente</button> : null}
                </section>
            ) : null}

            {!carregandoFonte && !semDados && papel === "residente" ? (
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

            {!carregandoFonte && !semDados && papel === "coordenacao" && !acessoLiberado ? (
                <AcessoCoordenacao onLiberar={liberarAcesso} />
            ) : null}

            {!carregandoFonte && !semDados && papel === "coordenacao" && acessoLiberado ? (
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
                    <PainelCoordenacao
                        acervo={acervo}
                        mesId={mesEfetivo}
                        setMesId={trocarMes}
                        aba={abaCoordenacao}
                        setAba={trocarAbaCoordenacao}
                        acoes={acoes}
                    />
                </>
            ) : null}

        </div>
    )
}
