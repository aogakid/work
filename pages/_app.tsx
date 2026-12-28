import type { AppProps } from "next/app";
import { useRouter } from "next/router";
import * as React from "react";
import "../styles/tokens.css";

/*
 * Navegação interna sem reload completo.
 *
 * Os botões de navegação desenhados no Plasmic renderizam como <a href>
 * puro (react-aria), não como next/link. Sem isto, cada clique recarrega
 * a página inteira: HTML novo (~1,1 MB), todo o JS de novo e nenhuma
 * indicação visual de que o clique registrou — no modo web app nem a
 * barra do navegador aparece pra mostrar carregamento.
 *
 * Aqui interceptamos o clique em link interno e usamos o router do Next
 * (transição no cliente, JS já carregado), com prefetch ao passar o
 * mouse/tocar/focar e uma barra de progresso imediata no topo.
 * Link externo, _blank, download, clique com modificador e âncora (#)
 * seguem o comportamento padrão do navegador.
 */
function urlInterna(anchor: HTMLAnchorElement): URL | null {
  const href = anchor.getAttribute("href");
  if (!href || href.startsWith("#") || href.startsWith("javascript:")) return null;
  if (anchor.target && anchor.target !== "_self") return null;
  if (anchor.hasAttribute("download")) return null;
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;
  return url;
}

function anchorDoEvento(e: Event): HTMLAnchorElement | null {
  const alvo = e.target as Element | null;
  return alvo?.closest?.("a[href]") as HTMLAnchorElement | null;
}

export default function MyApp({ Component, pageProps }: AppProps) {
  const router = useRouter();
  const [carregando, setCarregando] = React.useState(false);
  const prefetched = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    const prefetch = (e: Event) => {
      const anchor = anchorDoEvento(e);
      if (!anchor) return;
      const url = urlInterna(anchor);
      if (!url) return;
      const destino = url.pathname + url.search;
      if (destino === window.location.pathname + window.location.search) return;
      if (prefetched.current.has(destino)) return;
      prefetched.current.add(destino);
      void router.prefetch(destino);
    };

    const aoClicar = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = anchorDoEvento(e);
      if (!anchor || anchor.hasAttribute("data-no-spa")) return;
      const url = urlInterna(anchor);
      if (!url) return;
      const destino = url.pathname + url.search + url.hash;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return; // só muda o hash: comportamento padrão
      }
      e.preventDefault();
      setCarregando(true);
      void router.push(destino).catch(() => setCarregando(false));
    };

    const inicio = () => setCarregando(true);
    const fim = () => setCarregando(false);
    router.events.on("routeChangeStart", inicio);
    router.events.on("routeChangeComplete", fim);
    router.events.on("routeChangeError", fim);

    // Capture: roda antes do handler do react-aria do Plasmic, mas sem
    // stopPropagation — interações desenhadas no Plasmic continuam rodando.
    document.addEventListener("click", aoClicar, true);
    document.addEventListener("pointerover", prefetch, true);
    document.addEventListener("touchstart", prefetch, { capture: true, passive: true });
    document.addEventListener("focusin", prefetch, true);
    return () => {
      router.events.off("routeChangeStart", inicio);
      router.events.off("routeChangeComplete", fim);
      router.events.off("routeChangeError", fim);
      document.removeEventListener("click", aoClicar, true);
      document.removeEventListener("pointerover", prefetch, true);
      document.removeEventListener("touchstart", prefetch, true);
      document.removeEventListener("focusin", prefetch, true);
    };
  }, [router]);

  return (
    <>
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          height: 3,
          width: carregando ? "82%" : "0%",
          opacity: carregando ? 1 : 0,
          background: "var(--accent, #b45309)",
          transition: carregando
            ? "width 8s cubic-bezier(0.1, 0.6, 0.2, 1), opacity 0.15s ease"
            : "width 0.2s ease, opacity 0.3s ease 0.1s",
          zIndex: 2147483647,
          pointerEvents: "none",
        }}
      />
      <Component {...pageProps} />
    </>
  );
}
