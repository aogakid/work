/* ── estilos.ts ────────────────────────────────────────────────────────
   Folha única do componente de escala. Consome apenas tokens de
   styles/tokens.css; nenhum valor de cor, raio, espaço ou fonte solto.
   ──────────────────────────────────────────────────────────────────── */

export const ESTILOS_ESCALA = `
.escala-app,
.escala-app *,
.escala-app *::before,
.escala-app *::after { box-sizing: border-box; }

.escala-app {
    color-scheme: light dark;
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    width: 100%;
    max-width: 1120px;
    margin: 0 auto;
    padding: var(--space-6) var(--space-5) var(--space-8);
    color: var(--text);
    font: var(--text-md)/var(--leading-normal) var(--font-sans);
}

/* ── Cabeçalho ─────────────────────────────────────────────────────── */

.escala-cabecalho { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: var(--space-4); padding-bottom: var(--space-4); border-bottom: 1px solid var(--border-subtle); }
.escala-marca { display: flex; flex-direction: column; gap: var(--space-1); min-width: 0; }
.escala-marca-kicker { color: var(--text-muted); font-size: var(--text-sm); font-weight: var(--fw-medium); }
.escala-titulo { margin: 0; font-family: var(--font-display); font-size: var(--text-xl); font-weight: var(--fw-semibold); line-height: var(--leading-tight); letter-spacing: -0.01em; color: var(--text-strong); }
.escala-subtitulo { margin: 0; max-width: 56ch; color: var(--text-muted); font-size: var(--text-base); }
.escala-cabecalho-acoes { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.escala-fonte { display: inline-flex; align-items: center; gap: var(--space-2); min-height: var(--control-h-sm); padding: 0 var(--space-3); border: 1px solid var(--border-subtle); border-radius: var(--radius-pill); background: var(--fill-subtle); color: var(--text-muted); font-size: var(--text-sm); font-weight: var(--fw-medium); white-space: nowrap; }
.escala-fonte[data-fonte="supabase"] { border-color: var(--ok-line); background: var(--ok-soft); color: var(--ok); }
.escala-fonte-ponto { width: 7px; height: 7px; border-radius: var(--radius-pill); background: currentColor; }

.escala-papel { display: inline-flex; gap: var(--space-1); padding: var(--space-1); border: 1px solid var(--border-subtle); border-radius: var(--radius-pill); background: var(--surface-sunken); }
.escala-papel-botao { appearance: none; border: 1px solid transparent; border-radius: var(--radius-pill); background: transparent; color: var(--text-muted); font: inherit; font-size: var(--text-base); font-weight: var(--fw-medium); min-height: var(--control-h-sm); padding: 0 var(--space-4); cursor: pointer; transition: var(--transition-colors); }
.escala-papel-botao:hover { color: var(--text); background: var(--overlay-hover); }
.escala-papel-botao[aria-pressed="true"] { border-color: var(--border); background: var(--surface); color: var(--text-strong); font-weight: var(--fw-semibold); box-shadow: var(--shadow-sm); }

/* ── Estrutura ─────────────────────────────────────────────────────── */

.escala-conteudo { display: flex; flex-direction: column; gap: var(--space-5); min-width: 0; }
.escala-secao { display: flex; flex-direction: column; gap: var(--space-4); min-width: 0; padding: var(--space-5); border: 1px solid var(--border-subtle); border-radius: var(--radius-lg); background: var(--surface); box-shadow: var(--shadow-sm); }
.escala-secao-plana { padding: 0; border: 0; background: transparent; box-shadow: none; }
.escala-secao-topo { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: var(--space-3); }
.escala-secao-titulo { margin: 0; color: var(--text-strong); font-size: var(--text-md); font-weight: var(--fw-semibold); }
.escala-secao-descricao { margin: 0; max-width: 72ch; color: var(--text-muted); font-size: var(--text-base); }
.escala-secao-cabecalho { display: flex; flex-direction: column; gap: var(--space-1); min-width: 0; }
.escala-divisor { height: 1px; background: var(--border-subtle); border: 0; margin: 0; }
.escala-carregando { display: flex; align-items: center; justify-content: center; min-height: 240px; }
.escala-carregando-inline { min-height: 56px; }
.escala-carregando-inline span { width: 16px; height: 16px; border-width: 2px; }
.escala-carregando span { width: 28px; height: 28px; border: 3px solid var(--border-subtle); border-top-color: var(--accent); border-radius: var(--radius-pill); animation: escala-girar 0.8s linear infinite; }
@keyframes escala-girar { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .escala-carregando span { animation-duration: 2.4s; } }
.escala-grade-2 { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: var(--space-5); align-items: start; }
.escala-grade-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.escala-grade-cartoes { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: var(--space-3); }
.escala-linha { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); min-width: 0; }
.escala-linha-topo { align-items: flex-start; }
.escala-empurra { margin-left: auto; }
.escala-rotulo { color: var(--text-muted); font-size: var(--text-sm); font-weight: var(--fw-medium); }
.escala-texto-fraco { color: var(--text-muted); font-size: var(--text-base); }
.escala-texto-mini { color: var(--text-muted); font-size: var(--text-sm); }

/* ── Identidade do residente ───────────────────────────────────────── */

.escala-identidade { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: var(--space-3); }
.escala-identidade-nome { margin: 0; color: var(--text-strong); font-size: var(--text-lg); font-weight: var(--fw-semibold); line-height: var(--leading-tight); }
.escala-identidade-meta { margin: 0; color: var(--text-muted); font-size: var(--text-base); }
.escala-seletor { display: flex; flex-direction: column; gap: var(--space-1); min-width: min(320px, 100%); }

/* ── Chips ─────────────────────────────────────────────────────────── */

.escala-chip { display: inline-flex; align-items: center; gap: var(--space-1); max-width: 100%; min-height: 28px; padding: 2px var(--space-2); border: 1px solid var(--border-subtle); border-radius: var(--radius-pill); background: var(--fill-subtle); color: var(--text-muted); font-size: var(--text-sm); font-weight: var(--fw-medium); line-height: 1.4; white-space: nowrap; }
.escala-chip-acento { border-color: var(--accent-border); background: var(--accent-soft); color: var(--accent-strong); }
.escala-chip-ok { border-color: var(--ok-line); background: var(--ok-soft); color: var(--ok); }
.escala-chip-atencao { border-color: var(--warn-line); background: var(--warn-soft); color: var(--warn); }
.escala-chip-perigo { border-color: var(--danger-line); background: var(--danger-soft); color: var(--danger); }
.escala-chip-roxo { border-color: color-mix(in srgb, var(--dado-roxo) 35%, transparent); background: color-mix(in srgb, var(--dado-roxo) 10%, transparent); color: var(--dado-roxo); }
.escala-chip-r1 { border-color: color-mix(in srgb, var(--warn) 35%, transparent); background: color-mix(in srgb, var(--warn) 10%, transparent); color: var(--warn); }
.escala-chip-r2 { border-color: color-mix(in srgb, var(--dado-roxo) 35%, transparent); background: color-mix(in srgb, var(--dado-roxo) 10%, transparent); color: var(--dado-roxo); }
.escala-chip-r3 { border-color: color-mix(in srgb, var(--ok) 35%, transparent); background: color-mix(in srgb, var(--ok) 10%, transparent); color: var(--ok); }
.escala-chip-neutro-forte { border-color: var(--border-strong); background: var(--fill-muted); color: var(--text); }
.escala-chip-longo { white-space: normal; }
.escala-chip + .escala-chip { margin-left: 0; }
.escala-chip-seletor { position: relative; cursor: pointer; padding-right: var(--space-2); }
.escala-chip-seta { display: inline-flex; opacity: 0; transition: opacity 0.12s ease; }
.escala-chip-seletor:hover .escala-chip-seta,
.escala-chip-seletor:focus-within .escala-chip-seta { opacity: 0.75; }
.escala-chip-select-nativo { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; font-size: var(--text-sm); }
.escala-cor-ancora { position: relative; display: inline-flex; }
.escala-popover-fundo { position: fixed; inset: 0; z-index: 29; background: transparent; }
.escala-paleta-popover { position: absolute; top: calc(100% + 6px); right: 0; z-index: 30; width: 224px; padding: var(--space-3); border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--surface); box-shadow: var(--shadow-lg); }
.escala-catalogo-tag { display: inline-flex; align-items: center; gap: var(--space-1); }
.escala-catalogo-tag > span { width: 8px; height: 8px; flex: 0 0 auto; border-radius: var(--radius-pill); background: var(--catalogo-cor); }
.escala-paleta { display: flex; flex-wrap: wrap; gap: var(--space-2); min-width: 180px; }
.escala-paleta-cor-atual { width: 48px; height: 28px; padding: 0; border: 2px solid var(--surface); border-radius: var(--radius-pill); box-shadow: 0 0 0 1px var(--border-subtle); cursor: pointer; }
.escala-paleta-cor { width: 32px; height: 32px; padding: 0; border: 2px solid var(--surface); border-radius: var(--radius-pill); box-shadow: 0 0 0 1px var(--border-subtle); cursor: pointer; }
.escala-paleta-cor[aria-pressed="true"] { box-shadow: 0 0 0 2px var(--text-strong); }
@media (prefers-color-scheme: dark) { .escala-paleta-cor { background: var(--paleta-escuro) !important; } }

/* ── Botões ────────────────────────────────────────────────────────── */

.escala-botao { appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: var(--space-2); min-height: var(--control-h); padding: 0 var(--space-4); border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--surface); color: var(--text); font: inherit; font-size: var(--text-base); font-weight: var(--fw-semibold); line-height: 1; cursor: pointer; white-space: nowrap; transition: var(--transition-colors); }
.escala-botao:hover:enabled { border-color: var(--border-strong); background: var(--surface-sunken); }
.escala-botao:disabled { opacity: 0.45; cursor: not-allowed; }
.escala-botao-primario { border-color: var(--accent); background: var(--accent); color: var(--text-on-accent); }
.escala-botao-primario:hover:enabled { border-color: var(--accent-strong); background: var(--accent-strong); }
.escala-botao-suave { border-color: var(--accent-border); background: var(--accent-soft); color: var(--accent-strong); }
.escala-botao-suave:hover:enabled { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, transparent); }
.escala-botao-perigo { border-color: var(--danger-line); background: var(--danger-soft); color: var(--danger); }
.escala-botao-perigo:hover:enabled { border-color: var(--danger); background: color-mix(in srgb, var(--danger) 16%, transparent); }
.escala-botao-fantasma { border-color: transparent; background: transparent; color: var(--text-muted); }
.escala-botao-fantasma:hover:enabled { border-color: transparent; background: var(--fill-subtle); color: var(--text); }
.escala-botao-pequeno { min-height: var(--control-h-sm); padding: 0 var(--space-3); font-size: var(--text-sm); }
.escala-botao-icone { width: var(--control-h); min-width: var(--control-h); padding: 0; }
.escala-botao-icone.escala-botao-pequeno { width: var(--control-h-sm); min-width: var(--control-h-sm); }
.escala-botao svg { flex: 0 0 auto; }

/* ── Campos ────────────────────────────────────────────────────────── */

.escala-campo-grupo { display: flex; flex-direction: column; gap: var(--space-1); min-width: 0; }
.escala-campo-rotulo { color: var(--text-muted); font-size: var(--text-sm); font-weight: var(--fw-medium); }
.escala-campo,
.escala-campo-area { width: 100%; min-width: 0; min-height: var(--control-h); padding: 6px var(--space-3); border: 1px solid var(--border-input); border-radius: var(--radius-md); background: var(--surface-input); color: var(--text); font: inherit; font-size: var(--text-base); line-height: var(--leading-tight); outline: none; transition: border-color var(--duration-fast) var(--ease-out), box-shadow var(--duration-fast) var(--ease-out); }
.escala-campo-area { min-height: 84px; padding: var(--space-2) var(--space-3); resize: vertical; }
.escala-campo::placeholder,
.escala-campo-area::placeholder { color: var(--text-placeholder); }
.escala-campo:focus-visible,
.escala-campo-area:focus-visible { border-color: var(--accent-border); box-shadow: 0 0 0 3px var(--accent-soft); }
.escala-campo:disabled,
.escala-campo-area:disabled { opacity: 0.55; cursor: not-allowed; }
.escala-campo-chip { width: auto; max-width: 100%; min-height: 24px; padding: 2px var(--space-2); border-radius: var(--radius-pill); font-size: var(--text-sm); }
.escala-tabela td .escala-campo.escala-campo-chip { min-width: 0; }
.escala-nome-editavel { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: text; }
.escala-nome-editavel:hover { text-decoration: underline; text-decoration-color: var(--border-strong); text-underline-offset: 3px; }
.escala-campo-dica { color: var(--text-muted); font-size: var(--text-sm); }
.escala-filtros { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: var(--space-3); align-items: end; }
.escala-filtros-largo { grid-column: span 2; }
.escala-filtros-acao { display: flex; align-items: end; }

/* ── Faixa de meses e navegação ────────────────────────────────────── */

.escala-navegacao-mes { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
.escala-navegacao-titulo { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.escala-navegacao-mes-nome { margin: 0; color: var(--text-strong); font-size: var(--text-md); font-weight: var(--fw-semibold); }
.escala-faixa-meses { display: flex; gap: var(--space-2); overflow-x: auto; padding: var(--space-1) var(--space-1) var(--space-2); scrollbar-width: thin; }
.escala-conteudo:has(.escala-sticky-mes) { --escala-sticky-mes-altura: 60px; }
.escala-sticky-mes { position: sticky; top: 0; z-index: 20; padding: var(--space-2) 0; background: var(--bg); box-shadow: 0 1px 0 var(--border-subtle); }
.escala-mes-botao { appearance: none; flex: 0 0 auto; display: flex; flex-direction: column; align-items: center; gap: var(--space-1); min-width: 58px; padding: var(--space-2) var(--space-1); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--surface); color: var(--text-muted); font: inherit; font-size: var(--text-sm); cursor: pointer; transition: var(--transition-colors); }
.escala-mes-botao:hover { border-color: var(--border-strong); color: var(--text); }
.escala-mes-botao[aria-current="true"] { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-strong); font-weight: var(--fw-semibold); }
.escala-mes-botao-marcador { width: 8px; height: 8px; border-radius: var(--radius-pill); background: var(--border-strong); }
.escala-mes-botao-marcador[data-tipo="ambulatorio"] { background: var(--accent); }
.escala-mes-botao-marcador[data-tipo="ferias"] { background: var(--warn); }
.escala-mes-botao-marcador[data-tipo="eletivo"] { background: var(--info); }
.escala-mes-botao-marcador[data-tipo="pics"] { background: var(--danger); }
.escala-mes-botao-marcador[data-tipo="paliativos"] { background: var(--dado-roxo); }
.escala-mes-botao-marcador[data-tipo="imersao"] { background: var(--dado-turquesa); }
.escala-mes-botao-marcador[data-tipo="licenca"] { background: var(--text-muted); }
.escala-mes-botao-marcador[data-tipo="divergente"] { background: var(--danger); }
.escala-mes-botao-marcador[data-tipo="vazio"] { background: var(--fill-muted); }

/* ── Cartões ───────────────────────────────────────────────────────── */

.escala-cartao { display: flex; flex-direction: column; gap: var(--space-2); min-width: 0; padding: var(--space-3); border: 1px solid var(--border-subtle); border-radius: var(--radius-lg); background: var(--surface); }
.escala-cartao-local { border-color: color-mix(in srgb, var(--local-cor) 38%, var(--border-subtle)); border-left: 3px solid var(--local-cor); background: color-mix(in srgb, var(--local-cor) 7%, var(--surface)); }
.escala-cartao-destaque { border-color: var(--accent-border); background: color-mix(in srgb, var(--accent-soft) 36%, var(--surface)); }
.escala-cartao-topo { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-3); }
.escala-cartao-titulo { margin: 0; color: var(--text-strong); font-size: var(--text-md); font-weight: var(--fw-semibold); line-height: var(--leading-tight); }
.escala-cartao-subtitulo { margin: 0; color: var(--text-muted); font-size: var(--text-base); }
.escala-cartao-meta { display: flex; flex-direction: column; gap: var(--space-1); margin: 0; padding: 0; list-style: none; color: var(--text-muted); font-size: var(--text-base); }
.escala-cartao-meta li { display: flex; align-items: baseline; gap: var(--space-2); }
.escala-cartao-meta svg { flex: 0 0 auto; color: var(--text-muted); }
.escala-cartao-acoes { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: auto; padding-top: var(--space-1); }
.escala-cartao-rodape { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); margin-top: auto; }

/* ── Medidor de capacidade ─────────────────────────────────────────── */

.escala-medidor { display: flex; align-items: center; gap: var(--space-2); min-width: 0; }
.escala-medidor-trilha { flex: 0 0 56px; width: 56px; height: 6px; border-radius: var(--radius-pill); background: var(--track); overflow: hidden; }
.escala-medidor-preenchimento { height: 100%; border-radius: inherit; background: var(--accent); transition: width var(--duration-base) var(--ease-out); }
.escala-medidor-texto { color: var(--text-muted); font-size: var(--text-sm); white-space: nowrap; }
.escala-medidor[data-situacao="cheio"] .escala-medidor-preenchimento { background: var(--warn); }
.escala-medidor[data-situacao="indisponivel"] .escala-medidor-preenchimento { background: var(--border-strong); }

/* ── Semana (dia × turno) ──────────────────────────────────────────── */

.escala-grade-semana { display: grid; grid-template-columns: 44px repeat(5, minmax(0, 1fr)); gap: var(--space-1); min-width: 0; }
.escala-grade-semana-canto { min-height: 44px; }
.escala-grade-semana-cabecalho { display: flex; align-items: center; justify-content: center; min-height: 24px; color: var(--text-muted); font-size: var(--text-sm); font-weight: var(--fw-medium); }
.escala-celula-turno { appearance: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 48px; padding: var(--space-1); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); background: var(--surface); color: var(--text); font: inherit; cursor: pointer; transition: var(--transition-colors); }
.escala-celula-turno:hover { border-color: var(--border-strong); background: var(--surface-sunken); }
.escala-celula-turno[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-strong); }
.escala-celula-turno-numero { font-size: var(--text-md); font-weight: var(--fw-semibold); line-height: 1; }
.escala-celula-turno-rotulo { color: inherit; font-size: var(--text-2xs); opacity: 0.85; }
.escala-grade-semana-lateral { display: flex; align-items: center; justify-content: flex-end; padding-right: var(--space-1); color: var(--text-muted); font-size: var(--text-sm); }
.escala-legenda-turno { margin: 0; color: var(--text-muted); font-size: var(--text-sm); }

/* ── Lista de seleção ─────────────────────────────────────────────── */

.escala-lista-selecao { display: flex; flex-direction: column; gap: 2px; max-height: 280px; overflow-y: auto; padding: var(--space-1); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--surface-sunken); scrollbar-width: thin; }
.escala-opcao { display: flex; align-items: flex-start; gap: var(--space-2); min-width: 0; padding: var(--space-2); border: 1px solid transparent; border-radius: var(--radius-sm); background: transparent; cursor: pointer; transition: var(--transition-colors); }
.escala-opcao:hover { background: var(--surface); }
.escala-opcao[data-selecionado="true"] { border-color: var(--accent-border); background: var(--accent-soft); }
.escala-opcao input { flex: 0 0 auto; margin: 2px 0 0; accent-color: var(--accent); }
.escala-opcao-corpo { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.escala-opcao-titulo { color: var(--text); font-size: var(--text-base); font-weight: var(--fw-medium); overflow-wrap: anywhere; }
.escala-opcao-meta { color: var(--text-muted); font-size: var(--text-sm); overflow-wrap: anywhere; }

/* ── Situação ──────────────────────────────────────────────────────── */

.escala-situacao { display: inline-flex; align-items: center; gap: var(--space-1); padding: 2px var(--space-2); border-radius: var(--radius-pill); font-size: var(--text-sm); font-weight: var(--fw-medium); white-space: nowrap; }
.escala-situacao[data-situacao="livre"] { background: var(--ok-soft); color: var(--ok); }
.escala-situacao[data-situacao="parcial"] { background: var(--accent-soft); color: var(--accent-strong); }
.escala-situacao[data-situacao="cheio"] { background: var(--warn-soft); color: var(--warn); }
.escala-situacao[data-situacao="indisponivel"] { background: var(--fill-muted); color: var(--text-muted); }

/* ── KPIs ──────────────────────────────────────────────────────────── */

.escala-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-3); }
.escala-kpi { display: flex; flex-direction: column; gap: var(--space-1); min-width: 0; padding: var(--space-3) var(--space-4); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--surface-sunken); }
.escala-kpi-valor { color: var(--text-strong); font-size: var(--text-lg); font-weight: var(--fw-semibold); line-height: var(--leading-tight); }
.escala-kpi[data-tom="atencao"] .escala-kpi-valor { color: var(--warn); }
.escala-kpi[data-tom="perigo"] .escala-kpi-valor { color: var(--danger); }
.escala-kpi[data-tom="ok"] .escala-kpi-valor { color: var(--ok); }
.escala-kpi-rotulo { color: var(--text-muted); font-size: var(--text-sm); }
.escala-kpi-ajuda { color: var(--text-muted); font-size: var(--text-2xs); }

/* ── Alertas ───────────────────────────────────────────────────────── */

.escala-alerta { display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-4); border: 1px solid var(--warn-line); border-radius: var(--radius-md); background: var(--warn-soft); }
.escala-alerta-perigo { border-color: var(--danger-line); background: var(--danger-soft); }
.escala-alerta-titulo { display: flex; align-items: center; gap: var(--space-2); margin: 0; color: var(--text-strong); font-size: var(--text-base); font-weight: var(--fw-semibold); }
.escala-alerta-perigo .escala-alerta-titulo { color: var(--danger); }
.escala-alerta-texto { margin: 0; color: var(--text); font-size: var(--text-base); }
.escala-alerta-lista { display: flex; flex-direction: column; gap: var(--space-2); margin: 0; padding: 0; list-style: none; }
.escala-alerta-lista li { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); }

.escala-aviso { display: flex; align-items: flex-start; gap: var(--space-2); padding: var(--space-2) var(--space-3); border-radius: var(--radius-md); font-size: var(--text-base); }
.escala-aviso-erro { border: 1px solid var(--danger-line); background: var(--danger-soft); color: var(--danger); }
.escala-aviso-ok { border: 1px solid var(--ok-line); background: var(--ok-soft); color: var(--ok); }
.escala-aviso-neutro { border: 1px solid var(--border-subtle); background: var(--fill-subtle); color: var(--text-muted); }

/* ── Grupos de não alocados ────────────────────────────────────────── */

.escala-grupos { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--space-3); }
.escala-grupo { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--surface); }
.escala-grupo-topo { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); }
.escala-grupo-titulo { margin: 0; color: var(--text-strong); font-size: var(--text-base); font-weight: var(--fw-semibold); }
.escala-grupo-contagem { display: inline-flex; align-items: center; justify-content: center; min-width: 28px; height: 24px; padding: 0 var(--space-2); border-radius: var(--radius-pill); background: var(--fill-muted); color: var(--text); font-size: var(--text-sm); font-weight: var(--fw-semibold); }

.escala-lista-limpa { display: flex; flex-direction: column; gap: var(--space-2); margin: 0; padding: 0; list-style: none; }
.escala-linha-pessoa { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-1) var(--space-2); padding: var(--space-2) 0; border-top: 1px solid var(--border-subtle); }
.escala-linha-pessoa:first-child { border-top: 0; padding-top: 0; }
.escala-pessoa-nome { color: var(--text); font-size: var(--text-base); font-weight: var(--fw-medium); }
.escala-texto-origem { display: inline-block; max-width: 100%; padding: 1px var(--space-2); border-radius: var(--radius-sm); background: var(--surface-sunken); color: var(--text-muted); font-family: var(--font-mono); font-size: var(--text-xs); overflow-wrap: anywhere; }

/* ── Tabela ─────────────────────────────────────────────────────────── */

.escala-tabela-rolagem { width: 100%; min-width: 0; max-height: min(70vh, 680px); overflow: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; scrollbar-width: thin; }
.escala-tabela { min-width: 720px; }
.escala-tabela td .escala-campo, .escala-tabela td .escala-campo-area { min-width: 160px; }
.escala-tabela { width: 100%; border-collapse: collapse; font-size: var(--text-base); }
.escala-tabela th { position: sticky; top: 0; z-index: 3; padding: var(--space-2) var(--space-3); border-bottom: 1px solid var(--border); background: var(--surface); color: var(--text-muted); font-size: var(--text-sm); font-weight: var(--fw-medium); text-align: left; white-space: nowrap; }
.escala-tabela-ambulatorios thead th:first-child { position: sticky; left: 0; z-index: 5; background: var(--surface); }
.escala-tabela-ambulatorios thead th:first-child { text-align: center; }
.escala-tabela-residentes th:nth-child(1), .escala-tabela-residentes td:nth-child(1) { width: 12%; }
.escala-tabela-residentes th:nth-child(2), .escala-tabela-residentes td:nth-child(2) { width: 17%; }
.escala-tabela-residentes th:nth-child(3), .escala-tabela-residentes td:nth-child(3) { width: 38%; }
.escala-tabela-ambulatorios th:nth-child(3), .escala-tabela-ambulatorios td:nth-child(3) { min-width: 150px; }
.escala-tabela-visao-geral { min-width: 1680px; }
.escala-tabela-visao-geral th[scope="col"]:nth-child(n+5) { min-width: 120px; }
.escala-tabela-visao-geral td { vertical-align: top; }
.escala-tabela-visao-geral td .escala-linha { flex-direction: column; align-items: flex-start; }
.escala-tabela-visao-geral thead th:first-child { position: sticky; left: 0; z-index: 5; background: var(--surface); }
.escala-tabela-visao-geral .escala-linha-local > td:first-child { position: sticky; left: 0; z-index: 2; background: color-mix(in srgb, var(--local-cor) 7%, var(--surface)); }
.escala-calendario-meses { min-width: 1080px; }
.escala-calendario-meses td { min-width: 88px; font-size: var(--text-sm); }
.escala-calendario-meses th[scope="row"] { position: sticky; left: 0; z-index: 2; background: var(--surface); text-align: left; white-space: nowrap; }
.escala-calendario-meses .escala-calendario-dia-fixo { position: sticky; top: 36px; z-index: 3; }
.escala-calendario-meses thead th[scope="colgroup"] { position: sticky; top: 0; z-index: 4; }
.escala-calendario-filtro { width: min(100%, 260px); }
.escala-tabela-ambulatorios th:nth-child(4), .escala-tabela-ambulatorios td:nth-child(4) { min-width: 220px; }
.escala-tabela-ambulatorios th:nth-child(5), .escala-tabela-ambulatorios td:nth-child(5) { min-width: 200px; }
.escala-tabela-ambulatorios th:nth-child(7), .escala-tabela-ambulatorios td:nth-child(7) { min-width: 240px; }
.escala-tabela td { padding: var(--space-2) var(--space-3); border-bottom: 1px solid var(--border-subtle); color: var(--text); vertical-align: middle; }
.escala-tabela .escala-linha-local { background: color-mix(in srgb, var(--local-cor) 7%, var(--surface)); }
.escala-tabela .escala-linha-local > td:first-child { border-left: 3px solid var(--local-cor); }
.escala-tabela-ambulatorios .escala-linha-local > td:first-child { position: sticky; left: 0; z-index: 2; background: color-mix(in srgb, var(--local-cor) 7%, var(--surface)); }
.escala-tabela tr:last-child td { border-bottom: 0; }
.escala-tabela-grupo td { position: sticky; top: 36px; z-index: 2; padding-top: var(--space-3); padding-bottom: var(--space-3); color: var(--text-strong); background: var(--surface-sunken); font-size: var(--text-sm); font-weight: var(--fw-semibold); text-align: center; }
.escala-grupo-cabecalho-fixo { position: sticky; top: var(--escala-sticky-mes-altura, 0px); z-index: 4; padding: var(--space-2) 0; background: var(--bg); text-align: center; }
.escala-catalogo-grupos { display: flex; flex-direction: column; gap: var(--space-5); }
.escala-catalogo-grupos h4 { margin: 0 0 var(--space-2); }
.escala-tabela-catalogo { min-width: 0; }
.escala-tabela-catalogo th:nth-child(2), .escala-tabela-catalogo td:nth-child(2) { width: 88px; }.escala-tabela .escala-celula-nome { min-width: 180px; font-weight: var(--fw-medium); }
.escala-tabela .escala-celula-acoes { display: flex; flex-wrap: wrap; gap: var(--space-1); white-space: nowrap; }

/* ── Requisitos ────────────────────────────────────────────────────── */

.escala-requisitos { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--space-2); margin: 0; padding: 0; list-style: none; }
.escala-requisito { display: flex; align-items: flex-start; gap: var(--space-2); min-width: 0; padding: var(--space-2) var(--space-3); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--surface); }
.escala-requisito-icone { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 22px; height: 22px; border-radius: var(--radius-pill); background: var(--fill-muted); color: var(--text-muted); }
.escala-requisito-ok { border-color: var(--ok-line); background: color-mix(in srgb, var(--ok-soft) 55%, var(--surface)); }
.escala-requisito-ok .escala-requisito-icone { background: var(--ok-soft); color: var(--ok); }
.escala-requisito-corpo { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.escala-requisito-nome { color: var(--text); font-size: var(--text-base); font-weight: var(--fw-medium); }
.escala-requisito-meta { color: var(--text-muted); font-size: var(--text-sm); }
.escala-requisito[data-pendente="true"] .escala-requisito-meta { color: var(--warn); }

.escala-contadores { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: 0; padding: 0; list-style: none; }
.escala-contador { display: inline-flex; align-items: baseline; gap: var(--space-1); padding: var(--space-1) var(--space-3); border: 1px solid var(--border-subtle); border-radius: var(--radius-pill); background: var(--surface); color: var(--text-muted); font-size: var(--text-sm); }
.escala-contador-valor { color: var(--text-strong); font-size: var(--text-md); font-weight: var(--fw-semibold); }

/* ── Linha do tempo ────────────────────────────────────────────────── */

.escala-escolha-mes { display: flex; flex-direction: column; gap: var(--space-2); }
.escala-escolha-mes-titulo { margin: 0; color: var(--text-muted); font-size: var(--text-sm); font-weight: var(--fw-semibold); }
.escala-timeline-vertical { display: flex; flex-direction: column; gap: var(--space-3); }
.escala-timeline { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: var(--space-1); }
.escala-timeline-celula { display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: var(--space-2) var(--space-1); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); background: var(--surface); text-align: center; }
.escala-timeline-celula[data-tipo="ambulatorio"] { border-color: var(--accent-border); background: var(--accent-soft); }
.escala-timeline-celula[data-tipo="ferias"] { border-color: var(--warn-line); background: var(--warn-soft); }
.escala-timeline-celula[data-tipo="eletivo"] { border-color: color-mix(in srgb, var(--info) 35%, transparent); background: var(--info-soft); }
.escala-timeline-celula[data-tipo="pics"] { border-color: var(--danger-line); background: var(--danger-soft); }
.escala-timeline-celula[data-tipo="paliativos"] { border-color: color-mix(in srgb, var(--dado-roxo) 35%, transparent); background: color-mix(in srgb, var(--dado-roxo) 10%, transparent); }
.escala-timeline-celula[data-tipo="imersao"] { border-color: color-mix(in srgb, var(--dado-turquesa) 35%, transparent); background: color-mix(in srgb, var(--dado-turquesa) 10%, transparent); }
.escala-timeline-celula[data-tipo="licenca"] { border-color: var(--border-strong); background: var(--fill-muted); }
.escala-timeline-celula[data-tipo="divergente"] { border-color: var(--danger-line); background: var(--danger-soft); }
.escala-timeline-celula[data-tipo="vazio"] { border-style: dashed; background: var(--surface-sunken); }
.escala-timeline-mes { color: var(--text); font-size: var(--text-2xs); font-weight: var(--fw-semibold); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.escala-timeline-tipo { color: var(--text-muted); font-size: var(--text-2xs); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.escala-legenda { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-3); margin: 0; padding: 0; list-style: none; color: var(--text-muted); font-size: var(--text-sm); }
.escala-legenda li { display: inline-flex; align-items: center; gap: var(--space-1); }
.escala-legenda-marca { width: 9px; height: 9px; border-radius: var(--radius-sm); border: 1px solid var(--border-strong); background: var(--surface); }
.escala-legenda-marca[data-tipo="ambulatorio"] { border-color: var(--accent-border); background: var(--accent-soft); }
.escala-legenda-marca[data-tipo="ferias"] { border-color: var(--warn-line); background: var(--warn-soft); }
.escala-legenda-marca[data-tipo="pics"] { border-color: var(--danger-line); background: var(--danger-soft); }
.escala-legenda-marca[data-tipo="vazio"] { border-style: dashed; background: var(--surface-sunken); }

/* ── Pedidos ───────────────────────────────────────────────────────── */

.escala-pedido { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--surface); }
.escala-pedido-topo { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: var(--space-2); }
.escala-pedido-nome { margin: 0; color: var(--text-strong); font-size: var(--text-base); font-weight: var(--fw-semibold); }
.escala-pedido-motivo { margin: 0; color: var(--text); font-size: var(--text-base); }
.escala-pedido-nota { margin: 0; padding: var(--space-2) var(--space-3); border-left: 2px solid var(--border-strong); color: var(--text-muted); font-size: var(--text-base); }
.escala-pedido-acoes { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }

/* ── Modal ─────────────────────────────────────────────────────────── */

.escala-scrim { position: fixed; inset: 0; z-index: var(--z-modal); display: flex; align-items: center; justify-content: center; padding: var(--space-4); background: var(--surface-scrim); backdrop-filter: blur(2px); }
.escala-modal { display: flex; flex-direction: column; width: min(560px, 100%); max-height: min(88vh, 760px); border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface-raised); color: var(--text); box-shadow: var(--shadow-xl); overflow: hidden; }
.escala-modal-largo { width: min(760px, 100%); }
.escala-modal-cabecalho { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-3); padding: var(--space-4) var(--space-5); border-bottom: 1px solid var(--border-subtle); }
.escala-modal-titulo { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.escala-modal-titulo h2 { margin: 0; color: var(--text-strong); font-size: var(--text-md); font-weight: var(--fw-semibold); }
.escala-modal-titulo p { margin: 0; color: var(--text-muted); font-size: var(--text-sm); }
.escala-modal-corpo { display: flex; flex-direction: column; gap: var(--space-4); flex: 1 1 auto; min-height: 0; padding: var(--space-5); overflow-y: auto; }
.escala-modal-rodape { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--space-2); padding: var(--space-3) var(--space-5); border-top: 1px solid var(--border-subtle); background: var(--surface-sunken); }
.escala-modal-rodape .escala-texto-mini { margin-right: auto; }
.escala-troca-lado { display: flex; flex-direction: column; gap: var(--space-2); }
.escala-troca-titulo { margin: 0; color: var(--text-strong); font-size: var(--text-base); font-weight: var(--fw-semibold); }
.escala-troca-cards .escala-cartao { width: 100%; min-height: 180px; }
.escala-troca-cards { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: var(--space-3); align-items: center; }
.escala-troca-seta { display: inline-flex; color: var(--text-muted); }
@media (max-width: 639px) { .escala-troca-cards { grid-template-columns: 1fr; } .escala-troca-seta { justify-self: center; transform: rotate(90deg); } }

/* ── Estados vazios e notas ────────────────────────────────────────── */

.escala-vazio { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-2); padding: var(--space-6) var(--space-4); border: 1px dashed var(--border-strong); border-radius: var(--radius-md); background: var(--surface-sunken); color: var(--text-muted); text-align: center; }
.escala-vazio-titulo { margin: 0; color: var(--text); font-size: var(--text-base); font-weight: var(--fw-semibold); }
.escala-vazio-texto { margin: 0; max-width: 52ch; font-size: var(--text-base); }
.escala-nota-rodape { margin: 0; color: var(--text-muted); font-size: var(--text-sm); }

.escala-acesso { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 360px); gap: var(--space-5); align-items: start; }
.escala-acesso-simples { grid-template-columns: minmax(0, 420px); justify-content: center; }
.escala-acesso-cartao { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-5); border: 1px solid var(--border-subtle); border-radius: var(--radius-lg); background: var(--surface); box-shadow: var(--shadow-sm); }
.escala-acesso-form { display: flex; flex-direction: column; gap: var(--space-3); }
.escala-acesso-lista { display: flex; flex-direction: column; gap: var(--space-2); margin: 0; padding: 0; list-style: none; color: var(--text-muted); font-size: var(--text-base); }
.escala-acesso-lista li { display: flex; align-items: baseline; gap: var(--space-2); }

.escala-oculto { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }

/* ── Responsivo ────────────────────────────────────────────────────── */

@media (max-width: 899px) {
    .escala-grade-2,
    .escala-acesso { grid-template-columns: 1fr; }
    .escala-grade-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .escala-secao { padding: var(--space-4); }
    .escala-tabela-rolagem { overflow-x: auto; }
}

@media (max-width: 639px) {
    .escala-app { gap: var(--space-5); padding: var(--space-1) 0 var(--space-6); }
    .escala-cabecalho { align-items: flex-start; }
    .escala-titulo { font-size: var(--text-lg); }
    .escala-secao { padding: var(--space-3); border-radius: var(--radius-md); }
    .escala-grade-3 { grid-template-columns: 1fr; }
    .escala-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .escala-grade-semana { grid-template-columns: 36px repeat(5, minmax(0, 1fr)); }
    .escala-grade-semana-cabecalho { font-size: var(--text-2xs); }
    .escala-celula-turno { min-height: 44px; padding: 2px; }
    .escala-timeline { grid-template-columns: repeat(6, minmax(0, 1fr)); }
    .escala-filtros-largo { grid-column: span 1; }
    .escala-seletor { min-width: 100%; }
    .escala-modal-corpo { padding: var(--space-4); }
    .escala-modal-cabecalho { padding: var(--space-3) var(--space-4); }
    .escala-modal-rodape { padding: var(--space-3) var(--space-4); }
}

.escala-botao:focus-visible, .escala-papel-botao:focus-visible, .ui-tab:focus-visible, .escala-mes-botao:focus-visible, .escala-celula-turno:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.escala-abas-grupos { flex-wrap: wrap; align-items: center; }
.escala-aba-grupo-rotulo { color: var(--text-muted); font-size: var(--text-sm); font-weight: var(--fw-semibold); text-transform: uppercase; letter-spacing: 0.04em; padding: 0 var(--space-1); }
`
