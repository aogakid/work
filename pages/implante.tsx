import Head from "next/head"
import ImplanonUI from "../components/ui/implanon_ui"

export default function ImplanonPage() {
    return (
        <>
            <Head>
                <title>Implante contraceptivo (Implanon) — aoga</title>
                <meta name="description" content="Ferramenta de registro do implante contraceptivo subdérmico (Implanon) para a APS." />
                <meta property="og:title" content="Implante contraceptivo (Implanon) — aoga" />
                <meta property="og:description" content="Ferramenta de registro do implante contraceptivo subdérmico (Implanon) para a APS." />
                <meta property="og:type" content="website" />
                <meta property="og:url" content="https://aoga.com.br/implante" />
            </Head>
            <ImplanonUI />
        </>
    )
}
