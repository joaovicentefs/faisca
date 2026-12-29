// Simulador de circuito em corrente contínua por análise nodal.
// Entrada: { pecas:[{id,tipo,props,estado}], fios:[{id,de:'peca.pino',para:'peca.pino'}] }
// Saída: tensões por pino, corrente por fio, observação por peça e lista de falhas.
// Função pura e determinística: mesma entrada, mesma saída.
import { resolverLinear } from './solver.js';
import { MODELOS, pinosDe } from './modelos.js';

const G_FIO = 20;      // fio: 0,05 Ω
const G_MIN = 1e-7;    // fuga mínima para nós soltos não deixarem a matriz singular

export function simular(circ) {
  const idx = new Map();
  const no = (ref) => {
    let i = idx.get(ref);
    if (i === undefined) { i = idx.size; idx.set(ref, i); }
    return i;
  };

  const elems = [];
  const porPeca = new Map();
  for (const p of circ.pecas) {
    const m = MODELOS[p.tipo];
    if (!m) throw new Error('Peça desconhecida: ' + p.tipo);
    for (const pino of pinosDe(p)) no(p.id + '.' + pino);
    const lista = [];
    for (const e of m.elementos(p)) {
      const el = { ...e, dono: p.id };
      if (e.t === 'V') { el.p = no(p.id + '.' + e.p); el.n = no(p.id + '.' + e.n); }
      else if (e.t === 'D') { el.a = no(p.id + '.' + e.a); el.k = no(p.id + '.' + e.k); }
      else { el.a = no(p.id + '.' + e.a); el.b = no(p.id + '.' + e.b); }
      elems.push(el);
      lista.push(el);
    }
    porPeca.set(p.id, lista);
  }
  for (const f of circ.fios) {
    if (!idx.has(f.de) || !idx.has(f.para)) throw new Error(`Fio ${f.id} aponta para pino inexistente`);
    elems.push({ t: 'R', a: idx.get(f.de), b: idx.get(f.para), g: G_FIO, fio: f.id });
  }

  const n = idx.size;
  const fontes = elems.filter((e) => e.t === 'V');
  const vazio = { v: {}, fios: {}, pecas: {}, falhas: [], vmax: 5 };
  if (n === 0) return vazio;
  const ref = fontes.length ? fontes[0].n : 0;

  const desarmadas = new Set();
  const fiosCurto = new Set();
  let x, est;

  for (let rodada = 0; rodada <= fontes.length; rodada++) {
    ({ x, est } = resolver(n, elems, ref, desarmadas));
    let novo = false;
    for (const e of fontes) {
      if (desarmadas.has(e.dono)) continue;
      const i = (e.v - (x[e.p] - x[e.n])) / e.r;
      if (i > e.imax) {
        desarmadas.add(e.dono);
        novo = true;
        for (const w of elems) {
          if (w.fio && Math.abs((x[w.a] - x[w.b]) * w.g) > e.imax * 0.8) fiosCurto.add(w.fio);
        }
      }
    }
    if (!novo) break;
  }

  // Correntes por elemento
  elems.forEach((e, k) => {
    if (e.t === 'R') e.i = (x[e.a] - x[e.b]) * e.g;
    else if (e.t === 'V') e.i = desarmadas.has(e.dono) ? 0 : (e.v - (x[e.p] - x[e.n])) / e.r;
    else e.i = est[k] ? (x[e.a] - x[e.k] - e.vf) / e.rd : 0;
  });

  // Quais nós estão ligados (por algum caminho condutor) a uma fonte funcionando?
  const pai = Array.from({ length: n }, (_, i) => i);
  const achar = (i) => { while (pai[i] !== i) { pai[i] = pai[pai[i]]; i = pai[i]; } return i; };
  const unir = (a, b) => { pai[achar(a)] = achar(b); };
  elems.forEach((e, k) => {
    if (e.t === 'R' && e.g > 1e-5) unir(e.a, e.b);
    else if (e.t === 'D' && est[k]) unir(e.a, e.k);
  });
  const vivos = new Set();
  for (const e of fontes) {
    if (desarmadas.has(e.dono)) continue;
    vivos.add(achar(e.p));
    vivos.add(achar(e.n));
  }

  const res = { v: {}, vivo: {}, fios: {}, pecas: {}, falhas: [], vmax: 5 };
  if (fontes.length) res.vmax = Math.max(...fontes.map((e) => e.v));
  for (const [refPino, i] of idx) {
    res.v[refPino] = x[i];
    res.vivo[refPino] = vivos.has(achar(i));
  }
  for (const e of elems) if (e.fio) res.fios[e.fio] = { i: e.i, curto: fiosCurto.has(e.fio) };

  for (const p of circ.pecas) {
    const V = {};
    for (const pino of pinosDe(p)) V[pino] = x[idx.get(p.id + '.' + pino)];
    const I = porPeca.get(p.id).map((e) => e.i);
    const obs = MODELOS[p.tipo].observar(p, V, I);
    if (p.tipo === 'fonte' && desarmadas.has(p.id)) {
      obs.desarmada = true;
      obs.nivel = 'off';
      res.falhas.push({ tipo: 'curto', peca: p.id, fios: [...fiosCurto] });
    }
    if (obs.falha) res.falhas.push({ tipo: obs.falha, peca: p.id });
    res.pecas[p.id] = obs;
  }
  return res;
}

function resolver(n, elems, ref, desarmadas) {
  const est = elems.map(() => false);   // estado dos diodos: começam cortados
  let x = new Float64Array(n);
  for (let it = 0; it < 60; it++) {
    const A = Array.from({ length: n }, () => new Float64Array(n));
    const b = new Float64Array(n);
    const g2 = (a, c, g) => { A[a][a] += g; A[c][c] += g; A[a][c] -= g; A[c][a] -= g; };
    for (let i = 0; i < n; i++) A[i][i] += G_MIN;
    elems.forEach((e, k) => {
      if (e.t === 'R') g2(e.a, e.b, e.g);
      else if (e.t === 'V') {
        if (desarmadas.has(e.dono)) return;
        const g = 1 / e.r;
        g2(e.p, e.n, g);
        b[e.p] += e.v * g;
        b[e.n] -= e.v * g;
      } else if (est[k]) {
        const g = 1 / e.rd;
        g2(e.a, e.k, g);
        b[e.a] += e.vf * g;
        b[e.k] -= e.vf * g;
      }
    });
    for (let k = 0; k < n; k++) { A[ref][k] = 0; A[k][ref] = 0; }
    A[ref][ref] = 1;
    b[ref] = 0;
    x = resolverLinear(A, b);

    let mudou = false;
    elems.forEach((e, k) => {
      if (e.t !== 'D') return;
      const vd = x[e.a] - x[e.k];
      if (!est[k] && vd > e.vf + 1e-6) { est[k] = true; mudou = true; }
      else if (est[k] && (vd - e.vf) / e.rd < -1e-9) { est[k] = false; mudou = true; }
    });
    if (!mudou) break;
  }
  return { x, est };
}
