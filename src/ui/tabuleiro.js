// Tabuleiro: desenha o circuito em SVG e cuida de todo o toque
// (puxar fio com encaixe magnético, tocar peças, pan, zoom com pinça, desfazer/refazer).
import { simular, assentar, avancar, temTempo, DT } from '../motor/sim.js';
import { MODELOS, definirEntrada } from '../motor/modelos.js';
import { mesmoFio, virarPeca, definirPrograma } from '../motor/validar.js';
import { todosOsPinos, meiaExtensao } from '../pecas/geometria.js';
import { corpoDaPeca, rotuloDaPeca, atualizarPeca } from './desenho.js';
import { som, continuo } from './som.js';

const NS = 'http://www.w3.org/2000/svg';
const RAIO_PINO = 32;   // px de tela: distância para "pegar" um pino
const RAIO_IMA = 44;    // px de tela: distância em que o fio gruda no pino ao arrastar
const K_MIN = 0.4, K_MAX = 2.6;

const VALORES_R = [100, 220, 1000, 10000];
const CORES_LED = ['vermelho', 'verde', 'azul', 'amarelo'];
const PADRAO = { esp32: { esq: ['3v3', 'g34', 'g4', 'gnd'], dir: ['g2', 'g18', 'g5', '5v'], regras: [] }, capacitor: { c: 100 }, resistor: { r: 220 }, led: { cor: 'vermelho' }, trilha: { n: 4, passo: 60, cor: 'gnd' }, memoria: { dados: [3, 1, 4, 1] } };

export function criarTabuleiro(svg, cb = {}) {
  svg.innerHTML = `
    <g class="mundo">
      <rect class="tapete" x="-4000" y="-4000" width="8000" height="8000" fill="url(#grade)"/>
      <g class="c-pecas"></g><g class="c-fios"></g><path class="fantasma" d=""/><path class="elastico" d=""/><g class="c-pinos"></g><g class="c-medidas"></g><g class="c-fx"></g>
    </g>
    <g class="hud"></g>`;
  const mundo = svg.querySelector('.mundo');
  const cPecas = svg.querySelector('.c-pecas');
  const cFios = svg.querySelector('.c-fios');
  const cPinos = svg.querySelector('.c-pinos');
  const cFx = svg.querySelector('.c-fx');
  const cMedidas = svg.querySelector('.c-medidas');
  let medindo = false;   // multímetro ligado: cada fio mostra a tensão dele e a corrente que passa
  const elastico = svg.querySelector('.elastico');
  const fantasma = svg.querySelector('.fantasma');
  const hud = svg.querySelector('.hud');
  const poucoMovimento = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const st = {
    circ: { pecas: [], fios: [] }, livre: false, foco: new Set(),
    vista: { x: 0, y: 0, k: 1 }, selFio: null, selPeca: null, armado: null,
    hist: [], futuro: [], res: null, emCurto: false, quenteAvisado: false,
    niveis: {}, queimas: new Map(), nFio: 0, viraveis: new Set(),
  };
  let pinos = [];
  const elPeca = new Map(), elFio = new Map(), elPino = new Map();
  const ponteiros = new Map();
  let gesto = null, pinca = null, ultimoToqueVazio = 0;

  const peca = (id) => st.circ.pecas.find((p) => p.id === id);
  const pino = (ref) => pinos.find((p) => p.ref === ref);

  // ---------- desenho ----------
  function desenhar() {
    cPecas.innerHTML = st.circ.pecas.map((p) => {
      const r = rotuloDaPeca(p);
      const [w, h] = meiaExtensao(p);
      const viravel = st.viraveis.has(p.id);
      return `<g class="peca p-${p.tipo}${p.id === st.selPeca ? ' sel' : ''}${viravel ? ' viravel' : ''}" data-peca="${p.id}">
        ${viravel ? `<g class="selo-virar" transform="translate(0 ${-h - 16})"><circle r="12"/><path d="M-5 -2a5.5 5.5 0 1 1 1 5M-5 -6v4h4"/></g>` : ''}
        ${p.id === st.selPeca ? `<rect class="sel-caixa" x="${-w - 8}" y="${-h - 8}" width="${2 * w + 16}" height="${2 * h + 16}" rx="14"/>` : ''}
        <g class="corpo" transform="rotate(${p.rot ?? 0})">${corpoDaPeca(p)}</g>
        ${r ? `<text class="rotulo${r.mono ? ' mono' : ''}" x="${r.x}" y="${r.y}" text-anchor="${r.ancora}">${r.texto}</text>` : ''}
      </g>`;
    }).join('');
    cFios.innerHTML = st.circ.fios.map((f) =>
      `<g class="fio${f.fixo ? ' fixo' : ''}${f.id === st.selFio ? ' sel' : ''}" data-fio="${f.id}"><path class="toque"/><path class="borda"/><path class="cor"/><path class="fluxo"/></g>`).join('');
    pinos = todosOsPinos(st.circ);
    cPinos.innerHTML = pinos.map((pn) => {
      let rot = '';
      if (pn.rotulo) {
        const lado = pn.x - pn.peca.x >= 0 ? 1 : -1;
        rot = `<text class="pino-rotulo" x="${lado * 14}" y="4" text-anchor="${lado > 0 ? 'start' : 'end'}">${pn.rotulo}</text>`;
      }
      return `<g class="pino" data-ref="${pn.ref}"><circle class="anel" r="15"/><circle class="metal" r="7"/><circle class="furo" r="2.6"/>${rot}</g>`;
    }).join('');

    elPeca.clear(); elFio.clear(); elPino.clear();
    for (const g of cPecas.children) elPeca.set(g.dataset.peca, g);
    for (const g of cFios.children) {
      const ant = st.fluxo?.get(g.dataset.fio);
      elFio.set(g.dataset.fio, {
        g, toque: g.children[0], borda: g.children[1], cor: g.children[2], fluxo: g.children[3],
        vel: 0, off: ant ?? 0,
      });
    }
    for (const g of cPinos.children) elPino.set(g.dataset.ref, g);
    geometria();
    marcarPinos();
    pintar();
  }

  // Fio que sai de uma peça e volta nela mesma (a saída invertida do flip-flop no próprio D):
  // em vez de riscar o corpo da peça, contorna pela lateral com cantos arredondados.
  function contorno(a, b) {
    const [w] = meiaExtensao(a.peca);
    const lado = (a.x + b.x) / 2 >= a.peca.x ? 1 : -1;
    const sx = a.peca.x + lado * (w + 16);
    const nos = [[a.x, a.y], [a.x, a.y + a.dir[1] * 16], [sx, a.y + a.dir[1] * 16], [sx, b.y + b.dir[1] * 18], [b.x, b.y + b.dir[1] * 18], [b.x, b.y]];
    const r = 9;
    let d = `M${nos[0][0]} ${nos[0][1]}`;
    for (let i = 1; i < nos.length - 1; i++) {
      const [px, py] = nos[i - 1], [x, y] = nos[i], [nx, ny] = nos[i + 1];
      const d1 = Math.hypot(x - px, y - py) || 1, d2 = Math.hypot(nx - x, ny - y) || 1;
      const r1 = Math.min(r, d1 / 2), r2 = Math.min(r, d2 / 2);
      d += `L${(x - ((x - px) / d1) * r1).toFixed(1)} ${(y - ((y - py) / d1) * r1).toFixed(1)}Q${x} ${y} ${(x + ((nx - x) / d2) * r2).toFixed(1)} ${(y + ((ny - y) / d2) * r2).toFixed(1)}`;
    }
    d += `L${b.x} ${b.y}`;
    // pontos igualmente espaçados ao longo do trajeto, para o toque e para o meio do fio
    const trechos = nos.slice(1).map((p, i) => Math.hypot(p[0] - nos[i][0], p[1] - nos[i][1]));
    const total = trechos.reduce((s, t) => s + t, 0) || 1;
    const pts = [];
    for (let k = 0; k <= 24; k++) {
      let resto = (k / 24) * total, i = 0;
      while (i < trechos.length - 1 && resto > trechos[i]) { resto -= trechos[i]; i++; }
      const u = trechos[i] ? resto / trechos[i] : 0;
      pts.push([nos[i][0] + (nos[i + 1][0] - nos[i][0]) * u, nos[i][1] + (nos[i + 1][1] - nos[i][1]) * u]);
    }
    return { d, meio: { x: pts[12][0], y: pts[12][1] }, pts };
  }

  function caminho(a, b) {
    if (a.peca && a.peca === b.peca && a.dir[1] && a.dir[1] === -b.dir[1]) return contorno(a, b);
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const k = Math.max(16, Math.min(90, d * 0.38));
    // se o destino fica para trás do pino, a saída reta vira um laço: encurta a alça
    const alca = (dir, dx, dy) => { const c = (dir[0] * dx + dir[1] * dy) / d; return c > 0.2 ? 1 : c > -0.3 ? 0.45 : 0.15; };
    const ka = k * alca(a.dir, b.x - a.x, b.y - a.y), kb = k * alca(b.dir, a.x - b.x, a.y - b.y);
    const c1 = [a.x + a.dir[0] * ka, a.y + a.dir[1] * ka];
    const c2 = [b.x + b.dir[0] * kb, b.y + b.dir[1] * kb];
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, u = 1 - t;
      pts.push([
        u * u * u * a.x + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b.x,
        u * u * u * a.y + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b.y,
      ]);
    }
    return {
      d: `M${a.x} ${a.y}C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${b.x} ${b.y}`,
      meio: { x: pts[12][0], y: pts[12][1] },
      pts,
    };
  }

  function geometria() {
    pinos = todosOsPinos(st.circ);
    for (const p of st.circ.pecas) elPeca.get(p.id)?.setAttribute('transform', `translate(${p.x} ${p.y})`);
    for (const pn of pinos) elPino.get(pn.ref)?.setAttribute('transform', `translate(${pn.x} ${pn.y})`);
    for (const f of st.circ.fios) {
      const e = elFio.get(f.id);
      const a = pino(f.de), b = pino(f.para);
      if (!e || !a || !b) continue;
      const c = caminho(a, b);
      e.meio = c.meio;
      e.pts = c.pts;
      for (const parte of [e.toque, e.borda, e.cor, e.fluxo]) parte.setAttribute('d', c.d);
    }
    atualizarHud();
  }

  // Dica visual: o próximo fio a ligar aparece tracejado; fio a apagar e peça a virar ficam pulsando.
  function desenharPasso() {
    const ps = st.passo;
    const a = ps?.tipo === 'ligar' && pino(ps.de), b = ps?.tipo === 'ligar' && pino(ps.para);
    fantasma.setAttribute('d', a && b ? caminho(a, b).d : '');
    for (const [id, e] of elFio) e.g.classList.toggle('tirar', ps?.tipo === 'remover' && ps.fio === id);
    for (const [id, el] of elPeca) el.classList.toggle('virar-agora', ps?.tipo === 'virar' && ps.peca === id);
  }

  function marcarPinos() {
    const ligados = new Set(st.circ.fios.flatMap((f) => [f.de, f.para]));
    desenharPasso();
    for (const [ref, g] of elPino) {
      g.classList.toggle('passo', st.passo?.tipo === 'ligar' && (st.passo.de === ref || st.passo.para === ref));
      g.classList.toggle('foco', !st.passo && st.foco.has(ref) && !ligados.has(ref));
      g.classList.toggle('armado', ref === st.armado || (gesto?.tipo === 'fio' && gesto.de === ref));
      g.classList.toggle('alvo', gesto?.tipo === 'fio' && gesto.alvo === ref);
    }
  }

  function corTensao(v, vmax, vivo) {
    if (!vivo) return '#8ba59e';
    const t = Math.max(0, Math.min(1, v / vmax));
    const mix = (a, b, u) => a.map((x, i) => Math.round(x + (b[i] - x) * u));
    const frio = [79, 182, 255], meio = [255, 194, 71], quente = [255, 107, 74];
    const c = t < 0.5 ? mix(frio, meio, t * 2) : mix(meio, quente, (t - 0.5) * 2);
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  function pintar() {
    const res = st.res;
    if (!res) return;
    for (const f of st.circ.fios) {
      const e = elFio.get(f.id);
      if (!e) continue;
      const v = ((res.v[f.de] ?? 0) + (res.v[f.para] ?? 0)) / 2;
      const info = res.fios[f.id] ?? { i: 0 };
      e.cor.style.stroke = info.curto ? '#ff3b30' : corTensao(v, res.vmax, res.vivo[f.de]);
      e.g.classList.toggle('curto', !!info.curto);
      const i = info.i;
      const anda = Math.abs(i) > 0.0003;
      e.vel = anda ? Math.sign(i) * (26 + 80 * Math.sqrt(Math.min(1, Math.abs(i) / 0.15))) : 0;
      e.g.classList.toggle('energizado', anda);
    }
    for (const p of st.circ.pecas) {
      const el = elPeca.get(p.id);
      if (el) atualizarPeca(el, p, res.pecas[p.id]);
    }
    medidas();
  }

  // Multímetro: uma etiqueta no meio de cada fio, com os volts (em relação ao GND) e os miliampères.
  function medidas() {
    const res = st.res;
    if (!medindo || !res) { if (cMedidas.firstChild) cMedidas.replaceChildren(); return; }
    const num = (n, d) => n.toFixed(d).replace('.', ',');
    let h = '';
    for (const f of st.circ.fios) {
      const e = elFio.get(f.id);
      const L = e?.cor.getTotalLength?.() ?? 0;
      if (!L) continue;
      const m = e.cor.getPointAtLength(L / 2);
      const info = res.fios[f.id] ?? { i: 0 };
      const v = Math.max(0, ((res.v[f.de] ?? 0) + (res.v[f.para] ?? 0)) / 2);
      const ma = Math.abs(info.i) * 1000;
      const tv = !res.vivo[f.de] ? '— V' : `${num(v, v < 9.95 ? 1 : 0)} V`;
      const ti = info.curto ? 'curto!' : ma < 0.05 ? '0 mA' : ma < 9.95 ? `${num(ma, 1)} mA` : ma < 1000 ? `${Math.round(ma)} mA` : `${num(ma / 1000, 1)} A`;
      h += `<g class="medida${info.curto ? ' curto' : ''}" transform="translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})"><rect x="-27" y="-16" width="54" height="32" rx="9"/><text class="mv" y="-2">${tv}</text><text class="mi" y="11">${ti}</text></g>`;
    }
    cMedidas.innerHTML = h;
  }

  // ---------- simulação ----------
  function recalcular(motivo = 'entrada', tique = false) {
    st.res = tique ? avancar(st.circ) : assentar(st.circ);
    const res = st.res;

    let zumbe = false;
    for (const ev of res.eventos) {
      const p = peca(ev.peca);
      if (ev.tipo === 'clique' && motivo !== 'carga') som.rele(ev.ativo);
      if (ev.tipo === 'oscila') zumbe = true;
      if (ev.tipo === 'pico' && motivo !== 'carga' && st.mostrarPico) {
        som.pico();
        if (p) raio(p.x - 60, p.y - 10);
        cb.aoAviso?.('Pico de tensão! A bobina devolveu a energia de uma vez. Falta um diodo de roda-livre nela.', 'erro');
      }
    }
    continuo('zumbido', zumbe);

    for (const f of res.falhas) if (f.tipo === 'queima') agendarQueima(f.peca);

    const curto = res.falhas.some((f) => f.tipo === 'curto');
    if (curto && !st.emCurto && motivo !== 'carga') {
      som.curto();
      svg.classList.remove('tremor'); void svg.getBoundingClientRect(); svg.classList.add('tremor');
      cb.aoAviso?.('Curto-circuito! A corrente achou um atalho e a fonte desarmou.', 'erro');
    }
    st.emCurto = curto;

    const flutua = res.falhas.some((f) => f.tipo === 'flutua');
    if (flutua && !st.flutuaAvisado && motivo !== 'carga') {
      cb.aoAviso?.('O gate ficou solto e guardou a carga: o MOSFET não desliga mais sozinho.', 'erro');
    }
    st.flutuaAvisado = flutua;

    const tensao = res.falhas.some((f) => f.tipo === 'sobretensao');
    if (tensao && !st.tensaoAvisada && motivo !== 'carga') {
      som.curto();
      cb.aoAviso?.('Tensão alta demais num pino do ESP32! Ele só aguenta 3,3 V: 5 V direto queima a entrada.', 'erro');
    }
    st.tensaoAvisada = tensao;
    const solta = res.falhas.some((f) => f.tipo === 'entradaSolta');
    if (solta && !st.soltaAvisada && motivo !== 'carga') cb.aoAviso?.('Entrada do ESP32 solta: sem pull-up nem pull-down ela lê qualquer coisa.', 'erro');
    st.soltaAvisada = solta;
    const invertido = res.falhas.some((f) => f.tipo === 'invertido');
    if (invertido && !st.invertidoAvisado) cb.aoAviso?.('Capacitor ao contrário! O lado da faixa clara é o negativo e vai para o GND.', 'erro');
    st.invertidoAvisado = invertido;
    const instavel = res.falhas.some((f) => f.tipo === 'instavel');
    if (instavel && !st.instavelAvisado) cb.aoAviso?.('A porta está ligada nela mesma sem atraso: fica instável. O sinal precisa voltar pelo resistor, com o capacitor na entrada.', 'erro');
    st.instavelAvisado = instavel;

    const sobre = res.falhas.some((f) => f.tipo === 'sobrecarga');
    if (sobre && !st.sobreAvisado && motivo !== 'carga') {
      cb.aoAviso?.('Saída sobrecarregada: pino de chip só manda sinal. Para carga, use um transistor; e nunca ligue no GND, no + ou em outra saída.', 'erro');
    }
    st.sobreAvisado = sobre;

    const quente = res.falhas.some((f) => f.tipo === 'quente');
    if (quente && !st.quenteAvisado) cb.aoAviso?.('O resistor está torrando: é pequeno demais para ligar direto na fonte.', 'erro');
    st.quenteAvisado = quente;

    // tocador de MP3: começa a música quando passa a tocar (ou troca de faixa)
    for (const p of st.circ.pecas) {
      if (p.tipo !== 'mp3') continue;
      const n = res.pecas[p.id]?.nivel;
      if (n !== st.niveis[p.id] && (n === 't1' || n === 't2') && motivo !== 'carga') som.musica(n === 't2' ? 2 : 1);
    }
    let motorLigado = false, buzzerLigado = false, acendeu = false;
    for (const p of st.circ.pecas) {
      const n = res.pecas[p.id]?.nivel;
      if (p.tipo === 'motor' && n === 'on') motorLigado = true;
      if (p.tipo === 'buzzer' && n === 'on') buzzerLigado = true;
      if ((p.tipo === 'lampada' || p.tipo === 'led' || p.tipo === 'ledlog') && n !== 'off' && (st.niveis[p.id] ?? 'off') === 'off') acendeu = true;
      st.niveis[p.id] = n;
    }
    if (acendeu && motivo !== 'carga' && motivo !== 'tempo') som.acende();
    continuo('motor', motorLigado);
    continuo('buzzer', buzzerLigado);

    pintar();
    cb.aoMudar?.(res, motivo);
  }

  function agendarQueima(id) {
    if (st.queimas.has(id)) return;
    st.queimas.set(id, setTimeout(() => {
      st.queimas.delete(id);
      const p = peca(id);
      if (!p || p.estado.queimado) return;
      if (!simular(st.circ).falhas.some((f) => f.tipo === 'queima' && f.peca === id)) return;
      p.estado.queimado = true;
      som.queima();
      fumaca(p.x, p.y - 20);
      cb.aoAviso?.({
        lampada: 'A lâmpada queimou: tensão demais para ela. Toque nela para trocar.',
        npn: 'O transistor queimou: corrente demais na base. Toque nele para trocar e ponha um resistor na base.',
      }[p.tipo] ?? 'O LED queimou: passou corrente demais. Toque nele para trocar.', 'erro');
      recalcular('queima');
    }, 380));
  }

  // ---------- histórico ----------
  const foto = () => JSON.stringify(st.circ);
  function registrar() {
    st.hist.push(foto());
    if (st.hist.length > 80) st.hist.shift();
    st.futuro = [];
  }
  function restaurar(json, motivo) {
    st.circ = JSON.parse(json);
    st.selFio = st.selPeca = st.armado = null;
    desenhar();
    cb.aoSelecionar?.(null);
    cb.aoSelecionarFio?.(null);
    recalcular(motivo);
  }
  function desfazer() {
    if (!st.hist.length) return;
    st.futuro.push(foto());
    som.soltar();
    restaurar(st.hist.pop(), 'desfazer');
  }
  function refazer() {
    if (!st.futuro.length) return;
    st.hist.push(foto());
    som.encaixe();
    restaurar(st.futuro.pop(), 'refazer');
  }

  // ---------- edição ----------
  function ligar(de, para) {
    if (de === para || st.circ.fios.some((f) => mesmoFio(f, de, para))) { som.travado(); return; }
    registrar();
    let id;
    do { id = 'j' + ++st.nFio; } while (st.circ.fios.some((f) => f.id === id));
    st.circ.fios.push({ id, de, para });
    religar();
    st.selFio = null;
    cb.aoSelecionarFio?.(null);
    desenhar();
    const alvo = pino(para);
    if (alvo) faisca(alvo.x, alvo.y);
    som.encaixe();
    recalcular('fio');
  }

  // Mexeu num fio: as memórias (flip-flops) voltam a zero, como se o circuito fosse religado.
  // Sem isso, encostar um fio num relógio já em 1 contaria como um pulso que ninguém deu.
  function religar() {
    for (const p of st.circ.pecas) if (p.tipo === 'flipflop' || p.tipo === 'contador') { delete p.estado.q; delete p.estado.n; delete p.estado.s; delete p.estado.ckAnt; }
  }

  function removerFio(id) {
    const i = st.circ.fios.findIndex((f) => f.id === id);
    if (i < 0) return;
    registrar();
    st.circ.fios.splice(i, 1);
    religar();
    st.selFio = null;
    cb.aoSelecionarFio?.(null);
    desenhar();
    som.soltar();
    recalcular('fio');
  }

  function selecionarFio(id) {
    const f = st.circ.fios.find((x) => x.id === id);
    if (!f) return;
    if (f.fixo) {
      som.travado();
      const e = elFio.get(id);
      e?.g.classList.remove('nega'); void svg.getBoundingClientRect(); e?.g.classList.add('nega');
      cb.aoAviso?.('Esse fio já veio pronto e fica onde está.', 'info');
      return;
    }
    st.selFio = st.selFio === id ? null : id;
    som.toque();
    for (const [fid, e] of elFio) e.g.classList.toggle('sel', fid === st.selFio);
    atualizarHud();
    cb.aoSelecionarFio?.(st.selFio);
  }

  function tocarPeca(p) {
    if (st.viraveis.has(p.id)) {
      registrar();
      virarPeca(st.circ, p.id);
      desenhar();
      som.chave(true);
      recalcular('fio');
      return;
    }
    if (p.estado.queimado) {
      p.estado.queimado = false;
      som.encaixe();
      recalcular('trocar');
      return;
    }
    // nas fases, tocar na placa abre o programa; na Bancada, seleciona (o programa abre pelo botão)
    if (p.tipo === 'esp32' && !st.livre) { som.toque(); cb.aoProgramar?.(p); return; }
    if (p.tipo === 'pot') {
      p.estado.pos = ((p.estado.pos ?? 0) + 1) % 3;
      som.chave(p.estado.pos > 0);
      recalcular('entrada');
    } else if (p.tipo === 'chave' || p.tipo === 'chave01' || p.tipo === 'ldr' || p.tipo === 'ir') {
      p.estado.fechada = !p.estado.fechada;
      som.chave(p.estado.fechada);
      recalcular('entrada');
    } else if (p.tipo === 'comutadora') {
      p.estado.pos = p.estado.pos === 'b' ? 'a' : 'b';
      som.chave(p.estado.pos === 'b');
      recalcular('entrada');
    }
    if (st.livre) {
      st.selPeca = st.selPeca === p.id && !MODELOS[p.tipo].entrada ? null : p.id;
      desenhar();
      cb.aoSelecionar?.(st.selPeca ? peca(st.selPeca) : null);
    }
  }

  function apertar(p, v) {
    if (!!p.estado.fechada === v) return;
    p.estado.fechada = v;
    delete p.estado.tq;
    som.chave(v);
    recalcular('entrada');
  }

  // ---------- vista ----------
  function aplicarVista() {
    const v = st.vista;
    mundo.setAttribute('transform', `translate(${v.x.toFixed(1)} ${v.y.toFixed(1)}) scale(${v.k.toFixed(4)})`);
    atualizarHud();
  }
  function caixa() { return svg.getBoundingClientRect(); }
  function paraTela(x, y) {
    const r = caixa();
    return { x: r.left + st.vista.x + x * st.vista.k, y: r.top + st.vista.y + y * st.vista.k };
  }
  function paraMundo(cx, cy) {
    const r = caixa();
    return { x: (cx - r.left - st.vista.x) / st.vista.k, y: (cy - r.top - st.vista.y) / st.vista.k };
  }
  function pinoPerto(cx, cy, raio, exceto) {
    let melhor = null, dm = raio;
    for (const pn of pinos) {
      if (pn.ref === exceto) continue;
      const s = paraTela(pn.x, pn.y);
      const d = Math.hypot(s.x - cx, s.y - cy);
      if (d < dm) { dm = d; melhor = pn; }
    }
    return melhor;
  }

  // Fio mais perto do dedo, medido na tela. Não depende de qual fio está desenhado por cima.
  function fioPerto(cx, cy, raio) {
    const m = paraMundo(cx, cy);
    let melhor = null, dm = raio / st.vista.k;
    for (const f of st.circ.fios) {
      const pts = elFio.get(f.id)?.pts;
      if (!pts) continue;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
        const dx = x2 - x1, dy = y2 - y1;
        const t = Math.max(0, Math.min(1, ((m.x - x1) * dx + (m.y - y1) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(m.x - (x1 + t * dx), m.y - (y1 + t * dy));
        if (d < dm) { dm = d; melhor = f; }
      }
    }
    return melhor;
  }
  // Chave, botão ou seletor cujo miolo está sob o dedo: tem prioridade sobre pinos e fios.
  function entradaSob(cx, cy) {
    const m = paraMundo(cx, cy);
    return st.circ.pecas.find((p) => {
      if (!MODELOS[p.tipo].entrada) return false;
      const [w, h] = meiaExtensao(p);
      return Math.abs(m.x - p.x) < w * 0.5 && Math.abs(m.y - p.y) < h * 0.62;
    }) ?? null;
  }

  function enquadrar() {
    const r = caixa();
    if (!r.width || !r.height) return;
    st.vistaManual = false;
    if (!st.circ.pecas.length) {
      st.vista = { x: r.width / 2, y: r.height / 2, k: 1 };
      aplicarVista();
      return;
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of st.circ.pecas) {
      const [w, h] = meiaExtensao(p);
      x0 = Math.min(x0, p.x - w - 30); x1 = Math.max(x1, p.x + w + 30);
      y0 = Math.min(y0, p.y - h - 34); y1 = Math.max(y1, p.y + h + 26);
      // o rótulo da peça também precisa caber na tela
      const rot = rotuloDaPeca(p);
      if (rot) {
        const larg = rot.texto.length * 8.5 + 8;
        if (rot.ancora === 'end') x0 = Math.min(x0, p.x + rot.x - larg);
        else if (rot.ancora === 'start') x1 = Math.max(x1, p.x + rot.x + larg);
      }
    }
    // com ESP32 na mesa, o botão "Programa" ocupa o canto de cima: o circuito se encaixa abaixo dele
    const topo = st.circ.pecas.some((p) => p.tipo === 'esp32') ? 58 : 0;
    const k = Math.max(K_MIN, Math.min(1.5, r.width / (x1 - x0), (r.height - topo) / (y1 - y0)));
    st.vista = { k, x: r.width / 2 - k * (x0 + x1) / 2, y: topo + (r.height - topo) / 2 - k * (y0 + y1) / 2 };
    aplicarVista();
  }

  function zoomEm(cx, cy, k) {
    const r = caixa();
    const m = paraMundo(cx, cy);
    st.vistaManual = true;
    st.vista.k = Math.max(K_MIN, Math.min(K_MAX, k));
    st.vista.x = cx - r.left - m.x * st.vista.k;
    st.vista.y = cy - r.top - m.y * st.vista.k;
    aplicarVista();
  }

  function atualizarHud() {
    const e = st.selFio && elFio.get(st.selFio);
    if (!e?.meio) { hud.innerHTML = ''; return; }
    const x = st.vista.x + e.meio.x * st.vista.k;
    const y = st.vista.y + e.meio.y * st.vista.k;
    hud.innerHTML = `<g class="hud-botao" data-hud="apagar-fio" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" role="button" aria-label="Apagar fio">
      <circle r="22"/><path d="M-7 -7L7 7M7 -7L-7 7"/></g>`;
  }

  // ---------- efeitos ----------
  function fx(classe, x, y, html, ms) {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', classe);
    g.setAttribute('transform', `translate(${x} ${y})`);
    g.innerHTML = html;
    cFx.append(g);
    setTimeout(() => g.remove(), ms);
  }
  const faisca = (x, y) => fx('fx-faisca', x, y,
    `<g>${[0, 60, 120, 180, 240, 300].map((a) => `<path d="M0 -11V-21" transform="rotate(${a})"/>`).join('')}</g>`, 420);
  const raio = (x, y) => fx('fx-raio', x, y, '<path d="M2 -26L-12 2H-1L-6 26L14 -6H3Z"/>', 520);
  const fumaca = (x, y) => fx('fx-fumaca', x, y,
    '<circle r="9" cx="-6"/><circle r="12" cx="5" cy="-8"/><circle r="8" cx="-2" cy="-18"/>', 1100);

  // ---------- gestos ----------
  function limparElastico() { elastico.setAttribute('d', ''); }

  // Cancela qualquer gesto em andamento e esquece todos os dedos.
  function abortarTudo() {
    if (gesto?.tipo === 'peca') { const p = peca(gesto.id); if (p && MODELOS[p.tipo].momentaneo) apertar(p, false); }
    gesto = null;
    pinca = null;
    ponteiros.clear();
    limparElastico();
    marcarPinos();
  }

  svg.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    cFx.querySelector('.dedo')?.remove();   // a demonstração do gesto some no primeiro toque
    // Dedo fantasma: se o navegador nunca avisou que um toque anterior acabou, ele ficaria contando
    // como segundo dedo e todo toque novo viraria "pinça". Um toque primário novo zera a contagem.
    if (e.isPrimary && ponteiros.size) abortarTudo();
    try { svg.setPointerCapture(e.pointerId); } catch { /* ponteiro sintético */ }
    ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ponteiros.size === 2) {
      if (gesto?.tipo === 'peca') { const p = peca(gesto.id); if (p && MODELOS[p.tipo].momentaneo) apertar(p, false); }
      gesto = null;
      limparElastico();
      const [a, b] = [...ponteiros.values()];
      pinca = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, k0: st.vista.k };
      marcarPinos();
      return;
    }
    if (ponteiros.size > 2) return;

    const alvo = e.target instanceof Element ? e.target : null;
    const dedo = e.pointerType !== 'mouse';
    // dedo treme: só vira arrasto depois de alguns pixels (mais folga no toque que no mouse)
    const base = { x0: e.clientX, y0: e.clientY, moveu: false, folga: dedo ? 14 : 6 };
    const noHud = alvo?.closest('[data-hud]');
    if (noHud) { gesto = { ...base, tipo: 'hud', acao: noHud.dataset.hud, folga: 30 }; return; }

    const pegarPeca = (p) => {
      gesto = { ...base, tipo: 'peca', id: p.id, px: p.x, py: p.y };
      if (MODELOS[p.tipo].momentaneo && !p.estado.queimado) apertar(p, true);
    };
    const entrada = entradaSob(e.clientX, e.clientY);
    if (entrada) { pegarPeca(entrada); return; }

    const pn = pinoPerto(e.clientX, e.clientY, Math.max(18, Math.min(RAIO_PINO, 30 * st.vista.k)));
    if (pn) {
      gesto = { ...base, tipo: 'fio', de: pn.ref, alvo: null };
      som.pegar();
      marcarPinos();
      return;
    }
    const perto = fioPerto(e.clientX, e.clientY, dedo ? 22 : 12);
    if (perto) { gesto = { ...base, tipo: 'fio-toque', id: perto.id, folga: 26 }; return; }
    const gp = alvo?.closest('[data-peca]');
    if (gp) { pegarPeca(peca(gp.dataset.peca)); return; }
    gesto = { ...base, tipo: 'pan', vx: st.vista.x, vy: st.vista.y };
  });

  svg.addEventListener('pointermove', (e) => {
    const pt = ponteiros.get(e.pointerId);
    if (!pt) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { soltarPonteiro(e, true); return; }
    pt.x = e.clientX; pt.y = e.clientY;
    if (pinca) {
      if (ponteiros.size < 2) return;
      const [a, b] = [...ponteiros.values()];
      zoomEm((a.x + b.x) / 2, (a.y + b.y) / 2, pinca.k0 * Math.hypot(a.x - b.x, a.y - b.y) / pinca.d0);
      return;
    }
    const g = gesto;
    if (!g) return;
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.moveu && Math.hypot(dx, dy) > g.folga) {
      g.moveu = true;
      if (g.tipo === 'pan') { g.x0 = e.clientX; g.y0 = e.clientY; return; }   // o pan começa daqui, sem salto
    }
    if (!g.moveu) return;

    if (g.tipo === 'fio') {
      const origem = pino(g.de);
      const cand = pinoPerto(e.clientX, e.clientY, RAIO_IMA, g.de);
      const novo = cand?.ref ?? null;
      if (novo !== g.alvo) { g.alvo = novo; if (novo) som.toque(); marcarPinos(); }
      const fim = cand ?? { ...paraMundo(e.clientX, e.clientY), dir: [0, 0] };
      if (origem) elastico.setAttribute('d', caminho(origem, fim).d);
    } else if (g.tipo === 'peca') {
      const p = peca(g.id);
      if (st.livre && p) {
        if (!g.registrou) { registrar(); g.registrou = true; }
        p.x = Math.round((g.px + dx / st.vista.k) / 10) * 10;
        p.y = Math.round((g.py + dy / st.vista.k) / 10) * 10;
        geometria();
      } else if (!p || !MODELOS[p.tipo].momentaneo) {
        gesto = { tipo: 'pan', x0: e.clientX, y0: e.clientY, moveu: true, vx: st.vista.x, vy: st.vista.y };
      }
    } else if (g.tipo === 'pan') {
      st.vistaManual = true;
      st.vista.x = g.vx + dx;
      st.vista.y = g.vy + dy;
      aplicarVista();
    }
  });

  function soltarPonteiro(e, cancelado) {
    if (!ponteiros.has(e.pointerId)) return;
    ponteiros.delete(e.pointerId);
    try { svg.releasePointerCapture(e.pointerId); } catch { /* já solto */ }
    if (pinca) {
      if (ponteiros.size < 2) { pinca = null; gesto = null; }
      return;
    }
    const g = gesto;
    gesto = null;
    if (!g) return;
    switch (g.tipo) {
      case 'hud':
        if (!cancelado && g.acao === 'apagar-fio' && st.selFio) removerFio(st.selFio);
        break;
      case 'fio':
        limparElastico();
        if (cancelado) { st.armado = null; }
        else if (g.moveu) {
          st.armado = null;
          if (g.alvo) ligar(g.de, g.alvo); else som.cancelar();
        } else if (st.armado && st.armado !== g.de) {
          const de = st.armado;
          st.armado = null;
          ligar(de, g.de);
        } else {
          st.armado = st.armado === g.de ? null : g.de;
        }
        marcarPinos();
        break;
      case 'fio-toque':
        if (!g.moveu && !cancelado) selecionarFio(g.id);
        break;
      case 'peca': {
        const p = peca(g.id);
        if (!p) break;
        if (MODELOS[p.tipo].momentaneo) apertar(p, false);
        if (g.moveu) { if (g.registrou) recalcular('mover'); break; }
        if (!cancelado) tocarPeca(p);
        break;
      }
      case 'pan':
        if (!g.moveu && !cancelado) {
          const agora = performance.now();
          if (agora - ultimoToqueVazio < 320) enquadrar();
          ultimoToqueVazio = agora;
          if (st.armado || st.selFio || st.selPeca) {
            st.armado = st.selFio = null;
            if (st.selPeca) { st.selPeca = null; desenhar(); cb.aoSelecionar?.(null); }
            for (const e2 of elFio.values()) e2.g.classList.remove('sel');
            atualizarHud();
            cb.aoSelecionarFio?.(null);
            marcarPinos();
          }
        }
        break;
    }
  }
  // Ouvidos na janela, em captura: se o dedo soltar em cima de um botão, do aviso ou fora do tabuleiro,
  // o gesto termina do mesmo jeito. (soltarPonteiro ignora ponteiros que não conhece.)
  window.addEventListener('pointerup', (e) => soltarPonteiro(e, false), true);
  window.addEventListener('pointercancel', (e) => soltarPonteiro(e, true), true);
  svg.addEventListener('lostpointercapture', (e) => { if (ponteiros.has(e.pointerId) && e.pointerType === 'mouse' && e.buttons === 0) soltarPonteiro(e, true); });
  window.addEventListener('blur', abortarTudo);
  document.addEventListener('visibilitychange', () => { if (document.hidden) abortarTudo(); });
  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomEm(e.clientX, e.clientY, st.vista.k * Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
  svg.addEventListener('contextmenu', (e) => e.preventDefault());
  // Se o espaço do tabuleiro mudar (rodapé cresceu, celular girou), reenquadra, a menos que o jogador já tenha ajustado a vista.
  if (window.ResizeObserver) new ResizeObserver(() => { if (!st.vistaManual) enquadrar(); }).observe(svg);

  // ---------- animação: corrente andando nos fios e hélices girando ----------
  st.fluxo = new Map();
  let tAnt = 0;
  let acumulado = 0;
  function quadro(t) {
    const dt = Math.min(0.05, (t - tAnt) / 1000 || 0);
    tAnt = t;
    // relógio da simulação: só anda quando há peça que depende do tempo (capacitor, botão que quica)
    if (svg.isConnected && svg.clientWidth && !st.pausado && st.circ && !gestoMexeNoCircuito() && temTempo(st.circ)) {
      acumulado += dt;
      let n = 0;
      while (acumulado >= DT && n < 2) { acumulado -= DT; n++; recalcular('tempo', true); }
      if (acumulado > DT * 2) acumulado = 0;
    }
    if (svg.isConnected && svg.clientWidth) {
      if (!poucoMovimento) {
        for (const [id, e] of elFio) {
          if (!e.vel) continue;
          e.off -= e.vel * dt;
          st.fluxo.set(id, e.off);
          e.fluxo.setAttribute('stroke-dashoffset', e.off.toFixed(1));
        }
      }
      for (const [, el] of elPeca) {
        if (el.dataset.oscila) {
          // braço do relé batendo entre NF e NA
          el.querySelector('.braco')?.setAttribute('transform', `rotate(${Math.floor(t / 45) % 2 ? 29 : -29} 48 10)`);
          continue;
        }
        const giro = Number(el.dataset.giro || 0);
        if (!giro) continue;
        const a = (Number(el.dataset.ang || 0) + giro * 900 * dt) % 360;
        el.dataset.ang = a;
        if (!poucoMovimento) el.querySelector('.helice')?.setAttribute('transform', `rotate(${a.toFixed(1)})`);
      }
    }
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);

  // arrastar peça na bancada mexe na geometria: o relógio espera o gesto acabar
  function gestoMexeNoCircuito() { return gesto?.tipo === 'peca' && gesto.moveu && st.livre; }

  // ---------- API ----------
  return {
    carregar(circ, { livre = false, foco = [], viraveis = [], mostrarPico = false } = {}) {
      cFx.querySelector('.dedo')?.remove();
      st.viraveis = new Set(viraveis);
      st.passo = null;
      st.pausado = false;
      acumulado = 0;
      st.mostrarPico = mostrarPico;
      for (const t of st.queimas.values()) clearTimeout(t);
      st.queimas.clear();
      gesto = null; pinca = null; ponteiros.clear();
      st.circ = JSON.parse(JSON.stringify(circ));
      for (const p of st.circ.pecas) { p.props ??= {}; p.estado ??= {}; p.rot ??= 0; }
      Object.assign(st, {
        livre, foco: new Set(foco), selFio: null, selPeca: null, armado: null,
        hist: [], futuro: [], emCurto: false, quenteAvisado: false, niveis: {}, nFio: st.circ.fios.length,
      });
      st.fluxo.clear();
      desenhar();
      enquadrar();
      recalcular('carga');
    },
    circuito: () => st.circ,
    resultado: () => st.res,
    recalcular,
    enquadrar,
    desfazer,
    refazer,
    podeDesfazer: () => st.hist.length > 0,
    podeRefazer: () => st.futuro.length > 0,
    definirEntradas(quando, { mudo = false } = {}) {
      let mudou = false;
      for (const [id, v] of Object.entries(quando ?? {})) {
        const p = peca(id);
        if (!p) continue;
        const antes = JSON.stringify(p.estado);
        definirEntrada(p, v);
        if (JSON.stringify(p.estado) !== antes) mudou = true;
      }
      if (mudou && !mudo) som.chave(true);
      recalcular('entrada');
    },
    silenciar() { continuo('motor', false); continuo('buzzer', false); continuo('zumbido', false); },
    // Para o relógio da simulação (tela de vitória, volta ao mapa). carregar() e reiniciar() soltam de novo.
    pausar() { st.pausado = true; this.silenciar(); },
    tempo: () => st.circ?.t ?? 0,
    abortarGestos: abortarTudo,
    // Volta tudo ao repouso (entradas soltas, relés desarmados) sem mexer nos fios. Usado antes de um teste em sequência.
    reiniciar() {
      for (const p of st.circ.pecas) {
        const tipo = MODELOS[p.tipo].entrada;
        p.estado = tipo === 'bool' ? { fechada: false } : tipo === 'ab' ? { pos: 'a' } : tipo === 'n3' ? { pos: 0 } : {};
      }
      st.circ.t = 0;
      st.pausado = false;
      recalcular('carga');
    },
    fioSelecionado: () => st.selFio,
    apagarFioSelecionado() { if (st.selFio) removerFio(st.selFio); },
    destacarFoco(forte) { svg.classList.toggle('dica-extra', forte); },
    mostrarPasso(passo) { st.passo = passo ?? null; marcarPinos(); },
    // Multímetro: liga, desliga ou só consulta (sem argumento).
    medir(ligado) { if (ligado !== undefined) { medindo = !!ligado; medidas(); } return medindo; },
    // Primeira fase: um "dedo" percorre o caminho do fio, de um pino ao outro, até o jogador tocar na mesa.
    demonstrar(de, para) {
      const a = pino(de), b = pino(para);
      cFx.querySelector('.dedo')?.remove();
      if (!a || !b) return;
      cFx.insertAdjacentHTML('beforeend', `<g class="dedo"><circle class="halo" r="17"/><circle class="miolo" r="7"/>
        <animateMotion dur="2.4s" repeatCount="indefinite" calcMode="linear" keyPoints="0;0;1;1" keyTimes="0;0.18;0.78;1" path="${caminho(a, b).d}"/>
        <animate attributeName="opacity" dur="2.4s" repeatCount="indefinite" values="0;1;1;0" keyTimes="0;0.1;0.8;1"/></g>`);
    },
    // Grava o programa de um ESP32 (vindo do painel de regras ou da dica) e simula de novo.
    programar(id, regras) {
      registrar();
      definirPrograma(st.circ, id, regras);
      som.encaixe();
      recalcular('programa');
    },
    // "Fazer por mim": executa o passo da dica como se o jogador tivesse feito o gesto.
    executarPasso(passo) {
      if (!passo) return;
      if (passo.tipo === 'ligar') ligar(passo.de, passo.para);
      else if (passo.tipo === 'remover') removerFio(passo.fio);
      else if (passo.tipo === 'virar') { const p = peca(passo.peca); if (p) tocarPeca(p); }
      else if (passo.tipo === 'programa') this.programar(passo.peca, passo.regras);
    },

    // Modo Bancada
    adicionarPeca(tipo) {
      registrar();
      const r = caixa();
      const c = paraMundo(r.left + r.width / 2, r.top + r.height / 2);
      let i = 1;
      while (peca(tipo + i)) i++;
      const nova = { id: tipo + i, tipo, x: 0, y: 0, rot: 0, props: { ...PADRAO[tipo] }, estado: {} };
      // procura, do centro da tela para fora, o primeiro lugar em que a peça não cai em cima de outra
      const [nw, nh] = meiaExtensao(nova);
      const livre = (x, y) => st.circ.pecas.every((p) => {
        const [w, h] = meiaExtensao(p);
        return Math.abs(p.x - x) >= w + nw + 14 || Math.abs(p.y - y) >= h + nh + 24;
      });
      const cands = [];
      for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) cands.push([dx * 60, dy * 60]);
      cands.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
      const [ox, oy] = cands.find(([dx, dy]) => livre(c.x + dx, c.y + dy)) ?? [0, 0];
      nova.x = Math.round((c.x + ox) / 10) * 10;
      nova.y = Math.round((c.y + oy) / 10) * 10;
      st.circ.pecas.push(nova);
      st.selPeca = nova.id;
      desenhar();
      const tela = paraTela(nova.x, nova.y);
      if (tela.x < r.left + 50 || tela.x > r.right - 50 || tela.y < r.top + 50 || tela.y > r.bottom - 50) enquadrar();
      som.encaixe();
      cb.aoSelecionar?.(nova);
      recalcular('peca');
    },
    removerSelecionada() {
      if (!st.selPeca) return;
      registrar();
      const id = st.selPeca;
      st.circ.pecas = st.circ.pecas.filter((p) => p.id !== id);
      st.circ.fios = st.circ.fios.filter((f) => !f.de.startsWith(id + '.') && !f.para.startsWith(id + '.'));
      st.selPeca = null;
      desenhar();
      som.soltar();
      cb.aoSelecionar?.(null);
      recalcular('peca');
    },
    girarSelecionada() {
      const p = peca(st.selPeca);
      if (!p) return;
      registrar();
      p.rot = ((p.rot ?? 0) + 90) % 360;
      desenhar();
      som.toque();
      recalcular('peca');
    },
    alternarValor() {
      const p = peca(st.selPeca);
      if (!p) return;
      registrar();
      if (p.tipo === 'fonte') p.props.v = (p.props.v ?? 5) === 5 ? 12 : 5;
      else if (['lampada', 'motor', 'rele'].includes(p.tipo)) { p.props.vn = (p.props.vn ?? 5) === 5 ? 12 : 5; p.estado.queimado = false; }
      else if (p.tipo === 'botao') p.props.nf = !p.props.nf;
      else if (p.tipo === 'capacitor') {
        const ordem = [10, 47, 100, 470, 1000];
        p.props.c = ordem[(ordem.indexOf(p.props.c ?? 100) + 1) % ordem.length];
        delete p.estado.vc;
      }
      else if (p.tipo === 'inversor') { p.props.schmitt = !p.props.schmitt; delete p.estado.y; }
      else if (p.tipo === 'porta') {
        const ordem = ['e', 'ou', 'nand', 'nor', 'xor'];
        p.props.tipo = ordem[(ordem.indexOf(p.props.tipo ?? 'e') + 1) % ordem.length];
        delete p.estado.y;
      }
      else if (p.tipo === 'trilha') {
        // sem energia → +5 V → +12 V → GND → sem energia
        const pr = p.props;
        if (pr.terra) { delete pr.terra; }
        else if (pr.v === undefined) pr.v = 5;
        else if (pr.v === 5) pr.v = 12;
        else { delete pr.v; pr.terra = true; }
      }
      else if (p.tipo === 'diodo') virarPeca(st.circ, p.id);
      else if (p.tipo === 'resistor') p.props.r = VALORES_R[(VALORES_R.indexOf(p.props.r) + 1) % VALORES_R.length];
      else if (p.tipo === 'led') { p.props.cor = CORES_LED[(CORES_LED.indexOf(p.props.cor) + 1) % CORES_LED.length]; p.estado.queimado = false; }
      else return;
      desenhar();
      som.toque();
      cb.aoSelecionar?.(p);
      recalcular('peca');
    },
    limpar() {
      if (!st.circ.pecas.length) return;
      registrar();
      st.circ = { pecas: [], fios: [] };
      st.selPeca = st.selFio = null;
      desenhar();
      som.soltar();
      cb.aoSelecionar?.(null);
      recalcular('peca');
    },
  };
}
