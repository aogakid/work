#!/usr/bin/env python3
"""Gera as miniaturas WebP da primeira página dos PDFs de impressos/orientações.

A grade NÃO renderiza mais o PDF inteiro no navegador (pdf.js): serve a
miniatura pré-gerada em public/contents/thumbs/<mesmo caminho>.webp
(372px de largura = 2x o card, pra retina). Rodar ao adicionar/trocar um PDF:

    python3 scripts/gerar-miniaturas.py [--force]

Requer pdftoppm (poppler) e Pillow com suporte a WebP.
Sem --force, só gera as que faltam ou estão mais velhas que o PDF.
"""
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
CONTEUDOS = RAIZ / "public" / "contents"
DESTINO = CONTEUDOS / "thumbs"
ORIGENS = [CONTEUDOS / "ferramentas", CONTEUDOS / "orientacoes"]
LARGURA = 372
QUALIDADE = 80


def gerar(pdf: Path, destino: Path) -> None:
    destino.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        prefixo = str(Path(tmp) / "pagina")
        subprocess.run(
            ["pdftoppm", "-f", "1", "-l", "1", "-png",
             "-scale-to-x", str(LARGURA), "-scale-to-y", "-1",
             str(pdf), prefixo],
            check=True, capture_output=True,
        )
        png = next(Path(tmp).glob("pagina*.png"))
        with Image.open(png) as imagem:
            fundo = Image.new("RGB", imagem.size, "white")
            if imagem.mode in ("RGBA", "LA", "P"):
                imagem = imagem.convert("RGBA")
                fundo.paste(imagem, mask=imagem.split()[-1])
            else:
                fundo.paste(imagem.convert("RGB"))
            fundo.save(destino, "WEBP", quality=QUALIDADE, method=6)


def main() -> int:
    forcar = "--force" in sys.argv
    geradas = puladas = 0
    total_bytes = 0
    for origem in ORIGENS:
        for pdf in sorted(origem.rglob("*.pdf")):
            destino = DESTINO / pdf.relative_to(CONTEUDOS).with_suffix(".webp")
            if (not forcar and destino.exists()
                    and destino.stat().st_mtime >= pdf.stat().st_mtime):
                puladas += 1
            else:
                gerar(pdf, destino)
                geradas += 1
                print(f"gerada {destino.relative_to(RAIZ)}")
            total_bytes += destino.stat().st_size
    print(f"{geradas} geradas, {puladas} já atuais, "
          f"total {total_bytes / 1024:.0f} KB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
