/* Espelho em JS do que o CSS não consegue expressar: breakpoints.
   As cores, fontes, raios, espaçamentos e camadas vivem em styles/tokens.css
   e devem ser consumidos lá via var(--token). Aqui só entra o que precisa de
   número em tempo de execução (matchMedia, cálculo de layout). */

export const BREAKPOINTS = {
    compact: 640,
    wide: 900,
    full: 1200,
} as const

export const MEDIA = {
    compact: "(max-width: 639px)",
    wide: "(min-width: 900px)",
    full: "(min-width: 1200px)",
} as const

export type Breakpoint = keyof typeof BREAKPOINTS
