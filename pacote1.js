'use strict';
/* Pacote 1 — desempenho por disciplina, simulados cronometrados e edital verticalizado */

const LETRAS = ['A', 'B', 'C', 'D', 'E'];
const CURSOS_FASE = { 1: [1119, 230, 257, 388, 509, 1059], 2: [1172, 239, 1057], redacao: [371, 507, 989], traducao: [1187, 246] };

function p1() {
  const p = S.p;
  p.q ||= {}; p.baterias ||= []; p.simulados ||= []; p.simAtual ||= {}; p.gabaritos ||= {}; p.edital ||= {};
  return p;
}
const discs = fase => S.edital.filter(d => !fase || d.fase === fase);
const discPorId = id => S.edital.find(d => d.id === id);
const pctCor = pct => pct == null ? '' : pct >= 70 ? 'bom' : pct >= 50 ? 'medio' : 'ruim';
const fmtPct = v => v == null ? '—' : `${Math.round(v)}%`;
const diasAte = iso => Math.ceil((deISO(iso) - deISO(hojeISO())) / 864e5);

/* ---------------- estatística por disciplina ---------------- */
function estatisticas() {
  const p = p1(), est = {};
  const add = (d, valor, t) => { if (!d) return; const e = est[d] ||= { n: 0, ok: 0, hist: [] }; e.n++; e.ok += valor; e.hist.push({ t, v: valor }); };
  for (const [id, r] of Object.entries(p.q)) {
    const q = S.questoes[id]; if (!q) continue;
    add(q.d, r.r === 'a' ? 1 : r.r === 'd' ? 0.5 : 0, r.t);
  }
  for (const b of p.baterias) {
    const e = est[b.d] ||= { n: 0, ok: 0, hist: [] };
    e.n += b.feitas; e.ok += b.acertos; e.hist.push({ t: b.t, v: b.feitas ? b.acertos / b.feitas : 0, peso: b.feitas });
  }
  for (const s of p.simulados) {
    if (s.tipo === 'objetiva' && !s.certo) continue;
    (s.tags || []).forEach((d, i) => {
      if (!d) return;
      if (s.tipo === 'discursiva') add(d, (s.pontosQ?.[i] ?? 0) / 8, s.t);
      else add(d, s.certo?.[i] ? 1 : 0, s.t);
    });
  }
  for (const e of Object.values(est)) {
    e.pct = e.n ? e.ok / e.n * 100 : null;
    const lim = Date.now() - 30 * 864e5;
    let n = 0, ok = 0;
    for (const h of e.hist) if (h.t >= lim) { const w = h.peso || 1; n += w; ok += h.v * w; }
    e.pct30 = n ? ok / n * 100 : null;
  }
  return est;
}
function pontosFracos(est, max = 5) {
  return Object.entries(est).filter(([, e]) => e.n >= 5).sort((a, b) => a[1].pct - b[1].pct).slice(0, max)
    .map(([d, e]) => ({ d, e, disc: discPorId(d) })).filter(x => x.disc);
}
function proximaQuestao(d) {
  const ids = Object.entries(S.questoes).filter(([id, q]) => q.d === d && !S.p.q?.[id] && S.aulas.get(Number(id))?.arquivo).map(([id]) => id);
  return ids[0];
}
function coberturaEdital(fase) {
  let tot = 0, e = 0, r = 0, q = 0;
  for (const d of discs(fase)) for (const b of d.blocos) for (const t of b.topicos) {
    tot++; const s = S.p.edital?.[t.id] || {};
    if (s.e) e++; if (s.r) r++; if (s.q) q++;
  }
  return { tot, e: tot ? e / tot * 100 : 0, r: tot ? r / tot * 100 : 0, q: tot ? q / tot * 100 : 0 };
}

/* ---------------- aulas relacionadas a um tópico ---------------- */
let indiceAulas = null;
function relacionadas(topico, d) {
  if (!indiceAulas) {
    indiceAulas = {};
    for (const a of S.aulas.values()) {
      if (!a.arquivo) continue;
      (indiceAulas[a.curso.id] ||= []).push({ a, tt: semAcento(a.titulo), tm: semAcento(a.curso.modulos[a.mod].titulo) });
    }
  }
  if (topico._rel) return topico._rel;
  const cursos = CURSOS_FASE[d.id] || CURSOS_FASE[d.fase];
  const ks = (topico.k.length ? topico.k : [topico.texto]).map(semAcento);
  const casa = (txt, k) => k.length <= 4 ? new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}($|[^a-z0-9])`).test(txt) : txt.includes(k);
  const res = [];
  cursos.forEach((cid, ci) => (indiceAulas[cid] || []).forEach(x => {
    let s = 0;
    for (const k of ks) { if (casa(x.tt, k)) s += 2; else if (casa(x.tm, k)) s += 1; }
    if (s) res.push({ a: x.a, s: s * 10 - ci });
  }));
  res.sort((x, y) => y.s - x.s);
  const vistos = new Set();
  topico._rel = res.filter(x => !vistos.has(x.a.id) && vistos.add(x.a.id)).slice(0, 15).map(x => x.a);
  return topico._rel;
}

/* ---------------- gancho na página da aula ---------------- */
function ganchoAula(a, el) {
  const q = S.questoes[a.id];
  if (!q || !el) return;
  const d = discPorId(q.d);
  const opcoes = q.f === 2 ? [['a', '✓ Resolvi completa'], ['d', '◐ Parcial'], ['e', '✗ Não consegui']] : [['a', '✓ Acertei'], ['d', '◐ Acertei com dúvida'], ['e', '✗ Errei']];
  const desenha = () => {
    const r = p1().q[a.id]?.r;
    el.innerHTML = `<div class="cartao registro-q">
      <div><b>Registro da questão</b> <span class="mudo">· ${esc(d?.nome || '')}${q.t ? ' · ' + esc(q.t) : ''}${q.ano ? ' · ' + q.ano : ''}</span></div>
      <div class="mudo" style="font-size:13px">Tente resolver antes de ver a resolução. Como foi? Isso alimenta o painel de desempenho.</div>
      <div class="linha" style="margin-top:8px">${opcoes.map(([v, t]) => `<button class="botao op-reg ${r === v ? 'sel-' + v : ''}" data-v="${v}">${t}</button>`).join('')}
      ${r ? '<button class="botao-fantasma" data-v="">limpar</button>' : ''}</div></div>`;
    $$('button[data-v]', el).forEach(b => b.onclick = () => {
      if (b.dataset.v) p1().q[a.id] = { r: b.dataset.v, t: Date.now() }; else delete p1().q[a.id];
      salvar(); desenha();
    });
  };
  desenha();
}

/* ---------------- gancho na tela inicial ---------------- */
function ganchoInicioHTML() {
  p1();
  const data = S.p.prefs.dataProva, est = estatisticas(), fracos = pontosFracos(est, 3);
  const emAndamento = Object.keys(S.p.simAtual).map(id => S.provas.find(p => p.id === id)).filter(Boolean);
  return `<h2>Rumo ao CP-CEM — Engenharia Eletrônica</h2>
  <div class="grid-kpi">
    <a class="cartao kpi" href="#/desempenho"><span class="mudo">Prova</span><b>${data ? (diasAte(data) >= 0 ? diasAte(data) + ' dias' : 'já passou') : 'definir data'}</b><span class="mudo">${data ? fmtData(data) : 'em Desempenho'}</span></a>
    <a class="cartao kpi" href="#/edital"><span class="mudo">Edital estudado</span><b>${fmtPct(coberturaEdital(2).e)}</b><span class="mudo">2ª fase · ${fmtPct(coberturaEdital(1).e)} na 1ª</span></a>
    <a class="cartao kpi" href="#/simulados"><span class="mudo">Simulados feitos</span><b>${S.p.simulados.length}</b><span class="mudo">${emAndamento.length ? emAndamento.length + ' em andamento' : 'nenhum em andamento'}</span></a>
  </div>
  ${fracos.length ? `<div class="cartao" style="padding:14px 16px;margin-top:12px"><b>Pontos fracos agora</b>
    ${fracos.map(f => `<div class="linha fraco"><span class="pill ${pctCor(f.e.pct)}">${fmtPct(f.e.pct)}</span><span style="flex:1">${esc(f.disc.nome)} <span class="mudo">(${f.e.n} questões)</span></span>
      <a class="botao" href="#/edital/${f.disc.fase}/${f.d}">Ver no edital</a>${proximaQuestao(f.d) ? `<a class="botao primario" href="#/aula/${proximaQuestao(f.d)}">Praticar</a>` : ''}</div>`).join('')}</div>` : ''}`;
}

/* ---------------- tela: desempenho ---------------- */
function telaDesempenho() {
  const p = p1(), est = estatisticas(), fracos = pontosFracos(est);
  const totQ = Object.values(est).reduce((s, e) => s + e.n, 0);
  const totOk = Object.values(est).reduce((s, e) => s + e.ok, 0);
  const sims = p.simulados.slice().sort((a, b) => a.t - b.t);
  const media = (lst) => lst.length ? lst.reduce((s, x) => s + x.pct, 0) / lst.length : null;
  const s1 = sims.filter(s => s.fase === 1).slice(-3), s2 = sims.filter(s => s.fase === 2).slice(-3);
  const linhaDisc = d => {
    const e = est[d.id];
    const cob = d.blocos.flatMap(b => b.topicos).filter(t => S.p.edital[t.id]?.e).length;
    const tot = d.blocos.reduce((s, b) => s + b.topicos.length, 0);
    return `<tr><td><a href="#/edital/${d.fase}/${d.id}">${esc(d.nome)}</a></td>
      <td class="num">${e ? Math.round(e.n) : 0}</td>
      <td><div class="linha" style="gap:8px;flex-wrap:nowrap"><div class="barra ${pctCor(e?.pct)}" style="width:110px"><i style="width:${e?.pct ?? 0}%"></i></div><b class="txt-${pctCor(e?.pct)}">${fmtPct(e?.pct)}</b></div></td>
      <td class="num mudo">${fmtPct(e?.pct30)}</td>
      <td class="num mudo">${cob}/${tot}</td>
      <td>${proximaQuestao(d.id) ? `<a class="botao-fantasma" href="#/aula/${proximaQuestao(d.id)}">praticar ▶</a>` : ''}</td></tr>`;
  };
  app.innerHTML = `
    <h1>Desempenho</h1>
    <p class="sub">Seu aproveitamento por disciplina, a partir das questões em vídeo que você registra, das baterias de questões e dos simulados.</p>
    <div class="grid-kpi">
      <div class="cartao kpi"><span class="mudo">Data da prova</span>
        <input type="date" class="campo" id="dataProva" value="${esc(p.prefs.dataProva || '')}" style="margin:4px 0">
        <span class="mudo">${p.prefs.dataProva ? (diasAte(p.prefs.dataProva) >= 0 ? `faltam <b>${diasAte(p.prefs.dataProva)}</b> dias` : 'data já passou') : 'defina quando sair o edital'}</span></div>
      <div class="cartao kpi"><span class="mudo">Questões registradas</span><b>${Math.round(totQ)}</b><span class="mudo">${totQ ? fmtPct(totOk / totQ * 100) + ' de aproveitamento' : 'nenhuma ainda'}</span></div>
      <div class="cartao kpi"><span class="mudo">1ª fase (últimos 3 simulados)</span><b class="txt-${pctCor(media(s1))}">${fmtPct(media(s1))}</b><span class="mudo">corte: 50% (10 de 20)</span></div>
      <div class="cartao kpi"><span class="mudo">2ª fase (últimos 3 simulados)</span><b class="txt-${pctCor(media(s2))}">${fmtPct(media(s2))}</b><span class="mudo">pesa 80% da nota escrita</span></div>
    </div>

    <h2>Pontos fracos</h2>
    ${fracos.length ? `<div class="cartao" style="padding:6px 16px">${fracos.map((f, i) => `<div class="linha fraco"><span class="mudo" style="width:18px">${i + 1}.</span><span class="pill ${pctCor(f.e.pct)}">${fmtPct(f.e.pct)}</span>
      <span style="flex:1">${esc(f.disc.nome)} <span class="mudo">· ${Math.round(f.e.n)} questões · fase ${f.disc.fase}</span></span>
      <a class="botao" href="#/edital/${f.disc.fase}/${f.d}">Ver tópicos</a>${proximaQuestao(f.d) ? `<a class="botao primario" href="#/aula/${proximaQuestao(f.d)}">Praticar</a>` : ''}</div>`).join('')}</div>`
      : `<div class="cartao vazio">Registre pelo menos 5 questões de uma disciplina para ver seus pontos fracos. Abra qualquer vídeo de <b>Questões em Vídeo</b> ou <b>Provas Anteriores 2ª Fase</b> e use o quadro “Registro da questão”.</div>`}

    <h2>Por disciplina</h2>
    ${[2, 1].map(f => `<div class="cartao tabela-wrap"><table class="tbl">
      <thead><tr><th>${f === 2 ? '2ª fase — Eletrônica (discursiva, peso 80%)' : '1ª fase — Física e Matemática (objetiva, eliminatória)'}</th><th class="num">Questões</th><th>Aproveitamento</th><th class="num">Últ. 30 dias</th><th class="num">Edital</th><th></th></tr></thead>
      <tbody>${discs(f).filter(d => !['redacao', 'traducao'].includes(d.id)).map(linhaDisc).join('')}</tbody></table></div>`).join('<div style="height:12px"></div>')}

    <h2>Registrar bateria de questões</h2>
    <div class="cartao config" style="margin-top:0">
      <label>Disciplina<select class="campo" id="bDisc" style="width:300px">${S.edital.filter(d => !['redacao', 'traducao'].includes(d.id)).map(d => `<option value="${d.id}">${d.fase}ª · ${esc(d.nome)}</option>`).join('')}</select></label>
      <label>Feitas<input class="campo" id="bFeitas" type="number" min="1" style="width:90px"></label>
      <label>Acertos<input class="campo" id="bAcertos" type="number" min="0" style="width:90px"></label>
      <label>Fonte (opcional)<input class="campo" id="bFonte" placeholder="ex.: lista do livro, site de questões" style="width:240px"></label>
      <button class="botao primario" id="bSalvar">Registrar</button>
    </div>
    ${p.baterias.length ? `<div class="cartao recentes" style="margin-top:10px">${p.baterias.slice(-8).reverse().map((b, i) => `<div class="linha" style="padding:8px 14px;border-top:1px solid var(--borda)">
      <span style="flex:1">${esc(discPorId(b.d)?.nome || b.d)} <span class="mudo">· ${new Date(b.t).toLocaleDateString('pt-BR')}${b.fonte ? ' · ' + esc(b.fonte) : ''}</span></span>
      <b>${b.acertos}/${b.feitas}</b><button class="botao-fantasma" data-del="${p.baterias.length - 1 - i}" title="Apagar">✕</button></div>`).join('')}</div>` : ''}

    <h2>Evolução nos simulados</h2>
    <div class="cartao" style="padding:16px">${graficoSimulados(sims)}</div>`;
  $('#dataProva').onchange = e => { p.prefs.dataProva = e.target.value || null; salvar(); telaDesempenho(); };
  $('#bSalvar').onclick = () => {
    const f = Number($('#bFeitas').value), a = Number($('#bAcertos').value);
    if (!f || a < 0 || a > f) return alert('Confira os números: acertos deve estar entre 0 e o total de feitas.');
    p.baterias.push({ d: $('#bDisc').value, feitas: f, acertos: a, fonte: $('#bFonte').value.trim(), t: Date.now() });
    salvar(); telaDesempenho();
  };
  $$('[data-del]').forEach(b => b.onclick = () => { if (confirm('Apagar este registro?')) { p.baterias.splice(Number(b.dataset.del), 1); salvar(); telaDesempenho(); } });
}

function graficoSimulados(sims) {
  if (!sims.length) return '<div class="vazio" style="padding:20px">Faça um simulado em <a href="#/simulados" style="color:var(--primaria)">Simulados</a> para acompanhar sua evolução.</div>';
  const W = 760, H = 220, pad = 34, n = sims.length;
  const x = i => pad + (n === 1 ? (W - 2 * pad) / 2 : i * (W - 2 * pad) / (n - 1));
  const y = v => H - pad - v / 100 * (H - 2 * pad);
  const serie = (f, cor) => {
    const pts = sims.map((s, i) => s.fase === f ? [x(i), y(s.pct), s] : null).filter(Boolean);
    if (!pts.length) return '';
    return `<polyline fill="none" stroke="${cor}" stroke-width="2.5" points="${pts.map(p => p[0] + ',' + p[1]).join(' ')}"/>` +
      pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="${cor}"><title>${esc(p[2].nome)} — ${Math.round(p[2].pct)}%</title></circle>`).join('');
  };
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;max-height:260px">
    ${[0, 25, 50, 75, 100].map(v => `<line x1="${pad}" x2="${W - pad}" y1="${y(v)}" y2="${y(v)}" stroke="var(--borda)" ${v === 50 ? 'stroke-dasharray="5 4" stroke="var(--perigo)"' : ''}/><text x="${pad - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="var(--texto-3)">${v}%</text>`).join('')}
    ${serie(1, 'var(--primaria)')}${serie(2, 'var(--ok)')}
  </svg>
  <div class="legenda"><span><i style="background:var(--primaria)"></i>1ª fase</span><span><i style="background:var(--ok)"></i>2ª fase</span><span><i style="background:var(--perigo)"></i>corte 50%</span></div>`;
}

/* ---------------- tela: simulados ---------------- */
function melhor(id) {
  const lst = S.p.simulados.filter(s => s.prova === id);
  return lst.length ? Math.max(...lst.map(s => s.pct)) : null;
}
function linhaProva(pr) {
  const emAnd = S.p.simAtual[pr.id], m = melhor(pr.id), n = S.p.simulados.filter(s => s.prova === pr.id).length;
  return `<div class="linha prova-linha">
    <span style="flex:1"><b>${esc(pr.nome)}</b><br><span class="mudo" style="font-size:13px">${pr.n} questões · ${Math.round(pr.minutos / 60 * 10) / 10} h${pr.gabarito || S.p.gabaritos[pr.id] ? ' · gabarito pronto' : pr.tipo === 'objetiva' ? ' · sem gabarito cadastrado' : ''}${pr.obs ? ' · ' + esc(pr.obs.trim()) : ''}</span></span>
    ${m != null ? `<span class="pill ${pctCor(m)}" title="Melhor resultado em ${n} tentativa(s)">${fmtPct(m)}</span>` : ''}
    <a class="botao ${emAnd ? 'primario' : ''}" href="#/simulado/${encodeURIComponent(pr.id)}">${emAnd ? 'Continuar' : n ? 'Refazer' : 'Iniciar'}</a></div>`;
}
function telaSimulados() {
  p1();
  const of1 = S.provas.filter(p => p.fase === 1 && p.id.startsWith('po-')).reverse();
  const cur1 = S.provas.filter(p => p.fase === 1 && p.id.startsWith('sim1-'));
  const grupos = {}; cur1.forEach(p => (grupos[p.grupo || 'Simulados'] ||= []).push(p));
  const pd = S.provas.filter(p => p.fase === 2);
  const hist = S.p.simulados.map((s, i) => ({ s, i })).reverse();
  app.innerHTML = `
    <h1>Simulados</h1>
    <p class="sub">Prova em PDF de um lado, cronômetro e cartão-resposta do outro. Ao finalizar, o app corrige e guarda sua nota.</p>
    ${hist.length ? `<h2>Últimos resultados</h2><div class="cartao recentes">${hist.slice(0, 6).map(({ s, i }) => `<a href="#/simulado/${encodeURIComponent(s.prova)}/r${i}"><span class="pill ${pctCor(s.pct)}">${fmtPct(s.pct)}</span><span style="flex:1">${esc(s.nome)}<br><span class="mudo" style="font-size:13px">${new Date(s.t).toLocaleDateString('pt-BR')} · ${s.tipo === 'discursiva' ? `${s.pontos}/${s.max} pontos` : `${s.acertos}/${s.n} acertos`} · ${fmtTempo(s.tempo)}</span></span></a>`).join('')}</div>` : ''}
    <h2>2ª fase — Engenharia Eletrônica (discursiva)</h2>
    <p class="mudo" style="margin-top:-6px">Na prova real: 10 questões × 8 pontos, junto com a tradução, em 5 horas. Corrija comparando com a resolução e dê a sua nota a cada questão.</p>
    <div class="cartao lista-provas">${pd.map(linhaProva).join('') || '<div class="vazio">Nenhum simulado encontrado.</div>'}</div>
    <h2>1ª fase — provas anteriores (objetiva)</h2>
    <p class="mudo" style="margin-top:-6px">Na prova real: 20 questões + redação em 4 horas. Mínimo de 50% para passar. Questões anuladas contam como acerto.</p>
    <div class="cartao lista-provas">${of1.map(linhaProva).join('')}</div>
    ${Object.entries(grupos).map(([g, lst]) => `<h2>1ª fase — ${esc(g)}</h2><div class="cartao lista-provas">${lst.map(linhaProva).join('')}</div>`).join('')}`;
}

/* ---------------- tela: fazer / corrigir simulado ---------------- */
let relogio = null;
function telaSimulado(idArg, rArg) {
  const p = p1(), pr = S.provas.find(x => x.id === idArg);
  if (!pr) { app.innerHTML = '<div class="vazio">Simulado não encontrado.</div>'; return; }
  if (rArg && rArg.startsWith('r')) return telaResultado(pr, Number(rArg.slice(1)));
  const at = p.simAtual[pr.id] ||= { resp: Array(pr.n).fill(null), decorrido: 0, rodando: false, desde: null };
  const decorrido = () => at.decorrido + (at.rodando && at.desde ? (Date.now() - at.desde) / 1000 : 0);
  const pdf = pr.caderno ? media(pr.caderno) : null;
  app.innerHTML = `
    <div class="migalha"><a href="#/simulados">Simulados</a> ›</div>
    <div class="linha"><h1 style="font-size:22px;flex:1">${esc(pr.nome)}</h1>${pr.resolucao ? `<a class="botao" href="${media(pr.resolucao)}" target="_blank" title="Só depois de terminar!">Resolução ↗</a>` : ''}</div>
    <div class="sim-layout">
      <div class="player-pdf" style="height:calc(100vh - 150px)">${pdf ? `<iframe src="${pdf}#view=FitH" title="Caderno"></iframe>` : '<div class="vazio">PDF da prova não disponível.</div>'}</div>
      <aside class="cartao sim-painel">
        <div class="timer" id="timer">--:--</div>
        <div class="mudo" style="text-align:center;font-size:12px;margin-top:-4px" id="timerInfo"></div>
        <div class="linha" style="justify-content:center;margin:10px 0">
          <button class="botao primario" id="btnPlay"></button>
          <button class="botao" id="btnZerar" title="Recomeçar do zero">↺</button>
        </div>
        <div class="mudo" style="font-size:12px;margin-bottom:6px">${pr.tipo === 'discursiva' ? 'Marque as questões que você resolveu. A correção vem depois.' : 'Cartão-resposta: clique na alternativa.'}</div>
        <div class="cartao-resp" id="cartao"></div>
        <button class="botao primario" id="btnFim" style="width:100%;justify-content:center;margin-top:12px">Finalizar e corrigir</button>
        <div class="mudo" style="font-size:12px;margin-top:8px">Tempo de prova: ${Math.floor(pr.minutos / 60)}h${pr.minutos % 60 ? String(pr.minutos % 60).padStart(2, '0') : ''}${pr.fase === 1 ? ' (inclui redação)' : ' (inclui tradução)'}.</div>
      </aside>
    </div>`;
  const desenhaCartao = () => {
    $('#cartao').innerHTML = at.resp.map((r, i) => pr.tipo === 'discursiva'
      ? `<label class="linha-resp"><span class="nq">${i + 1}</span><input type="checkbox" data-i="${i}" ${r ? 'checked' : ''}> <span class="mudo">resolvida</span></label>`
      : `<div class="linha-resp"><span class="nq">${i + 1}</span>${LETRAS.map(L => `<button class="op ${r === L ? 'sel' : ''}" data-i="${i}" data-l="${L}">${L}</button>`).join('')}</div>`).join('');
    $$('#cartao .op').forEach(b => b.onclick = () => { const i = Number(b.dataset.i); at.resp[i] = at.resp[i] === b.dataset.l ? null : b.dataset.l; salvar(); desenhaCartao(); });
    $$('#cartao input[type=checkbox]').forEach(c => c.onchange = () => { at.resp[Number(c.dataset.i)] = c.checked ? 'ok' : null; salvar(); });
  };
  const tick = () => {
    const dec = decorrido(), resto = pr.minutos * 60 - dec;
    const t = $('#timer'); if (!t) return;
    t.textContent = (resto < 0 ? '+' : '') + fmtTempo(Math.abs(resto));
    t.classList.toggle('estourou', resto < 0);
    $('#timerInfo').textContent = resto < 0 ? 'tempo esgotado' : at.rodando ? 'restante' : dec ? 'pausado' : 'clique em iniciar';
    $('#btnPlay').textContent = at.rodando ? '❚❚ Pausar' : dec ? '▶ Retomar' : '▶ Iniciar';
  };
  $('#btnPlay').onclick = () => {
    if (at.rodando) { at.decorrido = decorrido(); at.rodando = false; at.desde = null; }
    else { at.rodando = true; at.desde = Date.now(); }
    salvar(); tick();
  };
  $('#btnZerar').onclick = () => { if (confirm('Zerar o cronômetro e as respostas?')) { p.simAtual[pr.id] = { resp: Array(pr.n).fill(null), decorrido: 0, rodando: false, desde: null }; salvar(); telaSimulado(idArg); } };
  $('#btnFim').onclick = () => {
    const vazias = at.resp.filter(r => !r).length;
    if (!confirm(vazias ? `Há ${vazias} questão(ões) em branco. Finalizar mesmo assim?` : 'Finalizar e corrigir?')) return;
    const tempo = Math.round(decorrido());
    const tent = { prova: pr.id, nome: pr.nome, fase: pr.fase, tipo: pr.tipo, n: pr.n, t: Date.now(), tempo, resp: at.resp.slice(), tags: Array(pr.n).fill('') };
    if (pr.tipo === 'discursiva') { tent.pontosQ = Array(pr.n).fill(0); tent.max = pr.n * (pr.pontos || 8); }
    p.simulados.push(tent);
    delete p.simAtual[pr.id];
    recalcula(tent, pr);
    salvar(true);
    location.hash = `#/simulado/${encodeURIComponent(pr.id)}/r${p.simulados.length - 1}`;
  };
  desenhaCartao(); tick();
  clearInterval(relogio); relogio = setInterval(tick, 1000);
  const salvaPeriodico = setInterval(() => { if (at.rodando) { at.decorrido = decorrido(); at.desde = Date.now(); salvar(); } }, 15000);
  limpeza = () => { clearInterval(relogio); clearInterval(salvaPeriodico); if (at.rodando && p.simAtual[pr.id]) { at.decorrido = decorrido(); at.desde = Date.now(); salvar(true); } };
}
function gabaritoDe(pr) { return pr.gabarito || S.p.gabaritos[pr.id] || null; }
function recalcula(s, pr) {
  if (s.tipo === 'discursiva') {
    s.pontos = s.pontosQ.reduce((a, b) => a + Number(b || 0), 0);
    s.pct = s.max ? s.pontos / s.max * 100 : 0;
    return;
  }
  const g = gabaritoDe(pr);
  if (!g) { s.certo = null; s.acertos = null; s.pct = null; return; }
  s.certo = s.resp.map((r, i) => g[i] === 'X' || (r && r === g[i]));
  s.acertos = s.certo.filter(Boolean).length;
  s.pct = s.acertos / s.n * 100;
}
function telaResultado(pr, idx) {
  const p = p1(), s = p.simulados[idx];
  if (!s) { app.innerHTML = '<div class="vazio">Resultado não encontrado.</div>'; return; }
  const g = gabaritoDe(pr);
  if (s.tipo === 'objetiva' && s.acertos == null && g) recalcula(s, pr);
  const opDiscs = discs(pr.fase).filter(d => !['redacao', 'traducao'].includes(d.id));
  const selDisc = (i) => `<select class="campo tag" data-i="${i}"><option value="">disciplina…</option>${opDiscs.map(d => `<option value="${d.id}" ${s.tags[i] === d.id ? 'selected' : ''}>${esc(d.nome.replace(/^.*— /, ''))}</option>`).join('')}</select>`;
  const corte = s.pct != null ? (s.pct >= 50 ? '<span class="pill bom">acima do corte (50%)</span>' : '<span class="pill ruim">abaixo do corte (50%)</span>') : '';
  app.innerHTML = `
    <div class="migalha"><a href="#/simulados">Simulados</a> › resultado</div>
    <h1 style="font-size:22px">${esc(s.nome)}</h1>
    <p class="sub">${new Date(s.t).toLocaleString('pt-BR')} · tempo usado: ${fmtTempo(s.tempo)} de ${fmtTempo(pr.minutos * 60)}</p>
    ${s.tipo === 'objetiva' && !g ? `<div class="cartao config" style="margin-top:0">
        <label style="flex:1">Gabarito deste simulado (${s.n} letras A–E, use X para anulada). Geralmente está no fim do PDF.
          <input class="campo" id="gabIn" placeholder="ex.: ABCDEABCDE..." style="font-family:ui-monospace,monospace;letter-spacing:2px"></label>
        <button class="botao primario" id="gabOk">Corrigir</button></div>` : ''}
    <div class="grid-kpi">
      <div class="cartao kpi"><span class="mudo">Resultado</span><b class="txt-${pctCor(s.pct)}">${fmtPct(s.pct)}</b><span class="mudo">${s.tipo === 'discursiva' ? `${s.pontos} de ${s.max} pontos` : s.acertos != null ? `${s.acertos} de ${s.n} acertos` : 'aguardando gabarito'}</span></div>
      <div class="cartao kpi"><span class="mudo">Situação</span><div style="margin-top:6px">${corte || '—'}</div></div>
      <div class="cartao kpi"><span class="mudo">Próximo passo</span><span style="font-size:14px;margin-top:4px">Marque a disciplina de cada questão${s.tipo === 'objetiva' ? ' (principalmente das que errou)' : ''} para alimentar o painel de desempenho.</span></div>
    </div>
    <div class="linha" style="margin:14px 0">${pr.resolucao ? `<a class="botao" href="${media(pr.resolucao)}" target="_blank">Abrir resolução ↗</a>` : ''}<a class="botao" href="#/simulado/${encodeURIComponent(pr.id)}">Refazer</a>
      <span class="espaco"></span><button class="botao-fantasma" id="apagar">Apagar este resultado</button></div>
    <div class="cartao tabela-wrap"><table class="tbl">
      <thead><tr><th>Nº</th>${s.tipo === 'discursiva' ? '<th>Resolvida</th><th>Sua nota (0–8)</th>' : '<th>Sua resposta</th><th>Gabarito</th><th></th>'}<th>Disciplina</th></tr></thead>
      <tbody>${s.resp.map((r, i) => s.tipo === 'discursiva'
        ? `<tr><td>${i + 1}</td><td>${r ? '✓' : '<span class="mudo">—</span>'}</td><td><input type="number" class="campo pts" data-i="${i}" min="0" max="8" step="0.5" value="${s.pontosQ[i] ?? 0}" style="width:90px"></td><td>${selDisc(i)}</td></tr>`
        : `<tr class="${s.certo ? (s.certo[i] ? 'ok' : 'erro') : ''}"><td>${i + 1}</td><td><b>${r || '—'}</b></td><td>${g ? (g[i] === 'X' ? '<span class="mudo">anulada</span>' : g[i]) : '?'}</td><td>${s.certo ? (s.certo[i] ? '✓' : '✗') : ''}</td><td>${selDisc(i)}</td></tr>`).join('')}</tbody></table></div>`;
  $$('select.tag').forEach(sel => sel.onchange = () => { s.tags[Number(sel.dataset.i)] = sel.value; salvar(); });
  $$('input.pts').forEach(inp => inp.onchange = () => { const v = Math.max(0, Math.min(8, Number(inp.value) || 0)); inp.value = v; s.pontosQ[Number(inp.dataset.i)] = v; recalcula(s, pr); salvar(); telaResultado(pr, idx); });
  const gOk = $('#gabOk'); if (gOk) gOk.onclick = () => {
    const v = $('#gabIn').value.toUpperCase().replace(/[^A-EX]/g, '');
    if (v.length !== s.n) return alert(`O gabarito precisa ter exatamente ${s.n} letras (você digitou ${v.length}).`);
    p.gabaritos[pr.id] = v; recalcula(s, pr); salvar(); telaResultado(pr, idx);
  };
  $('#apagar').onclick = () => { if (confirm('Apagar este resultado?')) { p.simulados.splice(idx, 1); salvar(); location.hash = '#/simulados'; } };
}

/* ---------------- tela: edital ---------------- */
function telaEdital(faseArg, discArg) {
  const p = p1(), fase = Number(faseArg) || 2, est = estatisticas();
  const cob = coberturaEdital(fase);
  app.innerHTML = `
    <h1>Edital verticalizado</h1>
    <p class="sub">Programa do CP-CEM (edital 2026) para Engenharia Eletrônica. Marque cada tópico conforme avança. Quando sair o edital do seu ano de prova, confira se o programa mudou.</p>
    <div class="linha"><div class="abas"><button data-f="2" class="${fase === 2 ? 'ativo' : ''}">2ª fase — Eletrônica</button><button data-f="1" class="${fase === 1 ? 'ativo' : ''}">1ª fase — Física e Matemática</button></div></div>
    <div class="grid-kpi" style="margin-top:14px">
      ${[['e', 'Estudado'], ['r', 'Revisado'], ['q', 'Questões feitas']].map(([k, t]) => `<div class="cartao kpi"><span class="mudo">${t}</span><b>${fmtPct(cob[k])}</b><div class="barra ${k === 'q' ? 'ok' : ''}"><i style="width:${cob[k]}%"></i></div></div>`).join('')}
    </div>
    <div id="discs" style="margin-top:16px">${discs(fase).map(d => cartaoDisc(d, est[d.id], d.id === discArg)).join('')}</div>`;
  $$('.abas button[data-f]').forEach(b => b.onclick = () => { location.hash = `#/edital/${b.dataset.f}`; });
  ligaEdital();
  if (discArg) $(`#d-${discArg}`)?.scrollIntoView({ block: 'start' });
}
function cartaoDisc(d, e, aberto) {
  const tops = d.blocos.flatMap(b => b.topicos);
  const feito = tops.filter(t => S.p.edital[t.id]?.e).length;
  return `<div class="cartao disc ${aberto ? 'aberto' : ''}" id="d-${d.id}" style="margin-bottom:10px">
    <button class="modulo-cab disc-cab">${ICONES.seta}<span class="t">${esc(d.nome)}</span>
      ${e ? `<span class="pill ${pctCor(e.pct)}" title="Aproveitamento em ${Math.round(e.n)} questões">${fmtPct(e.pct)}</span>` : ''}
      <span class="barra" style="width:110px"><i style="width:${tops.length ? feito / tops.length * 100 : 0}%"></i></span><span class="c">${feito}/${tops.length}</span></button>
    <div class="disc-corpo">${d.blocos.map(b => `<div class="bloco"><div class="bloco-t">${esc(b.nome)}</div>
      ${b.topicos.map(t => { const s = S.p.edital[t.id] || {}; return `<div class="topico" data-t="${t.id}" data-d="${d.id}">
        <span class="tt">${esc(t.texto)}</span>
        <span class="chips">${[['e', 'Estudado'], ['r', 'Revisado'], ['q', 'Questões']].map(([k, n]) => `<button class="chip-t ${s[k] ? 'on-' + k : ''}" data-k="${k}">${n}</button>`).join('')}
        <button class="botao-fantasma ver-aulas" title="Aulas relacionadas">aulas ▾</button></span>
        <div class="aulas-rel"></div></div>`; }).join('')}</div>`).join('')}</div></div>`;
}
function ligaEdital() {
  $$('.disc-cab').forEach(b => b.onclick = () => b.parentElement.classList.toggle('aberto'));
  $$('.topico .chip-t').forEach(b => b.onclick = () => {
    const tid = b.closest('.topico').dataset.t, k = b.dataset.k;
    const s = S.p.edital[tid] ||= {};
    if (s[k]) delete s[k]; else s[k] = 1;
    if (!Object.keys(s).length) delete S.p.edital[tid];
    b.classList.toggle('on-' + k, !!s[k]); salvar();
  });
  $$('.topico .ver-aulas').forEach(b => b.onclick = () => {
    const top = b.closest('.topico'), box = $('.aulas-rel', top);
    if (box.innerHTML) { box.innerHTML = ''; return; }
    const d = discPorId(top.dataset.d), t = d.blocos.flatMap(x => x.topicos).find(x => x.id === top.dataset.t);
    const lst = relacionadas(t, d);
    box.innerHTML = lst.length ? lst.map(a => `<a class="item-aula ${feita(a.id) ? 'feito' : ''}" href="#/aula/${a.id}">${feita(a.id) ? ICONES.feito : ICONES[a.tipo]}<span class="t">${esc(a.titulo)} <span class="mudo">· ${esc(a.curso.titulo)}</span></span></a>`).join('')
      : '<div class="mudo" style="padding:8px 0">Nenhuma aula encontrada automaticamente. Use a busca.</div>';
  });
}

Object.assign(TELAS, { desempenho: telaDesempenho, simulados: telaSimulados, simulado: telaSimulado, edital: telaEdital });
