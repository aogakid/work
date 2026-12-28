#!/usr/bin/env node
/**
 * Gera as miniaturas WebP da primeira página dos PDFs de impressos/orientações
 * usando `pdfjs-dist` (já dependência do projeto) + `@napi-rs/canvas`
 * (optionalDependency já travada no yarn.lock pelo próprio pdfjs-dist).
 *
 * Roda automaticamente no `prebuild` (`npm run build` / `yarn build`) e também
 * pode ser chamado manualmente:
 *
 *   node scripts/gerar-miniaturas.mjs [--force]
 *
 * - Não regenera o que já existe e não está mais velho que o PDF (sem --force).
 * - Nunca quebra o build: se faltar @napi-rs/canvas ou um PDF falhar, avisa e
 *   segue (o app mantém fallback client-side com pdf.js).
 */
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTEUDOS = path.join(RAIZ, "public", "contents");
const DESTINO = path.join(CONTEUDOS, "thumbs");
const ORIGENS = [
  path.join(CONTEUDOS, "ferramentas"),
  path.join(CONTEUDOS, "orientacoes"),
];
const LARGURA = 372;
const QUALIDADE = 80;

async function listarPdfs(diretorio) {
  const encontrados = [];
  let entradas;
  try {
    entradas = await fs.readdir(diretorio, { withFileTypes: true });
  } catch (erro) {
    if (erro && erro.code === "ENOENT") return encontrados;
    throw erro;
  }

  for (const entrada of entradas) {
    const completo = path.join(diretorio, entrada.name);
    if (entrada.isDirectory()) {
      encontrados.push(...(await listarPdfs(completo)));
    } else if (entrada.isFile() && entrada.name.toLowerCase().endsWith(".pdf")) {
      encontrados.push(completo);
    }
  }
  return encontrados;
}

function caminhoDestino(pdf) {
  const relativo = path.relative(CONTEUDOS, pdf);
  return path.join(DESTINO, relativo.replace(/\.pdf$/i, ".webp"));
}

async function precisaGerar(pdf, destino, forcar) {
  if (forcar) return true;
  try {
    const [pdfStat, destStat] = await Promise.all([
      fs.stat(pdf),
      fs.stat(destino),
    ]);
    return destStat.size === 0 || destStat.mtimeMs < pdfStat.mtimeMs;
  } catch (erro) {
    if (erro && erro.code === "ENOENT") return true;
    throw erro;
  }
}

async function escreverAtomico(destino, conteudo) {
  await fs.mkdir(path.dirname(destino), { recursive: true });
  const temporario = `${destino}.${process.pid}.tmp`;
  try {
    await fs.writeFile(temporario, conteudo);
    await fs.rename(temporario, destino);
  } catch (erro) {
    await fs.unlink(temporario).catch(() => {});
    throw erro;
  }
}

async function gerarMiniatura({
  pdf,
  destino,
  pdfjs,
  createCanvas,
  standardFontDataUrl,
  cMapUrl,
}) {
  const dados = new Uint8Array(await fs.readFile(pdf));
  const loadingTask = pdfjs.getDocument({
    data: dados,
    standardFontDataUrl,
    cMapUrl,
    cMapPacked: true,
    useSystemFonts: false,
    isEvalSupported: false,
    verbosity: pdfjs.VerbosityLevel?.ERRORS ?? 0,
  });

  let documento = null;
  let pagina = null;
  let canvas = null;
  try {
    documento = await loadingTask.promise;
    pagina = await documento.getPage(1);

    const base = pagina.getViewport({ scale: 1 });
    if (!base.width || !base.height) {
      throw new Error(`dimensões inválidas (${base.width}x${base.height})`);
    }
    const viewport = pagina.getViewport({ scale: LARGURA / base.width });
    const largura = Math.max(1, Math.round(viewport.width));
    const altura = Math.max(1, Math.round(viewport.height));

    canvas = createCanvas(largura, altura);
    const contexto = canvas.getContext("2d");
    contexto.fillStyle = "#ffffff";
    contexto.fillRect(0, 0, largura, altura);

    await pagina.render({ canvasContext: contexto, viewport }).promise;
    const webp = await canvas.encode("webp", QUALIDADE);
    await escreverAtomico(destino, webp);
    return webp.byteLength;
  } finally {
    if (pagina) pagina.cleanup();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    if (documento) {
      await documento.destroy();
    } else {
      await loadingTask.destroy().catch(() => {});
    }
  }
}

async function carregarDependencias() {
  let pdfjs;
  let canvasMod;
  try {
    pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  } catch (erro) {
    console.warn(
      `[miniaturas] aviso: pdfjs-dist indisponível (${erro?.message ?? erro}); pulando geração (fallback pdf.js ativo).`
    );
    return null;
  }

  try {
    canvasMod = await import("@napi-rs/canvas");
  } catch (erro) {
    console.warn(
      `[miniaturas] aviso: @napi-rs/canvas indisponível (${erro?.message ?? erro}); pulando geração (fallback pdf.js ativo).`
    );
    return null;
  }

  if (typeof canvasMod.createCanvas !== "function") {
    console.warn(
      "[miniaturas] aviso: @napi-rs/canvas sem createCanvas; pulando geração (fallback pdf.js ativo)."
    );
    return null;
  }

  const require = createRequire(import.meta.url);
  const pdfjsDir = path.dirname(require.resolve("pdfjs-dist/package.json"));
  // Caminhos de sistema (não file://) porque NodeStandardFontDataFactory e
  // NodeCMapReaderFactory chamam fs.promises.readFile diretamente.
  const standardFontDataUrl = path.join(pdfjsDir, "standard_fonts") + path.sep;
  const cMapUrl = path.join(pdfjsDir, "cmaps") + path.sep;

  return {
    pdfjs,
    createCanvas: canvasMod.createCanvas,
    standardFontDataUrl,
    cMapUrl,
  };
}

async function main() {
  const inicio = Date.now();
  const forcar = process.argv.includes("--force");

  const pdfs = [];
  for (const origem of ORIGENS) {
    pdfs.push(...(await listarPdfs(origem)));
  }
  pdfs.sort((a, b) => a.localeCompare(b, "pt-BR"));

  if (pdfs.length === 0) {
    console.log("[miniaturas] nenhum PDF encontrado.");
    return;
  }

  const pendentes = [];
  let puladas = 0;
  let totalBytes = 0;

  for (const pdf of pdfs) {
    const destino = caminhoDestino(pdf);
    if (await precisaGerar(pdf, destino, forcar)) {
      pendentes.push({ pdf, destino });
    } else {
      puladas += 1;
      try {
        totalBytes += (await fs.stat(destino)).size;
      } catch {
        // Ignora erro ao somar tamanho de miniatura existente.
      }
    }
  }

  if (pendentes.length === 0) {
    console.log(
      `[miniaturas] 0 geradas, ${puladas} já atuais, total ${(totalBytes / 1024).toFixed(0)} KB (${Date.now() - inicio} ms)`
    );
    return;
  }

  const deps = await carregarDependencias();
  if (!deps) return;

  let geradas = 0;
  let falhas = 0;

  for (const { pdf, destino } of pendentes) {
    const relDestino = path.relative(RAIZ, destino);
    try {
      const bytes = await gerarMiniatura({ pdf, destino, ...deps });
      geradas += 1;
      totalBytes += bytes;
      console.log(`[miniaturas] gerada ${relDestino} (${(bytes / 1024).toFixed(1)} KB)`);
    } catch (erro) {
      falhas += 1;
      const relPdf = path.relative(RAIZ, pdf);
      console.warn(
        `[miniaturas] aviso: falha ao gerar ${relPdf} (${erro?.message ?? erro}); seguindo com fallback pdf.js.`
      );
    }
  }

  const sufixoFalhas = falhas > 0 ? `, ${falhas} falha(s)` : "";
  console.log(
    `[miniaturas] ${geradas} geradas, ${puladas} já atuais${sufixoFalhas}, total ${(totalBytes / 1024).toFixed(0)} KB (${Date.now() - inicio} ms)`
  );
}

main().catch((erro) => {
  console.warn(
    `[miniaturas] aviso: erro inesperado (${erro?.message ?? erro}); seguindo sem interromper o build.`
  );
});
