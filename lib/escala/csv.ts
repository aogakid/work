/* ── csv.ts ────────────────────────────────────────────────────────────
   Exportação CSV compatível com Excel PT-BR (UTF-8 com BOM e ponto e
   vírgula como separador).
   ──────────────────────────────────────────────────────────────────── */

function escaparCelulaCsv(valor: string): string {
    const texto = valor.replace(/\r?\n/g, " ").trim()
    if (texto.includes(";") || texto.includes('"') || texto.includes(",")) {
        return `"${texto.replace(/"/g, '""')}"`
    }
    return texto
}

export function exportarCsv(nomeArquivo: string, cabecalhos: string[], linhas: string[][]): void {
    if (typeof window === "undefined" || typeof document === "undefined") return
    const conteudo = [
        cabecalhos.map(escaparCelulaCsv).join(";"),
        ...linhas.map((linha) => linha.map((celula) => escaparCelulaCsv(celula)).join(";")),
    ].join("\r\n")
    const blob = new Blob([`\uFEFF${conteudo}`], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.setAttribute("href", url)
    link.setAttribute("download", nomeArquivo.endsWith(".csv") ? nomeArquivo : `${nomeArquivo}.csv`)
    link.style.display = "none"
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
