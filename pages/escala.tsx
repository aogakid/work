import Head from "next/head"
import EscalaUI from "../components/ui/escala_ui"

export default function EscalaPage() {
    return (
        <>
            <Head>
                <title>Escala — MFC-CE</title>
                <meta name="description" content="Escala de ambulatórios da residência de Medicina de Família e Comunidade do Ceará (MFC-CE)." />
                <meta property="og:title" content="Escala — MFC-CE" />
                <meta property="og:description" content="Escala de ambulatórios da residência de Medicina de Família e Comunidade do Ceará (MFC-CE)." />
                <meta property="og:type" content="website" />
                <meta property="og:url" content="https://aoga.com.br/escala" />
                {/* Zoom desativado de propósito: uso como web app (ver _document). */}
                <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
            </Head>
            <EscalaUI />
        </>
    )
}
