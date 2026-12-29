// Service worker do Faísca: entrega o jogo a partir da cópia guardada no aparelho, para ele abrir sem internet.
//
// Este arquivo quase nunca muda, de propósito. Quem baixa e troca as versões do jogo é a própria página
// (fim de src/app.js), porque a troca de um service worker por outro depende de regras do navegador
// que variam e demoram. A divisão é esta:
// - A página lê offline.json (versão + lista de arquivos), baixa tudo para um cache novo e, só quando
//   está completo, grava no cache "faisca-meta" qual é o cache atual. Nunca fica versão pela metade.
// - Este service worker só responde: procura cada pedido no cache atual; se não achar, vai à rede.
const META = 'faisca-meta';
let atual = null;   // nome do cache em uso, lido de META quando preciso

async function cacheAtual() {
  if (!atual) {
    const r = await (await caches.open(META)).match('atual');
    atual = r ? await r.text() : null;
  }
  return atual ? caches.open(atual) : null;
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// A página avisa quando trocou de versão: esquece o nome antigo e lê de novo no próximo pedido.
self.addEventListener('message', (e) => {
  if (e.data === 'trocou') atual = null;
  // a página confere se quem está no comando é este service worker (e não um de versão antiga do jogo)
  if (e.data === 'quem?') e.source?.postMessage({ sw: 2 });
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // pedidos que precisam ser sempre da rede: a consulta de versão e o download da versão nova
  if (url.pathname.endsWith('/offline.json') || url.searchParams.has('fresco')) return;
  e.respondWith((async () => {
    const cache = await cacheAtual();
    const guardado = cache && (await cache.match(req, { ignoreSearch: true })
      // abrir o jogo por qualquer endereço dentro dele cai na página inicial guardada
      ?? (req.mode === 'navigate' ? await cache.match('./') : undefined));
    return guardado ?? fetch(req);
  })());
});
