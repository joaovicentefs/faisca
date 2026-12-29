// Cartão de conceito: desenha a peça (com o nome de cada pino no lugar do pino) e o texto que a explica.
import { CONCEITOS, ENSINA } from '../fases/conceitos.js';
import { pinosDe } from '../motor/modelos.js';
import { pinoLocal, meiaExtensao } from '../pecas/geometria.js';
import { corpoDaPeca, atualizarPeca } from './desenho.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  .replace(/(\d) (?=(?:V|Ω|kΩ|µF|mA)(?![a-zà-ú]))/g, '$1\u00a0');   // número e unidade não se separam na quebra de linha

const CAP_DO_CONCEITO = Object.fromEntries(Object.entries(ENSINA).flatMap(([fase, ids]) => ids.map((id) => [id, Number(fase.slice(1, 2))])));
export const capDoConceito = (id) => CAP_DO_CONCEITO[id] ?? 0;
export const faseDoConceito = (id) => Object.keys(ENSINA).find((f) => ENSINA[f].includes(id)) ?? null;

// Um quadro: a peça num estado, com a sigla de cada pino escrita ao lado dele.
function quadro(c, q, caixa) {
  const p = { id: 'x', tipo: c.peca.tipo, rot: 0, x: 0, y: 0, props: c.peca.props ?? {}, estado: q.estado ?? {} };
  const siglas = Object.fromEntries((c.pinos ?? []).map(([pino, sigla]) => [pino, sigla]));
  const interno = p.tipo === 'esp32';   // a placa já traz o nome dos pinos escrito no corpo
  const pinos = pinosDe(p).map((pino) => {
    const g = pinoLocal(p, pino);
    const s = interno ? '' : siglas[pino];
    let rot = '';
    if (s && (g.dir[0] || g.dir[1])) {
      rot = g.dir[0]
        ? `<text class="pino-rotulo" x="${g.dir[0] * 13}" y="4" text-anchor="${g.dir[0] > 0 ? 'start' : 'end'}">${esc(s)}</text>`
        : `<text class="pino-rotulo" x="0" y="${g.dir[1] > 0 ? 24 : -15}" text-anchor="middle">${esc(s)}</text>`;
    }
    return `<g class="pino" transform="translate(${g.x} ${g.y})"><circle class="metal" r="6"/><circle class="furo" r="2.2"/>${rot}</g>`;
  }).join('');
  const dados = `data-estado="${esc(JSON.stringify(q.estado ?? {}))}" data-obs="${esc(JSON.stringify(q.obs ?? null))}" data-tipo="${p.tipo}" data-props="${esc(JSON.stringify(p.props))}"`;
  return `<figure>
    <svg viewBox="${caixa.join(' ')}" style="aspect-ratio:${caixa[2]}/${caixa[3]};max-width:${Math.round(caixa[2] * 2.1)}px" aria-hidden="true">
      <g class="peca p-${p.tipo}" ${dados}><g class="corpo">${corpoDaPeca(p)}</g></g>${pinos}
    </svg>
    ${q.legenda ? `<figcaption>${esc(q.legenda)}</figcaption>` : ''}
  </figure>`;
}

// Área que cabe a peça, os pinos e as siglas, com uma folga.
function caixaDaPeca(c) {
  const p = { tipo: c.peca.tipo, rot: 0, props: c.peca.props ?? {}, estado: {} };
  const [w, h] = meiaExtensao(p);
  let x0 = -w, x1 = w, y0 = -h, y1 = h;
  const siglas = Object.fromEntries((c.pinos ?? []).map(([pino, sigla]) => [pino, sigla]));
  for (const pino of pinosDe(p)) {
    const g = pinoLocal(p, pino);
    const larg = p.tipo === 'esp32' ? 0 : (siglas[pino]?.length ?? 0) * 7.6 + 4;
    const lado = g.dir[0], vert = g.dir[1];
    x0 = Math.min(x0, g.x - 8 - (lado < 0 ? larg + 8 : vert ? larg / 2 : 0));
    x1 = Math.max(x1, g.x + 8 + (lado > 0 ? larg + 8 : vert ? larg / 2 : 0));
    y0 = Math.min(y0, g.y - 8 - (vert < 0 && larg ? 18 : 0));
    y1 = Math.max(y1, g.y + 8 + (vert > 0 && larg ? 20 : 0));
  }
  const f = 10;
  return [x0 - f, y0 - f, x1 - x0 + 2 * f, y1 - y0 + 2 * f].map((n) => Math.round(n));
}

export function htmlConceito(id) {
  const c = CONCEITOS[id];
  const cap = capDoConceito(id);
  let figura = '';
  if (c.peca) {
    const caixa = caixaDaPeca(c);
    const quadros = c.quadros ?? [{}];
    figura = `<div class="figuras n${quadros.length}${caixa[2] > 170 ? ' empilha' : ''}">${quadros.map((q) => quadro(c, q, caixa)).join('')}</div>`;
  }
  return `<article class="cartao-conceito" data-conceito="${id}">
    <p class="sobre mono">ENTENDER${cap ? ` · CAP. ${cap}` : ''}</p>
    <h2>${esc(c.titulo)}</h2>
    ${figura}
    <p class="oque">${esc(c.oque)}</p>
    ${c.pinos ? `<ul class="pinos">${c.pinos.map(([, sigla, texto]) => `<li><b class="mono">${esc(sigla)}</b><span>${esc(texto)}</span></li>`).join('')}</ul>` : ''}
    ${c.notas ? `<dl class="notas">${c.notas.map(([rotulo, texto]) => `<div><dt>${esc(rotulo)}</dt><dd>${esc(texto)}</dd></div>`).join('')}</dl>` : ''}
  </article>`;
}

// Depois de pôr o HTML na página: ajusta cada desenho ao estado do seu quadro (chave fechada, LED aceso...).
export function ativarConceitos(raiz) {
  for (const el of raiz.querySelectorAll('.cartao-conceito .peca')) {
    const p = { id: 'x', tipo: el.dataset.tipo, rot: 0, props: JSON.parse(el.dataset.props), estado: JSON.parse(el.dataset.estado) };
    try { atualizarPeca(el, p, JSON.parse(el.dataset.obs)); } catch { /* o desenho parado já serve */ }
  }
}
