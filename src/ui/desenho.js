// Desenho das peças em SVG. Cada peça é estilizada mas reconhecível, com profundidade sutil.
// As funções devolvem marcação em coordenadas locais (centro da peça em 0,0, sem rotação).
import { meiaExtensao } from '../pecas/geometria.js';
import { siglaPino, ehGpio, DESENHOS } from '../motor/esp32.js';

export const COR_LED = { vermelho: '#ff5148', verde: '#3fe07a', azul: '#4aa8ff', amarelo: '#ffd23f', branco: '#eef3ff' };

// Código de cores real dos resistores (dois dígitos + multiplicador).
const FAIXAS = ['#1b1b1b', '#7a4a21', '#d4372c', '#f08a24', '#f5d21f', '#2f9e44', '#2c6fd4', '#8a4fd3', '#8d949e', '#f4f4f4'];

export function faixasDoResistor(r) {
  let exp = 0;
  let v = r;
  while (v >= 100) { v /= 10; exp++; }
  while (v < 10 && exp > -1) { v *= 10; exp--; }
  const d = Math.round(v);
  return [FAIXAS[Math.floor(d / 10)], FAIXAS[d % 10], FAIXAS[Math.max(0, exp)]];
}

export function textoResistor(r) {
  if (r >= 1e6) return (r / 1e6).toString().replace('.', ',') + ' MΩ';
  if (r >= 1000) return (r / 1000).toString().replace('.', ',') + ' kΩ';
  return r + ' Ω';
}

export const DEFS = `
  <linearGradient id="g-fonte" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#414853"/><stop offset="1" stop-color="#22262d"/></linearGradient>
  <linearGradient id="g-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3f5f7"/><stop offset="1" stop-color="#a3abb5"/></linearGradient>
  <linearGradient id="g-ceramica" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf6e9"/><stop offset="1" stop-color="#e2d8bf"/></linearGradient>
  <radialGradient id="g-halo-quente"><stop offset="0" stop-color="#fff1b8" stop-opacity=".95"/><stop offset=".35" stop-color="#ffc94a" stop-opacity=".5"/><stop offset="1" stop-color="#ffb52e" stop-opacity="0"/></radialGradient>
  ${Object.entries(COR_LED).map(([nome, cor]) => `<radialGradient id="g-halo-${nome}"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".3" stop-color="${cor}" stop-opacity=".6"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></radialGradient>`).join('')}
  <pattern id="grade-fina" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#fff" stroke-opacity=".055" stroke-width="1"/></pattern>
  <pattern id="grade" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#grade-fina)"/><path d="M100 0H0V100" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1.2"/></pattern>
`;

const SOMBRA = 'fill="#06201c" opacity=".38"';
const PERNA = 'stroke="#c9ced5" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"';

const PAPEL = '#f4eedd', TINTA = '#16302b';
const FORMA_PORTA = {
  e: 'M-30 -24H30V0A30 26 0 0 1 -30 0Z',
  ou: 'M-30 -27Q0 -13 30 -27V-2Q30 18 0 28Q-30 18 -30 -2Z',
};
export const NOME_PORTA = { e: 'E', ou: 'OU', nand: 'NÃO-E', nor: 'NÃO-OU', xor: 'XOR' };

// Os sete traços do display, centrados em (0, 0). Cada um tem a classe do seu segmento (seg-a ... seg-g).
const SETE_SEG = [
  ['a', -15, -40, 30, 8], ['g', -15, -4, 30, 8], ['d', -15, 32, 30, 8],
  ['f', -24, -33, 8, 30], ['b', 16, -33, 8, 30], ['e', -24, 3, 8, 30], ['c', 16, 3, 8, 30],
].map(([n, x, y, w, h]) => `<rect class="seg seg-${n}" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>`).join('');

const CORPOS = {
  capacitor: (p) => `
    <path d="M0 -44V-30M0 44V30" ${PERNA}/>
    <rect x="-20" y="-31" width="40" height="62" rx="7" ${SOMBRA} transform="translate(3 5)"/>
    <rect class="capa" x="-20" y="-31" width="40" height="62" rx="7" fill="#1e3a5f" stroke="#0c1a2c" stroke-width="2"/>
    <rect class="carga" x="-18" y="29" width="36" height="0" fill="#ffcf3f" opacity=".6"/>
    <rect x="-19" y="15" width="38" height="14" rx="3" fill="#cfd6dd"/>
    <path d="M-12 22h6M-3 22h6M6 22h6" stroke="#1e3a5f" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="-20" y="-31" width="40" height="7" rx="3.5" fill="#9aa3ad" stroke="#0c1a2c" stroke-width="1"/>
    <text x="0" y="-8" text-anchor="middle" class="t-cap">${p.props?.c ?? 100}</text>
    <text x="0" y="5" text-anchor="middle" class="t-cap">µF</text>`,

  ldr: () => `
    <path d="M-44 0H-18M44 0H18" ${PERNA}/>
    <circle r="20" ${SOMBRA} transform="translate(3 5)"/>
    <circle r="20" fill="#e9dcc0" stroke="#7d6a45" stroke-width="2"/>
    <path d="M-12 -9H10V-3H-10V3H10V9H-12" fill="none" stroke="#c9442f" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
    <circle class="tampa" r="20" fill="#07110e" opacity="0"/>
    <g class="sol" transform="translate(24 -24)"><circle r="6" fill="#ffcf3f"/>
      <path d="M0 -11V-9M0 9V11M-11 0H-9M9 0H11M-8 -8l1.5 1.5M6.5 6.5L8 8M-8 8l1.5-1.5M6.5-6.5L8-8" stroke="#ffcf3f" stroke-width="2" stroke-linecap="round"/></g>
    <path class="lua" display="none" transform="translate(24 -24)" d="M3 -9A9 9 0 1 0 9 3A7 7 0 0 1 3 -9Z" fill="#cfd6dd"/>`,

  botao01: () => `
    <path d="M0 30V20" ${PERNA}/>
    <rect x="-26" y="-26" width="52" height="48" rx="11" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-26" y="-26" width="52" height="48" rx="11" fill="url(#g-fonte)" stroke="#12161b" stroke-width="2"/>
    <circle cx="0" cy="-10" r="12" fill="#0e1114"/>
    <g transform="translate(0 -10)"><circle class="tampa" r="10" fill="#35c46b" stroke="#1c7a3d" stroke-width="1.5"/></g>
    <text class="t-bit" x="0" y="18" text-anchor="middle">0</text>`,

  flipflop: () => `
    <path d="M-20 -44V-30M20 -44V-30M-20 44V30M20 44V30" ${PERNA}/>
    <rect x="-36" y="-30" width="72" height="60" rx="8" ${SOMBRA} transform="translate(3 5)"/>
    <rect class="forma" x="-36" y="-30" width="72" height="60" rx="8" fill="${PAPEL}" stroke="${TINTA}" stroke-width="2.5"/>
    <path d="M13 -29L20 -20L27 -29" fill="none" stroke="${TINTA}" stroke-width="2.2" stroke-linejoin="round"/>
    <text x="-22" y="-15" text-anchor="middle" class="t-ff">D</text>
    <text x="-22" y="24" text-anchor="middle" class="t-ff">Q</text>
    <text x="22" y="24" text-anchor="middle" class="t-ff">Q</text><path d="M17 12H27" stroke="${TINTA}" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="-10" y="-12" width="20" height="22" rx="4" fill="${TINTA}"/>
    <text class="t-bit" x="0" y="5" text-anchor="middle">0</text>`,

  // ---------- capítulo 8: do bit ao computador ----------
  display: () => `
    <path d="M-56 -54H-40M-56 -18H-40M-56 18H-40M-56 54H-40M56 -36H40M56 0H40M56 36H40" ${PERNA}/>
    <rect x="-40" y="-68" width="80" height="136" rx="10" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-40" y="-68" width="80" height="136" rx="10" fill="#141a22" stroke="#0a0e13" stroke-width="2.5"/>
    ${[['a', -54], ['b', -18], ['c', 18], ['d', 54]].map(([n, y]) => `<text class="t-pino" x="-31" y="${y + 4}" text-anchor="middle">${n}</text>`).join('')}
    ${[['e', -36], ['f', 0], ['g', 36]].map(([n, y]) => `<text class="t-pino" x="31" y="${y + 4}" text-anchor="middle">${n}</text>`).join('')}
    <g transform="scale(.86)">${SETE_SEG}</g>`,

  numero: () => `
    <path d="M-40 -66V-52M0 -66V-52M40 -66V-52" ${PERNA}/>
    <rect x="-52" y="-52" width="104" height="114" rx="10" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-52" y="-52" width="104" height="114" rx="10" fill="#141a22" stroke="#0a0e13" stroke-width="2.5"/>
    <text class="t-pino" x="-40" y="-37" text-anchor="middle">4</text><text class="t-pino" x="0" y="-37" text-anchor="middle">2</text><text class="t-pino" x="40" y="-37" text-anchor="middle">1</text>
    <g transform="translate(0 15) scale(.92)">${SETE_SEG}</g>`,

  somador: () => `
    <path d="M-40 -44V-30M0 -44V-30M40 -44V-30M-20 44V30M20 44V30" ${PERNA}/>
    <rect x="-52" y="-30" width="104" height="60" rx="8" ${SOMBRA} transform="translate(3 5)"/>
    <rect class="forma" x="-52" y="-30" width="104" height="60" rx="8" fill="${PAPEL}" stroke="${TINTA}" stroke-width="2.5"/>
    <text x="-40" y="-15" text-anchor="middle" class="t-ff">A</text><text x="0" y="-15" text-anchor="middle" class="t-ff">B</text><text x="38" y="-16" text-anchor="middle" class="t-ff peq">vem</text>
    <text x="-20" y="24" text-anchor="middle" class="t-ff peq">vai</text><text x="20" y="24" text-anchor="middle" class="t-ff">S</text>
    <text x="0" y="10" text-anchor="middle" class="t-simbolo">+</text>
    <g class="duvida" transform="translate(-20 -12)"><circle r="11" fill="#ff6b4a"/><text class="t-interroga peq" y="5" text-anchor="middle">?</text></g>`,

  contador: () => `
    <path d="M-20 -44V-30M20 -44V-30M-40 44V30M0 44V30M40 44V30" ${PERNA}/>
    <rect x="-52" y="-30" width="104" height="60" rx="8" ${SOMBRA} transform="translate(3 5)"/>
    <rect class="forma" x="-52" y="-30" width="104" height="60" rx="8" fill="${PAPEL}" stroke="${TINTA}" stroke-width="2.5"/>
    <path d="M-27 -29L-20 -20L-13 -29" fill="none" stroke="${TINTA}" stroke-width="2.2" stroke-linejoin="round"/>
    <text x="20" y="-16" text-anchor="middle" class="t-ff peq">zera</text>
    <text x="-40" y="24" text-anchor="middle" class="t-ff">4</text><text x="0" y="24" text-anchor="middle" class="t-ff">2</text><text x="40" y="24" text-anchor="middle" class="t-ff">1</text>
    <rect x="-13" y="-12" width="26" height="22" rx="4" fill="${TINTA}"/>
    <text class="t-bit" x="0" y="5" text-anchor="middle">0</text>`,

  memoria: (p) => `
    <path d="M-20 -56V-42M20 -56V-42M-40 56V42M0 56V42M40 56V42" ${PERNA}/>
    <rect x="-52" y="-42" width="104" height="84" rx="8" ${SOMBRA} transform="translate(3 5)"/>
    <rect class="forma" x="-52" y="-42" width="104" height="84" rx="8" fill="${PAPEL}" stroke="${TINTA}" stroke-width="2.5"/>
    <text x="-20" y="-29" text-anchor="middle" class="t-ff peq">2</text><text x="20" y="-29" text-anchor="middle" class="t-ff peq">1</text>
    <text x="-40" y="37" text-anchor="middle" class="t-ff peq">4</text><text x="0" y="37" text-anchor="middle" class="t-ff peq">2</text><text x="40" y="37" text-anchor="middle" class="t-ff peq">1</text>
    ${(p.props?.dados ?? [0, 0, 0, 0]).slice(0, 4).map((v, k) => `<g class="gaveta g${k}" transform="translate(${k % 2 ? 2 : -46} ${k < 2 ? -24 : 0})">
      <rect width="44" height="22" rx="5"/><text class="t-end" x="10" y="15" text-anchor="middle">${k}</text><text class="t-dado" x="30" y="16" text-anchor="middle">${v}</text></g>`).join('')}
    <g class="duvida" transform="translate(44 -34)"><circle r="11" fill="#ff6b4a"/><text class="t-interroga peq" y="5" text-anchor="middle">?</text></g>`,

  servo: () => `
    <path d="M-36 40V26M0 40V26M36 40V26" ${PERNA}/>
    <rect x="-54" y="0" width="108" height="12" rx="3" fill="#2453ad" stroke="#143a80" stroke-width="1.5"/>
    <rect x="-44" y="-12" width="88" height="40" rx="6" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-44" y="-12" width="88" height="40" rx="6" fill="#2c62c8" stroke="#143a80" stroke-width="2"/>
    <text x="-16" y="13" text-anchor="middle" class="t-chip" style="fill:#dfe8f2">SERVO</text>
    <circle cx="18" cy="-12" r="13" fill="#e9edf2" stroke="#7d848e" stroke-width="1.5"/>
    <g class="braco-servo" transform="rotate(-90 18 -12)"><rect x="13" y="-46" width="10" height="40" rx="5" fill="#fafafa" stroke="#7d848e" stroke-width="1.5"/>
      <circle cx="18" cy="-39" r="1.8" fill="#7d848e"/><circle cx="18" cy="-30" r="1.8" fill="#7d848e"/></g>
    <circle cx="18" cy="-12" r="3.5" fill="#7d848e"/>`,

  ponteh: () => `
    <path d="M-20 -50V-38M20 -50V-38M-20 50V38M20 50V38M-50 -20H-38M-50 20H-38" ${PERNA}/>
    <rect x="-40" y="-40" width="80" height="80" rx="8" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-40" y="-40" width="80" height="80" rx="8" fill="#b3261e" stroke="#5c0f0a" stroke-width="2"/>
    <rect x="-20" y="-16" width="40" height="34" rx="3" fill="#16181c" stroke="#000" stroke-width="1.5"/>
    <text x="0" y="-1" text-anchor="middle" class="t-chip">PONTE</text><text x="0" y="11" text-anchor="middle" class="t-chip">H</text>
    <circle class="l1" cx="-20" cy="29" r="4" fill="#5c0f0a"/><circle class="l2" cx="20" cy="29" r="4" fill="#5c0f0a"/>`,

  ir: () => `
    <path d="M-36 40V26M0 40V26M36 40V26" ${PERNA}/>
    <rect x="-44" y="6" width="88" height="22" rx="5" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-44" y="6" width="88" height="22" rx="5" fill="#1f2a33" stroke="#0b0d10" stroke-width="2"/>
    <path d="M-15 8V-12A15 15 0 0 1 15 -12V8Z" fill="#16181c" stroke="#000" stroke-width="2"/>
    <circle cx="0" cy="-9" r="6.5" fill="#3b2240"/>
    <g class="controle" transform="translate(-34 -30)"><rect x="-9" y="-13" width="18" height="26" rx="4" fill="#2b3038" stroke="#12161b" stroke-width="1.5"/>
      <circle class="tecla" cx="0" cy="-5" r="4" fill="#e23b3b"/><path d="M-4 4h8M-4 8h8" stroke="#6f7680" stroke-width="1.5"/></g>
    <path class="ondas" d="M-20 -34q9 2 13 10M-22 -26q6 2 9 7" fill="none" stroke="#ff5148" stroke-width="2.4" stroke-linecap="round" opacity="0"/>`,

  oled: () => `
    <path d="M-54 -44V-32M-18 -44V-32M18 -44V-32M54 -44V-32" ${PERNA}/>
    <rect x="-64" y="-34" width="128" height="76" rx="6" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-64" y="-34" width="128" height="76" rx="6" fill="#1d4fa3" stroke="#0e2a5c" stroke-width="2"/>
    <rect x="-55" y="-20" width="110" height="54" rx="3" fill="#05080c" stroke="#000" stroke-width="1.5"/>
    <text class="t-oled" x="-46" y="16"></text>`,

  matriz: () => `
    <path d="${[-80, -40, 0, 40, 80].map((y) => `M-60 ${y}H-46`).join('')}" ${PERNA}/>
    <rect x="-48" y="-92" width="104" height="184" rx="6" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-48" y="-92" width="104" height="184" rx="6" fill="#1f5b3a" stroke="#0c2b1a" stroke-width="2"/>
    <rect x="-14" y="-84" width="60" height="26" rx="3" fill="#16181c" stroke="#000" stroke-width="1.5"/>
    <text x="16" y="-67" text-anchor="middle" class="t-chip">MAX7219</text>
    <rect x="-42" y="-50" width="92" height="92" rx="4" fill="#0a0d0f" stroke="#000" stroke-width="1.5"/>
    ${Array.from({ length: 64 }, (_, i) => `<circle class="pt" cx="${(-34.5 + (i % 8) * 11).toFixed(1)}" cy="${(-42.5 + Math.floor(i / 8) * 11).toFixed(1)}" r="3.8" fill="#3a1512"/>`).join('')}`,

  mp3: () => `
    <path d="M-36 40V26M0 40V26M36 40V26" ${PERNA}/>
    <rect x="-44" y="-2" width="88" height="30" rx="5" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-44" y="-2" width="88" height="30" rx="5" fill="#1f2a33" stroke="#0b0d10" stroke-width="2"/>
    <text x="0" y="19" text-anchor="middle" class="t-chip">MP3</text>
    <circle cy="-16" r="24" ${SOMBRA} transform="translate(3 5)"/>
    <circle cy="-16" r="24" fill="#2b3038" stroke="#12161b" stroke-width="2"/>
    <circle class="cone" cy="-16" r="15" fill="#16181c" stroke="#5b626c" stroke-width="2"/>
    <circle cy="-16" r="5" fill="#5b626c"/>
    <path class="nota" d="M32 -36v-16l10 -3v14M32 -36a4 4 0 1 1 -1 -3M42 -41a4 4 0 1 1 -1 -3" fill="none" stroke="#ffcf3f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity="0"/>`,

  pot: () => `
    <path d="M-36 40V26M0 40V26M36 40V26" ${PERNA}/>
    <rect x="-40" y="-2" width="80" height="30" rx="6" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-40" y="-2" width="80" height="30" rx="6" fill="#2a4a78" stroke="#12233d" stroke-width="2"/>
    <circle cy="-8" r="27" ${SOMBRA} transform="translate(3 5)"/>
    <circle cy="-8" r="27" fill="#3a3f47" stroke="#12161b" stroke-width="2"/>
    <path d="M-19 9A27 27 0 1 1 19 9" fill="none" stroke="#6f7680" stroke-width="2" stroke-dasharray="2 5"/>
    <g class="botao-pot"><circle cy="-8" r="17" fill="url(#g-metal)" stroke="#5b626c" stroke-width="1.5"/>
      <path d="M0 -8V-22" stroke="#12161b" stroke-width="4" stroke-linecap="round"/></g>`,

  esp32: (p) => {
    const esq = p.props?.esq ?? [], dir = p.props?.dir ?? [];
    const linhas = Math.max(esq.length, dir.length);
    const h = (linhas - 1) * 40;
    const y = (i) => (i - (linhas - 1) / 2) * 40;
    const pino = (nome, i, lado) => `
      <path d="M${lado * 66} ${y(i)}H${lado * 50}" ${PERNA}/>
      <rect x="${lado * 50 - 6}" y="${y(i) - 6}" width="12" height="12" rx="2" fill="#0b0d10" stroke="#c9a24a" stroke-width="1.5"/>
      ${ehGpio(nome) ? `<circle class="ind" data-pino="${nome}" cx="${lado * 50}" cy="${y(i)}" r="3.2" fill="#3a3f47"/>` : ''}
      <text x="${lado * 39}" y="${y(i) + 3.5}" text-anchor="${lado < 0 ? 'start' : 'end'}" class="t-esp${ehGpio(nome) ? '' : ' forca'}">${siglaPino(nome)}</text>`;
    return `
    <rect x="-52" y="${-h / 2 - 28}" width="104" height="${h + 56}" rx="8" ${SOMBRA} transform="translate(4 6)"/>
    <rect x="-52" y="${-h / 2 - 28}" width="104" height="${h + 56}" rx="8" fill="#1f2a33" stroke="#0b0d10" stroke-width="2"/>
    <rect x="-11" y="${h / 2 + 16}" width="22" height="14" rx="2.5" fill="url(#g-metal)" stroke="#6f7680"/>
    <rect x="-13" y="${-h / 2 - 20}" width="26" height="${Math.max(46, h * 0.55)}" rx="3" fill="url(#g-metal)" stroke="#6f7680"/>
    <path d="M-8 ${-h / 2 - 24}h4v-3h4v3h4v-3h4" fill="none" stroke="#c9a24a" stroke-width="1.6"/>
    <text x="0" y="${-h / 2 - 20 + Math.max(46, h * 0.55) / 2}" text-anchor="middle" class="t-esp nome" transform="rotate(-90 0 ${-h / 2 - 20 + Math.max(46, h * 0.55) / 2})" dy="3">ESP32</text>
    <g class="selo-prog" transform="translate(0 ${h / 2 + 2})"><rect x="-13" y="-8" width="26" height="15" rx="4" fill="#ffcf3f"/><text x="0" y="3.5" text-anchor="middle" class="t-esp chave">{ }</text></g>
    ${esq.map((n, i) => pino(n, i, -1)).join('')}${dir.map((n, i) => pino(n, i, 1)).join('')}`;
  },

  chave01: () => `
    <path d="M0 30V20" ${PERNA}/>
    <rect x="-26" y="-26" width="52" height="48" rx="11" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-26" y="-26" width="52" height="48" rx="11" fill="url(#g-fonte)" stroke="#12161b" stroke-width="2"/>
    <rect class="trilho" x="-17" y="-20" width="34" height="16" rx="8" fill="#0e1114" stroke="#5b626c" stroke-width="1.2"/>
    <circle class="pino01" cx="-9" cy="-12" r="6.5" fill="url(#g-metal)" stroke="#5b626c"/>
    <text class="t-bit" x="0" y="17" text-anchor="middle">0</text>`,

  ledlog: (p) => {
    const cor = COR_LED[p.props?.cor ?? 'amarelo'];
    return `
    <circle class="halo" cx="0" cy="6" r="46" fill="url(#g-halo-${p.props?.cor ?? 'amarelo'})" opacity="0"/>
    <path d="M0 -34V-16" ${PERNA}/>
    <rect x="-11" y="-18" width="22" height="8" rx="2.5" fill="url(#g-metal)" stroke="#7d848e"/>
    <circle cx="0" cy="8" r="19" ${SOMBRA} transform="translate(2 4)"/>
    <circle cx="0" cy="8" r="19" fill="#1d2126" stroke="#0b0d10" stroke-width="2"/>
    <circle cx="0" cy="8" r="15" fill="${cor}" fill-opacity=".22"/>
    <circle class="luz" cx="0" cy="8" r="15" fill="${cor}" opacity="0"/>
    <path d="M-9 1q3-7 11-8" stroke="#fff" stroke-opacity=".45" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
  },

  inversor: (p) => `
    <path d="M0 -40V-24M0 40V30" ${PERNA}/>
    <path d="M-26 -24H26L0 18Z" ${SOMBRA} transform="translate(3 5)"/>
    <path class="forma" d="M-26 -24H26L0 18Z" fill="${PAPEL}" stroke="${TINTA}" stroke-width="2.5" stroke-linejoin="round"/>
    <circle class="forma" cx="0" cy="24" r="5.5" fill="${PAPEL}" stroke="${TINTA}" stroke-width="2.5"/>
    ${p.props?.schmitt
      ? `<path d="M-11 -7H1V-17H11M-5 -7V-17H1" fill="none" stroke="${TINTA}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`
      : '<text x="0" y="-8" text-anchor="middle" class="t-porta longo">NÃO</text>'}`,

  porta: (p) => {
    const t = p.props?.tipo ?? 'e';
    const forma = FORMA_PORTA[t === 'e' || t === 'nand' ? 'e' : 'ou'];
    const fundo = t === 'e' || t === 'nand' ? 26 : 28;
    const bolha = t === 'nand' || t === 'nor';
    return `
    <path d="M-20 -40V-20M20 -40V-20M0 40V${fundo}" ${PERNA}/>
    <path d="${forma}" ${SOMBRA} transform="translate(3 5)"/>
    ${t === 'xor' ? `<path d="M-30 -35Q0 -21 30 -35" fill="none" stroke="${PAPEL}" stroke-width="3" stroke-linecap="round"/>` : ''}
    <path class="forma" d="${forma}" fill="${PAPEL}" stroke="${TINTA}" stroke-width="2.5" stroke-linejoin="round"/>
    ${bolha ? `<circle class="forma" cx="0" cy="${fundo + 5}" r="5.5" fill="${PAPEL}" stroke="${TINTA}" stroke-width="2.5"/>` : ''}
    <text x="0" y="${t === 'e' || t === 'nand' ? 7 : 6}" text-anchor="middle" class="t-porta${NOME_PORTA[t].length > 3 ? ' longo' : ''}"${(p.rot ?? 0) % 360 === 180 ? ' transform="rotate(180 0 2)"' : ''}>${NOME_PORTA[t]}</text>
    <text x="-20" y="-25" text-anchor="middle" class="t-duvida d-a">?</text>
    <text x="20" y="-25" text-anchor="middle" class="t-duvida d-b">?</text>`;
  },

  fonte: (p) => `
    <rect x="-34" y="-64" width="16" height="22" rx="4" fill="url(#g-metal)" stroke="#6f7680"/>
    <rect x="18" y="-64" width="16" height="22" rx="4" fill="url(#g-metal)" stroke="#6f7680"/>
    <rect x="-52" y="-46" width="104" height="112" rx="18" ${SOMBRA} transform="translate(4 6)"/>
    <rect x="-52" y="-46" width="104" height="112" rx="18" fill="url(#g-fonte)" stroke="#12161b" stroke-width="2"/>
    <path d="M-52 -20h104" stroke="${(p.props?.v ?? 5) > 5 ? '#ff6b4a' : '#ffcf3f'}" stroke-width="${(p.props?.v ?? 5) > 5 ? 6 : 3}"/>
    <path class="raio" d="M6 -8l-20 27h13l-6 23 22-31h-13z" fill="#ffcf3f"/>
    <text x="0" y="58" text-anchor="middle" class="t-fonte">${p.props?.v ?? 5} V</text>
    <circle class="status" cx="38" cy="-33" r="4.5" fill="#3fe07a"/>
    <g class="selo-curto"><rect x="-38" y="-6" width="76" height="26" rx="8" fill="#ff3b30"/><text x="0" y="12" text-anchor="middle" class="t-curto">CURTO</text></g>`,

  lampada: () => `
    <circle class="halo" cx="0" cy="-10" r="72" fill="url(#g-halo-quente)" opacity="0"/>
    <path d="M-20 50V40Q-20 31-9 29M20 50V40Q20 31 9 29" ${PERNA}/>
    <rect x="-14" y="14" width="28" height="19" rx="4" fill="url(#g-metal)" stroke="#7d848e"/>
    <path d="M-14 21h28M-14 27h28" stroke="#7d848e" stroke-width="1.2"/>
    <circle class="vidro" cx="0" cy="-10" r="30" fill="#dff3ee" fill-opacity=".14" stroke="#e8f5f1" stroke-opacity=".65" stroke-width="2"/>
    <circle class="luz" cx="0" cy="-10" r="29" fill="#ffd65c" opacity="0"/>
    <path class="filamento" d="M-8 14V-2q0-10 4-4q4 8 8 0q4-6 4 4V14" fill="none" stroke="#b98a3a" stroke-width="2" stroke-linecap="round"/>
    <path d="M-19 -22q5-11 16-13" stroke="#fff" stroke-opacity=".5" stroke-width="3" fill="none" stroke-linecap="round"/>`,

  led: (p) => {
    const nome = p.props?.cor ?? 'vermelho';
    const cor = COR_LED[nome];
    return `
    <circle class="halo" cx="0" cy="-8" r="62" fill="url(#g-halo-${nome})" opacity="0"/>
    <path d="M-8 16V30Q-8 40-20 42V48M8 16V30Q8 40 20 42V48" ${PERNA}/>
    <path d="M-21 12H17V19H-21Z" fill="${cor}" fill-opacity=".85"/>
    <path class="domo" d="M-17 14V-10A17 17 0 0 1 17-10V14Z" fill="${cor}" fill-opacity=".5" stroke="${cor}" stroke-width="2"/>
    <path d="M-7 13V0h5M7 13V-5h-9v7" stroke="#0b1f1c" stroke-opacity=".55" stroke-width="2" fill="none"/>
    <path class="luz" d="M-17 14V-10A17 17 0 0 1 17-10V14Z" fill="#fff" opacity="0"/>
    <path d="M-10 -13q2-8 9-10" stroke="#fff" stroke-opacity=".6" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path class="rachadura" display="none" d="M-7 -12l6 7-5 5 7 7" stroke="#0b0b0b" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  },

  resistor: (p) => {
    const [f1, f2, f3] = faixasDoResistor(p.props?.r ?? 220);
    return `
    <path d="M-50 0H-28M28 0H50" ${PERNA}/>
    <rect x="-30" y="-11" width="60" height="22" rx="10" ${SOMBRA} transform="translate(2 4)"/>
    <rect x="-30" y="-11" width="60" height="22" rx="10" fill="#e9d09d" stroke="#b79a5e" stroke-width="1.5"/>
    <rect x="-19" y="-10.2" width="6" height="20.4" fill="${f1}"/>
    <rect x="-8" y="-10.2" width="6" height="20.4" fill="${f2}"/>
    <rect x="3" y="-10.2" width="6" height="20.4" fill="${f3}"/>
    <rect x="16" y="-10.2" width="5" height="20.4" fill="#c9a227"/>
    <rect class="calor" x="-30" y="-11" width="60" height="22" rx="10" fill="#ff3b1f" opacity="0"/>`;
  },

  chave: () => `
    <path d="M-50 0H-26M26 0H50" ${PERNA}/>
    <rect x="-38" y="-17" width="76" height="34" rx="12" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-38" y="-17" width="76" height="34" rx="12" fill="url(#g-ceramica)" stroke="#bfb295" stroke-width="1.5"/>
    <circle cx="-24" cy="0" r="6" fill="#e8b04a" stroke="#8a6417"/>
    <circle cx="24" cy="0" r="6" fill="#e8b04a" stroke="#8a6417"/>
    <g class="alavanca">
      <rect x="-29" y="-4.5" width="58" height="9" rx="4.5" fill="url(#g-metal)" stroke="#6f7680"/>
      <circle cx="27" cy="0" r="8.5" fill="#ff6b4a" stroke="#b63c22" stroke-width="1.5"/>
    </g>`,

  botao: (p) => `
    <path d="M-44 0H-26M26 0H44" ${PERNA}/>
    <rect x="-27" y="-27" width="54" height="54" rx="12" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-27" y="-27" width="54" height="54" rx="12" fill="#2b3038" stroke="#12161b" stroke-width="2"/>
    <circle cx="0" cy="3" r="19" fill="#000" opacity=".3"/>
    <g class="tampa">
      <circle r="18" fill="${p.props?.nf ? '#e23b3b' : '#35c46b'}" stroke="${p.props?.nf ? '#8f1d17' : '#1c7a3d'}" stroke-width="2"/>
      <path d="M-10 -7q4-7 12-7" stroke="#fff" stroke-opacity=".5" stroke-width="3" fill="none" stroke-linecap="round"/>
    </g>
    ${p.props?.quica ? '<path d="M-15 -33l5 -6 5 6 5 -6 5 6 5 -6 5 6" fill="none" stroke="#ffcf3f" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' : ''}`,

  motor: () => `
    <path d="M-20 52V44Q-20 36-10 34M20 52V44Q20 36 10 34" ${PERNA}/>
    <circle r="36" ${SOMBRA} transform="translate(3 5)"/>
    <circle r="36" fill="#3b4551" stroke="#151a20" stroke-width="2"/>
    <circle r="30" fill="#222932"/>
    <g class="helice">
      ${[0, 120, 240].map((a) => `<path d="M0 0C6-11 21-15 27-6C21 3 8 5 0 0Z" fill="#8fe0cb" transform="rotate(${a})"/>`).join('')}
    </g>
    <circle r="6" fill="#e8ecef" stroke="#6f7680"/>`,

  buzzer: () => `
    <path d="M-10 26V34Q-10 42-20 43V48M10 26V34Q10 42 20 43V48" ${PERNA}/>
    <circle r="30" ${SOMBRA} transform="translate(3 5)"/>
    <circle r="30" fill="#1b1e23" stroke="#000" stroke-width="2"/>
    <circle r="22" fill="none" stroke="#3a414b" stroke-width="2"/>
    <circle r="6" fill="#000"/>
    <text x="-17" y="-12" text-anchor="middle" class="t-marca">+</text>
    <g class="ondas"><path d="M36 -13q9 13 0 26M44 -21q15 21 0 42M-36 -13q-9 13 0 26M-44 -21q-15 21 0 42" stroke="#ffcf3f" stroke-width="3" fill="none" stroke-linecap="round"/></g>`,

  comutadora: () => `
    <path d="M0 40V16M-34 -36V-22L-26 -12M34 -36V-22L26 -12" ${PERNA}/>
    <rect x="-44" y="-25" width="88" height="52" rx="14" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-44" y="-25" width="88" height="52" rx="14" fill="url(#g-ceramica)" stroke="#bfb295" stroke-width="1.5"/>
    <circle cx="0" cy="16" r="6" fill="#e8b04a" stroke="#8a6417"/>
    <circle cx="-26" cy="-12" r="6" fill="#e8b04a" stroke="#8a6417"/>
    <circle cx="26" cy="-12" r="6" fill="#e8b04a" stroke="#8a6417"/>
    <g class="alavanca">
      <rect x="-4.5" y="-25" width="9" height="46" rx="4.5" fill="url(#g-metal)" stroke="#6f7680"/>
      <circle cx="0" cy="-23" r="8.5" fill="#ff6b4a" stroke="#b63c22" stroke-width="1.5"/>
    </g>`,

  diodo: () => `
    <path d="M-44 0H-22M22 0H44" ${PERNA}/>
    <rect x="-22" y="-9" width="44" height="18" rx="4" ${SOMBRA} transform="translate(2 4)"/>
    <rect x="-22" y="-9" width="44" height="18" rx="4" fill="#23262b" stroke="#000" stroke-width="1.5"/>
    <rect x="10" y="-9" width="7" height="18" fill="#d5dae0"/>
    <path d="M-10 -5V5L0 0Z" fill="#5b626c"/>`,

  rele: (p) => `
    <path d="M-84 52V8M-36 52V8M12 52V-22H26M48 52V10M84 52V-22H70" ${PERNA}/>
    <rect x="-100" y="-52" width="200" height="88" rx="14" ${SOMBRA} transform="translate(4 6)"/>
    <rect x="-100" y="-52" width="200" height="88" rx="14" fill="#2f73b8" stroke="#143f6b" stroke-width="2"/>
    <rect x="-92" y="-44" width="184" height="64" rx="9" fill="#0b2744" opacity=".62"/>
    <path d="M-84 20V8M-36 20V8M12 20V-22H26M48 20V10M84 20V-22H70" stroke="#c9ced5" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <g class="bobina">
      <rect x="-88" y="-32" width="56" height="42" rx="6" fill="#c67a34" stroke="#7d4311" stroke-width="1.5"/>
      <path d="M-80 -32V10M-72 -32V10M-64 -32V10M-56 -32V10M-48 -32V10M-40 -32V10" stroke="#7d4311" stroke-width="1.5"/>
      <rect class="campo" x="-88" y="-32" width="56" height="42" rx="6" fill="#ffcf3f" opacity="0"/>
    </g>
    <rect x="-32" y="-16" width="16" height="10" rx="2" fill="#9aa3ad" stroke="#5b626c"/>
    <circle cx="30" cy="-22" r="4.5" fill="#e8b04a" stroke="#8a6417"/>
    <circle cx="66" cy="-22" r="4.5" fill="#e8b04a" stroke="#8a6417"/>
    <g class="braco">
      <rect x="45" y="-28" width="6" height="40" rx="3" fill="url(#g-metal)" stroke="#6f7680"/>
      <circle cx="48" cy="-24" r="4" fill="#e8b04a" stroke="#8a6417"/>
    </g>
    <circle cx="48" cy="10" r="5" fill="#e8ecef" stroke="#6f7680"/>
    <text x="-60" y="31" text-anchor="middle" class="t-rele">BOBINA ${p.props?.vn ?? 5}V</text>
    <text x="12" y="31" text-anchor="middle" class="t-rele">NF</text>
    <text x="48" y="31" text-anchor="middle" class="t-rele">C</text>
    <text x="84" y="31" text-anchor="middle" class="t-rele">NA</text>`,

  npn: () => `
    <path d="M0 -40V-18M-40 0H-22M0 40V18" ${PERNA}/>
    <circle r="26" ${SOMBRA} transform="translate(3 5)"/>
    <path class="capa" d="M-20 -17A26 26 0 1 1 -20 17Z" fill="#23262b" stroke="#000" stroke-width="2"/>
    <path d="M0 -14V14" stroke="#4a515b" stroke-width="5" stroke-linecap="round"/>
    <path class="canal" d="M0 -14V14" stroke="#ffcf3f" stroke-width="5" stroke-linecap="round" opacity="0"/>
    <path d="M-16 0H-5" stroke="#9aa3ad" stroke-width="3" stroke-linecap="round"/>
    <text x="12" y="4" text-anchor="middle" class="t-chip">NPN</text>
    <path class="rachadura" display="none" d="M-8 -12l7 8-6 5 8 9" stroke="#ff5148" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,

  mosfet: () => `
    <path d="M0 -40V-20M-40 0H-24M0 40V20" ${PERNA}/>
    <rect x="-24" y="-24" width="48" height="48" rx="6" ${SOMBRA} transform="translate(3 5)"/>
    <rect x="-24" y="-30" width="48" height="14" rx="3" fill="url(#g-metal)" stroke="#6f7680"/>
    <circle cx="0" cy="-24" r="3.5" fill="#5b626c"/>
    <rect class="capa" x="-24" y="-18" width="48" height="42" rx="5" fill="#23262b" stroke="#000" stroke-width="2"/>
    <path d="M4 -10V16" stroke="#4a515b" stroke-width="5" stroke-linecap="round"/>
    <path class="canal" d="M4 -10V16" stroke="#ffcf3f" stroke-width="5" stroke-linecap="round" opacity="0"/>
    <path d="M-8 -8V14" stroke="#9aa3ad" stroke-width="3" stroke-linecap="round"/>
    <text x="0" y="-6" text-anchor="middle" class="t-chip" style="display:none">MOS</text>`,

  trilha: (p) => {
    const [w] = meiaExtensao({ ...p, rot: 0 });
    const gnd = p.props?.terra || (p.props?.v === undefined && (p.props?.cor ?? 'gnd') === 'gnd');
    const doze = (p.props?.v ?? 0) > 5;
    const viva = p.props?.terra || p.props?.v !== undefined;
    return `
    <rect x="${-w}" y="-11" width="${2 * w}" height="22" rx="11" ${SOMBRA} transform="translate(2 4)"/>
    <rect x="${-w}" y="-11" width="${2 * w}" height="22" rx="11" fill="${gnd ? '#2b79b3' : doze ? '#d9822b' : '#c9442f'}" stroke="${gnd ? '#134a73' : doze ? '#7d4311' : '#7d2414'}" stroke-width="1.5"/>
    ${viva && !gnd ? `<path d="M${w - 9} -8l-6 8h4l-2 8 7-10h-4z" fill="#fff" opacity=".9"/>` : ''}
    <path d="M${-w + 12} 0H${w - 12}" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round"/>`;
  },
};

export function corpoDaPeca(peca) {
  return CORPOS[peca.tipo](peca);
}

// Onde fica o rótulo (nome ou valor) de uma peça, em coordenadas relativas ao centro, sem rotação.
export function rotuloDaPeca(peca) {
  const [w, h] = meiaExtensao(peca);
  let texto = peca.rotulo ?? '';
  if (peca.tipo === 'resistor') texto = textoResistor(peca.props?.r ?? 220);
  if (peca.tipo === 'trilha') {
    texto = peca.props?.v !== undefined ? `+${peca.props.v} V` : peca.props?.terra || (peca.props?.cor ?? 'gnd') === 'gnd' ? 'GND' : '+';
  }
  if (!texto && ['lampada', 'motor'].includes(peca.tipo) && peca.props?.vn === 12) texto = '12 V';
  if (!texto && peca.tipo === 'botao' && peca.props?.nf) texto = 'NF';
  if (!texto) return null;
  if (peca.tipo === 'ledlog') return { texto, x: 0, y: 46, ancora: 'middle' };
  if (peca.tipo === 'oled') return { texto, x: 0, y: 62, ancora: 'middle' };   // os pinos ficam em cima
  if ((peca.rot ?? 0) === 180 && ['lampada', 'motor', 'led', 'buzzer'].includes(peca.tipo)) return { texto, x: 0, y: h + 18, ancora: 'middle' };
  if (peca.tipo === 'ldr' && texto) return (peca.rot ?? 0) % 180 === 0 ? { texto, x: 0, y: 40, ancora: 'middle' } : { texto, x: 30, y: -16, ancora: 'start' };
  const emLinha = ['resistor', 'chave', 'botao'].includes(peca.tipo);
  if (peca.tipo === 'trilha') return { texto, x: 0, y: (peca.props?.terra ? 26 : -17), ancora: 'middle', mono: true };
  if (emLinha) {
    return (peca.rot ?? 0) % 180 === 0
      ? { texto, x: 0, y: h + 16, ancora: 'middle', mono: peca.tipo === 'resistor' }
      : { texto, x: -w - 10, y: 5, ancora: 'end', mono: peca.tipo === 'resistor' };
  }
  const topo = ((peca.rot ?? 0) % 180 === 0 ? { lampada: 48, led: 36, motor: 44, buzzer: 38, comutadora: 46 }[peca.tipo] : null) ?? h;
  return { texto, x: 0, y: -topo - 8, ancora: 'middle' };
}

// Atualiza a aparência de uma peça já desenhada, conforme o estado e o resultado da simulação.
export function atualizarPeca(el, peca, obs) {
  const q = (s) => el.querySelector(s);
  switch (peca.tipo) {
    case 'fonte':
      el.classList.toggle('desarmada', !!obs?.desarmada);
      break;
    case 'servo':
      if (obs?.angulo !== null && obs?.angulo !== undefined) q('.braco-servo').setAttribute('transform', `rotate(${(obs.angulo - 90).toFixed(0)} 18 -12)`);
      break;
    case 'ponteh':
      q('.l1').setAttribute('fill', peca.estado?.a1 ? '#ffcf3f' : '#5c0f0a');
      q('.l2').setAttribute('fill', peca.estado?.a2 ? '#ffcf3f' : '#5c0f0a');
      break;
    case 'ir':
      q('.ondas').setAttribute('opacity', peca.estado?.fechada ? '1' : '0');
      q('.tecla').setAttribute('fill', peca.estado?.fechada ? '#ffcf3f' : '#e23b3b');
      break;
    case 'oled':
      q('.t-oled').textContent = obs?.nivel === 'texto' ? (obs.conteudo ?? '').split(':')[1] : obs?.nivel === 'numero' ? String(obs.valor) : '';
      break;
    case 'matriz': {
      const des = DESENHOS[obs?.nivel]?.linhas;
      const chave = des ? obs.nivel : '';
      if (el.dataset.des !== chave) {
        el.dataset.des = chave;
        el.querySelectorAll('.pt').forEach((pt, i) => pt.setAttribute('fill', des && (des[Math.floor(i / 8)] >> (7 - (i % 8))) & 1 ? '#ff5148' : '#3a1512'));
      }
      break;
    }
    case 'mp3':
      el.classList.toggle('tocando', obs?.nivel === 't1' || obs?.nivel === 't2');
      q('.nota').setAttribute('opacity', obs?.nivel === 't1' || obs?.nivel === 't2' ? '1' : '0');
      break;
    case 'pot':
      q('.botao-pot').setAttribute('transform', `rotate(${[-130, 0, 130][peca.estado?.pos ?? 0]} 0 -8)`);
      break;
    case 'esp32':
      for (const ind of el.querySelectorAll('.ind')) {
        const pino = ind.dataset.pino;
        const saida = obs?.saidas?.includes(pino);
        const d = saida ? (obs.out?.[pino] ?? 0) : 0;
        const lendo = !saida && obs?.leituras?.[pino]?.vivo && obs.leituras[pino].d;
        ind.setAttribute('fill', d > 0 ? '#ffcf3f' : lendo ? '#3fe07a' : '#3a3f47');
        ind.setAttribute('opacity', d > 0 ? String(Math.max(0.45, d)) : '1');
      }
      el.classList.toggle('sem-programa', !(peca.props?.regras?.length));
      el.classList.toggle('falha', !!obs?.falha);
      break;
    case 'capacitor': {
      const h = 58 * (obs?.carga ?? 0);
      const r = q('.carga');
      r.setAttribute('y', (29 - h).toFixed(1));
      r.setAttribute('height', h.toFixed(1));
      el.classList.toggle('invertido', obs?.falha === 'invertido');
      break;
    }
    case 'ldr':
      el.classList.toggle('escuro', !!peca.estado?.fechada);
      break;
    case 'botao01': {
      const um = !!peca.estado?.fechada;
      el.classList.toggle('um', um);
      q('.tampa').setAttribute('transform', um ? 'scale(.82)' : '');
      q('.t-bit').textContent = um ? '1' : '0';
      break;
    }
    case 'display':
    case 'numero':
      for (const n of 'abcdefg') q(`.seg-${n}`).classList.toggle('on', (obs?.seg ?? '').includes(n));
      el.classList.toggle('solta', obs?.falha === 'solta');
      break;
    case 'somador':
      el.classList.toggle('solta', obs?.falha === 'solta');
      el.classList.toggle('sobrecarga', obs?.falha === 'sobrecarga');
      break;
    case 'contador':
      q('.t-bit').textContent = String(peca.estado?.n ?? 0);
      el.classList.toggle('um', !!(peca.estado?.n ?? 0));
      el.classList.toggle('sobrecarga', obs?.falha === 'sobrecarga');
      break;
    case 'memoria':
      for (let k = 0; k < 4; k++) q(`.g${k}`)?.classList.toggle('atual', obs?.end === k);
      el.classList.toggle('solta', obs?.falha === 'solta');
      el.classList.toggle('sobrecarga', obs?.falha === 'sobrecarga');
      break;
    case 'flipflop': {
      const um = !!peca.estado?.q;
      el.classList.toggle('um', um);
      q('.t-bit').textContent = um ? '1' : '0';
      break;
    }
    case 'chave01': {
      const um = !!peca.estado?.fechada;
      el.classList.toggle('um', um);
      q('.pino01').setAttribute('cx', um ? '9' : '-9');
      q('.t-bit').textContent = um ? '1' : '0';
      break;
    }
    case 'ledlog': {
      const aceso = obs?.nivel === 'on';
      q('.halo').setAttribute('opacity', aceso ? '.9' : '0');
      q('.luz').setAttribute('opacity', aceso ? '1' : '0');
      break;
    }
    case 'inversor':
    case 'porta':
      el.classList.toggle('um', obs?.nivel === 'on');
      el.classList.toggle('falta-a', obs?.falha === 'solta' && obs.soltas.includes('a'));
      el.classList.toggle('falta-b', obs?.falha === 'solta' && obs.soltas.includes('b'));
      el.classList.toggle('sobrecarga', obs?.falha === 'sobrecarga');
      break;
    case 'npn':
      el.classList.toggle('queimado', !!peca.estado?.queimado);
      q('.canal').setAttribute('opacity', peca.estado?.queimado ? '0' : obs?.nivel === 'on' ? '1' : obs?.nivel === 'fraco' ? '.45' : '0');
      break;
    case 'mosfet':
      q('.canal').setAttribute('opacity', obs?.nivel === 'on' ? '1' : '0');
      el.classList.toggle('solto', !!obs?.solto);
      break;
    case 'trilha':
      el.classList.toggle('desarmada', !!obs?.desarmada);
      break;
    case 'rele': {
      const ativo = !!peca.estado?.ativo;
      el.dataset.oscila = peca.estado?.oscila ? '1' : '';
      if (!peca.estado?.oscila) girarAlavanca(q('.braco'), ativo ? 29 : -29, 48, 10);
      q('.campo').setAttribute('opacity', ativo ? '.55' : '0');
      break;
    }
    case 'lampada': {
      el.classList.toggle('queimado', !!peca.estado?.queimado);
      const b = peca.estado?.queimado ? 0 : Math.min(1, obs?.brilho ?? 0);
      const v = b < 0.03 ? 0 : 0.25 + 0.75 * Math.sqrt(b);
      q('.halo').setAttribute('opacity', (v * 0.95).toFixed(2));
      q('.luz').setAttribute('opacity', (v * 0.92).toFixed(2));
      q('.filamento').setAttribute('stroke', v > 0 ? '#fff6cf' : '#b98a3a');
      break;
    }
    case 'led': {
      const queimado = !!peca.estado?.queimado;
      const b = queimado ? 0 : obs?.nivel === 'on' ? 0.55 + 0.45 * (obs.brilho ?? 1) : obs?.nivel === 'fraco' ? 0.16 : 0;
      q('.halo').setAttribute('opacity', b.toFixed(2));
      q('.luz').setAttribute('opacity', (b * 0.7).toFixed(2));
      el.classList.toggle('queimado', queimado);
      el.classList.toggle('sobrecarga', !queimado && obs?.falha === 'queima');
      break;
    }
    case 'resistor':
      q('.calor').setAttribute('opacity', obs?.falha === 'quente' ? '.7' : '0');
      break;
    case 'chave':
      girarAlavanca(q('.alavanca'), peca.estado?.fechada ? 0 : -30, -24, 0);
      break;
    case 'botao':
      q('.tampa').setAttribute('transform', peca.estado?.fechada ? 'translate(0 2) scale(.88)' : '');
      break;
    case 'comutadora':
      girarAlavanca(q('.alavanca'), peca.estado?.pos === 'b' ? 43 : -43, 0, 16);
      break;
    case 'motor':
      el.dataset.giro = obs?.nivel === 'on' ? String(obs.giro) : '0';
      break;
    case 'buzzer':
      el.classList.toggle('tocando', obs?.nivel === 'on');
      break;
  }
}

// Gira a alavanca até o ângulo alvo com uma animação curta, usando o atributo transform do SVG.
function girarAlavanca(el, alvo, cx, cy) {
  const de = el.dataset.ang === undefined ? alvo : Number(el.dataset.ang);
  el.dataset.alvo = alvo;
  const aplicar = (a) => { el.dataset.ang = a; el.setAttribute('transform', `rotate(${a.toFixed(1)} ${cx} ${cy})`); };
  if (de === alvo || typeof requestAnimationFrame === 'undefined'
    || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { aplicar(alvo); return; }
  const t0 = performance.now();
  const passo = (t) => {
    if (Number(el.dataset.alvo) !== alvo || !el.isConnected) return;
    const u = Math.min(1, (t - t0) / 110);
    aplicar(de + (alvo - de) * (1 - (1 - u) * (1 - u)));
    if (u < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}
