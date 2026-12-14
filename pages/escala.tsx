import Head from "next/head"
import EscalaUI from "../components/ui/escala_ui"

export default function EscalaPage() {
    return (
        <>
            <Head>
                <title>Escala — MFC-CE</title>
                <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
            </Head>
            <EscalaUI />
        </>
    )
}
