/* Miniatura pré-gerada da primeira página de um PDF de impressos/orientações.
   A grade serve o WebP de `public/contents/thumbs/` (gerado no prebuild por
   scripts/gerar-miniaturas.mjs) em vez de baixar o PDF inteiro e renderizar
   com pdf.js no navegador. Abrir/imprimir continua usando o PDF original. */
export function caminhoMiniatura(arquivoPdf: string): string {
    return arquivoPdf
        .replace(/^\/contents\//, "/contents/thumbs/")
        .replace(/\.pdf$/i, ".webp")
}
