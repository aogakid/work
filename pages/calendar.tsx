import Head from "next/head"
import CalendarUI from "../components/ui/calendar_ui"

export default function CalendarPage() {
    return (
        <>
            <Head>
                <title>Agenda — aoga</title>
                <meta name="description" content="Agenda de atendimentos." />
                <meta property="og:title" content="Agenda — aoga" />
                <meta property="og:description" content="Agenda de atendimentos." />
                <meta property="og:type" content="website" />
                <meta property="og:url" content="https://aoga.com.br/calendar" />
            </Head>
            <CalendarUI />
        </>
    )
}
