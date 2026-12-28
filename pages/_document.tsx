import { Html, Head, Main, NextScript } from 'next/document';

export default function Document() {
  return (
    <Html lang="pt-BR">
      <Head>
        <meta name="theme-color" content="#FFFDF5" />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0D0C0B" />
        {/* Zoom desativado de propósito (decisão do Lucas, 2026-12-28): a
            página é usada como web app no celular e não deve parecer site.
            Não "corrigir" por acessibilidade sem falar com ele. */}
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1, user-scalable=no" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Sem eixo opsz no Google Sans Flex: o arquivo latin cai de
            136 kB pra 50 kB; Playfair sem itálico (não é usado). */}
        <link
          href="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:wght@400..900&family=Playfair+Display:wght@400..900&display=swap" 
          rel="stylesheet" 
        />
        <link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="shortcut icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-title" content="Aogawork" />
        <link rel="manifest" href="/site.webmanifest" />
        <style>{`
          html, body {
            background-color: var(--canvas, #FFFDF5) !important;
            color: var(--text, #1E1C19);
            margin: 0;
            padding: 0;
            overscroll-behavior-y: none;
            -webkit-overflow-scrolling: touch;
          }
          @media (prefers-color-scheme: dark) {
            html, body {
              background-color: var(--canvas, #0D0C0B) !important;
              color: var(--text, #F5F5F4);
            }
          }
          .plasmic-default__svg * {
            stroke-width: 2.5 !important;
          }
          html::-webkit-scrollbar,
          body::-webkit-scrollbar {
            display: none;
          }
          html {
            scrollbar-width: none;
            -ms-overflow-style: none;
          }
          /* Fonte >= 16px em campos no mobile evita o auto-zoom do iOS ao focar. */
          @media (max-width: 767px) {
            input, select, textarea {
              font-size: 16px !important;
            }
          }
        `}</style>
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
