'use strict';
/* Estudos Offline — player local das aulas baixadas + cronograma de metas */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const media = p => window.MODO_NUVEM ? urlMidia(p) : 'media/' + p.split('/').map(encodeURIComponent).join('/');
const hojeISO = () => { const d = new Date(); return iso(d); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const deISO = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
const fmtData = s => { const d = deISO(s); return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }); };
const fmtTempo = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${m}:${String(ss).padStart(2, '0')}`; };

const ICONES = {
  video: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M10 8.5l5 3.5-5 3.5z"/></svg>',
  pdf: '<svg class="ic" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  arquivo: '<svg class="ic" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
  outro: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>',
  feito: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg>',
  seta: '<svg class="seta" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
};

/* ---------------- estado ---------------- */
const S = { catalogo: null, metas: [], aulas: new Map(), ordem: new Map(), p: null };

function progressoPadrao() {
  return { aulas: {}, notas: {}, metas: {}, prefs: { vel: 1, auto: true, tema: null, plano: '1fase' }, recentes: [] };
}
let salvarTimer = null;
function salvar(imediato = false) {
  clearTimeout(salvarTimer);
  if (S.p) S.p._t = Date.now();
  $('#statusSalvo').textContent = '…';
  const envia = () => fetch('/api/progresso', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(S.p) })
    .then(r => { $('#statusSalvo').textContent = r.ok ? 'salvo ✓' : 'erro ao salvar'; })
    .catch(() => { $('#statusSalvo').textContent = 'erro ao salvar'; });
  if (imediato) { navigator.sendBeacon?.('/api/progresso', new Blob([JSON.stringify(S.p)], { type: 'application/json' })) || envia(); }
  else salvarTimer = setTimeout(envia, 800);
}
const pa = id => S.p.aulas[id] || (S.p.aulas[id] = {});
const feita = id => !!S.p.aulas[id]?.f;
function marcar(id, valor) {
  const a = pa(id); a.f = valor ? 1 : 0; a.t = Date.now();
  salvar();
}
function tocouRecente(id) {
  S.p.recentes = [id, ...S.p.recentes.filter(x => x !== id)].slice(0, 30);
}

/* ---------------- dados ---------------- */
async function carregar() {
  if (window.prontoNuvem) await window.prontoNuvem;
  const [cat, metas, prog, edital, provas, questoes] = await Promise.all(
    ['/api/catalogo', '/api/metas', '/api/progresso', '/api/dados/edital.json', '/api/dados/provas.json', '/api/dados/questoes.json']
      .map(u => fetch(u).then(r => r.ok ? r.json() : null)));
  S.catalogo = cat; S.metas = metas;
  S.edital = edital || []; S.provas = provas || []; S.questoes = questoes || {};
  S.p = Object.assign(progressoPadrao(), prog);
  S.p.prefs = Object.assign(progressoPadrao().prefs, prog.prefs || {});
  for (const c of cat.cursos) {
    const lista = [];
    c.modulos.forEach((m, mi) => m.aulas.forEach(a => {
      if (!S.aulas.has(a.id)) S.aulas.set(a.id, { ...a, curso: c, mod: mi });
      lista.push(a.id);
    }));
    S.ordem.set(c.id, lista);
  }
  aplicaTema();
}
function progressoCurso(c) {
  let tot = 0, ok = 0;
  for (const m of c.modulos) for (const a of m.aulas) if (a.arquivo) { tot++; if (feita(a.id)) ok++; }
  return { tot, ok, pct: tot ? Math.round(ok / tot * 100) : 0 };
}

/* ---------------- tema / menu ---------------- */
function aplicaTema() {
  const t = S.p?.prefs?.tema;
  if (t) document.documentElement.dataset.tema = t; else delete document.documentElement.dataset.tema;
}
$('#btnTema').onclick = () => {
  const escuroAgora = getComputedStyle(document.documentElement).colorScheme === 'dark';
  S.p.prefs.tema = escuroAgora ? 'claro' : 'escuro'; aplicaTema(); salvar();
};
$('#menuMovel').onclick = () => $('#lateral').classList.toggle('aberta');

/* ---------------- roteador ---------------- */
const app = $('#app');
let limpeza = null;
function rota() {
  if (limpeza) { limpeza(); limpeza = null; }
  if (window.antesDeRota) antesDeRota();
  $('#lateral').classList.remove('aberta');
  const [_, nome = 'inicio', arg = '', arg2 = ''] = location.hash.split('/');
  const navAtiva = { curso: 'cursos', aula: 'cursos', grupo: 'cursos', simulado: 'simulados' }[nome] || nome;
  $$('.nav a').forEach(a => a.classList.toggle('ativo', a.dataset.rota === navAtiva));
  window.scrollTo(0, 0);
  const v = TELAS[nome] || telaInicio;
  v(decodeURIComponent(arg), decodeURIComponent(arg2));
}
const TELAS = {};
window.addEventListener('hashchange', rota);

/* ---------------- telas ---------------- */
function telaInicio() {
  const ultimo = S.p.recentes.map(id => S.aulas.get(id)).find(Boolean);
  const totAulas = [...S.aulas.values()].filter(a => a.arquivo).length;
  const totFeitas = [...S.aulas.values()].filter(a => a.arquivo && feita(a.id)).length;
  const plano = S.metas.find(p => p.id === S.p.prefs.plano) || S.metas[0];
  const ag = plano ? agenda(plano) : null;
  const hoje = hojeISO();
  let metaHoje = null;
  if (ag) {
    const idx = ag.porData.get(hoje) || [];
    const pend = plano.metas.findIndex((m, i) => !metaFeita(plano, i));
    metaHoje = idx.length ? idx : (pend >= 0 ? [pend] : []);
  }
  const p = ultimo ? (S.p.aulas[ultimo.id] || {}) : {};
  app.innerHTML = `
    <h1>Olá! Bons estudos.</h1>
    <p class="sub">Tudo aqui roda no seu computador, a partir dos arquivos baixados no Google Drive.</p>
    <div id="ganchoInicio"></div>
    <div class="grade-inicio">
      <div class="cartao continuar">
        ${ultimo ? `
          <div class="mudo">Continuar de onde parou</div>
          <div class="titulo">${esc(ultimo.titulo)}</div>
          <div class="mudo">${esc(ultimo.curso.titulo)} · ${esc(ultimo.curso.modulos[ultimo.mod].titulo)}</div>
          ${p.d ? `<div class="barra"><i style="width:${Math.min(100, (p.p || 0) / p.d * 100)}%"></i></div><div class="mudo" style="font-size:13px">${fmtTempo(p.p)} de ${fmtTempo(p.d)}</div>` : ''}
          <div><a class="botao primario" href="#/aula/${ultimo.id}">▶ Continuar</a></div>`
        : `<div class="titulo">Comece pelos cursos</div><div class="mudo">Escolha um curso ou siga o cronograma de metas.</div><div class="linha"><a class="botao primario" href="#/cursos">Ver cursos</a><a class="botao" href="#/metas">Ver metas</a></div>`}
      </div>
      <div class="cartao continuar">
        <div class="mudo">Meta de hoje · ${esc(plano?.nome || '')}</div>
        ${metaHoje && metaHoje.length ? metaHoje.map(i => {
          const r = resumoMeta(plano, i);
          return `<div class="titulo">${esc(plano.metas[i].titulo)}</div>
            <div class="barra ${r.pct === 100 ? 'ok' : ''}"><i style="width:${r.pct}%"></i></div>
            <div class="mudo" style="font-size:13px">${r.ok} de ${r.tot} tarefas</div>`;
        }).join('') + `<div><a class="botao" href="#/metas/${plano.id}/${metaHoje[0]}">Abrir meta</a></div>`
        : `<div class="mudo">Configure o cronograma em Metas.</div><div><a class="botao" href="#/metas">Abrir metas</a></div>`}
      </div>
    </div>
    <div class="estat" style="margin-top:18px">
      <div class="cartao"><span class="mudo">Aulas concluídas</span><b>${totFeitas.toLocaleString('pt-BR')}</b><span class="mudo">de ${totAulas.toLocaleString('pt-BR')}</span></div>
      <div class="cartao"><span class="mudo">Cursos</span><b>${S.catalogo.cursos.length}</b><span class="mudo">disponíveis offline</span></div>
      <div class="cartao"><span class="mudo">Metas concluídas</span><b>${plano ? plano.metas.filter((m, i) => metaFeita(plano, i)).length : 0}</b><span class="mudo">de ${plano ? plano.metas.length : 0} (${esc(plano?.id === '2fase' ? '2ª fase' : '1ª fase')})</span></div>
    </div>
    ${window.ganchoInicioHTML2 ? ganchoInicioHTML2() : ''}
    ${window.ganchoInicioHTML ? ganchoInicioHTML() : ''}
    <h2>Vistos recentemente</h2>
    <div class="cartao recentes">
      ${S.p.recentes.slice(0, 8).map(id => S.aulas.get(id)).filter(Boolean).map(a => `
        <a href="#/aula/${a.id}">${feita(a.id) ? ICONES.feito : ICONES[a.tipo]}<span style="flex:1">${esc(a.titulo)}<br><span class="mudo" style="font-size:13px">${esc(a.curso.titulo)}</span></span></a>`).join('') || '<div class="vazio">Nenhuma aula vista ainda.</div>'}
    </div>`;
}

function cartaoCurso(c) {
  const r = progressoCurso(c);
  return `<a class="cartao cartao-curso" href="#/curso/${c.id}">
    <div class="nome">${esc(c.titulo)}</div>
    <div class="barra ${r.pct === 100 ? 'ok' : ''}"><i style="width:${r.pct}%"></i></div>
    <div class="info"><span>${r.tot} itens</span><span>${r.pct}%</span></div></a>`;
}
function telaCursos() {
  const principais = S.catalogo.cursos.filter(c => !c.grupo);
  const grupos = {};
  S.catalogo.cursos.filter(c => c.grupo).forEach(c => (grupos[c.grupo] ||= []).push(c));
  app.innerHTML = `
    <h1>Cursos</h1><p class="sub">${S.catalogo.cursos.length} cursos baixados.</p>
    <input class="campo" id="filtro" placeholder="Filtrar cursos…" style="max-width:360px;margin-bottom:16px">
    <div class="grade-cursos" id="gradeCursos">${principais.map(cartaoCurso).join('')}</div>
    ${Object.entries(grupos).map(([g, cs]) => `
      <h2>${esc(g)}</h2>
      <a class="cartao cartao-curso" href="#/grupo/${encodeURIComponent(g)}" style="max-width:420px">
        <div class="nome">${cs.length} mini-cursos</div>
        <div class="barra"><i style="width:${Math.round(cs.reduce((s, c) => s + progressoCurso(c).ok, 0) / Math.max(1, cs.reduce((s, c) => s + progressoCurso(c).tot, 0)) * 100)}%"></i></div>
        <div class="info"><span>${cs.reduce((s, c) => s + progressoCurso(c).tot, 0)} vídeos</span><span>abrir →</span></div></a>`).join('')}`;
  $('#filtro').oninput = e => {
    const q = semAcento(e.target.value);
    const lista = S.catalogo.cursos.filter(c => semAcento(c.titulo).includes(q));
    $('#gradeCursos').innerHTML = (q ? lista : principais).map(cartaoCurso).join('') || '<div class="vazio">Nenhum curso.</div>';
  };
}
function telaGrupo(g) {
  const cs = S.catalogo.cursos.filter(c => c.grupo === g);
  app.innerHTML = `<div class="migalha"><a href="#/cursos">Cursos</a> ›</div><h1>${esc(g)}</h1><p class="sub">${cs.length} mini-cursos</p>
    <div class="grade-cursos compacta">${cs.map(cartaoCurso).join('')}</div>`;
}

function htmlModulos(c, atual) {
  return c.modulos.map((m, mi) => {
    const disp = m.aulas.filter(a => a.arquivo);
    const ok = disp.filter(a => feita(a.id)).length;
    const aberto = atual ? S.aulas.get(atual)?.mod === mi : c.modulos.length <= 3;
    return `<div class="modulo ${aberto ? 'aberto' : ''}">
      <button class="modulo-cab">${ICONES.seta}<span class="t">${esc(m.titulo)}</span><span class="c">${ok}/${disp.length}</span></button>
      <div class="lista-aulas">${m.aulas.map(a => {
        const pr = S.p.aulas[a.id];
        const pct = pr?.d && !pr.f ? Math.round((pr.p || 0) / pr.d * 100) : 0;
        return a.arquivo
          ? `<a class="item-aula ${feita(a.id) ? 'feito' : ''} ${a.id === atual ? 'atual' : ''}" href="#/aula/${a.id}" data-id="${a.id}">${feita(a.id) ? ICONES.feito : ICONES[a.tipo]}<span class="t">${esc(a.titulo)}</span>${pct > 2 ? `<span class="pct">${pct}%</span>` : ''}</a>`
          : `<div class="item-aula indisp" title="Não disponível offline (questionário, link ou arquivo removido)">${ICONES.outro}<span class="t">${esc(a.titulo)}</span></div>`;
      }).join('')}</div></div>`;
  }).join('');
}
function ligaModulos(el) {
  $$('.modulo-cab', el).forEach(b => b.onclick = () => b.parentElement.classList.toggle('aberto'));
}
function telaCurso(id) {
  const c = S.catalogo.cursos.find(x => String(x.id) === id);
  if (!c) return telaCursos();
  const r = progressoCurso(c);
  const ordem = S.ordem.get(c.id).filter(i => S.aulas.get(i)?.arquivo);
  const prox = ordem.find(i => !feita(i)) || ordem[0];
  app.innerHTML = `
    <div class="migalha"><a href="#/cursos">Cursos</a>${c.grupo ? ` › <a href="#/grupo/${encodeURIComponent(c.grupo)}">${esc(c.grupo)}</a>` : ''} ›</div>
    <h1>${esc(c.titulo)}</h1>
    <div class="linha" style="margin:10px 0 18px">
      <div class="barra ${r.pct === 100 ? 'ok' : ''}" style="width:220px"><i style="width:${r.pct}%"></i></div>
      <span class="mudo">${r.ok} de ${r.tot} concluídos (${r.pct}%)</span><span class="espaco"></span>
      ${prox ? `<a class="botao primario" href="#/aula/${prox}">▶ ${r.ok ? 'Continuar' : 'Começar'}</a>` : ''}
      <button class="botao" id="abrirTodos">Expandir tudo</button>
    </div>
    <div class="cartao" id="mods">${htmlModulos(c, null)}</div>`;
  ligaModulos(app);
  $('#abrirTodos').onclick = e => {
    const abrir = e.target.textContent.startsWith('Expandir');
    $$('.modulo', app).forEach(m => m.classList.toggle('aberto', abrir));
    e.target.textContent = abrir ? 'Recolher tudo' : 'Expandir tudo';
  };
}

function telaAula(id, inicio) {
  const a = S.aulas.get(Number(id));
  if (!a) { app.innerHTML = '<div class="vazio">Aula não encontrada.</div>'; return; }
  const c = a.curso, m = c.modulos[a.mod];
  const ordem = S.ordem.get(c.id).filter(i => S.aulas.get(i)?.arquivo);
  const pos = ordem.indexOf(a.id);
  const ant = ordem[pos - 1], prox = ordem[pos + 1];
  tocouRecente(a.id); salvar();
  const vel = S.p.prefs.vel || 1;
  const conteudo = !a.arquivo
    ? `<div class="cartao vazio">Este item não está disponível offline.</div>`
    : a.tipo === 'video'
      ? `<div class="player"><video id="video" controls preload="metadata" src="${media(a.arquivo)}"></video></div>`
      : `<div class="player-pdf"><iframe src="${media(a.arquivo)}#view=FitH" title="${esc(a.titulo)}"></iframe></div>`;
  app.innerHTML = `
    <div class="aula-layout">
      <div>
        <div class="migalha"><a href="#/curso/${c.id}">${esc(c.titulo)}</a> › ${esc(m.titulo)}</div>
        <h1 style="font-size:22px">${esc(a.titulo)}</h1>
        <div style="margin-top:14px">${conteudo}</div>
        <div class="barra-aula">
          <a class="botao" ${ant ? `href="#/aula/${ant}"` : 'disabled'} title="Anterior (P)">‹ Anterior</a>
          <button class="botao ${feita(a.id) ? 'ok' : ''}" id="btnFeito">${feita(a.id) ? '✓ Concluída' : 'Marcar como concluída'}</button>
          <a class="botao primario" ${prox ? `href="#/aula/${prox}"` : 'disabled'} title="Próxima (N)">Próxima ›</a>
          <span class="espaco"></span>
          ${a.tipo === 'video' ? `
            <button class="botao-fantasma" id="voltar10" title="Voltar 10s (J)">↺ 10s</button>
            <button class="botao-fantasma" id="avancar10" title="Avançar 10s (L)">10s ↻</button>
            <div class="velocidades" id="vels">${[0.75, 1, 1.25, 1.5, 1.75, 2].map(v => `<button data-v="${v}" class="${v === vel ? 'ativo' : ''}">${v}×</button>`).join('')}</div>
            <label class="chip"><input type="checkbox" id="auto" ${S.p.prefs.auto ? 'checked' : ''}> próxima automática</label>`
          : a.arquivo ? `<a class="botao" href="${media(a.arquivo)}" target="_blank">Abrir em nova aba ↗</a>` : ''}
        </div>
        <div id="ganchoAula"></div>
        <div id="ganchoAula2"></div>
        ${a.tipo === 'video' ? `<div class="atalhos"><kbd>Espaço</kbd> pausar · <kbd>J</kbd>/<kbd>L</kbd> ±10s · <kbd>←</kbd>/<kbd>→</kbd> ±5s · <kbd>&lt;</kbd>/<kbd>&gt;</kbd> velocidade · <kbd>F</kbd> tela cheia · <kbd>N</kbd>/<kbd>P</kbd> próxima/anterior</div>` : ''}
        <div class="notas" style="margin-top:18px"><h3 style="margin-bottom:8px">Minhas anotações</h3>
          <textarea id="nota" placeholder="Escreva aqui… (salva sozinho)">${esc(S.p.notas[a.id] || '')}</textarea></div>
      </div>
      <aside class="cartao painel-lateral">
        <div class="cab"><b>${esc(c.titulo)}</b><div class="mudo" style="font-size:13px">${progressoCurso(c).ok} de ${progressoCurso(c).tot} concluídos</div></div>
        <div id="mods">${htmlModulos(c, a.id)}</div>
      </aside>
    </div>`;
  ligaModulos(app);
  if (window.ganchoAula) ganchoAula(a, $('#ganchoAula'));
  if (window.ganchoAula2) ganchoAula2(a, $('#ganchoAula2'), $('#video'));
  $('.item-aula.atual', app)?.scrollIntoView({ block: 'center' });
  const btnFeito = $('#btnFeito');
  const atualizaFeito = () => {
    btnFeito.className = 'botao ' + (feita(a.id) ? 'ok' : '');
    btnFeito.textContent = feita(a.id) ? '✓ Concluída' : 'Marcar como concluída';
    const it = $(`.item-aula[data-id="${a.id}"]`); if (it) { it.classList.toggle('feito', feita(a.id)); it.querySelector('.ic').outerHTML = feita(a.id) ? ICONES.feito : ICONES[a.tipo]; }
  };
  btnFeito.onclick = () => { marcar(a.id, !feita(a.id)); atualizaFeito(); };
  $('#nota').oninput = e => { S.p.notas[a.id] = e.target.value; if (!e.target.value) delete S.p.notas[a.id]; salvar(); };

  const video = $('#video');
  const tecla = e => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    const k = e.key;
    if (k === 'n' || k === 'N') { if (prox) location.hash = `#/aula/${prox}`; return; }
    if (k === 'p' || k === 'P') { if (ant) location.hash = `#/aula/${ant}`; return; }
    if (!video) return;
    if (k === ' ' || k === 'k') { e.preventDefault(); video.paused ? video.play() : video.pause(); }
    else if (k === 'j') video.currentTime -= 10;
    else if (k === 'l') video.currentTime += 10;
    else if (k === 'ArrowLeft') { e.preventDefault(); video.currentTime -= 5; }
    else if (k === 'ArrowRight') { e.preventDefault(); video.currentTime += 5; }
    else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : video.requestFullscreen();
    else if (k === '>' || k === '<') {
      const vs = [0.75, 1, 1.25, 1.5, 1.75, 2]; let i = vs.indexOf(video.playbackRate); if (i < 0) i = 1;
      setVel(vs[Math.max(0, Math.min(vs.length - 1, i + (k === '>' ? 1 : -1)))]);
    }
  };
  document.addEventListener('keydown', tecla);
  if (!video) { limpeza = () => document.removeEventListener('keydown', tecla); return; }

  const pr = pa(a.id);
  function setVel(v) {
    video.playbackRate = v; S.p.prefs.vel = v; salvar();
    $$('#vels button').forEach(b => b.classList.toggle('ativo', Number(b.dataset.v) === v));
  }
  $$('#vels button').forEach(b => b.onclick = () => setVel(Number(b.dataset.v)));
  $('#voltar10').onclick = () => video.currentTime -= 10;
  $('#avancar10').onclick = () => video.currentTime += 10;
  $('#auto').onchange = e => { S.p.prefs.auto = e.target.checked; salvar(); };
  video.addEventListener('loadedmetadata', () => {
    video.playbackRate = vel;
    pr.d = video.duration;
    if (Number(inicio) > 0) video.currentTime = Number(inicio);
    else if (pr.p > 10 && pr.p < video.duration - 15) video.currentTime = pr.p;
    video.play().catch(() => {});
  });
  let ultimoSalvo = 0;
  video.addEventListener('timeupdate', () => {
    pr.p = video.currentTime; pr.t = Date.now();
    if (!pr.f && video.duration && video.currentTime / video.duration > 0.9) { pr.f = 1; atualizaFeito(); salvar(); }
    if (Date.now() - ultimoSalvo > 5000) { ultimoSalvo = Date.now(); salvar(); }
  });
  video.addEventListener('pause', () => salvar());
  video.addEventListener('error', () => { if (!window.MODO_NUVEM) verificaDrive(true); });
  video.addEventListener('ended', () => {
    pr.f = 1; pr.p = 0; atualizaFeito(); salvar();
    if (S.p.prefs.auto && prox) setTimeout(() => { location.hash = `#/aula/${prox}`; }, 1200);
  });
  const sair = () => { pr.p = video.currentTime; salvar(true); };
  window.addEventListener('beforeunload', sair);
  limpeza = () => { sair(); video.pause(); video.removeAttribute('src'); video.load(); document.removeEventListener('keydown', tecla); window.removeEventListener('beforeunload', sair); };
}

function telaBusca(q = '') {
  app.innerHTML = `<h1>Buscar</h1><p class="sub">Procure por qualquer aula ou material em todos os cursos.</p>
    <input class="campo" id="q" placeholder="Ex.: transformada de laplace" value="${esc(q)}" autofocus style="max-width:520px">
    <div id="res" style="margin-top:16px"></div>`;
  const todas = [...S.aulas.values()].filter(a => a.arquivo);
  const roda = () => {
    const termos = semAcento($('#q').value).split(/\s+/).filter(Boolean);
    if (!termos.length) { $('#res').innerHTML = ''; return; }
    const r = todas.filter(a => { const t = semAcento(a.titulo + ' ' + a.curso.titulo + ' ' + a.curso.modulos[a.mod].titulo); return termos.every(x => t.includes(x)); });
    $('#res').innerHTML = `<div class="mudo" style="margin-bottom:8px">${r.length} resultado(s)</div>
      <div class="cartao recentes">${r.slice(0, 200).map(a => `<a href="#/aula/${a.id}">${feita(a.id) ? ICONES.feito : ICONES[a.tipo]}<span style="flex:1">${esc(a.titulo)}<br><span class="mudo" style="font-size:13px">${esc(a.curso.titulo)} · ${esc(a.curso.modulos[a.mod].titulo)}</span></span></a>`).join('') || '<div class="vazio">Nada encontrado.</div>'}</div>`;
  };
  let t; $('#q').oninput = () => { clearTimeout(t); t = setTimeout(roda, 150); };
  roda(); $('#q').focus();
}

/* ---------------- metas ---------------- */
const DSEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
function cfgPlano(plano) {
  const m = S.p.metas[plano.id] ||= {};
  m.inicio ||= hojeISO(); m.dias ||= [1, 2, 3, 4, 5, 6]; m.porDia ||= 1; m.itens ||= {}; m.check ||= {}; m.replans ||= [];
  return m;
}
const chaveItem = (mi, si, ii) => `${mi}-${si}-${ii}`;
function itemFeito(plano, mi, si, ii) {
  const cfg = cfgPlano(plano), it = plano.metas[mi].secoes[si].itens[ii];
  const k = chaveItem(mi, si, ii);
  if (k in cfg.itens) return !!cfg.itens[k];
  return it.aula ? feita(it.aula) : false;
}
function resumoMeta(plano, mi) {
  const m = plano.metas[mi]; let tot = 0, ok = 0;
  m.secoes.forEach((s, si) => s.itens.forEach((_, ii) => { tot++; if (itemFeito(plano, mi, si, ii)) ok++; }));
  if (!tot) { const f = !!cfgPlano(plano).itens[`m${mi}`]; return { tot: 1, ok: f ? 1 : 0, pct: f ? 100 : 0 }; }
  return { tot, ok, pct: Math.round(ok / tot * 100) };
}
const metaFeita = (plano, mi) => resumoMeta(plano, mi).pct === 100;
function agenda(plano) {
  const cfg = cfgPlano(plano);
  const dias = cfg.dias.length ? cfg.dias : [1, 2, 3, 4, 5, 6];
  const replans = new Map(cfg.replans.map(r => [r.idx, r.data]));
  const porMeta = [], porData = new Map();
  let d = deISO(cfg.inicio), usados = 0;
  const avanca = () => { do { d.setDate(d.getDate() + 1); } while (!dias.includes(d.getDay())); usados = 0; };
  while (!dias.includes(d.getDay())) d.setDate(d.getDate() + 1);
  plano.metas.forEach((_, i) => {
    if (replans.has(i)) { d = deISO(replans.get(i)); usados = 0; while (!dias.includes(d.getDay())) d.setDate(d.getDate() + 1); }
    else if (usados >= cfg.porDia) avanca();
    const k = iso(d); porMeta[i] = k; usados++;
    (porData.get(k) || porData.set(k, []).get(k)).push(i);
  });
  return { porMeta, porData };
}
function statusMeta(plano, mi, data) {
  const r = resumoMeta(plano, mi);
  if (r.pct === 100) return 'feita';
  if (data < hojeISO()) return 'atrasada';
  return r.ok ? 'parcial' : '';
}

function telaMetas(planoId, metaArg) {
  const plano = S.metas.find(p => p.id === planoId) || S.metas.find(p => p.id === S.p.prefs.plano) || S.metas[0];
  if (!plano) { app.innerHTML = '<div class="vazio">Nenhum cronograma encontrado.</div>'; return; }
  if (S.p.prefs.plano !== plano.id) { S.p.prefs.plano = plano.id; salvar(); }
  const cfg = cfgPlano(plano);
  let ag = agenda(plano);
  const pend = plano.metas.findIndex((_, i) => !metaFeita(plano, i));
  let sel = metaArg !== '' && !isNaN(Number(metaArg)) ? Number(metaArg) : (ag.porData.get(hojeISO())?.[0] ?? (pend >= 0 ? pend : 0));
  let mes = deISO(ag.porMeta[sel] || hojeISO()); mes.setDate(1);
  let modo = 'cal';

  const feitas = () => plano.metas.filter((_, i) => metaFeita(plano, i)).length;
  app.innerHTML = `
    <h1>Cronograma de metas</h1>
    <p class="sub">Marque as tarefas conforme estuda. As aulas que você conclui no player são marcadas aqui automaticamente.</p>
    <div class="linha">
      <div class="abas" id="planos">${S.metas.map(p => `<button data-id="${p.id}" class="${p.id === plano.id ? 'ativo' : ''}">${esc(p.nome)}</button>`).join('')}</div>
      <span class="espaco"></span>
      <div class="abas" id="modos"><button data-m="cal" class="ativo">Calendário</button><button data-m="lista">Lista</button><button data-m="check">Checklists da prova</button></div>
    </div>
    <div class="cartao config">
      <label>Início do cronograma<input type="date" class="campo" id="inicio" value="${cfg.inicio}" style="width:170px"></label>
      <label>Dias de estudo<div class="dias" id="dias">${DSEM.map((n, i) => `<button data-d="${i}" class="${cfg.dias.includes(i) ? 'ativo' : ''}">${n[0]}${n[1]}</button>`).join('')}</div></label>
      <label>Metas por dia<select class="campo" id="porDia" style="width:110px">${[1, 2, 3, 4].map(n => `<option ${n === cfg.porDia ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <div style="flex:1;min-width:200px"><div class="mudo" style="font-size:12px;margin-bottom:6px" id="resumoPlano"></div><div class="barra ok"><i id="barraPlano"></i></div></div>
      <button class="botao" id="replan" title="Reagenda as metas não concluídas a partir de hoje">↻ Replanejar a partir de hoje</button>
    </div>
    <div class="metas-layout">
      <div id="esq"></div>
      <div class="cartao meta-det" id="det"></div>
    </div>`;

  const atualizaResumo = () => {
    const f = feitas(), t = plano.metas.length;
    const fim = ag.porMeta[t - 1];
    $('#resumoPlano').textContent = `${f} de ${t} metas concluídas · término previsto: ${fim ? fmtData(fim) : '—'}`;
    $('#barraPlano').style.width = `${Math.round(f / t * 100)}%`;
  };
  const replaneja = () => { ag = agenda(plano); atualizaResumo(); desenhaEsq(); desenhaDet(); salvar(); };

  function desenhaEsq() {
    const esq = $('#esq');
    if (modo === 'lista') {
      esq.innerHTML = `<div class="cartao lista-metas">${plano.metas.map((m, i) => {
        const r = resumoMeta(plano, i), st = statusMeta(plano, i, ag.porMeta[i]);
        return `<button class="lm ${i === sel ? 'sel' : ''}" data-i="${i}">
          <span class="cal-meta ${st}" style="min-width:46px;text-align:center">${m.numero}</span>
          <span style="flex:1"><b>${esc(m.titulo)}</b><br><span class="mudo" style="font-size:12px">${fmtData(ag.porMeta[i])} · ${m.secoes.map(s => s.sigla).filter(Boolean).join(' · ')}</span></span>
          <span class="barra ${r.pct === 100 ? 'ok' : ''}"><i style="width:${r.pct}%"></i></span><span class="mudo" style="width:38px;text-align:right;font-size:12px">${r.pct}%</span></button>`;
      }).join('')}</div>`;
      $$('.lm', esq).forEach(b => b.onclick = () => { sel = Number(b.dataset.i); desenhaDet(); $$('.lm', esq).forEach(x => x.classList.toggle('sel', x === b)); });
      $(`.lm[data-i="${sel}"]`, esq)?.scrollIntoView({ block: 'center' });
      return;
    }
    if (modo === 'check') {
      esq.innerHTML = plano.checklists.map((c, ci) => {
        const ok = c.itens.filter((_, ii) => cfg.check[`${ci}-${ii}`]).length;
        return `<div class="cartao checklist"><div class="linha"><h3 style="flex:1">${esc(c.titulo)}</h3><span class="chip">${ok}/${c.itens.length}</span></div>
          ${c.itens.map((t, ii) => `<label class="tarefa ${cfg.check[`${ci}-${ii}`] ? 'feita' : ''}"><input type="checkbox" data-k="${ci}-${ii}" ${cfg.check[`${ci}-${ii}`] ? 'checked' : ''}><span class="tt">${esc(t)}</span></label>`).join('')}</div>`;
      }).join('') || '<div class="vazio">Sem checklists.</div>';
      $$('input[data-k]', esq).forEach(i => i.onchange = () => { if (i.checked) cfg.check[i.dataset.k] = 1; else delete cfg.check[i.dataset.k]; salvar(); desenhaEsq(); });
      return;
    }
    const ano = mes.getFullYear(), m = mes.getMonth();
    const ini = new Date(ano, m, 1 - new Date(ano, m, 1).getDay());
    const hoje = hojeISO();
    let cel = '';
    for (let k = 0; k < 42; k++) {
      const d = new Date(ini); d.setDate(ini.getDate() + k);
      const ds = iso(d), lst = ag.porData.get(ds) || [];
      cel += `<div class="cal-dia ${d.getMonth() !== m ? 'fora' : ''} ${ds === hoje ? 'hoje' : ''}"><span class="n">${d.getDate()}</span>
        ${lst.map(i => `<button class="cal-meta ${statusMeta(plano, i, ds)} ${i === sel ? 'sel' : ''}" data-i="${i}">${plano.metas[i].titulo.replace('META ', 'Meta ')}</button>`).join('')}</div>`;
      if (k === 34 && new Date(ini.getTime() + 35 * 864e5).getMonth() !== m) break;
    }
    esq.innerHTML = `<div class="cartao cal">
      <div class="cal-cab"><button class="botao-fantasma" id="mAnt">‹</button><h3>${mes.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</h3>
        <button class="botao-fantasma" id="mHoje">Hoje</button><button class="botao-fantasma" id="mProx">›</button></div>
      <div class="cal-grade">${DSEM.map(n => `<div class="cal-dsem">${n}</div>`).join('')}${cel}</div>
      <div class="legenda"><span><i style="background:var(--ok)"></i>concluída</span><span><i style="background:var(--aviso)"></i>em andamento</span><span><i style="background:var(--perigo)"></i>atrasada</span><span><i style="background:var(--superficie-2);border:1px solid var(--borda)"></i>a fazer</span></div></div>`;
    $('#mAnt').onclick = () => { mes.setMonth(mes.getMonth() - 1); desenhaEsq(); };
    $('#mProx').onclick = () => { mes.setMonth(mes.getMonth() + 1); desenhaEsq(); };
    $('#mHoje').onclick = () => { mes = new Date(); mes.setDate(1); desenhaEsq(); };
    $$('.cal-meta', esq).forEach(b => b.onclick = () => { sel = Number(b.dataset.i); desenhaDet(); $$('.cal-meta', esq).forEach(x => x.classList.toggle('sel', x === b)); });
  }

  function desenhaDet() {
    const m = plano.metas[sel], r = resumoMeta(plano, sel);
    const st = statusMeta(plano, sel, ag.porMeta[sel]);
    history.replaceState(null, '', `#/metas/${plano.id}/${sel}`);
    $('#det').innerHTML = `
      <div class="cab"><span class="num">${m.numero}</span><div style="flex:1"><h3 style="font-size:17px">${esc(m.titulo)}</h3>
        <div class="mudo" style="font-size:13px">${fmtData(ag.porMeta[sel])}${st === 'atrasada' ? ' · <b style="color:var(--perigo)">atrasada</b>' : ''}</div></div>
        <button class="botao-fantasma" id="dAnt" ${sel ? '' : 'disabled'}>‹</button><button class="botao-fantasma" id="dProx" ${sel < plano.metas.length - 1 ? '' : 'disabled'}>›</button></div>
      <div class="linha" style="margin:10px 0 4px"><div class="barra ${r.pct === 100 ? 'ok' : ''}" style="flex:1"><i style="width:${r.pct}%"></i></div><span class="mudo" style="font-size:12px">${r.ok}/${r.tot}</span></div>
      ${m.secoes.length ? m.secoes.map((s, si) => `
        <div class="secao-meta"><div class="disc"><span class="etiqueta" style="background:${esc(s.cor)}">${esc(s.sigla)}</span>${esc(s.disciplina)}</div>
        ${s.itens.map((it, ii) => {
          const f = itemFeito(plano, sel, si, ii), al = it.aula ? S.aulas.get(it.aula) : null;
          return `<label class="tarefa ${f ? 'feita' : ''}"><input type="checkbox" data-s="${si}" data-i="${ii}" ${f ? 'checked' : ''}>
            <span class="tt">${esc(it.texto)}</span>
            ${al?.arquivo ? `<a class="abrir" href="#/aula/${al.id}">abrir ▶</a>` : it.aula ? '<span class="mudo" style="font-size:12px">indisponível</span>' : it.link ? `<a class="abrir" href="${esc(it.link)}" target="_blank" title="Precisa de internet">online ↗</a>` : ''}</label>`;
        }).join('')}</div>`).join('')
      : `<p style="white-space:pre-line">${esc(m.descricao)}</p><label class="tarefa ${r.pct === 100 ? 'feita' : ''}"><input type="checkbox" id="mSimples" ${r.pct === 100 ? 'checked' : ''}><span class="tt">Marcar meta como concluída</span></label>`}`;
    $('#dAnt').onclick = () => { sel--; seguir(); };
    $('#dProx').onclick = () => { sel++; seguir(); };
    $$('#det input[data-s]').forEach(i => i.onchange = () => {
      const si = Number(i.dataset.s), ii = Number(i.dataset.i), it = plano.metas[sel].secoes[si].itens[ii];
      cfg.itens[chaveItem(sel, si, ii)] = i.checked ? 1 : 0;
      if (it.aula && S.aulas.get(it.aula)?.arquivo) { marcar(it.aula, i.checked); delete cfg.itens[chaveItem(sel, si, ii)]; }
      salvar(); desenhaDet(); desenhaEsq(); atualizaResumo();
    });
    const ms = $('#mSimples'); if (ms) ms.onchange = () => { if (ms.checked) cfg.itens[`m${sel}`] = 1; else delete cfg.itens[`m${sel}`]; salvar(); desenhaDet(); desenhaEsq(); atualizaResumo(); };
  }
  function seguir() {
    const d = deISO(ag.porMeta[sel]);
    if (modo === 'cal' && (d.getMonth() !== mes.getMonth() || d.getFullYear() !== mes.getFullYear())) { mes = new Date(d); mes.setDate(1); }
    desenhaDet(); desenhaEsq();
  }

  $$('#planos button').forEach(b => b.onclick = () => { location.hash = `#/metas/${b.dataset.id}`; });
  $$('#modos button').forEach(b => b.onclick = () => { modo = b.dataset.m; $$('#modos button').forEach(x => x.classList.toggle('ativo', x === b)); desenhaEsq(); });
  $('#inicio').onchange = e => { if (e.target.value) { cfg.inicio = e.target.value; cfg.replans = []; replaneja(); } };
  $$('#dias button').forEach(b => b.onclick = () => {
    const d = Number(b.dataset.d);
    cfg.dias = cfg.dias.includes(d) ? cfg.dias.filter(x => x !== d) : [...cfg.dias, d].sort();
    if (!cfg.dias.length) cfg.dias = [d];
    b.classList.toggle('ativo', cfg.dias.includes(d)); replaneja();
  });
  $('#porDia').onchange = e => { cfg.porDia = Number(e.target.value); replaneja(); };
  $('#replan').onclick = () => {
    const idx = plano.metas.findIndex((_, i) => !metaFeita(plano, i));
    if (idx < 0) return alert('Todas as metas já estão concluídas. 🎉');
    cfg.replans = cfg.replans.filter(r => r.idx < idx); cfg.replans.push({ idx, data: hojeISO() });
    sel = idx; mes = new Date(); mes.setDate(1); replaneja();
  };
  atualizaResumo(); desenhaEsq(); desenhaDet();
}

/* ---------------- aviso: Google Drive fechado ---------------- */
async function verificaDrive(porErro = false) {
  let ok = true;
  try { ok = (await fetch('/api/status').then(r => r.json())).drive; } catch { ok = true; }
  let av = $('#avisoDrive');
  if (ok) { av?.remove(); if (porErro) mostraAviso('Não consegui abrir este arquivo. Se o Google Drive acabou de abrir, aguarde alguns segundos e recarregue a página.'); return; }
  mostraAviso('<b>O Google Drive não está aberto.</b> Os vídeos e PDFs ficam no Drive (unidade G:). Abra o app do Google Drive, espere o G: aparecer e recarregue esta página (F5).');
}
function mostraAviso(html) {
  let av = $('#avisoDrive');
  if (!av) { av = document.createElement('div'); av.id = 'avisoDrive'; av.className = 'aviso-drive'; document.body.appendChild(av); }
  av.innerHTML = `<span>${html}</span><button class="botao-fantasma" onclick="this.parentElement.remove()">✕</button>`;
}

/* ---------------- início ---------------- */
Object.assign(TELAS, { inicio: telaInicio, cursos: telaCursos, grupo: telaGrupo, curso: telaCurso, aula: telaAula, metas: telaMetas, busca: telaBusca });
carregar().then(() => { rota(); verificaDrive(); document.addEventListener('visibilitychange', sincronizaProgresso); })
  .catch(e => { app.innerHTML = `<div class="vazio">Não consegui carregar os dados (${esc(e.message)}). ${window.MODO_NUVEM ? 'Verifique a internet.' : 'O servidor está aberto?'}</div>`; });

/* Ao voltar para o app: se o progresso foi salvo em outro aparelho (PC ↔ celular), carrega o mais novo */
let sincronizando = false;
async function sincronizaProgresso() {
  if (document.visibilityState !== 'visible' || sincronizando || !S.p) return;
  sincronizando = true;
  try {
    const remoto = await fetch('/api/progresso').then(r => r.ok ? r.json() : null);
    if (remoto && (remoto._t || 0) > (S.p._t || 0) + 1000) {
      const pend = /\/(aula|simulado|redacao)\//.test(location.hash);
      S.p = Object.assign(progressoPadrao(), remoto);
      S.p.prefs = Object.assign(progressoPadrao().prefs, remoto.prefs || {});
      aplicaTema();
      if (!pend) rota();
      mostraAviso('Progresso atualizado com o que você fez no outro aparelho.');
      setTimeout(() => $('#avisoDrive')?.remove(), 4000);
    }
  } catch { } finally { sincronizando = false; }
}
