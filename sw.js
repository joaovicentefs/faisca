// Service worker do Faísca: guarda o jogo inteiro para funcionar sem internet.
// Ao publicar uma versão nova, troque o número abaixo para os aparelhos baixarem de novo.
const VERSAO = 'faisca-v1';
const ARQUIVOS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'src/app.js', 'src/fases/index.js', 'src/fases/cap01.js', 'src/fases/cap02.js',
  'src/motor/solver.js', 'src/motor/modelos.js', 'src/motor/sim.js', 'src/motor/validar.js',
  'src/pecas/geometria.js',
  'src/ui/desenho.js', 'src/ui/tabuleiro.js', 'src/ui/som.js', 'src/ui/estado.js',
  'fonts/fredoka-latin-500-normal.woff2', 'fonts/fredoka-latin-600-normal.woff2', 'fonts/fredoka-latin-700-normal.woff2',
  'fonts/jetbrains-mono-latin-500-normal.woff2', 'fonts/jetbrains-mono-latin-700-normal.woff2',
  'fonts/jetbrains-mono-greek-500-normal.woff2', 'fonts/jetbrains-mono-greek-700-normal.woff2',
  'icons/icone.svg', 'icons/icone-192.png', 'icons/icone-512.png', 'icons/icone-mascara-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== VERSAO).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Responde do cache na hora e atualiza em segundo plano quando houver rede.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSAO).then(async (cache) => {
      const guardado = await cache.match(req, { ignoreSearch: true });
      const rede = fetch(req).then((res) => {
        if (res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => guardado);
      return guardado || rede;
    }),
  );
});
