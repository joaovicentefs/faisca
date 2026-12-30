// Simulador de circuito em corrente contínua por análise nodal.
// Entrada: { pecas:[{id,tipo,props,estado}], fios:[{id,de:'peca.pino',para:'peca.pino'}] }
// Saída: tensões por pino, corrente por fio, observação por peça e lista de falhas.
// Função pura e determinística: mesma entrada, mesma saída.
import { resolverLinear } from './solver.js';
import { MODELOS, pinosDe, DT } from './modelos.js';

export { DT };

const G_FIO = 20;      // fio: 0,05 Ω
const G_MIN = 1e-7;    // fuga mínima para nós soltos não deixarem a matriz singular

export function simular(circ, { injetar = null } = {}) {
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
    m.elementos(p).forEach((e, n) => {
      // Bobina no instante em que a corrente é cortada: age como fonte de corrente que insiste em circular.
      if (n === 0 && injetar && p.id in injetar) e = { t: 'I', a: e.a, b: e.b, i: injetar[p.id] };
      const el = { ...e, dono: p.id };
      // '#' é o terra da placa: trilhas alimentadas e blocos lógicos usam esse nó comum.
      const nó = (pino) => no(pino === '#' ? '#terra' : p.id + '.' + pino);
      if (e.t === 'V') { el.p = nó(e.p); el.n = nó(e.n); }
      else if (e.t === 'D') { el.a = nó(e.a); el.k = nó(e.k); }
      else { el.a = nó(e.a); el.b = nó(e.b); }
      elems.push(el);
      lista.push(el);
    });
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
  // Referência de tensão: o terra da placa, se existir; senão o negativo da primeira fonte.
  const terra = idx.get('#terra');
  const ref = terra !== undefined ? terra : fontes.length ? fontes[0].n : 0;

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
    else if (e.t === 'I') { /* corrente imposta: já está em e.i */ }
    else if (e.t === 'V') e.i = desarmadas.has(e.dono) ? 0 : (e.v - (x[e.p] - x[e.n])) / e.r;
    else e.i = est[k] ? (x[e.a] - x[e.k] - e.vf) / e.rd : 0;
  });

  // Quais nós estão ligados (por algum caminho condutor) a uma fonte funcionando?
  const pai = Array.from({ length: n }, (_, i) => i);
  const achar = (i) => { while (pai[i] !== i) { pai[i] = pai[pai[i]]; i = pai[i]; } return i; };
  const unir = (a, b) => { pai[achar(a)] = achar(b); };
  elems.forEach((e, k) => {
    if ((e.t === 'R' && e.g > 1e-5) || e.t === 'I') unir(e.a, e.b);
    else if (e.t === 'D' && est[k]) unir(e.a, e.k);
  });
  const vivos = new Set();
  for (const e of fontes) {
    if (desarmadas.has(e.dono)) continue;
    vivos.add(achar(e.p));
    vivos.add(achar(e.n));
  }

  const res = { v: {}, vivo: {}, fios: {}, pecas: {}, falhas: [], vmax: 5 };
  if (fontes.length) res.vmax = Math.max(5, ...fontes.map((e) => e.v));
  for (const [refPino, i] of idx) {
    res.v[refPino] = x[i];
    res.vivo[refPino] = vivos.has(achar(i));
  }
  if (terra !== undefined) for (const refPino of Object.keys(res.v)) res.v[refPino] -= x[terra];
  for (const e of elems) if (e.fio) res.fios[e.fio] = { i: e.i, curto: fiosCurto.has(e.fio) };

  for (const p of circ.pecas) {
    const V = {};
    for (const pino of pinosDe(p)) V[pino] = x[idx.get(p.id + '.' + pino)];
    const I = porPeca.get(p.id).map((e) => e.i);
    const Viv = {};
    for (const pino of pinosDe(p)) Viv[pino] = res.vivo[p.id + '.' + pino];
    const obs = MODELOS[p.tipo].observar(p, V, I, Viv);
    if (desarmadas.has(p.id)) {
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
      else if (e.t === 'I') { b[e.a] -= e.i; b[e.b] += e.i; }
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

const V_PICO = 50;   // acima disso, o pico da bobina é tratado como falha

// Simula até o circuito parar de mudar: relés armam e soltam, e a simulação se repete.
// Altera o estado interno das peças (relé armado, corrente anterior da bobina) e devolve
// o resultado final com a lista de eventos (cliques, oscilação, pico de tensão).
export function assentar(circ) {
  const res = assentarNucleo(circ);
  // PWM: resolve de novo com as saídas parciais em nível baixo e mistura as duas fases pelo tempo ligado.
  const duties = circ.pecas.flatMap((p) => MODELOS[p.tipo].dutyParcial?.(p) ?? []);
  if (duties.length) {
    const d = duties.reduce((s, x) => s + x, 0) / duties.length;
    const baixa = { pecas: circ.pecas.map((p) => ({ ...p, estado: { ...p.estado, fase: 'baixa' } })), fios: circ.fios, t: circ.t };
    const rb = assentarNucleo(baixa);
    for (const p of circ.pecas) {
      const misturar = MODELOS[p.tipo].misturar;
      if (misturar && rb.pecas[p.id]) Object.assign(res.pecas[p.id], misturar(res.pecas[p.id], rb.pecas[p.id], d));
    }
    res.pwm = d;
  }
  // Módulos de dados: o que a tela mostra, a matriz desenha e o MP3 toca vem do programa do ESP32.
  const esp = circ.pecas.find((p) => p.tipo === 'esp32');
  for (const p of circ.pecas) {
    const barra = MODELOS[p.tipo].barra;
    const obs = res.pecas[p.id];
    if (!barra || obs.nivel !== 'on') continue;
    const conteudo = esp && res.pecas[esp.id].out?.[barra];
    if (typeof conteudo !== 'string') { obs.nivel = 'off'; continue; }
    const [tipo, valor] = conteudo.split(':');
    obs.conteudo = conteudo;
    obs.nivel = tipo === 'texto' ? 'texto' : tipo === 'mostra' ? 'numero' : tipo === 'desenho' ? valor : 't' + valor;
    if (tipo === 'mostra') obs.valor = res.pecas[esp.id].leituras?.[valor]?.a ?? 0;
  }
  return res;
}

function assentarNucleo(circ) {
  const eventos = [];
  const trocas = {};
  const ultima = {};   // última corrente não nula de cada bobina, para saber o sentido do pico
  let res;
  for (const p of circ.pecas) if (p.estado?.oscila) p.estado.oscila = false;
  let instavel = null;
  for (let it = 0; it < 64 && !instavel; it++) {
    res = simular(circ);
    let mudou = false;
    let umaPorta = false;
    for (const p of circ.pecas) {
      const m = MODELOS[p.tipo];
      if (m.indutivo && Math.abs(res.pecas[p.id].i) > 0.001) ultima[p.id] = res.pecas[p.id].i;
      // Portas trocam uma de cada vez (como no chip de verdade, nunca exatamente juntas): é isso que deixa
      // duas portas cruzadas escolherem um lado e guardarem um bit. Flip-flops capturam todos no mesmo instante.
      if (m.umPorVez && umaPorta) continue;
      const novo = m.evoluir?.(p, res.pecas[p.id]);
      if (!novo) continue;
      if (m.umPorVez) umaPorta = true;
      Object.assign(p.estado, novo);
      trocas[p.id] = (trocas[p.id] ?? 0) + 1;
      mudou = true;
      // porta realimentada sem atraso nenhum: nunca assenta
      if (m.umPorVez && trocas[p.id] >= 8) instavel = p.id;
    }
    if (!mudou) break;
  }
  for (const [id, n] of Object.entries(trocas)) {
    const p = circ.pecas.find((q) => q.id === id);
    if (n >= 6 && p.tipo === 'rele') {
      // o relé corta a própria bobina: fica vibrando (é a campainha de relé)
      p.estado.oscila = true;
      p.estado.ativo = true;
      eventos.push({ tipo: 'oscila', peca: id });
    } else if (p.tipo === 'rele') eventos.push({ tipo: 'clique', peca: id, ativo: !!p.estado.ativo });
  }
  if (Object.keys(trocas).length) res = simular(circ);
  if (instavel) res.falhas.push({ tipo: 'instavel', peca: instavel });

  // Pico indutivo: a corrente da bobina foi cortada. Para onde ela vai?
  for (const p of circ.pecas) {
    if (!MODELOS[p.tipo].indutivo) continue;
    const obs = res.pecas[p.id];
    const antes = p.estado.oscila ? Math.sign(ultima[p.id] ?? 1) * obs.inom : (p.estado.iAnt ?? 0);
    const agora = p.estado.oscila ? 0 : obs.i;
    if (Math.abs(antes) > 0.005 && Math.abs(agora) < Math.abs(antes) * 0.1) {
      const aux = simular(circ, { injetar: { [p.id]: antes } });
      const [pa, pb] = MODELOS[p.tipo].indutivo;
      const v = Math.abs(aux.v[`${p.id}.${pa}`] - aux.v[`${p.id}.${pb}`]);
      if (v > V_PICO) {
        eventos.push({ tipo: 'pico', peca: p.id });
        res.falhas.push({ tipo: 'pico', peca: p.id });
      }
    }
    p.estado.iAnt = p.estado.oscila ? 0 : obs.i;
  }
  res.eventos = eventos;
  res.t = circ.t ?? 0;
  for (const p of circ.pecas) if (MODELOS[p.tipo].saida) res.pecas[p.id].pisca = piscando(p, res.t);
  return res;
}

// Uma saída está piscando quando trocou de estado pelo menos 3 vezes nos últimos 5 segundos,
// num ritmo que dá para ver (tremer a cada tique não conta).
const piscando = (p, t) => {
  const m = p.estado?.mud;
  if (!m || m.length < 3) return false;
  const [a, b, c] = m.slice(-3);
  // ainda no ritmo: a última troca não pode ser muito mais antiga que o intervalo entre as anteriores
  return t - a <= 5 && c - a >= 0.3 && t - c <= Math.max(1, 1.5 * (c - b));
};

// Avança o relógio em um tique (DT segundos): resolve o circuito, grava a nova carga dos capacitores
// e anota quando cada saída troca de estado. É o que dá vida a capacitor, pisca-pisca e botão que quica.
export function avancar(circ) {
  const res = assentar(circ);
  const t = (circ.t ?? 0) + DT;
  circ.t = t;
  for (const p of circ.pecas) {
    const m = MODELOS[p.tipo];
    const novo = m.aoTique?.(p, res.pecas[p.id]);
    if (novo) {
      for (const [k, v] of Object.entries(novo)) {
        if (v === undefined) delete p.estado[k]; else p.estado[k] = v;
      }
    }
    if (m.saida) {
      const ligada = m.porValor ? res.pecas[p.id].nivel : res.pecas[p.id].nivel !== 'off';
      if (p.estado.ult !== undefined && ligada !== p.estado.ult) p.estado.mud = [...(p.estado.mud ?? []).slice(-3), t];
      p.estado.ult = ligada;
      res.pecas[p.id].pisca = piscando(p, t);
    }
  }
  res.t = t;
  return res;
}

export function temTempo(circ) {
  return circ.pecas.some((p) => MODELOS[p.tipo].temporal?.(p));
}
