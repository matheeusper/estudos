'use strict';
/* Modo online: quando o app é aberto pela internet (GitHub Pages), faz login com o Google
   e lê tudo direto do Google Drive do usuário — vídeos, PDFs, dados do app e progresso.
   No PC (localhost / rede local) este arquivo não faz nada. */
(function () {
  const local = /^(localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(location.hostname) || location.protocol === 'file:';
  window.MODO_NUVEM = !local || new URLSearchParams(location.search).has('nuvem');  // ?nuvem força o modo online (teste)
  if (!window.MODO_NUVEM) return;

  const CFG = window.CONFIG_NUVEM || {};
  // a pasta de estudos é encontrada pela subpasta “_app” (com catalogo.json) que o app do PC envia ao Drive
  const ESCOPO = 'https://www.googleapis.com/auth/drive';
  const API = 'https://www.googleapis.com/drive/v3';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
  const CHAVE_IDX = 'estudos.indiceDrive.v1';
  let token = null, expira = 0, cliente = null, raizId = null, indice = {}; // caminho relativo -> id
  let pronto; window.prontoNuvem = new Promise(r => { pronto = r; });

  /* ---------- interface de login / mensagens ---------- */
  const app = () => document.getElementById('app');
  function tela(html) { app().innerHTML = `<div class="nuvem-login cartao">${html}</div>`; }
  function telaLogin(msg = '') {
    tela(`<h1>Estudos Offline <span class="mudo" style="font-size:16px">· online</span></h1>
      <p class="sub">Entre com a conta Google onde estão os seus arquivos de estudo. Os vídeos, PDFs e o seu progresso vêm direto do seu Google Drive.</p>
      ${msg ? `<p class="txt-ruim">${msg}</p>` : ''}
      <button class="botao primario" id="btnEntrar" style="font-size:16px;padding:12px 20px">Entrar com Google</button>
      <p class="mudo" style="font-size:13px;margin-top:14px">Na primeira vez o Google mostra “app não verificado”: toque em <b>Avançado → Acessar</b>. O app é só seu.</p>`);
    document.getElementById('btnEntrar').onclick = () => pedeToken('consent');
  }
  function bannerRenovar() {
    return new Promise(res => {
      let b = document.getElementById('nuvemRenovar');
      if (!b) { b = document.createElement('div'); b.id = 'nuvemRenovar'; b.className = 'aviso-drive'; document.body.appendChild(b); }
      b.innerHTML = `<span>Sua sessão do Google expirou.</span><button class="botao primario">Continuar</button>`;
      b.querySelector('button').onclick = () => { esperando.push(res); pedeToken(''); b.remove(); };
    });
  }

  /* ---------- token (Google Identity Services) ---------- */
  let esperando = [];
  function carregaGIS() {
    return new Promise((res, rej) => {
      if (window.google?.accounts?.oauth2) return res();
      const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = res; s.onerror = () => rej(new Error('Não consegui carregar o login do Google. Verifique a internet.'));
      document.head.appendChild(s);
    });
  }
  function pedeToken(prompt) {
    if (!cliente) {
      cliente = google.accounts.oauth2.initTokenClient({
        client_id: CFG.clientId, scope: ESCOPO,
        callback: r => {
          if (r.error) { telaLogin('Login cancelado ou recusado. Tente de novo.'); return; }
          token = r.access_token; expira = Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000;
          try { sessionStorage.setItem('estudos.tk', JSON.stringify({ token, expira })); } catch { }
          const fila = esperando; esperando = []; fila.forEach(f => f());
          if (!raizId) iniciaDados();
        },
      });
    }
    cliente.requestAccessToken({ prompt });
  }
  async function garanteToken() {
    if (token && Date.now() < expira) return token;
    await bannerRenovar();
    return token;
  }
  window.tokenNuvem = () => token;

  /* ---------- Drive API ---------- */
  async function api(url, opts = {}, tentativa = 0) {
    await garanteToken();
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + token } });
    if (r.status === 401 && tentativa === 0) { expira = 0; return api(url, opts, 1); }
    if (!r.ok && r.status !== 206) throw new Error(`Drive respondeu ${r.status}`);
    return r;
  }
  const lista = async q => {
    const out = []; let page = '';
    do {
      const u = `${API}/files?q=${encodeURIComponent(q)}&fields=nextPageToken,files(id,name,mimeType,parents)&pageSize=1000&spaces=drive${page ? '&pageToken=' + page : ''}`;
      const j = await (await api(u)).json();
      out.push(...j.files); page = j.nextPageToken || '';
    } while (page);
    return out;
  };

  async function montaIndice(progresso) {
    raizId = null;
    for (const f of await lista(`name='catalogo.json' and trashed=false`)) {
      const pai = await (await api(`${API}/files/${f.parents?.[0]}?fields=id,name,parents,trashed`)).json();
      if (pai.name === '_app' && !pai.trashed && pai.parents?.length) { raizId = pai.parents[0]; break; }
    }
    if (!raizId) throw new Error('Não encontrei os dados do app no seu Drive. Abra o app no PC uma vez com o Google Drive aberto para enviá-los.');
    const idx = {}, caminho = { [raizId]: '' };
    let nivel = [raizId], total = 0;
    while (nivel.length) {
      const prox = [];
      for (let i = 0; i < nivel.length; i += 40) {
        const grupo = nivel.slice(i, i + 40);
        const fs = await lista(`(${grupo.map(id => `'${id}' in parents`).join(' or ')}) and trashed=false`);
        for (const f of fs) {
          const pai = f.parents.find(p => p in caminho);
          const c = (caminho[pai] ? caminho[pai] + '/' : '') + f.name;
          if (f.mimeType === 'application/vnd.google-apps.folder') { caminho[f.id] = c; prox.push(f.id); }
          else { idx[c] = f.id; total++; }
        }
        progresso(total);
      }
      nivel = prox;
    }
    return idx;
  }

  async function iniciaDados(forcar = false) {
    try {
      let cache = null;
      try { cache = JSON.parse(localStorage.getItem(CHAVE_IDX) || 'null'); } catch { }
      if (cache && !forcar && Date.now() - cache.t < 7 * 864e5) { indice = cache.idx; raizId = cache.raiz; }
      else {
        tela(`<h1>Preparando…</h1><p class="sub" id="nuvemProg">Listando os arquivos do seu Drive (só na primeira vez).</p><div class="barra"><i style="width:30%"></i></div>`);
        indice = await montaIndice(n => { const e = document.getElementById('nuvemProg'); if (e) e.textContent = `Listando os arquivos do seu Drive… ${n} encontrados`; });
        try { localStorage.setItem(CHAVE_IDX, JSON.stringify({ t: Date.now(), raiz: raizId, idx: indice })); } catch { }
      }
      if (!indice['_app/catalogo.json']) throw new Error('Não encontrei os dados do app no Drive (pasta “_app”). Abra o app no PC uma vez com o Google Drive aberto para enviá-los.');
      app().innerHTML = '<div class="carregando">Carregando…</div>';
      pronto();
    } catch (e) {
      telaLogin(e.message);
    }
  }
  window.atualizaIndiceNuvem = () => { localStorage.removeItem(CHAVE_IDX); location.reload(); };

  /* ---------- mídia: URL direta com token (tocável pelo player nativo) ---------- */
  window.urlMidia = (rel) => {
    const id = indice[rel];
    if (!id) return 'about:blank#nao-encontrado';
    return `${API}/files/${id}?alt=media&access_token=${encodeURIComponent(token)}`;
  };
  // vídeo falhou: renova o token e tenta de novo; se falhar de novo, baixa o vídeo inteiro (plano B p/ iPhone)
  document.addEventListener('error', async ev => {
    const v = ev.target;
    if (!(v instanceof HTMLVideoElement) || !v.src.startsWith(API)) return;
    const t = v.currentTime || 0;
    v.dataset.falhas = String(Number(v.dataset.falhas || 0) + 1);
    const id = (v.src.match(/files\/([^?]+)/) || [])[1];
    if (Number(v.dataset.falhas) === 1) {
      expira = Math.min(expira, Date.now() + 1000);
      await garanteToken();
      v.src = `${API}/files/${id}?alt=media&access_token=${encodeURIComponent(token)}`;
      v.addEventListener('loadedmetadata', () => { if (t) v.currentTime = t; }, { once: true });
      return;
    }
    if (Number(v.dataset.falhas) === 2) {
      const aviso = document.createElement('div'); aviso.className = 'nuvem-baixando'; aviso.textContent = 'Baixando o vídeo para tocar…';
      v.parentElement.appendChild(aviso);
      try {
        const r = await api(`${API}/files/${id}?alt=media`);
        const tot = Number(r.headers.get('content-length')) || 0, leitor = r.body.getReader(), partes = []; let lidos = 0;
        for (;;) { const { done, value } = await leitor.read(); if (done) break; partes.push(value); lidos += value.length; if (tot) aviso.textContent = `Baixando o vídeo para tocar… ${Math.round(lidos / tot * 100)}%`; }
        v.src = URL.createObjectURL(new Blob(partes, { type: 'video/mp4' }));
        v.addEventListener('loadedmetadata', () => { if (t) v.currentTime = t; }, { once: true });
        aviso.remove();
      } catch (e) { aviso.textContent = 'Não consegui carregar este vídeo: ' + e.message; }
    }
  }, true);

  /* ---------- substitui as rotas /api do servidor local ---------- */
  const fetchOriginal = window.fetch.bind(window);
  const caminhoApi = u => { try { return new URL(u, location.href).pathname.replace(/^.*?\/api\//, '/api/'); } catch { return ''; } };
  async function lerArquivo(rel) {
    const id = indice[rel];
    if (!id) return new Response('{}', { status: 404 });
    const r = await api(`${API}/files/${id}?alt=media`);
    return new Response(await r.text(), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  async function gravarProgresso(corpo) {
    let id = indice['_progresso_estudos.json'];
    if (id) {
      await api(`${UPLOAD}/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: corpo });
    } else {
      const meta = { name: '_progresso_estudos.json', parents: [raizId], mimeType: 'application/json' };
      const fd = new FormData();
      fd.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
      fd.append('file', new Blob([corpo], { type: 'application/json' }));
      const r = await api(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', body: fd });
      id = (await r.json()).id; indice['_progresso_estudos.json'] = id;
      try { localStorage.setItem(CHAVE_IDX, JSON.stringify({ t: Date.now(), raiz: raizId, idx: indice })); } catch { }
    }
    return new Response('{"ok":true}', { status: 200 });
  }
  window.fetch = async (u, opts = {}) => {
    const p = caminhoApi(typeof u === 'string' ? u : u.url);
    if (!p.startsWith('/api/')) return fetchOriginal(u, opts);
    if (p === '/api/progresso') return (opts.method || 'GET') === 'POST' ? gravarProgresso(opts.body) : lerArquivo('_progresso_estudos.json');
    if (p === '/api/catalogo') return lerArquivo('_app/catalogo.json');
    if (p === '/api/metas') return lerArquivo('_app/metas.json');
    if (p.startsWith('/api/dados/')) return lerArquivo('_app/' + p.slice('/api/dados/'.length));
    if (p === '/api/status') return new Response('{"drive":true}', { headers: { 'Content-Type': 'application/json' } });
    if (p === '/api/rede') return new Response('{"ativa":false,"nuvem":true}', { headers: { 'Content-Type': 'application/json' } });
    return new Response('{}', { status: 404 });
  };
  // sendBeacon não envia o login do Google: força o caminho normal (fetch)
  try { navigator.sendBeacon = () => false; } catch { }

  /* ---------- início ---------- */
  (async () => {
    if (!CFG.clientId) { tela('<h1>Falta configurar</h1><p class="sub">O arquivo <b>config.js</b> ainda não tem o Client ID do Google.</p>'); return; }
    try { const s = JSON.parse(sessionStorage.getItem('estudos.tk') || 'null'); if (s && Date.now() < s.expira) { token = s.token; expira = s.expira; } } catch { }
    try { await carregaGIS(); } catch (e) { tela(`<h1>Sem conexão</h1><p class="sub">${e.message}</p>`); return; }
    if (token) iniciaDados(); else telaLogin();
  })();
})();
