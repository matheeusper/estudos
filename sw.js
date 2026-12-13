'use strict';
/* Service worker da versão online: transmite (streaming) vídeos e PDFs do Google Drive.
   O <video> pede "__drive/<id>" ao próprio site; aqui o pedido é repassado ao Drive com o
   login no cabeçalho (o Google não aceita o login dentro do link) e com o trecho pedido
   (Range), para o vídeo carregar aos poucos e permitir pular para qualquer ponto. */
const API = 'https://www.googleapis.com/drive/v3/files/';
let token = null;
const tamanhos = new Map();   // id -> { size, tipo }

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data?.token) token = e.data.token; });

async function pedeToken(clientId) {
  // o service worker pode ter sido reiniciado e perdido o token: pede para a página
  const lista = clientId ? [await self.clients.get(clientId)] : await self.clients.matchAll({ type: 'window' });
  for (const c of lista.filter(Boolean)) {
    const t = await new Promise(res => {
      const ch = new MessageChannel();
      ch.port1.onmessage = ev => res(ev.data?.token || null);
      c.postMessage({ pedeToken: true }, [ch.port2]);
      setTimeout(() => res(null), 3000);
    });
    if (t) { token = t; return t; }
  }
  return token;
}

async function info(id) {
  if (tamanhos.has(id)) return tamanhos.get(id);
  const r = await fetch(`${API}${id}?fields=size,mimeType`, { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) throw Object.assign(new Error('meta'), { status: r.status });
  const j = await r.json();
  const v = { size: Number(j.size), tipo: j.mimeType || 'application/octet-stream' };
  tamanhos.set(id, v);
  return v;
}

async function transmite(req, id, clientId) {
  if (!token) await pedeToken(clientId);
  let meta;
  try { meta = await info(id); }
  catch (e) {
    if (e.status === 401) { await pedeToken(clientId); try { meta = await info(id); } catch (e2) { return new Response('', { status: e2.status || 502 }); } }
    else return new Response('', { status: e.status || 502 });
  }
  const { size, tipo } = meta;
  const rg = /bytes=(\d*)-(\d*)/.exec(req.headers.get('Range') || '');
  let ini = 0, fim = size - 1, parcial = false;
  if (rg) {
    parcial = true;
    if (rg[1] === '' && rg[2] !== '') { ini = Math.max(0, size - Number(rg[2])); }
    else { ini = Number(rg[1] || 0); if (rg[2] !== '') fim = Math.min(Number(rg[2]), size - 1); }
    if (ini >= size) return new Response('', { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  const pede = () => fetch(`${API}${id}?alt=media`, { headers: { Authorization: 'Bearer ' + token, Range: `bytes=${ini}-${fim}` } });
  let r = await pede();
  if (r.status === 401) { await pedeToken(clientId); r = await pede(); }
  if (!r.ok) return new Response('', { status: r.status });
  const h = { 'Content-Type': tipo, 'Accept-Ranges': 'bytes', 'Content-Length': String(fim - ini + 1), 'Cache-Control': 'no-store' };
  if (parcial) h['Content-Range'] = `bytes ${ini}-${fim}/${size}`;
  return new Response(r.body, { status: parcial ? 206 : 200, headers: h });
}

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  const m = u.pathname.match(/\/__drive\/([\w-]+)/);
  if (!m || u.origin !== self.location.origin) return;
  e.respondWith(transmite(e.request, m[1], e.clientId || e.resultingClientId));
});
