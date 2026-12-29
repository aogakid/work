/* =============================================================================
 * FASTMEDIC AGENDA — Bookmarklet de agenda com overlay
 * -----------------------------------------------------------------------------
 * Roda dentro do FastMedic, lê a tabela do dia, busca a Agendinha no Supabase
 * do calendário e mantém apenas os campos de Agendinha e Acolhimento/DESP.
 * A impressão/PDF é gerada localmente pelo próprio bookmarklet (sem Google Sheets/GAS).
 * A data do dia vem do cabeçalho Date do Supabase, nunca do relógio local.
 *
 * Bookmarklet loader:
 * javascript:(function(){var U='https://raw.githubusercontent.com/aogakid/work/main/public/fastmedic-agenda.js',K='fastmedic_agenda:sessao',G='FastMedicAgenda';var j=window[G];if(j&&j.rodando){if(j.executar)j.executar();return;}function r(c){var s=document.createElement('script');s.textContent=c;document.documentElement.appendChild(s);s.parentNode.removeChild(s);}function g(c){try{sessionStorage.setItem(K,JSON.stringify({url:U,codigo:c,em:Date.now()}));}catch(e){}}var v=null;try{v=JSON.parse(sessionStorage.getItem(K)||'null');}catch(e){}fetch(U+'?t='+Date.now(),{credentials:'omit'}).then(function(x){if(!x.ok)throw new Error('HTTP '+x.status);return x.text();}).then(function(t){if(!t.trim())throw new Error('o arquivo veio vazio');g(t);r(t);}).catch(function(e){if(v&&v.codigo){g(v.codigo);r(v.codigo);}else{alert('FastMedic Agenda: nao consegui carregar o script. '+e.message);}});})();
 * ========================================================================== */

(function () {
  'use strict';

  var NOME_GLOBAL = 'FastMedicAgenda';
  var ID_STYLES = 'fmed-agenda-styles';
  var ID_BACKDROP = 'fmed-agenda-backdrop';
  var ID_AVISO = 'fmed-agenda-aviso';

  /* URL da consulta de agenda do FastMedic (confirmar/ajustar se a unidade/rota mudar). */
  var URL_CONSULTA_AGENDA = 'https://saude.fastmedic.com.br/fortaleza/Pep/Agenda/ConsultaAgendamentoInicialToMaster';
  var CHAVE_REDIRECT_AGENDA = 'fastmedic_agenda:redirecionou_agenda';
  var MS_ESPERA_AGENDA = 120000;

  var CFG = {
    supabaseUrl: 'https://ncbheiqtybxptfdtikut.supabase.co',
    supabaseKey: 'sb_publishable_zWllddt4rUrbZNQqj2U9aQ_TmOEJu87',
    nomeCalendario: 'Encaixes e retornos',
    calendarIdFallback: '36e63601-a34d-4efb-8ad5-b1c94f616693',
    storageCalendarKey: 'fastmedic_agenda:calendar',
    fuso: 'America/Sao_Paulo'
  };

  function calendariosFallback() {
    return [
      { id: CFG.calendarIdFallback, name: CFG.nomeCalendario },
      { id: '41e0285e-d031-4bbe-acb4-9ad224414b9f', name: 'Residentes' },
      { id: '61afa1f5-f306-45fe-b91e-c9120d0ca31f', name: 'Pequena cirurgia/Implanon' }
    ];
  }

  var estado = {
    date: '',
    texto: '',
    erroExtracao: '',
    itens: [''],
    agendadosItens: [{ titulo: 'Nenhum agendado extraído do FastMedic', hora: '', subtitulo: '', nome: '', vazio: true }],
    nomesPreAgendadas: [],
    nomesAgendinha: [],
    agendinhaItens: [{ titulo: 'carregando a agendinha...', hora: '', subtitulo: '', nome: '', vazio: true }],
    calendarId: CFG.calendarIdFallback,
    calendarName: CFG.nomeCalendario,
    calendarios: calendariosFallback(),
    enviando: false,
    demo: false,
    dragIndice: null,
    dragAlvo: null
  };

  var backdropEl = null;

  function api() {
    return {
      rodando: true,
      executar: iniciar,
      recarregar: recarregar,
      preview: previewDemonstracao,
      fechar: fecharPainel
    };
  }

  var jaRodando = !!(window[NOME_GLOBAL] && window[NOME_GLOBAL].rodando);
  if (jaRodando) {
    if (typeof window[NOME_GLOBAL].executar === 'function') {
      window[NOME_GLOBAL].executar();
    }
    return;
  }

  window[NOME_GLOBAL] = api();

  /* ── Helpers de texto/data ───────────────────────────────────────────── */

  function normalize(value) {
    return String(value == null ? '' : value)
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function comparable(value) {
    return normalize(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function isoDeData(data) {
    var partes = new Intl.DateTimeFormat('pt-BR', {
      timeZone: CFG.fuso,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(data);
    var ano = '';
    var mes = '';
    var dia = '';
    for (var i = 0; i < partes.length; i++) {
      if (partes[i].type === 'year') ano = partes[i].value;
      if (partes[i].type === 'month') mes = partes[i].value;
      if (partes[i].type === 'day') dia = partes[i].value;
    }
    return ano + '-' + mes + '-' + dia;
  }

  function lerCalendarioSalvo() {
    try {
      var bruto = localStorage.getItem(CFG.storageCalendarKey);
      if (!bruto) return null;
      var obj = JSON.parse(bruto);
      if (obj && obj.id) return { id: String(obj.id), name: String(obj.name || '') };
    } catch (e) {}
    return null;
  }

  function salvarCalendarioEscolhido(cal) {
    try {
      localStorage.setItem(CFG.storageCalendarKey, JSON.stringify({ id: cal.id, name: cal.name || '' }));
    } catch (e) {}
  }

  function aplicarCalendarioEscolhido(cal) {
    if (!cal || !cal.id) return;
    estado.calendarId = String(cal.id);
    estado.calendarName = String(cal.name || estado.calendarName || 'Agendinha');
    salvarCalendarioEscolhido({ id: estado.calendarId, name: estado.calendarName });
  }

  function obterDataServidor() {
    var url = CFG.supabaseUrl + '/rest/v1/calendars?select=id&limit=1';
    return fetch(url, {
      headers: {
        apikey: CFG.supabaseKey,
        Authorization: 'Bearer ' + CFG.supabaseKey,
        Accept: 'application/json'
      }
    }).then(function (resposta) {
      var cabecalho = resposta.headers && typeof resposta.headers.get === 'function'
        ? resposta.headers.get('Date')
        : '';
      if (!cabecalho) throw new Error('servidor não informou a data');
      var data = new Date(cabecalho);
      if (isNaN(data.getTime())) throw new Error('data do servidor inválida');
      return isoDeData(data);
    });
  }

  function obterFrames() {
    var frames = [{ doc: document, url: 'top' }];
    var iframes = document.querySelectorAll('iframe');
    for (var i = 0; i < iframes.length; i++) {
      try {
        if (iframes[i].contentDocument) {
          frames.push({
            doc: iframes[i].contentDocument,
            url: iframes[i].src || 'iframe'
          });
        }
      } catch (e) {
        /* iframe cross-origin não é legível daqui */
      }
    }
    return frames;
  }

  var CABECALHOS_AGENDA = ['hora', 'usuario', 'tipo agendamento', 'observacao'];

  function localizarTabelaAgenda() {
    var frames = obterFrames();
    for (var f = 0; f < frames.length; f++) {
      var tables = frames[f].doc.querySelectorAll('table');
      for (var t = 0; t < tables.length; t++) {
        var headers = [];
        var ths = tables[t].querySelectorAll('thead th');
        for (var h = 0; h < ths.length; h++) {
          headers.push(comparable(ths[h].innerText || ths[h].textContent));
        }
        var temTodos = true;
        for (var r = 0; r < CABECALHOS_AGENDA.length; r++) {
          if (headers.indexOf(CABECALHOS_AGENDA[r]) === -1) temTodos = false;
        }
        if (!temTodos) continue;
        var indexes = [];
        for (var k = 0; k < CABECALHOS_AGENDA.length; k++) {
          indexes.push(headers.indexOf(CABECALHOS_AGENDA[k]));
        }
        return { frame: frames[f], table: tables[t], indexes: indexes };
      }
    }
    return null;
  }

  function linhasDaTabelaAgenda(selectedTable) {
    var linhas = [];
    var trs = selectedTable.table.querySelectorAll('tbody tr');
    for (var i = 0; i < trs.length; i++) {
      var cells = [];
      var tds = trs[i].querySelectorAll('td');
      for (var c = 0; c < tds.length; c++) {
        cells.push(normalize(tds[c].innerText || tds[c].textContent));
      }
      var preenchida = false;
      for (var p = 0; p < cells.length; p++) {
        if (cells[p]) {
          preenchida = true;
          break;
        }
      }
      var tipoLinha = comparable(cells.join(' '));
      if (cells.length >= 4 && preenchida && tipoLinha !== 'hora usuario tipo agendamento observacao') {
        linhas.push({ cells: cells });
      }
    }
    return linhas;
  }

  function extrairTabela() {
    var selectedTable = localizarTabelaAgenda();

    if (!selectedTable) {
      return {
        date: '',
        texto: '',
        colunaF: [],
        nomesPreAgendadas: [],
        agendados: [{ titulo: 'Não encontrei a tabela do FastMedic', hora: '', subtitulo: 'Abra a agenda no FastMedic para carregar os agendados.', nome: '', vazio: true }],
        erro: 'Não encontrei a tabela com as colunas Hora, Usuário, Tipo Agendamento e Observação.'
      };
    }

    var indexes = selectedTable.indexes;
    var linhas = linhasDaTabelaAgenda(selectedTable);

    function ehPreAgendada(row) {
      return /pre\s*-?\s*agendada/.test(comparable(row.cells[indexes[2]]));
    }

    var preAgendadas = linhas.filter(ehPreAgendada);
    var outras = linhas.filter(function (row) { return !ehPreAgendada(row); });

    var textoLinhas = ['Hora\tUsuário\tTipo Agendamento\tObservação'];
    var nomesPreAgendadas = [];
    var agendados = [];
    for (var a = 0; a < preAgendadas.length; a++) {
      var cols = [];
      for (var x = 0; x < indexes.length; x++) {
        cols.push(preAgendadas[a].cells[indexes[x]] || '');
      }
      textoLinhas.push(cols.join('\t'));
      var nomePre = normalize(preAgendadas[a].cells[indexes[1]]);
      var horaPre = normalize(preAgendadas[a].cells[indexes[0]]);
      var tipoPre = normalize(preAgendadas[a].cells[indexes[2]]);
      var obsPre = normalize(preAgendadas[a].cells[indexes[3]]);
      if (nomePre) {
        nomesPreAgendadas.push(nomePre);
        agendados.push({ titulo: nomePre, hora: horaPre, subtitulo: '', nome: nomePre, vazio: false });
      }
    }
    if (!agendados.length) {
      agendados.push({ titulo: 'Nenhum agendado pré-agendado encontrado', hora: '', subtitulo: '', nome: '', vazio: true });
    }

    var colunaF = [];
    for (var o = 0; o < outras.length; o++) {
      var tipo = comparable(outras[o].cells[indexes[2]]);
      if (tipo.indexOf('agendinha') !== -1 || tipo.indexOf('encaixe') !== -1) continue;
      var nome = normalize(outras[o].cells[indexes[1]]);
      if (nome) colunaF.push(nome);
    }

    return {
      date: '',
      texto: textoLinhas.join('\n'),
      colunaF: colunaF,
      nomesPreAgendadas: nomesPreAgendadas,
      agendados: agendados,
      erro: ''
    };
  }

  /* ── Agendinha (Supabase) ────────────────────────────────────────────── */

  function supabaseSelect(tabela, query) {
    var url = CFG.supabaseUrl + '/rest/v1/' + tabela + '?' + query;
    return fetch(url, {
      headers: {
        apikey: CFG.supabaseKey,
        Authorization: 'Bearer ' + CFG.supabaseKey,
        Accept: 'application/json'
      }
    }).then(function (resposta) {
      if (!resposta.ok) throw new Error('Supabase ' + resposta.status);
      return resposta.json();
    });
  }

  function extrairObjetivo(custom) {
    if (!custom) return '';
    if (typeof custom === 'string') {
      try { custom = JSON.parse(custom); } catch (e) { return ''; }
    }
    var direto = custom.objetivo_da_consulta;
    if (typeof direto === 'string' && normalize(direto)) return normalize(direto);
    var valores = Object.keys(custom).map(function (chave) { return custom[chave]; });
    for (var i = 0; i < valores.length; i++) {
      if (typeof valores[i] === 'string' && normalize(valores[i])) return normalize(valores[i]);
    }
    return '';
  }

  function montarItensAgendinha(appointments) {
    var itens = [];
    for (var i = 0; i < appointments.length; i++) {
      var appt = appointments[i];
      var nome = normalize(appt.patient_name);
      if (!nome) continue;
      var objetivo = extrairObjetivo(appt.custom_values);
      var hora = normalize(appt.start_time || '');
      var partes = hora.split(':');
      var horaCurta = partes.length >= 2 ? (partes[0] + ':' + partes[1]) : '';
      itens.push({
        titulo: nome,
        hora: horaCurta,
        subtitulo: objetivo || '',
        nome: nome,
        vazio: false
      });
    }
    if (itens.length === 0) {
      return [{ titulo: '(sem agendinha marcada para hoje)', hora: '', subtitulo: '', nome: '', vazio: true }];
    }
    return itens;
  }

  function buscarAgendinha(dateIso) {
    var id = estado.calendarId || CFG.calendarIdFallback;
    var qAppointments =
      'select=patient_name,custom_values,start_time' +
      '&calendar_id=eq.' + encodeURIComponent(id) +
      '&appointment_date=eq.' + encodeURIComponent(dateIso) +
      '&status=eq.scheduled' +
      '&order=start_time.asc,created_at.asc';
    return supabaseSelect('appointments', qAppointments).then(function (data) {
      return montarItensAgendinha(data || []);
    });
  }

  function mesclarCalendarios(lista) {
    var base = calendariosFallback();
    var vistos = {};
    var out = [];
    function add(item) {
      if (!item || !item.id) return;
      var id = String(item.id);
      if (vistos[id]) return;
      vistos[id] = true;
      out.push({ id: id, name: String(item.name || 'Agendinha') });
    }
    var src = Array.isArray(lista) ? lista : [];
    for (var i = 0; i < src.length; i++) add(src[i]);
    for (var j = 0; j < base.length; j++) add(base[j]);
    return out;
  }

  function carregarCalendarios() {
    return supabaseSelect('calendars', 'select=id,name&order=name.asc').then(function (data) {
      var lista = Array.isArray(data) ? data : [];
      var remotos = lista.map(function (c) {
        return { id: String(c.id || ''), name: String(c.name || '') };
      }).filter(function (c) { return c.id; });
      estado.calendarios = mesclarCalendarios(remotos);

      var salvo = lerCalendarioSalvo();
      var escolhido = null;
      if (salvo && salvo.id) {
        for (var i = 0; i < estado.calendarios.length; i++) {
          if (estado.calendarios[i].id === salvo.id) { escolhido = estado.calendarios[i]; break; }
        }
        if (!escolhido) escolhido = { id: String(salvo.id), name: String(salvo.name || CFG.nomeCalendario) };
      }
      if (!escolhido) {
        for (var j = 0; j < estado.calendarios.length; j++) {
          if (comparable(estado.calendarios[j].name) === comparable(CFG.nomeCalendario)) { escolhido = estado.calendarios[j]; break; }
        }
      }
      if (!escolhido && estado.calendarios.length) escolhido = estado.calendarios[0];
      if (escolhido) aplicarCalendarioEscolhido(escolhido);
      return estado.calendarios;
    }).catch(function () {
      estado.calendarios = mesclarCalendarios(estado.calendarios);
      if (!estado.calendarId && estado.calendarios.length) aplicarCalendarioEscolhido(estado.calendarios[0]);
      return estado.calendarios;
    });
  }

  /* ── UI ──────────────────────────────────────────────────────────────── */

  var CSS = [
    '#' + ID_BACKDROP + ' {',
    '  position: fixed; inset: 0; z-index: 2147483647;',
    '  background: rgba(28, 25, 23, 0.58); backdrop-filter: blur(4px);',
    '  display: flex; align-items: center; justify-content: center; padding: 16px;',
    '  box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;',
    '}',
    '#' + ID_BACKDROP + ' * { box-sizing: border-box; }',
    '#' + ID_BACKDROP + ' { --fa-bg: #ffffff; --fa-text: #1e1c19; --fa-muted: #6b6760;',
    '  --fa-border: #e2ddd6; --fa-input: #faf9f7; --fa-accent: #1d5fa8;',
    '  --fa-accent-soft: rgba(29, 95, 168, 0.1); --fa-accent-border: rgba(29, 95, 168, 0.35);',
    '  --fa-warn: #8a6100; --fa-warn-soft: rgba(138, 97, 0, 0.12); --fa-warn-border: rgba(138, 97, 0, 0.3);',
    '  --fa-ok: #0b6b31; --fa-ok-soft: rgba(11, 107, 49, 0.1); --fa-ok-border: rgba(11, 107, 49, 0.35);',
    '  --fa-danger: #b91c1c; }',
    '@media (prefers-color-scheme: dark) {',
    '  #' + ID_BACKDROP + ' { --fa-bg: #1c1917; --fa-text: #f5f5f4; --fa-muted: #a8a29e;',
    '    --fa-border: #3a352e; --fa-input: #292522; --fa-accent: #60a5fa;',
    '    --fa-accent-soft: rgba(96, 165, 250, 0.14); --fa-accent-border: rgba(96, 165, 250, 0.4);',
    '    --fa-warn: #f5c14e; --fa-warn-soft: rgba(245, 193, 78, 0.14); --fa-warn-border: rgba(245, 193, 78, 0.35);',
    '    --fa-ok: #4ade80; --fa-ok-soft: rgba(74, 222, 128, 0.14); --fa-ok-border: rgba(74, 222, 128, 0.4);',
    '    --fa-danger: #fca5a5; }',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-modal {',
    '  width: 100%; max-width: 1120px; max-height: calc(100vh - 32px); overflow: auto;',
    '  background: var(--fa-bg); color: var(--fa-text);',
    '  border: 1px solid var(--fa-border); border-radius: 14px;',
    '  box-shadow: 0 24px 70px rgba(0,0,0,0.28);',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-header {',
    '  display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;',
    '  padding: 18px 20px 14px;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-title { margin: 0 0 4px; font-size: 18px; font-weight: 600; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-sub { font-size: 12px; color: var(--fa-muted); }',
    '#' + ID_BACKDROP + ' .fmed-agenda-close {',
    '  border: 1px solid var(--fa-border); background: transparent; color: var(--fa-muted);',
    '  border-radius: 8px; width: 32px; height: 32px; cursor: pointer; font-size: 15px; line-height: 1;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-corpo { padding: 18px 20px 20px; display: flex; flex-direction: column; gap: 14px; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-grid { display: grid; grid-template-columns: 1fr; gap: 18px; }',
    '@media (min-width: 980px) {',
    '  #' + ID_BACKDROP + ' .fmed-agenda-grid { grid-template-columns: 1fr 1fr 1fr; align-items: start; gap: 28px; }',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-coluna { display: flex; flex-direction: column; gap: 14px; min-width: 0; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-campo { display: flex; flex-direction: column; gap: 6px; min-width: 0; }',
    '#' + ID_BACKDROP + ' label, #' + ID_BACKDROP + ' .fmed-agenda-label {',
    '  font-size: 13px; font-weight: 500; color: var(--fa-muted);',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-campo > .fmed-agenda-label { min-height: 30px; display: flex; align-items: center; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-label-row { display:flex; align-items:center; justify-content:space-between; gap:10px; min-height: 30px; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-label-row .fmed-agenda-label { margin: 0; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-select {',
    '  max-width: 62%; min-width: 140px; height: 30px; padding: 0 8px; border: 1px solid var(--fa-border);',
    '  border-radius: 8px; background: var(--fa-input); color: var(--fa-text); font-size: 12px; font-family: inherit;',
    '  position: relative; z-index: 2; pointer-events: auto; cursor: pointer;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-desp-input {',
    '  width: 100%; height: 40px; padding: 0 12px; border: 1px solid var(--fa-border);',
    '  border-radius: 9px; background: var(--fa-input); color: var(--fa-text);',
    '  font-size: 14px; outline: none; font-family: inherit; text-transform: none !important;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-desp-input:focus { border-color: var(--fa-accent); }',
    '#' + ID_BACKDROP + ' .fmed-agenda-lista {',
    '  display: flex; flex-direction: column; gap: 8px; min-height: 0; padding: 2px 0;',
    '  background: transparent;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-lista-agendinha { overflow-y: auto; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-linha {',
    '  --fa-card: var(--fa-accent);',
    '  --fa-card-soft: var(--fa-accent-soft);',
    '  --fa-card-border: var(--fa-accent-border);',
    '  display: flex; align-items: stretch; overflow: hidden; border-radius: 10px;',
    '  border: 1px solid color-mix(in srgb, var(--fa-card) 35%, var(--fa-border));',
    '  border-left: 4px solid var(--fa-card);',
    '  background: color-mix(in srgb, var(--fa-card) 8%, var(--fa-bg));',
    '  transition: box-shadow 0.12s ease, opacity 0.12s ease;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-linha:hover { box-shadow: 0 1px 0 color-mix(in srgb, var(--fa-card) 10%, transparent); }',
    '#' + ID_BACKDROP + ' .fmed-agenda-linha.fmed-agenda-drop { box-shadow: inset 0 2px 0 var(--fa-card); }',
    '#' + ID_BACKDROP + ' .fmed-agenda-linha.fmed-card-warn { --fa-card: var(--fa-warn); --fa-card-soft: var(--fa-warn-soft); --fa-card-border: var(--fa-warn-border); }',
    '#' + ID_BACKDROP + ' .fmed-agenda-linha.fmed-card-ok { --fa-card: var(--fa-ok); --fa-card-soft: var(--fa-ok-soft); --fa-card-border: var(--fa-ok-border); }',
    '#' + ID_BACKDROP + ' .fmed-agenda-linha.fmed-agenda-dragging { opacity: 0.45; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-linha.fmed-agenda-riscado .fmed-agenda-item-titulo,',
    '#' + ID_BACKDROP + ' .fmed-agenda-linha.fmed-agenda-riscado .fmed-agenda-item-hora,',
    '#' + ID_BACKDROP + ' .fmed-agenda-linha.fmed-agenda-riscado .fmed-agenda-item-sub { text-decoration: line-through; opacity: 0.6; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-risco-btn.ativo { color: var(--fa-card); background: color-mix(in srgb, var(--fa-card) 10%, transparent); font-weight: 700; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-desp-input { border: none; border-radius: 0; background: transparent; min-height: 42px; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-item-fixo {',
    '  width: 100%; min-height: 42px; padding: 9px 12px; display: flex; flex-direction: column; justify-content: center; gap: 3px;',
    '  color: var(--fa-text); background: transparent; min-width: 0;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-item-topo { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-item-titulo { font-size: 14px; line-height: 1.35; font-weight: 600; color: var(--fa-text); min-width: 0; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-item-hora { flex: 0 0 auto; font-size: 12px; line-height: 1.35; font-weight: 700; color: var(--fa-muted); font-variant-numeric: tabular-nums; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-item-sub { font-size: 12px; line-height: 1.35; color: var(--fa-muted); }',
    '#' + ID_BACKDROP + ' .fmed-agenda-item-fixo.vazio .fmed-agenda-item-titulo { color: var(--fa-muted); font-weight: 500; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-add {',
    '  align-self: flex-start; margin-top: 2px; border: 1px solid var(--fa-border);',
    '  background: transparent; color: var(--fa-muted); border-radius: 9px;',
    '  padding: 7px 10px; font-size: 12px; font-weight: 600; cursor: pointer;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-add:hover { color: var(--fa-accent); border-color: color-mix(in srgb, var(--fa-accent) 35%, var(--fa-border)); background: var(--fa-accent-soft); }',
    '#' + ID_BACKDROP + ' .fmed-agenda-btn-linha {',
    '  width: 40px; flex: 0 0 40px; border: none; border-left: 1px solid color-mix(in srgb, var(--fa-card) 20%, var(--fa-border));',
    '  background: transparent; color: var(--fa-muted); cursor: pointer; font-size: 18px; line-height: 1;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-btn-linha:hover { color: var(--fa-card); background: color-mix(in srgb, var(--fa-card) 10%, transparent); }',
    '#' + ID_BACKDROP + ' .fmed-agenda-drag {',
    '  width: 36px; flex: 0 0 36px; border: none; border-left: 1px solid color-mix(in srgb, var(--fa-card) 20%, var(--fa-border));',
    '  background: transparent; color: var(--fa-muted); cursor: grab;',
    '  display: inline-flex; align-items: center; justify-content: center; padding: 0;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-drag:hover { color: var(--fa-card); background: color-mix(in srgb, var(--fa-card) 10%, transparent); }',
    '#' + ID_BACKDROP + ' .fmed-agenda-drag:active { cursor: grabbing; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-erro { font-size: 12px; color: var(--fa-danger); line-height: 1.5; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-acoes {',
    '  display: flex; align-items: center; justify-content: space-between; gap: 12px;',
    '  padding-top: 4px;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-contador { font-size: 12px; color: var(--fa-muted); }',
    '#' + ID_BACKDROP + ' .fmed-agenda-icon-btn {',
    '  width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center;',
    '  padding: 0; border: 1px solid var(--fa-border); border-radius: 8px;',
    '  background: var(--fa-input); color: var(--fa-muted); cursor: pointer;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-icon-btn:disabled { opacity: 0.55; cursor: default; }',
    '#' + ID_BACKDROP + ' .fmed-agenda-loading {',
    '  position: fixed; inset: 0; background: rgba(28,25,23,0.72); color: #fff;',
    '  display: flex; align-items: center; justify-content: center; flex-direction: column; gap: 12px;',
    '  font-size: 14px; font-weight: 600;',
    '}',
    '#' + ID_BACKDROP + ' .fmed-agenda-spinner {',
    '  width: 34px; height: 34px; border-radius: 50%; border: 3px solid rgba(255,255,255,0.25);',
    '  border-top-color: #fff; animation: fmedAgendaSpin 0.8s linear infinite;',
    '}',
    '@keyframes fmedAgendaSpin { to { transform: rotate(360deg); } }'
  ].join('\n');

  function injetarEstilos() {
    if (document.getElementById(ID_STYLES)) return;
    var st = document.createElement('style');
    st.id = ID_STYLES;
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function garantirBackdrop() {
    injetarEstilos();
    if (!backdropEl || !backdropEl.parentNode) {
      backdropEl = document.createElement('div');
      backdropEl.id = ID_BACKDROP;
      document.documentElement.appendChild(backdropEl);
    }
    return backdropEl;
  }

  function fecharPainel() {
    pararEspera();
    removerAviso();
    if (backdropEl && backdropEl.parentNode) backdropEl.parentNode.removeChild(backdropEl);
    backdropEl = null;
    window[NOME_GLOBAL] = {
      rodando: false,
      executar: iniciar,
      recarregar: recarregar,
      preview: previewDemonstracao,
      fechar: fecharPainel
    };
  }

  /* ── Detecção da página e espera pelo profissional ────────────────────── */

  function naPaginaConsultaAgenda() {
    try {
      var atual = new URL(window.location.href);
      var alvo = new URL(URL_CONSULTA_AGENDA, window.location.href);
      if (atual.origin === alvo.origin && atual.pathname === alvo.pathname) return true;
    } catch (e) {
      return window.location.href.indexOf('ConsultaAgendamentoInicialToMaster') !== -1;
    }
    return false;
  }

  function tabelaAgendaCarregada() {
    var encontrada = localizarTabelaAgenda();
    return !!encontrada && linhasDaTabelaAgenda(encontrada).length > 0;
  }

  function agendaPronta() {
    return tabelaAgendaCarregada();
  }

  var aguardando = false;
  var modoEspera = '';
  var observador = null;
  var timerVerificacao = null;
  var timerLimite = null;

  function lerMarcadorRedirect() {
    try { return sessionStorage.getItem(CHAVE_REDIRECT_AGENDA) === '1'; } catch (e) { return false; }
  }

  function gravarMarcadorRedirect() {
    try { sessionStorage.setItem(CHAVE_REDIRECT_AGENDA, '1'); } catch (e) {}
  }

  function apagarMarcadorRedirect() {
    try { sessionStorage.removeItem(CHAVE_REDIRECT_AGENDA); } catch (e) {}
  }

  function removerAviso() {
    var el = document.getElementById(ID_AVISO);
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function mostrarAviso(titulo, texto) {
    injetarEstilos();
    var el = document.getElementById(ID_AVISO);
    if (!el) {
      el = document.createElement('div');
      el.id = ID_AVISO;
      document.documentElement.appendChild(el);
    }
    el.innerHTML = [
      '<div class="fmed-aviso-titulo">' + escaparHtml(titulo) + '</div>',
      '<div class="fmed-aviso-texto">' + escaparHtml(texto) + '</div>',
      '<button type="button" class="fmed-aviso-fechar" aria-label="Cancelar">Cancelar</button>'
    ].join('');
    var botao = el.querySelector('button');
    if (botao) botao.addEventListener('click', cancelarEspera);
  }

  function pararEspera() {
    if (observador) {
      observador.disconnect();
      observador = null;
    }
    if (timerVerificacao) {
      clearInterval(timerVerificacao);
      timerVerificacao = null;
    }
    if (timerLimite) {
      clearTimeout(timerLimite);
      timerLimite = null;
    }
    aguardando = false;
    modoEspera = '';
  }

  function cancelarEspera() {
    apagarMarcadorRedirect();
    removerAviso();
    fecharPainel();
  }

  function verificarEspera() {
    if (!aguardando) return;
    if (agendaPronta()) {
      pararEspera();
      apagarMarcadorRedirect();
      removerAviso();
      recarregar();
      return;
    }
    if (modoEspera === 'redirecionando' && naPaginaConsultaAgenda()) {
      modoEspera = 'profissional';
      mostrarAviso('Na consulta de agenda', 'Selecione o profissional para carregar os agendados.');
    }
  }

  function iniciarEspera(modo) {
    pararEspera();
    aguardando = true;
    modoEspera = modo;
    if (modo === 'profissional') {
      mostrarAviso('Na consulta de agenda', 'Selecione o profissional para carregar os agendados.');
    } else {
      mostrarAviso('Abrindo a consulta de agenda', 'Aguardando a agenda carregar.');
    }
    verificarEspera();
    if (!aguardando) return;
    if (typeof MutationObserver === 'function') {
      observador = new MutationObserver(verificarEspera);
      observador.observe(document.documentElement || document.body, { childList: true, subtree: true, attributes: true });
    }
    timerVerificacao = window.setInterval(verificarEspera, 900);
    timerLimite = window.setTimeout(function () {
      if (!aguardando) return;
      pararEspera();
      apagarMarcadorRedirect();
      mostrarAviso('Não encontrei a agenda carregada', 'Abra a agenda, selecione o profissional e clique no bookmarklet de novo.');
    }, MS_ESPERA_AGENDA);
  }

  function iniciar() {
    if (window.__FASTMEDIC_AGENDA_PREVIEW__) {
      apagarMarcadorRedirect();
      pararEspera();
      removerAviso();
      previewDemonstracao();
      return;
    }
    if (agendaPronta()) {
      apagarMarcadorRedirect();
      pararEspera();
      removerAviso();
      recarregar();
      return;
    }
    if (naPaginaConsultaAgenda()) {
      iniciarEspera('profissional');
      return;
    }
    if (lerMarcadorRedirect()) {
      iniciarEspera('redirecionando');
      return;
    }
    gravarMarcadorRedirect();
    window.location.href = URL_CONSULTA_AGENDA;
  }

  function renderPainel() {
    var backdrop = garantirBackdrop();
    var dataBr = estado.date.split('-').reverse().join('/');
    var dataLinha = (dataBr || 'data indisponível') + (estado.demo ? ' · demonstração' : '');
    var html = [
      '<div class="fmed-agenda-modal">',
      '  <div class="fmed-agenda-header">',
      '    <div>',
      '      <div class="fmed-agenda-title">Agenda</div>',
      '      <div class="fmed-agenda-sub">' + dataLinha + '</div>',
      '    </div>',
      '    <button type="button" class="fmed-agenda-close" id="fmed-agenda-fechar" title="Fechar" aria-label="Fechar">✕</button>',
      '  </div>',
      '  <div class="fmed-agenda-corpo">',
      '    <div class="fmed-agenda-grid">',
      '      <div class="fmed-agenda-coluna">',
      '        <div class="fmed-agenda-campo">',
      '          <span class="fmed-agenda-label">Agendados</span>',
      '          <div class="fmed-agenda-lista fmed-agenda-lista-agendinha" id="fmed-agenda-agendados"></div>',
      '        </div>',
      '      </div>',
      '      <div class="fmed-agenda-coluna">',
      '        <div class="fmed-agenda-campo">',
      '          <div class="fmed-agenda-label-row">',
      '            <span class="fmed-agenda-label">Agendinha</span>',
      '            <select class="fmed-agenda-select" id="fmed-agenda-calendar-select" title="Calendário da agendinha"></select>',
      '          </div>',
      '          <div class="fmed-agenda-lista fmed-agenda-lista-agendinha" id="fmed-agenda-agendinha"></div>',
      '        </div>',
      '      </div>',
      '      <div class="fmed-agenda-coluna">',
      '        <div class="fmed-agenda-campo">',
      '          <span class="fmed-agenda-label">Acolhimento/DESP</span>',
      '          <div class="fmed-agenda-lista" id="fmed-agenda-lista"></div>',
      '          <button type="button" class="fmed-agenda-add" id="fmed-agenda-add">+ Adicionar</button>',
      '        </div>',
      '      </div>',
      '    </div>',
      '    <div class="fmed-agenda-erro" id="fmed-agenda-erro"></div>',
      '    <div class="fmed-agenda-acoes">',
      '      <span class="fmed-agenda-contador" id="fmed-agenda-contador"></span>',
      '      <button type="button" class="fmed-agenda-icon-btn" id="fmed-agenda-imprimir" title="Imprimir" aria-label="Imprimir">',
      '        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></svg>',
      '      </button>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    backdrop.innerHTML = html;
    backdrop.querySelector('#fmed-agenda-fechar').addEventListener('click', fecharPainel);
    backdrop.querySelector('#fmed-agenda-imprimir').addEventListener('click', imprimirLocal);
    backdrop.querySelector('#fmed-agenda-add').addEventListener('click', adicionarItem);
    var sel = backdrop.querySelector('#fmed-agenda-calendar-select');
    if (sel) {
      sel.innerHTML = '';
      var lista = estado.calendarios && estado.calendarios.length ? estado.calendarios : [{ id: estado.calendarId, name: estado.calendarName }];
      var temSelecionado = false;
      for (var i = 0; i < lista.length; i++) {
        if (lista[i].id === estado.calendarId) { temSelecionado = true; break; }
      }
      if (!temSelecionado && estado.calendarId) {
        lista = [{ id: estado.calendarId, name: estado.calendarName || 'Agendinha' }].concat(lista);
      }
      for (var k = 0; k < lista.length; k++) {
        var opt = document.createElement('option');
        opt.value = lista[k].id;
        opt.textContent = lista[k].name || 'Agendinha';
        if (lista[k].id === estado.calendarId) opt.selected = true;
        sel.appendChild(opt);
      }
      sel.disabled = lista.length === 0;
      sel.title = 'Calendário da agendinha';
      sel.addEventListener('change', function () {
        var id = sel.value;
        var nome = estado.calendarName;
        for (var j = 0; j < lista.length; j++) {
          if (lista[j].id === id) { nome = lista[j].name; break; }
        }
        aplicarCalendarioEscolhido({ id: id, name: nome });
        atualizarStatus();
        recarregarAgendinha();
      });
    }

    renderAgendados();
    renderAgendinha();
    renderItens();
    atualizarStatus();
  }

  function renderListaCartoes(containerId, itens, variante, opcoes) {
    var lista = document.getElementById(containerId);
    if (!lista) return;
    lista.innerHTML = '';
    var extra = variante === 'warn' ? ' fmed-card-warn' : (variante === 'ok' ? ' fmed-card-ok' : '');
    var permitirRisco = !!(opcoes && opcoes.riscavel);
    for (var i = 0; i < itens.length; i++) {
      (function (info) {
        var linha = document.createElement('div');
        var riscado = !!info.riscado;
        linha.className = 'fmed-agenda-linha' + extra + (riscado ? ' fmed-agenda-riscado' : '');
        var item = document.createElement('div');
        var vazio = !!info.vazio;
        item.className = 'fmed-agenda-item-fixo' + (vazio ? ' vazio' : '');

        var topo = document.createElement('div');
        topo.className = 'fmed-agenda-item-topo';

        var titulo = document.createElement('div');
        titulo.className = 'fmed-agenda-item-titulo';
        titulo.textContent = String(info.titulo || info.nome || '');
        topo.appendChild(titulo);

        if (info.hora) {
          var hora = document.createElement('div');
          hora.className = 'fmed-agenda-item-hora';
          hora.textContent = String(info.hora);
          topo.appendChild(hora);
        }

        item.appendChild(topo);

        if (info.subtitulo) {
          var sub = document.createElement('div');
          sub.className = 'fmed-agenda-item-sub';
          sub.textContent = String(info.subtitulo);
          item.appendChild(sub);
        }

        linha.appendChild(item);

        if (permitirRisco && !vazio) {
          var toggle = document.createElement('button');
          toggle.type = 'button';
          toggle.className = 'fmed-agenda-btn-linha fmed-agenda-risco-btn' + (riscado ? ' ativo' : '');
          toggle.title = riscado ? 'Desmarcar risco' : 'Riscar item';
          toggle.setAttribute('aria-label', riscado ? 'Desmarcar risco' : 'Riscar item');
          toggle.setAttribute('aria-pressed', riscado ? 'true' : 'false');
          toggle.textContent = '×';
          toggle.addEventListener('click', function () {
            info.riscado = !info.riscado;
            renderAgendados();
            renderAgendinha();
          });
          linha.appendChild(toggle);
        }

        lista.appendChild(linha);
      })(itens[i] || {});
    }
  }

  function obterLinhasAgendinha() {
    var itens = Array.isArray(estado.agendinhaItens) ? estado.agendinhaItens.slice() : [];
    if (!itens.length) itens = [{ titulo: '(sem agendinha marcada para hoje)', hora: '', subtitulo: '', nome: '', vazio: true }];
    return itens;
  }

  function renderAgendinha() {
    renderListaCartoes('fmed-agenda-agendinha', obterLinhasAgendinha(), 'ok', { riscavel: true });
  }

  function renderAgendados() {
    var itens = Array.isArray(estado.agendadosItens) ? estado.agendadosItens.slice() : [];
    if (!itens.length) itens = [{ titulo: 'Nenhum agendado extraído do FastMedic', hora: '', subtitulo: '', nome: '', vazio: true }];
    renderListaCartoes('fmed-agenda-agendados', itens, 'accent', { riscavel: true });
  }

  function moverItem(origem, destino) {
    if (origem === destino) return;
    if (origem < 0 || destino < 0 || origem >= estado.itens.length || destino >= estado.itens.length) return;
    var item = estado.itens.splice(origem, 1)[0];
    estado.itens.splice(destino, 0, item);
    renderItens();
    atualizarStatus();
  }

  function renderItens() {
    var lista = document.getElementById('fmed-agenda-lista');
    if (!lista) return;
    lista.innerHTML = '';
    var btnAdd = document.getElementById('fmed-agenda-add');
    if (btnAdd) btnAdd.disabled = false;

    for (var i = 0; i < estado.itens.length; i++) {
      (function (indice) {
        var linha = document.createElement('div');
        linha.className = 'fmed-agenda-linha fmed-card-warn' +
          (estado.dragIndice === indice ? ' fmed-agenda-dragging' : '') +
          (estado.dragAlvo === indice ? ' fmed-agenda-drop' : '');

        linha.addEventListener('dragover', function (e) {
          e.preventDefault();
          estado.dragAlvo = indice;
          linha.classList.add('fmed-agenda-drop');
        });
        linha.addEventListener('dragleave', function () {
          if (estado.dragAlvo === indice) estado.dragAlvo = null;
          linha.classList.remove('fmed-agenda-drop');
        });
        linha.addEventListener('drop', function (e) {
          e.preventDefault();
          var origem = estado.dragIndice;
          if (origem === null) {
            var raw = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            origem = raw === '' ? NaN : Number(raw);
          }
          estado.dragAlvo = null;
          estado.dragIndice = null;
          if (!isNaN(origem)) moverItem(origem, indice);
          else {
            renderItens();
            atualizarStatus();
          }
        });
        linha.addEventListener('dragend', function () {
          estado.dragIndice = null;
          estado.dragAlvo = null;
          renderItens();
          atualizarStatus();
        });

        var input = document.createElement('input');
        input.className = 'fmed-agenda-desp-input';
        input.type = 'text';
        input.placeholder = 'acolhimento/DESP';
        input.value = estado.itens[indice];
        input.addEventListener('input', function () {
          estado.itens[indice] = input.value;
        });
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            adicionarItem();
          }
        });

        var remover = document.createElement('button');
        remover.type = 'button';
        remover.className = 'fmed-agenda-btn-linha';
        remover.title = 'Remover';
        remover.setAttribute('aria-label', 'Remover item ' + (indice + 1));
        remover.textContent = '×';
        remover.addEventListener('click', function () {
          if (estado.itens.length === 1) {
            estado.itens[0] = '';
          } else {
            estado.itens.splice(indice, 1);
          }
          renderItens();
          atualizarStatus();
        });

        var drag = document.createElement('button');
        drag.type = 'button';
        drag.className = 'fmed-agenda-drag';
        drag.title = 'Arrastar para reordenar';
        drag.setAttribute('aria-label', 'Reordenar item ' + (indice + 1));
        drag.draggable = true;
        drag.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.5"></circle><circle cx="15" cy="5" r="1.5"></circle><circle cx="9" cy="12" r="1.5"></circle><circle cx="15" cy="12" r="1.5"></circle><circle cx="9" cy="19" r="1.5"></circle><circle cx="15" cy="19" r="1.5"></circle></svg>';
        drag.addEventListener('dragstart', function (e) {
          estado.dragIndice = indice;
          estado.dragAlvo = indice;
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(indice));
          }
        });

        linha.appendChild(input);
        linha.appendChild(drag);
        linha.appendChild(remover);

        lista.appendChild(linha);
      })(i);
    }
  }

  function adicionarItem() {
    estado.itens.push('');
    renderItens();
    atualizarStatus();
    var inputs = document.querySelectorAll('#fmed-agenda-lista .fmed-agenda-desp-input');
    if (inputs.length) inputs[inputs.length - 1].focus();
  }

  function contarPacientes() {
    var vistos = {};
    var total = 0;
    function adicionar(nome) {
      var chave = comparable(nome);
      if (!chave || vistos[chave]) return;
      vistos[chave] = true;
      total++;
    }
    for (var i = 0; i < estado.nomesPreAgendadas.length; i++) adicionar(estado.nomesPreAgendadas[i]);
    for (var j = 0; j < estado.nomesAgendinha.length; j++) adicionar(estado.nomesAgendinha[j]);
    for (var k = 0; k < estado.itens.length; k++) adicionar(estado.itens[k]);
    return total;
  }

  function atualizarStatus() {
    var erro = document.getElementById('fmed-agenda-erro');
    var contador = document.getElementById('fmed-agenda-contador');
    var botao = document.getElementById('fmed-agenda-imprimir');

    if (erro) erro.textContent = estado.erroExtracao || '';
    if (contador) {
      var preAgendados = estado.nomesPreAgendadas.length;
      var agendinhas = estado.nomesAgendinha.length;
      var acolhimentos = estado.itens.filter(function (v) { return normalize(v); }).length;
      contador.textContent =
        preAgendados + ' pré-agendados · ' +
        agendinhas + ' agendinhas · ' +
        acolhimentos + ' acolhimento/DESP = ' +
        contarPacientes() + ' pacientes no dia';
    }
    if (botao) botao.disabled = !!estado.enviando;
  }

  function definirAgendinhaItens(itensOuTexto) {
    if (Array.isArray(itensOuTexto)) {
      estado.agendinhaItens = itensOuTexto.length ? itensOuTexto : [{ titulo: '(sem agendinha marcada para hoje)', hora: '', subtitulo: '', nome: '', vazio: true }];
      estado.nomesAgendinha = estado.agendinhaItens.map(function (item) { return item && item.nome ? item.nome : ''; }).filter(Boolean);
      renderAgendinha();
      return;
    }
    var bruto = String(itensOuTexto == null ? '' : itensOuTexto);
    var linhas = bruto.split('\n').map(function (linha) { return String(linha || '').trim(); }).filter(function (linha) { return !!linha; });
    if (!linhas.length) linhas = ['(sem agendinha marcada para hoje)'];
    estado.agendinhaItens = linhas.map(function (linha) {
      var vazio = !normalize(linha) || linha.charAt(0) === '(';
      if (vazio) return { titulo: linha, hora: '', subtitulo: '', nome: '', vazio: true };
      var mHora = linha.match(/^(\d{1,2}:\d{2})\s*-\s*(.*)$/);
      var resto = mHora ? normalize(mHora[2]) : normalize(linha);
      var horaCurta = mHora ? mHora[1] : '';
      var match = resto.match(/^(.*)\s*\(([^()]*)\)\s*$/);
      var nome = match ? normalize(match[1]) : normalize(resto);
      var objetivo = match ? normalize(match[2]) : '';
      return { titulo: nome, hora: horaCurta, subtitulo: objetivo, nome: nome, vazio: false };
    });
    estado.nomesAgendinha = estado.agendinhaItens.map(function (item) { return item.nome; }).filter(Boolean);
    renderAgendinha();
  }

  function recarregarAgendinha() {
    if (estado.demo) {
      renderAgendinha();
      return Promise.resolve();
    }
    estado.agendinhaItens = [{ titulo: 'carregando a agendinha...', hora: '', subtitulo: '', nome: '', vazio: true }];
    estado.nomesAgendinha = [];
    renderAgendinha();
    if (!estado.date) {
      definirAgendinhaItens('(não foi possível ler a agendinha)');
      atualizarStatus();
      return Promise.resolve();
    }
    return buscarAgendinha(estado.date).then(function (itens) {
      definirAgendinhaItens(itens);
    }).catch(function (erro) {
      definirAgendinhaItens('(não foi possível ler a agendinha)\n' + (erro && erro.message ? erro.message : ''));
    }).then(function () {
      atualizarStatus();
    });
  }

  function previewDemonstracao() {
    function aplicar(iso) {
      estado.demo = true;
      estado.enviando = false;
      estado.date = iso || '2026-12-12';
      estado.erroExtracao = '';
      estado.texto = [
        'Hora\tUsuário\tTipo Agendamento\tObservação',
        '07:00\tPACIENTE AGENDADO 01\tPré-Agendada\t',
        '07:30\tPACIENTE AGENDADO 02\tPré-Agendada\t',
        '08:00\tPACIENTE AGENDADO 03\tPré-Agendada\t',
        '08:30\tPACIENTE AGENDADO 04\tPré-Agendada\t',
        '09:00\tPACIENTE AGENDADO 05\tPré-Agendada\t',
        '09:30\tPACIENTE AGENDADO 06\tPré-Agendada\t',
        '10:00\tPACIENTE AGENDADO 07\tPré-Agendada\t',
        '10:30\tPACIENTE AGENDADO 08\tPré-Agendada\t',
        '11:00\tPACIENTE AGENDADO 09\tPré-Agendada\t',
        '11:30\tPACIENTE AGENDADO 10\tPré-Agendada\t'
      ].join('\n');
      estado.nomesPreAgendadas = [];
      estado.agendadosItens = [];
      for (var i = 1; i <= 10; i++) {
        var nome = 'PACIENTE AGENDADO ' + (i < 10 ? '0' + i : String(i));
        var hora = String(6 + Math.floor((i - 1) / 2)).padStart(2, '0') + ':' + ((i - 1) % 2 === 0 ? '00' : '30');
        estado.nomesPreAgendadas.push(nome);
        estado.agendadosItens.push({ titulo: nome, hora: hora, subtitulo: '', nome: nome, vazio: false });
      }
      estado.agendinhaItens = [
        { titulo: 'PACIENTE AGENDINHA 1', hora: '09:30', subtitulo: 'Retorno', nome: 'PACIENTE AGENDINHA 1', vazio: false },
        { titulo: 'PACIENTE AGENDINHA 2', hora: '10:00', subtitulo: 'Renovação de receita', nome: 'PACIENTE AGENDINHA 2', vazio: false },
        { titulo: 'PACIENTE AGENDINHA 3', hora: '10:30', subtitulo: 'Avaliação', nome: 'PACIENTE AGENDINHA 3', vazio: false },
        { titulo: 'PACIENTE AGENDINHA 4', hora: '13:00', subtitulo: 'Pré-natal', nome: 'PACIENTE AGENDINHA 4', vazio: false },
        { titulo: 'PACIENTE AGENDINHA 5', hora: '13:30', subtitulo: 'Consulta', nome: 'PACIENTE AGENDINHA 5', vazio: false }
      ];
      estado.nomesAgendinha = estado.agendinhaItens.map(function (item) { return item.nome; });
      estado.itens = [
        'ACOLHIMENTO 01',
        'ACOLHIMENTO 02',
        'ACOLHIMENTO 03',
        'ACOLHIMENTO 04',
        'ACOLHIMENTO 05',
        'ACOLHIMENTO 06',
        'ACOLHIMENTO 07',
        'ACOLHIMENTO 08',
        'ACOLHIMENTO 09',
        'ACOLHIMENTO 10'
      ];
      renderPainel();
    }
    return obterDataServidor().then(aplicar).catch(function () { aplicar(''); });
  }

  function atualizarSelectCalendario() {
    var sel = document.getElementById('fmed-agenda-calendar-select');
    if (!sel) return;
    var lista = estado.calendarios && estado.calendarios.length ? estado.calendarios : calendariosFallback();
    var atual = sel.value;
    sel.innerHTML = '';
    var temSelecionado = false;
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].id === estado.calendarId) { temSelecionado = true; break; }
    }
    if (!temSelecionado && estado.calendarId) {
      lista = [{ id: estado.calendarId, name: estado.calendarName || 'Agendinha' }].concat(lista);
    }
    for (var k = 0; k < lista.length; k++) {
      var opt = document.createElement('option');
      opt.value = lista[k].id;
      opt.textContent = lista[k].name || 'Agendinha';
      if (lista[k].id === estado.calendarId) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.disabled = lista.length === 0;
  }

  function recarregar() {
    estado.demo = false;
    var salvoInicial = lerCalendarioSalvo();
    if (salvoInicial && salvoInicial.id) aplicarCalendarioEscolhido(salvoInicial);
    if (!estado.calendarios || !estado.calendarios.length) estado.calendarios = calendariosFallback();
    var extraido = { date: '', texto: '', colunaF: [], nomesPreAgendadas: [], agendados: [], erro: '' };
    try {
      extraido = extrairTabela();
    } catch (e) {
      extraido = {
        date: '',
        texto: '',
        colunaF: [],
        nomesPreAgendadas: [],
        agendados: [{ titulo: 'Não foi possível ler os agendados', hora: '', subtitulo: (e && e.message ? e.message : ''), nome: '', vazio: true }],
        erro: 'Não consegui ler a tabela do FastMedic. ' + (e && e.message ? e.message : '')
      };
    }
    estado.texto = extraido.texto;
    estado.nomesPreAgendadas = extraido.nomesPreAgendadas;
    estado.agendadosItens = extraido.agendados && extraido.agendados.length ? extraido.agendados : [{ titulo: 'Nenhum agendado extraído do FastMedic', hora: '', subtitulo: '', nome: '', vazio: true }];
    estado.erroExtracao = extraido.erro || '';
    estado.itens = extraido.colunaF.length ? extraido.colunaF.slice(0) : [''];
    estado.nomesAgendinha = [];
    estado.agendinhaItens = [{ titulo: 'carregando a agendinha...', hora: '', subtitulo: '', nome: '', vazio: true }];
    estado.date = '';

    var salvo = lerCalendarioSalvo();
    if (salvo && salvo.id) aplicarCalendarioEscolhido(salvo);

    renderPainel();
    return carregarCalendarios().then(function () {
      atualizarSelectCalendario();
      return obterDataServidor();
    }).then(function (iso) {
      estado.date = iso;
      atualizarStatus();
      return recarregarAgendinha();
    }).catch(function (erro) {
      estado.date = '';
      estado.erroExtracao = (estado.erroExtracao ? estado.erroExtracao + ' ' : '') + 'Não consegui obter a data do servidor: ' + (erro && erro.message ? erro.message : '');
      definirAgendinhaItens('(não foi possível ler a agendinha)');
      atualizarStatus();
      return Promise.resolve();
    });
  }

  /* ── Impressão local (independente do Google Sheets) ─────────────────── */

  function escaparHtml(valor) {
    return String(valor == null ? '' : valor)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function dataImpressao() {
    var iso = String(estado.date || '');
    var m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    var d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
    if (d && !isNaN(d.getTime())) {
      var dias = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
      var dd = String(d.getDate()).padStart(2, '0');
      var mm = String(d.getMonth() + 1).padStart(2, '0');
      var yyyy = String(d.getFullYear());
      return dias[d.getDay()] + ' - ' + dd + '/' + mm + '/' + yyyy;
    }
    if (iso) return iso;
    return '';
  }

  function imprimirLocal() {
    if (estado.enviando) return;
    estado.enviando = true;
    atualizarStatus();

    var agendados = (estado.agendadosItens || []).filter(function (item) { return item && !item.vazio && normalize(item.nome || item.titulo); });
    var agendinha = (estado.agendinhaItens || []).filter(function (item) { return item && !item.vazio && normalize(item.nome || item.titulo); });
    var acolhimento = (estado.itens || []).map(function (item) { return normalize(item); }).filter(function (item) { return item && item !== '-'; });
    var dataBr = dataImpressao();

    function celulaPaciente(item) {
      var riscado = !!(item && item.riscado);
      var cls = riscado ? ' riscado' : '';
      var nome = escaparHtml((item && (item.titulo || item.nome)) || '');
      var hora = item && item.hora ? '<span class="ag-hora' + cls + '">' + escaparHtml(item.hora) + '</span>' : '';
      var sub = item && item.subtitulo ? '<div class="sub' + cls + '">' + escaparHtml(item.subtitulo) + '</div>' : '';
      return '<div class="ag-cell"><div class="ag-top"><span class="ag-nome' + cls + '">' + nome + '</span>' + hora + '</div>' + sub + '</div>';
    }

    function linhasComChegada(itens) {
      var fonte = itens.length ? itens : [null];
      return fonte.map(function (item) {
        if (!item) {
          return '<tr><td class="col-paciente"></td><td class="col-check"><span class="box"></span></td><td class="col-check"><span class="box"></span></td></tr>';
        }
        return '<tr>' +
          '<td class="col-paciente">' + celulaPaciente(item) + '</td>' +
          '<td class="col-check"><span class="box"></span></td>' +
          '<td class="col-check"><span class="box"></span></td>' +
        '</tr>';
      }).join('');
    }

    function linhasAcolhimento(itens) {
      var fonte = itens.slice();
      var minimo = 10;
      while (fonte.length < minimo) fonte.push('');
      return fonte.map(function (nome, idx) {
        var preenchido = !!normalize(nome);
        var ordem = preenchido ? String(idx + 1) : '';
        var texto = preenchido ? escaparHtml(nome) : '<span class="vazio">&nbsp;</span>';
        return '<tr>' +
          '<td class="col-ordem">' + ordem + '</td>' +
          '<td class="col-paciente">' + texto + '</td>' +
          '<td class="col-check"><span class="box"></span></td>' +
        '</tr>';
      }).join('');
    }

    var html = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">' +
      '<title>Agenda do dia ' + escaparHtml(dataBr) + '</title>' +
      '<style>' +
      '@page { size: A4 portrait; margin: 8mm; }' +
      'html,body{margin:0;padding:0;background:#fff;color:#1a1a1a;font-family:Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
      '.folha{width:194mm;height:140mm;overflow:hidden;box-sizing:border-box;}' +
      '.topo{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:3mm;padding-bottom:1.5mm;border-bottom:1px solid #999;}' +
      '.titulo{font-size:12pt;font-weight:700;letter-spacing:0.01em;}' +
      '.data{font-size:8.5pt;color:#333;}' +
      '.cols{display:grid;grid-template-columns:1.15fr 0.85fr;gap:7mm;align-items:start;}' +
      '.col{min-width:0;}' +
      '.secao{margin-bottom:2.5mm;}' +
      'table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7.4pt;}' +
      'th,td{border:1px solid #9a9a9a;padding:0.7mm 1.2mm;vertical-align:middle;}' +
      'th{background:#111;color:#fff;font-size:6.3pt;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;text-align:left;border-color:#111;}' +
      'tbody tr:nth-child(even) td{background:#efefef;}' +
      '.col-check{width:12mm;text-align:center;}' +
      '.col-ordem{width:10mm;text-align:center;}' +
      '.col-paciente{width:auto;}' +
      '.box{display:inline-block;width:2.8mm;height:2.8mm;border:1px solid #555;border-radius:1px;vertical-align:middle;background:#fff;}' +
      '.ag-top{display:flex;justify-content:space-between;gap:2.5mm;align-items:baseline;}' +
      '.ag-nome{font-weight:500;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.2;}' +
      '.ag-hora{flex:0 0 auto;color:#444;font-size:6.7pt;white-space:nowrap;font-variant-numeric:tabular-nums;line-height:1.2;}' +
      '.sub{margin-top:0.2mm;font-size:6.1pt;color:#555;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.riscado{text-decoration:line-through;text-decoration-thickness:0.35mm;color:#777;}' +
      '.vazio{color:#666;}' +
      '</style></head><body>' +
      '<div class="folha">' +
      '  <div class="topo"><div class="titulo">Agenda do dia</div><div class="data">' + escaparHtml(dataBr) + '</div></div>' +
      '  <div class="cols">' +
      '    <div class="col">' +
      '      <div class="secao">' +
      '        <table><thead><tr><th class="col-paciente">Agendados</th><th class="col-check">Chegou</th><th class="col-check">Atendido</th></tr></thead><tbody>' + linhasComChegada(agendados) + '</tbody></table>' +
      '      </div>' +
      '      <div class="secao">' +
      '        <table><thead><tr><th class="col-paciente">Agendinha</th><th class="col-check">Chegou</th><th class="col-check">Atendido</th></tr></thead><tbody>' + linhasComChegada(agendinha) + '</tbody></table>' +
      '      </div>' +
      '    </div>' +
      '    <div class="col">' +
      '      <div class="secao">' +
      '        <table><thead><tr><th class="col-ordem">Ordem</th><th class="col-paciente">Acolhimento / DESP</th><th class="col-check">Atendido</th></tr></thead><tbody>' + linhasAcolhimento(acolhimento) + '</tbody></table>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</div>' +
      '<script>window.onload=function(){window.focus();window.print();};</script>' +
      '</body></html>';

    var janela = window.open('', '_blank');
    if (!janela) {
      estado.enviando = false;
      atualizarStatus();
      var erroEl = document.getElementById('fmed-agenda-erro');
      if (erroEl) erroEl.textContent = 'Não foi possível abrir a janela de impressão. Permita pop-ups para este site.';
      return;
    }
    janela.document.open();
    janela.document.write(html);
    janela.document.close();
    estado.enviando = false;
    atualizarStatus();
  }

  if (window.__FASTMEDIC_AGENDA_PREVIEW__) {
    previewDemonstracao();
  } else {
    iniciar();
  }
})();
