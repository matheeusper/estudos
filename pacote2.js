'use strict';
/* Pacote 2 — revisão espaçada (aulas e questões erradas), marcadores no vídeo e flashcards */

const INTERV_REV = [1, 7, 30];               // revisões de aulas/questões: 1, 7 e 30 dias
const INTERV_CARD = [1, 3, 7, 16, 35, 80, 180]; // flashcards
const CURSOS_REV_PADRAO = [1172, 239, 1119, 230, 388, 509, 257, 246, 1187, 243, 371, 876];
const somaDias = (iso, n) => { const d = deISO(iso); d.setDate(d.getDate() + n); return iso_(d); };
const iso_ = d => iso(d);

function p2() {
  const p = S.p;
  p.rev ||= {}; p.cards ||= []; p.marc ||= {};
  p.revCursos ||= CURSOS_REV_PADRAO.slice();
  return p;
}
const elegivelRev = id => {
  const a = S.aulas.get(Number(id));
  return a && a.arquivo && !S.questoes[id] && p2().revCursos.includes(a.curso.id);
};

/* ---------------- sincronização: novas aulas concluídas / questões erradas ---------------- */
function sincronizaRevisoes() {
  const p = p2(), hoje = hojeISO(), amanha = somaDias(hoje, 1);
  let mudou = false;
  if (!p.revInicio) {  // primeira vez: o que já estava concluído não entra automaticamente
    p.revInicio = Date.now();
    for (const [id, a] of Object.entries(p.aulas)) if (a.f && elegivelRev(id)) p.rev['a:' + id] = { antigo: 1 };
    mudou = true;
  }
  for (const [id, a] of Object.entries(p.aulas)) {
    if (a.f && elegivelRev(id) && !p.rev['a:' + id]) { p.rev['a:' + id] = { n: 0, prox: amanha }; mudou = true; }
  }
  for (const [id, r] of Object.entries(p.q || {})) {
    if ((r.r === 'e' || r.r === 'd') && !p.rev['q:' + id]) { p.rev['q:' + id] = { n: 0, prox: amanha }; mudou = true; }
  }
  if (mudou) salvar();
}
function revisoesDevidas(ate = hojeISO()) {
  return Object.entries(p2().rev).filter(([, r]) => r.prox && !r.fim && !r.antigo && r.prox <= ate)
    .map(([k, r]) => ({ k, r, tipo: k[0], id: Number(k.slice(2)), a: S.aulas.get(Number(k.slice(2))) })).filter(x => x.a)
    .sort((x, y) => x.r.prox.localeCompare(y.r.prox));
}
const cardsDevidos = () => p2().cards.filter(c => c.prox <= hojeISO()).sort((a, b) => a.prox.localeCompare(b.prox));
function atualizaBadge() {
  const n = revisoesDevidas().length + cardsDevidos().length, b = $('#badgeRev');
  if (b) { b.textContent = n || ''; b.style.display = n ? '' : 'none'; }
}
function antesDeRota() { if (S.p) { sincronizaRevisoes(); atualizaBadge(); } }

function revisar(k, acao) {
  const p = p2(), r = p.rev[k] ||= { n: 0 }, hoje = hojeISO();
  delete r.antigo;
  if (acao === 'ok') {
    r.n = (r.n || 0) + 1; r.ult = hoje;
    if (r.n >= INTERV_REV.length) { r.fim = 1; delete r.prox; } else r.prox = somaDias(hoje, INTERV_REV[r.n]);
  } else if (acao === 'denovo') { r.n = 0; r.prox = somaDias(hoje, 1); delete r.fim; }
  else if (acao === 'agendar') { r.n = 0; r.prox = somaDias(hoje, 1); delete r.fim; }
  else if (acao === 'remover') { r.fim = 1; delete r.prox; }
  salvar(); atualizaBadge();
}
const descRev = r => r.fim ? 'revisões concluídas' : r.antigo ? 'sem revisão agendada' : r.prox ? `${(r.n || 0) + 1}ª revisão em ${fmtData(r.prox)}` : '';

/* ---------------- gancho na tela inicial ---------------- */
function ganchoInicioHTML2() {
  if (!S.p) return '';
  sincronizaRevisoes();
  const r = revisoesDevidas(), c = cardsDevidos();
  if (!r.length && !c.length) return '';
  return `<div class="cartao continuar" style="margin-top:0;margin-bottom:18px;flex-direction:row;align-items:center;gap:16px;flex-wrap:wrap">
    <div style="flex:1"><div class="mudo">Revisões de hoje</div><div class="titulo">${r.length ? `${r.length} ${r.length === 1 ? 'item' : 'itens'} para revisar` : ''}${r.length && c.length ? ' · ' : ''}${c.length ? `${c.length} flashcard${c.length > 1 ? 's' : ''}` : ''}</div>
    <div class="mudo" style="font-size:13px">Revisar no momento certo é o que faz o conteúdo durar até a prova.</div></div>
    ${r.length ? '<a class="botao primario" href="#/revisoes">Revisar agora</a>' : ''}${c.length ? '<a class="botao" href="#/revisoes/cards">Estudar flashcards</a>' : ''}</div>`;
}

/* ---------------- gancho na página da aula: revisão, marcadores, flashcards ---------------- */
function ganchoAula2(a, el, video) {
  if (!el) return;
  const p = p2();
  const k = (S.questoes[a.id] ? 'q:' : 'a:') + a.id;
  const desenha = () => {
    const r = p.rev[k], marcs = p.marc[a.id] || [];
    const cardsAula = p.cards.filter(c => c.aula === a.id);
    el.innerHTML = `<div class="cartao ferramentas">
      <div class="linha">
        <span class="mudo" style="flex:1">🔁 ${r ? esc(descRev(r)) : feita(a.id) ? 'sem revisão agendada' : 'a revisão é agendada quando você conclui a aula'}</span>
        ${r && r.prox && !r.fim && !r.antigo && r.prox <= hojeISO() ? '<button class="botao ok" data-acao="ok">✓ Revisei</button>' : ''}
        ${!r || r.fim || r.antigo ? '<button class="botao" data-acao="agendar">Agendar revisão</button>' : ''}
      </div>
      <div class="linha" style="margin-top:10px">
        ${video ? '<button class="botao" id="btnMarc" title="Atalho: M">🔖 Marcar este momento</button>' : ''}
        <button class="botao" id="btnCard">🃏 Novo flashcard</button>
        ${cardsAula.length ? `<a class="botao-fantasma" href="#/revisoes/cards/${a.id}">${cardsAula.length} flashcard${cardsAula.length > 1 ? 's' : ''} desta aula</a>` : ''}
      </div>
      <div id="formCard"></div>
      ${marcs.length ? `<div class="marcadores">${marcs.slice().sort((x, y) => x.s - y.s).map(m => `<div class="marc" data-i="${marcs.indexOf(m)}">
        <button class="tempo" data-s="${m.s}">${fmtTempo(m.s)}</button><span class="txt">${esc(m.txt) || '<span class="mudo">sem nota</span>'}</span>
        <button class="botao-fantasma vira-card" title="Transformar em flashcard">→ flashcard</button><button class="botao-fantasma del-marc" title="Apagar">✕</button></div>`).join('')}</div>` : ''}
    </div>`;
    $$('[data-acao]', el).forEach(b => b.onclick = () => { revisar(k, b.dataset.acao); desenha(); });
    $('#btnMarc', el) && ($('#btnMarc', el).onclick = () => novoMarcador());
    $('#btnCard', el).onclick = () => formCard({ aula: a.id, s: video ? Math.floor(video.currentTime) : null });
    $$('.marc .tempo', el).forEach(b => b.onclick = () => { if (video) { video.currentTime = Number(b.dataset.s); video.play().catch(() => {}); } });
    $$('.marc .del-marc', el).forEach(b => b.onclick = () => { p.marc[a.id].splice(Number(b.closest('.marc').dataset.i), 1); if (!p.marc[a.id].length) delete p.marc[a.id]; salvar(); desenha(); });
    $$('.marc .vira-card', el).forEach(b => b.onclick = () => { const m = p.marc[a.id][Number(b.closest('.marc').dataset.i)]; formCard({ aula: a.id, s: m.s, frente: m.txt }); });
  };
  const novoMarcador = () => {
    if (!video) return;
    const s = Math.floor(video.currentTime);
    video.pause();
    $('#formCard', el).innerHTML = `<div class="form-card"><div class="mudo" style="font-size:13px">Marcador em ${fmtTempo(s)}</div>
      <input class="campo" id="mTxt" placeholder="O que tem de importante aqui? (ex.: fórmula do ganho do amp-op)">
      <div class="linha"><button class="botao primario" id="mOk">Salvar marcador</button><button class="botao-fantasma" id="mCancel">Cancelar</button></div></div>`;
    $('#mTxt', el).focus();
    const ok = () => { (p.marc[a.id] ||= []).push({ s, txt: $('#mTxt', el).value.trim(), t: Date.now() }); salvar(); desenha(); };
    $('#mOk', el).onclick = ok;
    $('#mTxt', el).onkeydown = e => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') desenha(); };
    $('#mCancel', el).onclick = desenha;
  };
  const formCard = ({ aula, s, frente = '' }) => {
    if (video) video.pause();
    const q = S.questoes[aula];
    $('#formCard', el).innerHTML = `<div class="form-card">
      <div class="mudo" style="font-size:13px">Novo flashcard${s != null ? ` · ligado a ${fmtTempo(s)} desta aula` : ''}</div>
      <textarea class="campo" id="cFrente" rows="2" placeholder="Frente: a pergunta (ex.: Qual a condição de estabilidade de Routh-Hurwitz?)">${esc(frente)}</textarea>
      <textarea class="campo" id="cVerso" rows="3" placeholder="Verso: a resposta"></textarea>
      <div class="linha"><select class="campo" id="cDisc" style="width:300px"><option value="">disciplina (opcional)</option>${S.edital.filter(d => !['redacao', 'traducao'].includes(d.id)).map(d => `<option value="${d.id}" ${q?.d === d.id ? 'selected' : ''}>${d.fase}ª · ${esc(d.nome)}</option>`).join('')}</select>
      <span class="espaco"></span><button class="botao primario" id="cOk">Criar flashcard</button><button class="botao-fantasma" id="cCancel">Cancelar</button></div></div>`;
    $('#cFrente', el).focus();
    $('#cOk', el).onclick = () => {
      const fr = $('#cFrente', el).value.trim(), vs = $('#cVerso', el).value.trim();
      if (!fr || !vs) return alert('Preencha a frente e o verso.');
      p.cards.push({ id: Date.now().toString(36), frente: fr, verso: vs, aula, s, d: $('#cDisc', el).value || null, criado: Date.now(), n: 0, prox: hojeISO() });
      salvar(); atualizaBadge(); desenha();
    };
    $('#cCancel', el).onclick = desenha;
  };
  ganchoAula2._novoMarcador = novoMarcador;
  desenha();
}
document.addEventListener('keydown', e => {
  if ((e.key === 'm' || e.key === 'M') && location.hash.startsWith('#/aula/') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && $('#video')) {
    e.preventDefault(); ganchoAula2._novoMarcador?.();
  }
});

/* ---------------- tela: revisões ---------------- */
function telaRevisoes(aba, filtroAula) {
  p2(); sincronizaRevisoes(); atualizaBadge();
  aba = aba || 'hoje';
  app.innerHTML = `<h1>Revisões</h1>
    <p class="sub">Aulas concluídas e questões que você errou voltam para revisão depois de 1, 7 e 30 dias. Os flashcards têm a própria agenda.</p>
    <div class="abas" id="abasRev">${[['hoje', 'Para revisar'], ['cards', 'Flashcards'], ['config', 'Configurar']].map(([k, t]) => `<button data-a="${k}" class="${aba === k ? 'ativo' : ''}">${t}</button>`).join('')}</div>
    <div id="rev" style="margin-top:16px"></div>`;
  $$('#abasRev button').forEach(b => b.onclick = () => { location.hash = '#/revisoes/' + b.dataset.a; });
  ({ hoje: abaHoje, cards: abaCards, config: abaConfig }[aba] || abaHoje)(filtroAula);
}
function abaHoje() {
  const box = $('#rev'), dev = revisoesDevidas(), semana = revisoesDevidas(somaDias(hojeISO(), 7)).length - dev.length;
  const item = x => `<div class="linha rev-item" data-k="${x.k}">
    <span class="pill ${x.r.prox < hojeISO() ? 'ruim' : ''}" title="${x.r.prox < hojeISO() ? 'atrasada' : 'para hoje'}">${(x.r.n || 0) + 1}ª</span>
    <span style="flex:1"><a href="#/aula/${x.id}"><b>${esc(x.a.titulo)}</b></a><br><span class="mudo" style="font-size:13px">${x.tipo === 'q' ? `Questão que você ${S.p.q[x.id]?.r === 'e' ? 'errou' : 'acertou com dúvida'} · ` : ''}${esc(x.a.curso.titulo)} · desde ${fmtData(x.r.prox)}</span></span>
    <a class="botao" href="#/aula/${x.id}">Abrir</a><button class="botao ok" data-acao="ok">✓ Revisei</button>
    <button class="botao-fantasma" data-acao="denovo" title="Voltar para a 1ª revisão, amanhã">↺ amanhã</button><button class="botao-fantasma" data-acao="remover" title="Não revisar mais">✕</button></div>`;
  const qs = dev.filter(x => x.tipo === 'q'), as = dev.filter(x => x.tipo === 'a');
  const antigas = Object.entries(S.p.rev).filter(([, r]) => r.antigo).length;
  box.innerHTML = `<div class="grid-kpi">
      <div class="cartao kpi"><span class="mudo">Para hoje</span><b>${dev.length}</b><span class="mudo">${dev.filter(x => x.r.prox < hojeISO()).length} atrasada(s)</span></div>
      <div class="cartao kpi"><span class="mudo">Próximos 7 dias</span><b>${semana}</b><span class="mudo">além das de hoje</span></div>
      <div class="cartao kpi"><span class="mudo">Flashcards para hoje</span><b>${cardsDevidos().length}</b><a class="mudo" href="#/revisoes/cards" style="text-decoration:underline">estudar</a></div>
    </div>
    ${qs.length ? `<h2>Questões para refazer</h2><p class="mudo" style="margin-top:-6px">Tente de novo sem olhar a resolução. Registre o resultado na aula e marque “Revisei”.</p><div class="cartao lista-rev">${qs.map(item).join('')}</div>` : ''}
    ${as.length ? `<h2>Aulas para revisar</h2><p class="mudo" style="margin-top:-6px">Releia suas anotações e marcadores e passe rápido pelo vídeo (velocidade 1,5–2×).</p><div class="cartao lista-rev">${as.map(item).join('')}</div>` : ''}
    ${!dev.length ? '<div class="cartao vazio">Nada para revisar hoje. 🎉 Conclua aulas e registre questões para alimentar as revisões.</div>' : ''}
    ${antigas ? `<div class="cartao config" style="margin-top:16px"><span style="flex:1">Você tem <b>${antigas}</b> aula(s) concluída(s) antes das revisões existirem. Quer agendar revisão para elas? Elas serão distribuídas em até 10 por dia.</span><button class="botao" id="agAntigas">Agendar</button></div>` : ''}`;
  $$('.rev-item [data-acao]', box).forEach(b => b.onclick = () => { revisar(b.closest('.rev-item').dataset.k, b.dataset.acao); abaHoje(); });
  const ag = $('#agAntigas'); if (ag) ag.onclick = () => {
    let i = 0; const hoje = hojeISO();
    for (const r of Object.values(S.p.rev)) if (r.antigo) { delete r.antigo; r.n = 0; r.prox = somaDias(hoje, 1 + Math.floor(i++ / 10)); }
    salvar(); atualizaBadge(); abaHoje();
  };
}

/* ---------------- flashcards ---------------- */
function abaCards(filtroAula) {
  const box = $('#rev'), p = p2(), dev = cardsDevidos();
  let busca = '', disc = '';
  const lista = () => {
    let cs = p.cards.slice().reverse();
    if (filtroAula) cs = cs.filter(c => String(c.aula) === String(filtroAula));
    if (disc) cs = cs.filter(c => c.d === disc);
    if (busca) { const b = semAcento(busca); cs = cs.filter(c => semAcento(c.frente + ' ' + c.verso).includes(b)); }
    $('#listaCards').innerHTML = cs.map(c => `<div class="card-linha" data-id="${c.id}">
      <div style="flex:1;min-width:0"><b>${esc(c.frente)}</b><div class="mudo verso-prev">${esc(c.verso)}</div>
      <div class="mudo" style="font-size:12px">${c.d ? esc(discPorId(c.d)?.nome || '') + ' · ' : ''}próxima: ${fmtData(c.prox)}${c.aula && S.aulas.get(c.aula) ? ` · <a href="#/aula/${c.aula}${c.s != null ? '/' + c.s : ''}" style="text-decoration:underline">ver na aula${c.s != null ? ' (' + fmtTempo(c.s) + ')' : ''}</a>` : ''}</div></div>
      <button class="botao-fantasma ed">editar</button><button class="botao-fantasma del">✕</button></div>`).join('') || '<div class="vazio">Nenhum flashcard.</div>';
    $$('#listaCards .del').forEach(b => b.onclick = () => { if (confirm('Apagar este flashcard?')) { p.cards = p.cards.filter(c => c.id !== b.closest('.card-linha').dataset.id); salvar(); atualizaBadge(); abaCards(filtroAula); } });
    $$('#listaCards .ed').forEach(b => b.onclick = () => editaCard(p.cards.find(c => c.id === b.closest('.card-linha').dataset.id)));
  };
  box.innerHTML = `<div class="cartao estudar-cards"><div style="flex:1"><div class="mudo">Flashcards para hoje</div><div class="titulo" style="font-size:22px;font-weight:700">${dev.length}</div>
      <div class="mudo" style="font-size:13px">${p.cards.length} no total</div></div>
      <button class="botao primario" id="estudar" ${dev.length ? '' : 'disabled'}>▶ Estudar agora</button><button class="botao" id="novo">＋ Novo flashcard</button></div>
    <div id="areaCard"></div>
    <div class="linha" style="margin:16px 0 8px"><input class="campo" id="bCard" placeholder="Buscar nos flashcards…" style="max-width:320px">
      <select class="campo" id="fDisc" style="width:280px"><option value="">todas as disciplinas</option>${S.edital.map(d => `<option value="${d.id}">${d.fase}ª · ${esc(d.nome)}</option>`).join('')}</select>
      ${filtroAula ? `<a class="chip" href="#/revisoes/cards">só desta aula ✕</a>` : ''}</div>
    <div class="cartao" id="listaCards"></div>`;
  $('#bCard').oninput = e => { busca = e.target.value; lista(); };
  $('#fDisc').onchange = e => { disc = e.target.value; lista(); };
  $('#novo').onclick = () => editaCard(null);
  $('#estudar').onclick = () => sessaoCards(dev.slice());
  lista();
}
function editaCard(c) {
  const area = $('#areaCard');
  area.innerHTML = `<div class="cartao form-card" style="margin-top:12px;padding:14px 16px">
    <textarea class="campo" id="eF" rows="2" placeholder="Frente (pergunta)">${esc(c?.frente || '')}</textarea>
    <textarea class="campo" id="eV" rows="3" placeholder="Verso (resposta)">${esc(c?.verso || '')}</textarea>
    <div class="linha"><select class="campo" id="eD" style="width:300px"><option value="">disciplina (opcional)</option>${S.edital.map(d => `<option value="${d.id}" ${c?.d === d.id ? 'selected' : ''}>${d.fase}ª · ${esc(d.nome)}</option>`).join('')}</select>
    <span class="espaco"></span><button class="botao primario" id="eOk">${c ? 'Salvar' : 'Criar'}</button><button class="botao-fantasma" id="eX">Cancelar</button></div></div>`;
  $('#eF').focus();
  $('#eX').onclick = () => { area.innerHTML = ''; };
  $('#eOk').onclick = () => {
    const f = $('#eF').value.trim(), v = $('#eV').value.trim();
    if (!f || !v) return alert('Preencha a frente e o verso.');
    if (c) Object.assign(c, { frente: f, verso: v, d: $('#eD').value || null });
    else p2().cards.push({ id: Date.now().toString(36), frente: f, verso: v, aula: null, s: null, d: $('#eD').value || null, criado: Date.now(), n: 0, prox: hojeISO() });
    salvar(); atualizaBadge(); abaCards();
  };
}
function sessaoCards(fila) {
  const area = $('#areaCard'); let atual = null, virado = false, feitos = 0, total = fila.length;
  const proximo = () => {
    atual = fila.shift(); virado = false;
    if (!atual) { area.innerHTML = `<div class="cartao vazio" style="margin-top:12px">Sessão concluída: ${feitos} flashcard(s) revisado(s). 💪</div>`; document.removeEventListener('keydown', tecla); atualizaBadge(); return; }
    desenha();
  };
  const desenha = () => {
    area.innerHTML = `<div class="cartao flashcard" style="margin-top:12px">
      <div class="mudo" style="font-size:12px">${feitos + 1} de ${total}${atual.d ? ' · ' + esc(discPorId(atual.d)?.nome || '') : ''}</div>
      <div class="fc-frente">${esc(atual.frente)}</div>
      ${virado ? `<div class="fc-verso">${esc(atual.verso)}</div>
        ${atual.aula && S.aulas.get(atual.aula) ? `<a class="mudo" style="font-size:13px;text-decoration:underline" href="#/aula/${atual.aula}${atual.s != null ? '/' + atual.s : ''}">rever na aula</a>` : ''}
        <div class="linha fc-notas">${[['1', 'Errei', 'ruim'], ['2', 'Difícil', 'medio'], ['3', 'Bom', 'bom'], ['4', 'Fácil', 'facil']].map(([k, t, c]) => `<button class="botao fc-${c}" data-n="${k}"><kbd>${k}</kbd> ${t}</button>`).join('')}</div>`
      : `<button class="botao primario" id="virar" style="margin-top:14px"><kbd>Espaço</kbd> Mostrar resposta</button>`}
      <div class="mudo" style="font-size:12px;margin-top:10px">Atalhos: Espaço vira · 1 Errei · 2 Difícil · 3 Bom · 4 Fácil · Esc sai</div></div>`;
    $('#virar') && ($('#virar').onclick = () => { virado = true; desenha(); });
    $$('.fc-notas button').forEach(b => b.onclick = () => avalia(Number(b.dataset.n)));
  };
  const avalia = nota => {
    const c = atual, hoje = hojeISO(), max = INTERV_CARD.length - 1;
    if (nota === 1) { c.n = 0; c.prox = somaDias(hoje, 1); fila.push(c); total++; }
    else if (nota === 2) { c.prox = somaDias(hoje, Math.max(1, Math.round(INTERV_CARD[c.n || 0] / 2))); }
    else if (nota === 3) { c.prox = somaDias(hoje, INTERV_CARD[c.n || 0]); c.n = Math.min((c.n || 0) + 1, max); }
    else { c.n = Math.min((c.n || 0) + 2, max); c.prox = somaDias(hoje, INTERV_CARD[c.n]); }
    c.ult = Date.now(); feitos++; salvar(); proximo();
  };
  const tecla = e => {
    if (!$('.flashcard')) { document.removeEventListener('keydown', tecla); return; }
    if (e.key === ' ' && !virado) { e.preventDefault(); virado = true; desenha(); }
    else if (virado && ['1', '2', '3', '4'].includes(e.key)) avalia(Number(e.key));
    else if (e.key === 'Escape') { document.removeEventListener('keydown', tecla); abaCards(); }
  };
  document.addEventListener('keydown', tecla);
  limpeza = () => document.removeEventListener('keydown', tecla);
  proximo();
}

/* ---------------- configurar ---------------- */
function abaConfig() {
  const p = p2(), box = $('#rev');
  const cursos = S.catalogo.cursos.filter(c => !c.grupo).slice().sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
  box.innerHTML = `<div class="cartao" style="padding:14px 16px">
    <b>Quais cursos geram revisão quando você conclui uma aula?</b>
    <div class="mudo" style="font-size:13px;margin-bottom:8px">Questões em vídeo que você errou ou acertou com dúvida sempre entram na revisão, independentemente desta lista.</div>
    ${cursos.map(c => `<label class="tarefa"><input type="checkbox" data-c="${c.id}" ${p.revCursos.includes(c.id) ? 'checked' : ''}><span class="tt">${esc(c.titulo)}</span></label>`).join('')}</div>`;
  $$('input[data-c]', box).forEach(i => i.onchange = () => {
    const id = Number(i.dataset.c);
    p.revCursos = i.checked ? [...new Set([...p.revCursos, id])] : p.revCursos.filter(x => x !== id);
    salvar();
  });
}

TELAS.revisoes = telaRevisoes;
