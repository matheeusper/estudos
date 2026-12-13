'use strict';
/* Pacote 3 — cronômetro de estudo (Pomodoro), rotina e constância, projeção do cronograma,
   modo redação, acompanhamento do TAF e acesso pelo celular */

function p3() {
  const p = S.p;
  p.estudo ||= []; p.redacoes ||= []; p.metasFeitas ||= {};
  p.taf ||= { sexo: null, treinos: [] };
  p.prefs.pomoFoco ||= 25; p.prefs.pomoPausa ||= 5; p.prefs.charsLinha ||= 70;
  return p;
}
const discsEstudo = () => S.edital || [];
const fmtHM = min => { min = Math.round(min || 0); const h = Math.floor(min / 60), m = min % 60; return h ? `${h}h${String(m).padStart(2, '0')}` : `${m} min`; };
const diaDe = ms => iso(new Date(ms));

/* =================== CRONÔMETRO (widget fixo na barra lateral) =================== */
let tickTimer = null;
function tm() { return p3().timer ||= { modo: 'pomo', fase: 'foco', d: S.p.prefs.ultDisc || '', acum: 0, ini: null, rodando: false }; }
const decorrido = t => t.acum + (t.rodando && t.ini ? (Date.now() - t.ini) / 1000 : 0);
const duracaoFase = t => t.modo === 'pomo' ? (t.fase === 'foco' ? S.p.prefs.pomoFoco : S.p.prefs.pomoPausa) * 60 : null;
function bip() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach(t => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.15); });
  } catch { }
}
function registraSessao(seg, tipo) {
  const t = tm(), min = Math.round(seg / 60);
  if (min < 1) return;
  p3().estudo.push({ d: t.d || null, ini: Date.now() - seg * 1000, min, tipo });
  salvar();
}
function montaWidget() {
  if ($('#widgetTimer')) return;
  const w = document.createElement('div');
  w.id = 'widgetTimer'; w.className = 'widget-timer';
  $('.lateral-rodape').before(w);
  desenhaWidget();
  clearInterval(tickTimer); tickTimer = setInterval(tickWidget, 1000);
}
function desenhaWidget() {
  const w = $('#widgetTimer'); if (!w) return;
  const t = tm();
  w.innerHTML = `<div class="wt-topo"><span class="wt-fase ${t.fase}">${t.modo === 'livre' ? '⏱ Livre' : t.fase === 'foco' ? '🍅 Foco' : '☕ Pausa'}</span>
      <button class="botao-fantasma wt-modo" title="Alternar Pomodoro / cronômetro livre">${t.modo === 'pomo' ? 'Pomodoro' : 'Livre'} ⇄</button></div>
    <div class="wt-tempo" id="wtTempo">--:--</div>
    <select class="campo wt-disc" id="wtDisc" title="Disciplina deste estudo"><option value="">sem disciplina</option>${discsEstudo().map(d => `<option value="${d.id}" ${t.d === d.id ? 'selected' : ''}>${esc(d.nome.replace(/^.*— /, ''))}</option>`).join('')}</select>
    <div class="linha" style="gap:6px;justify-content:center"><button class="botao primario wt-play" id="wtPlay"></button><button class="botao wt-stop" id="wtStop" title="Parar e salvar">■</button></div>`;
  $('.wt-modo', w).onclick = () => {
    if (t.rodando || t.acum) { if (!confirm('Trocar de modo encerra a contagem atual (o tempo de foco é salvo). Continuar?')) return; pararSalvar(); }
    t.modo = t.modo === 'pomo' ? 'livre' : 'pomo'; t.fase = 'foco'; salvar(); desenhaWidget();
  };
  $('#wtDisc').onchange = e => { t.d = e.target.value; S.p.prefs.ultDisc = t.d; salvar(); };
  $('#wtPlay').onclick = () => {
    if (t.rodando) { t.acum = decorrido(t); t.rodando = false; t.ini = null; }
    else { t.rodando = true; t.ini = Date.now(); }
    salvar(); tickWidget();
  };
  $('#wtStop').onclick = () => { pararSalvar(); desenhaWidget(); };
  tickWidget();
}
function pararSalvar() {
  const t = tm(), seg = decorrido(t);
  if (t.fase === 'foco' && seg >= 60) registraSessao(seg, t.modo === 'pomo' ? 'pomodoro' : 'livre');
  Object.assign(t, { acum: 0, ini: null, rodando: false, fase: 'foco' });
  salvar(); document.title = 'Estudos Offline';
}
function tickWidget() {
  const t = tm(), el = $('#wtTempo'); if (!el) return;
  let seg = decorrido(t);
  const dur = duracaoFase(t);
  if (dur && seg >= dur && t.rodando) {         // fim de uma fase do Pomodoro
    bip();
    if (t.fase === 'foco') { registraSessao(dur, 'pomodoro'); t.ciclos = (t.ciclos || 0) + 1; Object.assign(t, { fase: 'pausa', acum: 0, ini: Date.now(), rodando: true }); }
    else { Object.assign(t, { fase: 'foco', acum: 0, ini: null, rodando: false }); }
    salvar(); desenhaWidget(); return;
  }
  const mostra = dur ? dur - seg : seg;
  el.textContent = fmtTempo(Math.max(0, mostra));
  const play = $('#wtPlay'); if (play) play.textContent = t.rodando ? '❚❚' : seg ? '▶' : '▶ Iniciar';
  $('#widgetTimer').classList.toggle('rodando', t.rodando);
  document.title = t.rodando ? `${t.fase === 'pausa' ? '☕' : '⏱'} ${fmtTempo(Math.max(0, mostra))} · Estudos Offline` : 'Estudos Offline';
}

/* =================== CONSTÂNCIA E HORAS =================== */
function minutosPorDia() {
  const m = {};
  for (const s of p3().estudo) { const d = diaDe(s.ini); m[d] = (m[d] || 0) + s.min; }
  return m;
}
function diasAtivos() {
  const p = p3(), dias = new Set(Object.keys(minutosPorDia()));
  const add = t => t && dias.add(diaDe(t));
  Object.values(p.aulas || {}).forEach(a => add(a.t));
  Object.values(p.q || {}).forEach(r => add(r.t));
  (p.simulados || []).forEach(s => add(s.t));
  (p.baterias || []).forEach(b => add(b.t));
  (p.cards || []).forEach(c => add(c.ult));
  (p.redacoes || []).forEach(r => add(r.fim || r.ini));
  (p.taf?.treinos || []).forEach(t => t.data && dias.add(t.data));
  return dias;
}
function sequencia(dias) {
  let n = 0; const d = new Date();
  if (!dias.has(iso(d))) d.setDate(d.getDate() - 1);  // hoje ainda pode contar
  while (dias.has(iso(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function minutosDesde(diasAtras, filtro = () => true) {
  const lim = Date.now() - diasAtras * 864e5;
  return p3().estudo.filter(s => s.ini >= lim && filtro(s)).reduce((a, s) => a + s.min, 0);
}
function inicioSemana() { const d = deISO(hojeISO()); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }

/* =================== PROJEÇÃO DO CRONOGRAMA =================== */
function registraMetasFeitas() {
  if (!S.metas?.length || typeof metaFeita !== 'function') return;
  const p = p3(); let mudou = false;
  for (const pl of S.metas) pl.metas.forEach((_, i) => {
    const k = `${pl.id}:${i}`;
    if (metaFeita(pl, i)) { if (!p.metasFeitas[k]) { p.metasFeitas[k] = hojeISO(); mudou = true; } }
    else if (p.metasFeitas[k]) { delete p.metasFeitas[k]; mudou = true; }
  });
  if (mudou) salvar();
}
function projecao(pl) {
  const p = p3(), total = pl.metas.length;
  const feitas = pl.metas.filter((_, i) => metaFeita(pl, i)).length, restam = total - feitas;
  const lim = somaDias(hojeISO(), -14);
  const recentes = Object.entries(p.metasFeitas).filter(([k, d]) => k.startsWith(pl.id + ':') && d > lim).length;
  const ritmo = recentes / 2;  // metas por semana nas últimas 2 semanas
  const fim = restam === 0 ? hojeISO() : ritmo > 0 ? somaDias(hojeISO(), Math.ceil(restam / ritmo * 7)) : null;
  const prova = p.prefs.dataProva;
  const alvo = prova ? somaDias(prova, -30) : null;  // terminar 30 dias antes para revisar
  const semanas = alvo ? Math.max(0.1, (deISO(alvo) - deISO(hojeISO())) / (7 * 864e5)) : null;
  const necessario = alvo && restam ? restam / semanas : 0;
  return { total, feitas, restam, ritmo, fim, prova, alvo, necessario, ok: restam === 0 || (fim && alvo && fim <= alvo) };
}
function blocoProjecao() {
  const p = p3();
  if (!S.metas?.length) return '';
  return `<div class="cartao" style="padding:16px">
    <div class="linha"><b style="flex:1">Data da prova</b><input type="date" class="campo" id="rDataProva" value="${esc(p.prefs.dataProva || '')}" style="width:170px">
      ${p.prefs.dataProva ? `<span class="pill ${diasAte(p.prefs.dataProva) < 60 ? 'ruim' : diasAte(p.prefs.dataProva) < 180 ? 'medio' : 'bom'}">${diasAte(p.prefs.dataProva)} dias</span>` : ''}</div>
    <div class="mudo" style="font-size:13px;margin:4px 0 12px">A projeção mira terminar cada cronograma <b>30 dias antes da prova</b>, para sobrar tempo de revisão e simulados.</div>
    ${S.metas.map(pl => {
      const r = projecao(pl), cfg = cfgPlano(pl);
      const diasSem = (cfg.dias || []).length || 6;
      const porDiaSug = r.necessario ? Math.max(1, Math.ceil(r.necessario / diasSem)) : null;
      return `<div class="proj">
        <div class="linha"><b style="flex:1">${esc(pl.nome)}</b><span class="mudo">${r.feitas}/${r.total} metas</span></div>
        <div class="barra ${r.ok ? 'ok' : ''}" style="margin:6px 0"><i style="width:${r.feitas / r.total * 100}%"></i></div>
        <div class="mudo" style="font-size:13px">${r.restam === 0 ? '✅ Cronograma concluído.'
          : r.ritmo ? `Seu ritmo nas últimas 2 semanas: <b>${r.ritmo.toFixed(1)} metas/semana</b> → término previsto: <b>${fmtData(r.fim)}</b> ·`
          : 'Nenhuma meta concluída nas últimas 2 semanas, então ainda não dá para projetar o término.'}
        ${r.alvo && r.restam ? (r.ok ? ` <span class="txt-bom">Dentro do prazo.</span>`
          : ` <span class="txt-ruim">Para terminar até <b>${fmtData(r.alvo)}</b> você precisa de <b>${r.necessario.toFixed(1)} metas/semana</b>.</span>`) : ''}
        ${!r.prova && r.restam ? ' Defina a data da prova para ver se o ritmo é suficiente.' : ''}</div>
        ${!r.ok && porDiaSug && porDiaSug !== cfg.porDia ? `<button class="botao" style="margin-top:8px" data-ajusta="${pl.id}" data-n="${porDiaSug}">Ajustar o cronograma para ${porDiaSug} meta(s) por dia de estudo</button>` : ''}
      </div>`;
    }).join('')}</div>`;
}
function ligaProjecao(reabre) {
  const inp = $('#rDataProva');
  if (inp) inp.onchange = e => { S.p.prefs.dataProva = e.target.value || null; salvar(); reabre(); };
  $$('[data-ajusta]').forEach(b => b.onclick = () => {
    const pl = S.metas.find(x => x.id === b.dataset.ajusta), cfg = cfgPlano(pl);
    cfg.porDia = Number(b.dataset.n);
    const idx = pl.metas.findIndex((_, i) => !metaFeita(pl, i));
    if (idx >= 0) { cfg.replans = (cfg.replans || []).filter(r => r.idx < idx); cfg.replans.push({ idx, data: hojeISO() }); }
    salvar(); reabre();
  });
}

/* =================== TELA: ROTINA =================== */
function telaRotina() {
  const p = p3(); registraMetasFeitas();
  const porDia = minutosPorDia(), ativos = diasAtivos(), seq = sequencia(ativos);
  const hoje = porDia[hojeISO()] || 0, semana = p.estudo.filter(s => s.ini >= inicioSemana()).reduce((a, s) => a + s.min, 0);
  const metaSem = p.prefs.metaSemanal || 0;
  // horas por disciplina (30 dias)
  const porDisc = {};
  p.estudo.filter(s => s.ini >= Date.now() - 30 * 864e5).forEach(s => { porDisc[s.d || ''] = (porDisc[s.d || ''] || 0) + s.min; });
  const maxD = Math.max(1, ...Object.values(porDisc));
  app.innerHTML = `
    <h1>Rotina</h1>
    <p class="sub">Horas de estudo, constância e se o seu ritmo leva o cronograma até o fim antes da prova. Use o cronômetro na barra lateral enquanto estuda.</p>
    <div class="grid-kpi">
      <div class="cartao kpi"><span class="mudo">Hoje</span><b>${fmtHM(hoje)}</b><span class="mudo">cronometrado</span></div>
      <div class="cartao kpi"><span class="mudo">Esta semana</span><b>${fmtHM(semana)}</b>
        <span class="mudo">meta: <input type="number" class="campo" id="metaSem" min="0" max="80" value="${metaSem || ''}" placeholder="—" style="width:64px;padding:2px 6px;display:inline-block"> h/semana</span>
        ${metaSem ? `<div class="barra ${semana >= metaSem * 60 ? 'ok' : ''}"><i style="width:${Math.min(100, semana / (metaSem * 60) * 100)}%"></i></div>` : ''}</div>
      <div class="cartao kpi"><span class="mudo">Sequência</span><b>${seq} dia${seq === 1 ? '' : 's'}</b><span class="mudo">seguidos com algum estudo</span></div>
      <div class="cartao kpi"><span class="mudo">Últimos 30 dias</span><b>${fmtHM(minutosDesde(30))}</b><span class="mudo">${[...ativos].filter(d => d >= somaDias(hojeISO(), -29)).length} dias ativos</span></div>
    </div>
    <h2>Projeção do cronograma de metas</h2>
    ${blocoProjecao()}
    <h2>Constância (últimos 6 meses)</h2>
    <div class="cartao" style="padding:16px;overflow-x:auto">${heatmap(porDia, ativos)}</div>
    <h2>Horas por disciplina (últimos 30 dias)</h2>
    <div class="cartao" style="padding:12px 16px">${Object.keys(porDisc).length ? Object.entries(porDisc).sort((a, b) => b[1] - a[1]).map(([d, m]) => `
      <div class="linha" style="padding:5px 0"><span style="width:260px" class="${d ? '' : 'mudo'}">${esc(d ? discPorId(d)?.nome || d : 'sem disciplina')}</span>
      <div class="barra" style="flex:1"><i style="width:${m / maxD * 100}%"></i></div><b style="width:70px;text-align:right">${fmtHM(m)}</b></div>`).join('')
      : '<div class="vazio" style="padding:16px">Use o cronômetro da barra lateral (escolha a disciplina antes) ou registre o tempo abaixo.</div>'}</div>
    <h2>Registrar tempo manualmente</h2>
    <div class="cartao config" style="margin-top:0">
      <label>Data<input type="date" class="campo" id="mData" value="${hojeISO()}" style="width:160px"></label>
      <label>Minutos<input type="number" class="campo" id="mMin" min="1" max="720" style="width:100px"></label>
      <label>Disciplina<select class="campo" id="mDisc" style="width:280px"><option value="">sem disciplina</option>${discsEstudo().map(d => `<option value="${d.id}">${d.fase}ª · ${esc(d.nome)}</option>`).join('')}</select></label>
      <button class="botao primario" id="mOk">Registrar</button>
    </div>
    <div class="cartao config"><label>Pomodoro: foco (min)<input type="number" class="campo" id="pf" value="${p.prefs.pomoFoco}" min="5" max="120" style="width:90px"></label>
      <label>pausa (min)<input type="number" class="campo" id="pp" value="${p.prefs.pomoPausa}" min="1" max="60" style="width:90px"></label>
      <span class="mudo" style="font-size:13px;flex:1">Ao fim de cada foco toca um aviso e a pausa começa sozinha. Só o tempo de foco conta como estudo.</span></div>
    ${p.estudo.length ? `<h2>Últimas sessões</h2><div class="cartao recentes">${p.estudo.slice(-10).reverse().map((s, i) => `<div class="linha" style="padding:8px 14px;border-top:1px solid var(--borda)">
      <span style="flex:1">${esc(s.d ? discPorId(s.d)?.nome || s.d : 'sem disciplina')} <span class="mudo">· ${new Date(s.ini).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · ${s.tipo}</span></span>
      <b>${fmtHM(s.min)}</b><button class="botao-fantasma" data-del="${p.estudo.length - 1 - i}">✕</button></div>`).join('')}</div>` : ''}`;
  $('#metaSem').onchange = e => { p.prefs.metaSemanal = Number(e.target.value) || 0; salvar(); telaRotina(); };
  $('#mOk').onclick = () => {
    const min = Number($('#mMin').value), data = $('#mData').value;
    if (!min || !data) return alert('Informe a data e os minutos.');
    p.estudo.push({ d: $('#mDisc').value || null, ini: deISO(data).getTime() + 12 * 36e5, min, tipo: 'manual' });
    salvar(); telaRotina();
  };
  $('#pf').onchange = e => { p.prefs.pomoFoco = Math.max(5, Number(e.target.value) || 25); salvar(); desenhaWidget(); };
  $('#pp').onchange = e => { p.prefs.pomoPausa = Math.max(1, Number(e.target.value) || 5); salvar(); desenhaWidget(); };
  $$('[data-del]').forEach(b => b.onclick = () => { if (confirm('Apagar esta sessão?')) { p.estudo.splice(Number(b.dataset.del), 1); salvar(); telaRotina(); } });
  ligaProjecao(telaRotina);
}
function heatmap(porDia, ativos) {
  const semanas = 26, cel = 13, gap = 3;
  const fimD = deISO(hojeISO()), ini = new Date(fimD); ini.setDate(ini.getDate() - (semanas * 7 - 1) - ((fimD.getDay() + 6) % 7) + 6);
  ini.setDate(ini.getDate() - ((ini.getDay() + 6) % 7));  // começa na segunda
  let rects = '', meses = '', ultMes = -1;
  const nivel = d => { const m = porDia[d] || 0; return m >= 180 ? 4 : m >= 90 ? 3 : m >= 30 ? 2 : (m > 0 || ativos.has(d)) ? 1 : 0; };
  for (let w = 0; w <= semanas; w++) for (let k = 0; k < 7; k++) {
    const d = new Date(ini); d.setDate(ini.getDate() + w * 7 + k);
    if (d > fimD) continue;
    const ds = iso(d), n = nivel(ds);
    rects += `<rect x="${30 + w * (cel + gap)}" y="${18 + k * (cel + gap)}" width="${cel}" height="${cel}" rx="3" class="hm${n}"><title>${fmtData(ds)}: ${porDia[ds] ? fmtHM(porDia[ds]) : ativos.has(ds) ? 'atividade sem cronômetro' : 'sem estudo'}</title></rect>`;
    if (k === 0 && d.getMonth() !== ultMes) { ultMes = d.getMonth(); meses += `<text x="${30 + w * (cel + gap)}" y="11" font-size="10" fill="var(--texto-3)">${d.toLocaleDateString('pt-BR', { month: 'short' })}</text>`; }
  }
  const W = 30 + (semanas + 1) * (cel + gap), H = 18 + 7 * (cel + gap);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:${Math.round(W * 1.5)}px;max-width:100%;height:auto">${meses}
    ${['seg', '', 'qua', '', 'sex', '', 'dom'].map((t, k) => t ? `<text x="0" y="${28 + k * (cel + gap)}" font-size="9" fill="var(--texto-3)">${t}</text>` : '').join('')}${rects}</svg>
    <div class="legenda">menos ${[0, 1, 2, 3, 4].map(n => `<svg width="12" height="12" style="vertical-align:-2px"><rect width="12" height="12" rx="3" class="hm${n}"/></svg>`).join(' ')} mais
    <span class="mudo">· 1: alguma atividade · 2: 30 min+ · 3: 1h30+ · 4: 3h+</span></div>`;
}

/* =================== TELA: REDAÇÃO =================== */
const CRITERIOS = [
  ['Temática e tipologia', 'Enquadramento no tema e no texto dissertativo-argumentativo.', ['Respondi exatamente ao tema proposto?', 'O texto é dissertativo-argumentativo (tese + argumentos + conclusão)?']],
  ['Desenvolvimento argumentativo', 'Seleção e aprofundamento das ideias; organização do texto.', ['A tese está clara na introdução?', 'Tenho pelo menos dois argumentos bem desenvolvidos?', 'Cada parágrafo tem uma ideia central?']],
  ['Repertório cultural', 'Articulação do texto com a realidade e o conhecimento de mundo.', ['Usei fatos, dados, leis ou exemplos (ex.: Amazônia Azul, PROSUB) sem copiar os textos de apoio?', 'O repertório está ligado ao argumento, e não só citado?']],
  ['Coesão e coerência', 'Construção e articulação entre as ideias.', ['Usei conectivos variados entre parágrafos e frases?', 'Não há contradições, e a conclusão retoma a tese?']],
  ['Modalidade linguística', 'Expressividade de acordo com a norma formal.', ['Ortografia, acentuação, concordância e regência corretas?', 'Pontuação adequada e sem gírias ou marcas de oralidade?']],
];
const ZERA = ['Fuga total ao tema', 'Não é dissertativo-argumentativo', 'Menos de 15 linhas', 'Cópia dos textos de apoio', 'Marca identificadora / assinatura', 'Texto em versos (não prosa)'];
function propostas() {
  const c = S.catalogo.cursos.find(x => x.id === 507);
  if (!c) return [];
  return c.modulos.filter(m => /^\d{4}/.test(m.titulo)).flatMap(m => m.aulas.filter(a => a.arquivo).map(a => ({ ...a, ano: m.titulo.slice(0, 4) })));
}
function contaLinhas(txt, cpl) {
  return (txt || '').split('\n').reduce((s, par) => s + Math.max(1, Math.ceil(par.trim().length / cpl)), 0) - ((txt || '').trim() ? 0 : 1);
}
function telaRedacao(acao, id) {
  p3();
  id = (id || '').split('?')[0];
  if (acao === 'escrever') return telaEscrever(id);
  if (acao === 'ver') return telaAvaliar(id);
  const props = propostas(), feitas = {};
  S.p.redacoes.forEach(r => { if (r.proposta) (feitas[r.proposta] ||= []).push(r); });
  const finais = S.p.redacoes.filter(r => r.status === 'final' && r.nota != null);
  const mediaNota = finais.length ? finais.reduce((s, r) => s + r.nota, 0) / finais.length : null;
  app.innerHTML = `<h1>Redação</h1>
    <p class="sub">Escreva com cronômetro e contador de linhas (15 a 30, como no edital) e avalie pelos 5 critérios da banca (20 pontos cada). Mínimo para passar: 50.</p>
    <div class="grid-kpi">
      <div class="cartao kpi"><span class="mudo">Redações finalizadas</span><b>${finais.length}</b><span class="mudo">${S.p.redacoes.filter(r => r.status !== 'final').length} rascunho(s)</span></div>
      <div class="cartao kpi"><span class="mudo">Média (autoavaliação)</span><b class="txt-${pctCor(mediaNota)}">${mediaNota == null ? '—' : Math.round(mediaNota)}</b><span class="mudo">de 100</span></div>
      <div class="cartao kpi"><span class="mudo">Propostas</span><b>${props.length}</b><span class="mudo">${Object.keys(feitas).length} já escritas</span></div>
    </div>
    ${S.p.redacoes.length ? `<h2>Minhas redações</h2><div class="cartao recentes">${S.p.redacoes.slice().reverse().map(r => `<a href="#/redacao/${r.status === 'final' ? 'ver' : 'escrever'}/${r.status === 'final' ? r.id : r.proposta || 'livre'}${r.status === 'final' ? '' : '?r=' + r.id}">
      <span class="pill ${r.status === 'final' ? pctCor(r.nota) : ''}">${r.status === 'final' ? (r.nota ?? '?') : 'rasc.'}</span>
      <span style="flex:1">${esc(r.titulo || '(sem título)')}<br><span class="mudo" style="font-size:13px">${esc(r.tema || '')} · ${new Date(r.ini).toLocaleDateString('pt-BR')} · ${r.linhas || 0} linhas</span></span></a>`).join('')}</div>` : ''}
    <h2>Propostas</h2>
    <div class="linha" style="margin-bottom:10px"><input class="campo" id="bProp" placeholder="Buscar tema…" style="max-width:340px">
      <a class="botao" href="#/redacao/escrever/livre">Escrever com tema livre</a><a class="botao-fantasma" href="#/curso/371">aulas de redação ↗</a></div>
    <div class="cartao" id="listaProps"></div>`;
  const lista = (q = '') => {
    const b = semAcento(q);
    const anos = {}; props.filter(a => !b || semAcento(a.titulo).includes(b)).forEach(a => (anos[a.ano] ||= []).push(a));
    $('#listaProps').innerHTML = Object.keys(anos).sort().reverse().map(ano => `<div class="bloco-t" style="padding:10px 16px 0">${ano}</div>` + anos[ano].map(a => `
      <div class="linha prova-linha"><span style="flex:1">${esc(a.titulo)}</span>${feitas[a.id] ? `<span class="pill bom">${feitas[a.id].length}×</span>` : ''}
      <a class="botao-fantasma" href="${media(a.arquivo)}" target="_blank">ver ↗</a><a class="botao" href="#/redacao/escrever/${a.id}">Escrever</a></div>`).join('')).join('') || '<div class="vazio">Nada encontrado.</div>';
  };
  $('#bProp').oninput = e => lista(e.target.value);
  lista();
}
let tickRed = null;
function telaEscrever(propId) {
  const p = p3(), q = new URLSearchParams(location.hash.split('?')[1] || '');
  const prop = propId && propId !== 'livre' ? S.aulas.get(Number(propId)) : null;
  let r = q.get('r') ? p.redacoes.find(x => x.id === q.get('r')) : p.redacoes.find(x => x.status !== 'final' && String(x.proposta) === String(prop?.id || 'livre'));
  if (!r) { r = { id: Date.now().toString(36), proposta: prop?.id || 'livre', tema: prop?.titulo || 'Tema livre', titulo: '', texto: '', ini: Date.now(), status: 'rasc', seg: 0, rodando: false, desde: null }; p.redacoes.push(r); salvar(); }
  const dec = () => r.seg + (r.rodando && r.desde ? (Date.now() - r.desde) / 1000 : 0);
  const limite = (p.prefs.minRedacao || 60) * 60;
  app.innerHTML = `<div class="migalha"><a href="#/redacao">Redação</a> ›</div>
    <h1 style="font-size:20px">${esc(r.tema)}</h1>
    <div class="red-layout">
      ${prop ? `<div class="player-pdf" style="height:calc(100vh - 140px)"><iframe src="${media(prop.arquivo)}#view=FitH" title="Proposta"></iframe></div>` : ''}
      <div class="cartao red-editor">
        <div class="linha"><span class="timer-p" id="rTimer">--:--</span><button class="botao" id="rPlay"></button>
          <span class="mudo" style="font-size:12px">tempo alvo <input type="number" class="campo" id="rMin" value="${p.prefs.minRedacao || 60}" min="10" max="240" style="width:60px;padding:2px 6px;display:inline-block"> min</span>
          <span class="espaco"></span><span class="contador" id="rCont"></span></div>
        <input class="campo red-titulo" id="rTit" placeholder="Título (obrigatório no CP-CEM)" value="${esc(r.titulo)}">
        <textarea class="red-texto" id="rTxt" placeholder="Escreva aqui. Um Enter por parágrafo. Não copie os textos de apoio: trechos copiados não contam.">${esc(r.texto)}</textarea>
        <div class="linha"><span class="mudo" style="font-size:12px;flex:1">Linhas estimadas com <input type="number" class="campo" id="rCpl" value="${p.prefs.charsLinha}" min="40" max="120" style="width:60px;padding:2px 6px;display:inline-block"> caracteres por linha. Ajuste contando quantas letras cabem numa linha da folha com a sua letra.</span>
          <button class="botao primario" id="rFim">Finalizar e avaliar</button></div>
      </div>
    </div>`;
  const conta = () => {
    const ln = contaLinhas($('#rTxt').value, p.prefs.charsLinha), pal = ($('#rTxt').value.match(/\S+/g) || []).length;
    const cls = ln < 15 ? 'ruim' : ln > 30 ? 'medio' : 'bom';
    $('#rCont').innerHTML = `<span class="pill ${cls}">${ln} linhas</span> <span class="mudo">${pal} palavras</span> ${ln < 15 ? '<span class="txt-ruim" style="font-size:12px">mínimo 15</span>' : ln > 30 ? '<span class="txt-medio" style="font-size:12px">acima de 30 não é corrigido</span>' : ''}`;
    return ln;
  };
  let tSave;
  const guarda = () => { r.titulo = $('#rTit').value; r.texto = $('#rTxt').value; r.linhas = conta(); clearTimeout(tSave); tSave = setTimeout(salvar, 600); };
  $('#rTit').oninput = guarda; $('#rTxt').oninput = guarda;
  $('#rCpl').onchange = e => { p.prefs.charsLinha = Math.max(40, Number(e.target.value) || 70); salvar(); conta(); };
  $('#rMin').onchange = e => { p.prefs.minRedacao = Math.max(10, Number(e.target.value) || 60); salvar(); };
  const tick = () => {
    const el = $('#rTimer'); if (!el) return;
    const s = dec(), resto = (p.prefs.minRedacao || 60) * 60 - s;
    el.textContent = (resto < 0 ? '+' : '') + fmtTempo(Math.abs(resto)); el.classList.toggle('txt-ruim', resto < 0);
    $('#rPlay').textContent = r.rodando ? '❚❚ Pausar' : s ? '▶ Retomar' : '▶ Iniciar';
  };
  $('#rPlay').onclick = () => { if (r.rodando) { r.seg = dec(); r.rodando = false; r.desde = null; } else { r.rodando = true; r.desde = Date.now(); } salvar(); tick(); };
  $('#rFim').onclick = () => {
    guarda();
    if (!r.texto.trim()) return alert('Escreva o texto antes de finalizar.');
    if (!r.titulo.trim() && !confirm('Sem título a redação perde pontos no CP-CEM. Finalizar mesmo assim?')) return;
    r.seg = dec(); r.rodando = false; r.desde = null; r.status = 'final'; r.fim = Date.now(); r.notas ||= [null, null, null, null, null]; r.zera ||= [];
    salvar(true); location.hash = '#/redacao/ver/' + r.id;
  };
  conta(); tick(); clearInterval(tickRed); tickRed = setInterval(tick, 1000);
  limpeza = () => { clearInterval(tickRed); if (r.rodando) { r.seg = dec(); r.desde = Date.now(); } r.titulo = $('#rTit')?.value ?? r.titulo; r.texto = $('#rTxt')?.value ?? r.texto; salvar(true); };
}
function telaAvaliar(id) {
  const p = p3(), r = p.redacoes.find(x => x.id === id);
  if (!r) { app.innerHTML = '<div class="vazio">Redação não encontrada.</div>'; return; }
  r.notas ||= [null, null, null, null, null]; r.zera ||= [];
  const calcula = () => { const z = r.zera.length > 0; r.nota = z ? 0 : r.notas.every(n => n != null) ? r.notas.reduce((a, b) => a + b, 0) : null; return r.nota; };
  const desenha = () => {
    calcula();
    app.innerHTML = `<div class="migalha"><a href="#/redacao">Redação</a> › avaliação</div>
      <h1 style="font-size:20px">${esc(r.titulo || '(sem título)')}</h1>
      <p class="sub">${esc(r.tema)} · ${r.linhas || 0} linhas · tempo ${fmtTempo(r.seg || 0)}</p>
      <div class="red-layout">
        <div class="cartao red-leitura"><b>${esc(r.titulo || '(sem título)')}</b>${(r.texto || '').split('\n').filter(x => x.trim()).map(par => `<p>${esc(par)}</p>`).join('')}
          <div class="linha"><button class="botao" id="copiar">Copiar texto</button><button class="botao" id="editar">Reabrir para editar</button><span class="espaco"></span><button class="botao-fantasma" id="apagar">Apagar</button></div></div>
        <div class="cartao red-avaliacao">
          <div class="linha"><b style="flex:1">Autoavaliação (critérios do edital)</b><span class="pill ${r.nota == null ? '' : pctCor(r.nota)}" style="font-size:16px">${r.nota == null ? '—' : r.nota}/100</span></div>
          <div class="mudo" style="font-size:12px;margin-bottom:8px">Dê de 0 a 20 em cada critério. Seja rigoroso: a banca é. Abaixo de 50 elimina.</div>
          ${CRITERIOS.map(([nome, desc, perg], i) => `<div class="criterio"><div class="linha"><b style="flex:1">${String.fromCharCode(97 + i)}) ${nome}</b>
            <input type="number" class="campo nota" data-i="${i}" min="0" max="20" step="1" value="${r.notas[i] ?? ''}" placeholder="0–20" style="width:76px"></div>
            <div class="mudo" style="font-size:12px">${desc}</div><ul>${perg.map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('')}
          <div class="criterio"><b>Recebe zero se tiver:</b>${ZERA.map((z, i) => `<label class="tarefa"><input type="checkbox" data-z="${i}" ${r.zera.includes(i) ? 'checked' : ''}><span class="tt">${z}</span></label>`).join('')}</div>
          <textarea class="campo" id="obs" rows="3" placeholder="O que melhorar na próxima?">${esc(r.obs || '')}</textarea>
        </div>
      </div>`;
    $$('.nota').forEach(i => i.onchange = () => { const v = i.value === '' ? null : Math.max(0, Math.min(20, Math.round(Number(i.value)))); r.notas[Number(i.dataset.i)] = v; salvar(); desenha(); });
    $$('[data-z]').forEach(c => c.onchange = () => { const z = Number(c.dataset.z); r.zera = c.checked ? [...new Set([...r.zera, z])] : r.zera.filter(x => x !== z); salvar(); desenha(); });
    $('#obs').onchange = e => { r.obs = e.target.value; salvar(); };
    $('#copiar').onclick = () => navigator.clipboard?.writeText(`${r.titulo}\n\n${r.texto}`).then(() => { $('#copiar').textContent = 'Copiado ✓'; });
    $('#editar').onclick = () => { r.status = 'rasc'; salvar(); location.hash = `#/redacao/escrever/${r.proposta}?r=${r.id}`; };
    $('#apagar').onclick = () => { if (confirm('Apagar esta redação?')) { p.redacoes = p.redacoes.filter(x => x !== r); salvar(); location.hash = '#/redacao'; } };
  };
  desenha();
}

/* =================== TELA: TAF =================== */
const INDICES = { m: { nat: 50, cor: 16 * 60 }, f: { nat: 60, cor: 17 * 60 } };
const NOMES_TAF = { nat: 'Natação 25 m', cor: 'Corrida 2.400 m' };
const parseTempo = s => { s = String(s).trim(); if (!s) return null; const pts = s.split(':').map(Number); if (pts.some(isNaN)) return null; return pts.length === 2 ? pts[0] * 60 + pts[1] : pts[0]; };
function telaTAF() {
  const p = p3(), taf = p.taf, sx = taf.sexo, ind = sx ? INDICES[sx] : null;
  const bloco = tipo => {
    const ts = taf.treinos.filter(t => t.tipo === tipo).sort((a, b) => a.data.localeCompare(b.data));
    const melhor = ts.length ? Math.min(...ts.map(t => t.seg)) : null, ult = ts[ts.length - 1];
    const marg = ind && melhor != null ? ind[tipo] - melhor : null;
    return `<div class="cartao" style="padding:16px">
      <div class="linha"><b style="flex:1">${NOMES_TAF[tipo]}</b>${ind ? `<span class="mudo">índice: ${fmtTempo(ind[tipo])}</span>` : ''}</div>
      <div class="grid-kpi" style="margin:10px 0">
        <div class="kpi"><span class="mudo">Melhor</span><b class="${marg == null ? '' : marg >= 0 ? 'txt-bom' : 'txt-ruim'}">${melhor != null ? fmtTempo(melhor) : '—'}</b>
          <span class="mudo">${marg == null ? '' : marg >= 0 ? `${fmtTempo(marg)} abaixo do índice ✓` : `faltam ${fmtTempo(-marg)}`}</span></div>
        <div class="kpi"><span class="mudo">Último</span><b>${ult ? fmtTempo(ult.seg) : '—'}</b><span class="mudo">${ult ? fmtData(ult.data) : ''}</span></div>
      </div>
      ${graficoTAF(ts, ind?.[tipo])}</div>`;
  };
  app.innerHTML = `<h1>TAF</h1>
    <p class="sub">Teste de aptidão física do CP-CEM (edital 2026): <b>nadar 25 m</b> e <b>correr 2.400 m</b>, em dias não consecutivos, com uma última tentativa se reprovar. Precisa de atestado médico emitido até 30 dias antes.</p>
    <div class="cartao config" style="margin-top:0"><label>Índices para<select class="campo" id="sexo" style="width:240px"><option value="">escolha…</option>
      <option value="m" ${sx === 'm' ? 'selected' : ''}>masculino (25 m ≤ 50 s · 2.400 m ≤ 16 min)</option><option value="f" ${sx === 'f' ? 'selected' : ''}>feminino (25 m ≤ 1 min · 2.400 m ≤ 17 min)</option></select></label>
      <span class="espaco"></span><a class="botao" href="#/curso/194">Treinos do curso de TAF ↗</a></div>
    <h2>Registrar treino</h2>
    <div class="cartao config" style="margin-top:0">
      <label>Prova<select class="campo" id="tTipo" style="width:180px"><option value="nat">Natação 25 m</option><option value="cor">Corrida 2.400 m</option></select></label>
      <label>Tempo (mm:ss)<input class="campo" id="tTempo" placeholder="ex.: 0:42 ou 13:30" style="width:130px"></label>
      <label>Data<input type="date" class="campo" id="tData" value="${hojeISO()}" style="width:160px"></label>
      <label>Observação<input class="campo" id="tObs" placeholder="ex.: piscina 25 m, saída de dentro" style="width:240px"></label>
      <button class="botao primario" id="tOk">Registrar</button></div>
    <div class="grid-2" style="margin-top:14px">${bloco('nat')}${bloco('cor')}</div>
    ${taf.treinos.length ? `<h2>Histórico</h2><div class="cartao recentes">${taf.treinos.map((t, i) => ({ t, i })).sort((a, b) => b.t.data.localeCompare(a.t.data)).map(({ t, i }) => `
      <div class="linha" style="padding:8px 14px;border-top:1px solid var(--borda)"><span style="flex:1">${NOMES_TAF[t.tipo]} <span class="mudo">· ${fmtData(t.data)}${t.obs ? ' · ' + esc(t.obs) : ''}</span></span>
      <b class="${ind ? (t.seg <= ind[t.tipo] ? 'txt-bom' : 'txt-ruim') : ''}">${fmtTempo(t.seg)}</b><button class="botao-fantasma" data-del="${i}">✕</button></div>`).join('')}</div>` : ''}`;
  $('#sexo').onchange = e => { taf.sexo = e.target.value || null; salvar(); telaTAF(); };
  $('#tOk').onclick = () => {
    const seg = parseTempo($('#tTempo').value);
    if (!seg || seg <= 0) return alert('Tempo inválido. Use mm:ss (ex.: 13:45) ou só segundos (ex.: 42).');
    taf.treinos.push({ tipo: $('#tTipo').value, seg, data: $('#tData').value || hojeISO(), obs: $('#tObs').value.trim() });
    salvar(); telaTAF();
  };
  $$('[data-del]').forEach(b => b.onclick = () => { if (confirm('Apagar este treino?')) { taf.treinos.splice(Number(b.dataset.del), 1); salvar(); telaTAF(); } });
}
function graficoTAF(ts, indice) {
  if (ts.length < 2) return `<div class="mudo" style="font-size:13px">${ts.length ? 'Registre mais um treino para ver a evolução.' : 'Nenhum treino registrado.'}</div>`;
  const W = 460, H = 160, pad = 36, vals = ts.map(t => t.seg).concat(indice ? [indice] : []);
  const lo = Math.min(...vals) * 0.95, hi = Math.max(...vals) * 1.05;
  const x = i => pad + i * (W - 2 * pad) / (ts.length - 1), y = v => pad / 2 + (v - lo) / (hi - lo) * (H - pad);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">
    ${indice ? `<line x1="${pad}" x2="${W - pad}" y1="${y(indice)}" y2="${y(indice)}" stroke="var(--perigo)" stroke-dasharray="5 4"/><text x="${W - pad}" y="${y(indice) - 4}" font-size="10" text-anchor="end" fill="var(--perigo)">índice ${fmtTempo(indice)}</text>` : ''}
    <polyline fill="none" stroke="var(--primaria)" stroke-width="2.5" points="${ts.map((t, i) => x(i) + ',' + y(t.seg)).join(' ')}"/>
    ${ts.map((t, i) => `<circle cx="${x(i)}" cy="${y(t.seg)}" r="4" fill="var(--primaria)"><title>${fmtData(t.data)}: ${fmtTempo(t.seg)}</title></circle>`).join('')}
    <text x="4" y="${H - 4}" font-size="10" fill="var(--texto-3)">tempo menor = melhor (para cima)</text></svg>`;
}

/* =================== ACESSO PELO CELULAR (informação) =================== */
async function infoRede() {
  try {
    const r = await fetch('/api/rede').then(x => x.json());
    const el = $('#infoRede'); if (!el) return;
    el.innerHTML = r.nuvem
      ? `☁️ Versão online · <a href="#" onclick="atualizaIndiceNuvem();return false" style="text-decoration:underline">atualizar lista de arquivos</a>`
      : r.ativa
      ? `📱 <b>Celular:</b> ${esc(r.url)}${r.pin ? `<br>PIN <b>${esc(r.pin)}</b>` : ''}`
      : `📱 Para usar no celular, abra pelo atalho <b>Abrir Estudos Offline (celular)</b>.`;
  } catch { }
}

/* =================== ganchos =================== */
const _antesP2 = window.antesDeRota;
window.antesDeRota = function () { if (_antesP2) _antesP2(); if (S.p) { registraMetasFeitas(); montaWidget(); } };
const _inicioP2 = window.ganchoInicioHTML2;
window.ganchoInicioHTML2 = function () {
  if (!S.p) return '';
  p3();
  const ativos = diasAtivos(), seq = sequencia(ativos), hoje = minutosPorDia()[hojeISO()] || 0;
  const card = `<div class="cartao linha rotina-mini" style="padding:12px 16px;margin-bottom:14px">
    <span>⏱ Hoje: <b>${fmtHM(hoje)}</b></span><span>🔥 Sequência: <b>${seq} dia${seq === 1 ? '' : 's'}</b></span>
    <span class="espaco"></span><a class="botao-fantasma" href="#/rotina">ver rotina →</a></div>`;
  return card + (_inicioP2 ? _inicioP2() : '');
};
Object.assign(TELAS, { rotina: telaRotina, redacao: telaRedacao, taf: telaTAF });
(function () {
  const rodape = $('.lateral-rodape');
  if (rodape && !$('#infoRede')) { const d = document.createElement('div'); d.id = 'infoRede'; d.className = 'info-rede'; rodape.before(d); infoRede(); }
})();
