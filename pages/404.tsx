import * as React from "react"
import Head from "next/head"
import { useRouter } from "next/router"

export default function NotFoundRedirect() {
  const router = useRouter()

  React.useEffect(() => {
    void router.replace("/")
  }, [router])

  return (
    <>
      <Head>
        <meta name="robots" content="noindex" />
        <title>Redirecionando…</title>
      </Head>
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "var(--font-sans)", color: "var(--text-muted)", background: "var(--canvas)" }}>
        <p style={{ margin: 0, fontSize: 14 }}>Redirecionando…</p>
      </main>
    </>
  )
}
