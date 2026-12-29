// Validação de fase por cenários, como uma tabela-verdade ao vivo:
// para cada linha, ajusta as entradas, simula e compara as saídas esperadas.
import { assentar, avancar, DT } from './sim.js';
import { definirEntrada, lerEntrada, pinosDe } from './modelos.js';

export function clonar(circ) {
  return {
    pecas: circ.pecas.map((p) => ({ ...p, props: { ...p.props }, estado: { ...p.estado } })),
    fios: circ.fios.map((f) => ({ ...f })),
  };
}

// Vira uma peça de dois pinos (diodo) no lugar: ela gira 180° e os fios continuam nos mesmos furos.
export function virarPeca(circ, id) {
  const p = circ.pecas.find((q) => q.id === id);
  const [x, y] = pinosDe(p);
  p.rot = ((p.rot ?? 0) + 180) % 360;
  const troca = (ref) => (ref === `${id}.${x}` ? `${id}.${y}` : ref === `${id}.${y}` ? `${id}.${x}` : ref);
  for (const f of circ.fios) { f.de = troca(f.de); f.para = troca(f.para); }
}

// Monta o circuito inicial de uma fase a partir da descrição declarativa.
export function circuitoDaFase(fase) {
  let n = 0;
  return {
    pecas: fase.pecas.map((p) => ({
      id: p.id, tipo: p.tipo, x: p.x, y: p.y, rot: p.rot ?? 0,
      rotulo: p.rotulo, sigla: p.sigla, props: { ...p.props }, estado: { ...p.estado },
    })),
    fios: (fase.fios ?? []).map((f) => ({ id: 'f' + ++n, de: f.de, para: f.para, fixo: !!f.fixo })),
  };
}

export function mesmoFio(f, de, para) {
  return (f.de === de && f.para === para) || (f.de === para && f.para === de);
}

// Aplica { remover:[[de,para]], ligar:[[de,para]] } sobre um circuito (usado pela solução e pelas armadilhas).
export function aplicarPassos(circ, passos) {
  const c = clonar(circ);
  for (const [de, para] of passos.remover ?? []) {
    const i = c.fios.findIndex((f) => mesmoFio(f, de, para));
    if (i < 0) throw new Error(`Não existe fio ${de} ↔ ${para} para remover`);
    if (c.fios[i].fixo) throw new Error(`Fio ${de} ↔ ${para} é fixo`);
    c.fios.splice(i, 1);
  }
  let n = c.fios.length;
  for (const [de, para] of passos.ligar ?? []) c.fios.push({ id: 's' + ++n, de, para });
  for (const id of passos.virar ?? []) virarPeca(c, id);
  // programa do ESP32: { idDaPeca: [regras] }
  for (const [id, regras] of Object.entries(passos.programa ?? {})) definirPrograma(c, id, regras);
  return c;
}

// Troca o programa de um ESP32 e zera o que ele lembrava (saídas, leituras anteriores, relógio).
export function definirPrograma(circ, id, regras) {
  const p = circ.pecas.find((q) => q.id === id);
  if (!p) throw new Error(`Não existe a peça ${id} para programar`);
  p.props = { ...p.props, regras: regras.map((r) => ({ ...r })) };
  p.estado = {};
}
export const mesmoPrograma = (a = [], b = []) => JSON.stringify(a.map(limpa)) === JSON.stringify(b.map(limpa));
const limpa = (r) => ({ se: r.se ?? 'sempre', pino: r.pino, entao: r.entao, senao: (r.se ?? 'sempre') === 'sempre' || String(r.se).includes(':borda') ? undefined : (r.senao ?? 'desliga') });

// Uma saída confere com o esperado? ('horario' e 'anti' olham o sentido do motor.)
export function confere(obs, esperado) {
  if (esperado === 'horario' || esperado === 'anti') return obs?.sentido === esperado;
  if (esperado === 'pisca') return !!obs?.pisca;
  if (esperado === 'vivo') return !!obs?.nivel && obs.nivel !== 'off';   // aceso ou fraco: ainda tem luz
  // quem está piscando não vale como "aceso" nem como "apagado", mesmo que o instante da medida coincida
  return obs?.nivel === esperado && !obs?.pisca;
}

// Cópia do circuito como se tivesse acabado de ser montado: peças novas, relés soltos, entradas em repouso.
export function emRepouso(circ, fase) {
  const c = clonar(circ);
  for (const p of c.pecas) {
    // repouso: sobra só a posição das entradas; relés, transistores, portas e memórias voltam ao zero
    p.estado = Object.fromEntries(Object.entries(p.estado ?? {}).filter(([k]) => k === 'fechada' || k === 'pos'));
    if (fase?.sequencia && (fase.entradas ?? []).includes(p.id)) {
      definirEntrada(p, fase.pecas.find((q) => q.id === p.id)?.estado?.pos === 'b' ? 'b' : false);
    }
  }
  return c;
}

// O pico da bobina só conta como falha depois que o diodo de roda-livre foi apresentado
// (fase 8 do capítulo 2 em diante). Antes disso o jogo não cobra o que ainda não ensinou.
export function picoVale(fase) {
  return fase?.exigeDiodo ?? (fase?.cap ?? 0) > 2;
}
export function falhasQueValem(falhas, fase) {
  return picoVale(fase) ? falhas : falhas.filter((f) => f.tipo !== 'pico');
}

function medir(c, teste, fase) {
  for (const p of c.pecas) if (teste.quando && p.id in teste.quando) definirEntrada(p, teste.quando[p.id]);
  let r = assentar(c);
  // passo com espera: o relógio anda "aguarde" segundos antes de conferir as saídas
  if (teste.aguarde) for (let n = Math.round(teste.aguarde / DT); n > 0; n--) r = avancar(c);
  r.falhas = falhasQueValem(r.falhas, fase);
  const obtido = {};
  let ok = r.falhas.length === 0;
  for (const [id, esperado] of Object.entries(teste.espera)) {
    obtido[id] = r.pecas[id]?.sentido ?? r.pecas[id]?.nivel;
    if (!confere(r.pecas[id], esperado)) ok = false;
  }
  return { ok, obtido, falhas: r.falhas };
}

export function avaliarLinha(circ, teste, fase) {
  return medir(emRepouso(circ), teste, fase);
}

// Entradas acumuladas em cada passo de uma sequência (cada passo só diz o que muda).
export function entradasPorPasso(fase) {
  const atual = {};
  for (const id of fase.entradas ?? []) {
    const p = fase.pecas.find((q) => q.id === id);
    atual[id] = MODELOS_ENTRADA_AB.has(p.tipo) ? 'a' : p.tipo === 'pot' ? 0 : false;
  }
  return fase.sequencia.map((passo) => ({ ...Object.assign(atual, passo.quando) }));
}
const MODELOS_ENTRADA_AB = new Set(['comutadora']);

// Avalia a fase. Tabela comum: cada linha parte do circuito em repouso, e vale a tabela que mais combina.
// Sequência: os passos rodam em ordem no mesmo circuito, porque relés guardam estado.
export function avaliar(fase, circ, { leve = false } = {}) {
  // leve: só diz qual é a tabela, sem simular (usado a cada quadro nas fases com relógio)
  if (fase.sequencia && leve) return { indice: 0, tabela: fase.sequencia, sequencial: true };
  if (fase.sequencia) {
    const c = emRepouso(circ, fase);
    assentar(c);
    const linhas = fase.sequencia.map((passo) => medir(c, passo, fase));
    const acertos = linhas.filter((l) => l.ok).length;
    return { indice: 0, tabela: fase.sequencia, linhas, acertos, ok: acertos === linhas.length, sequencial: true };
  }
  const tabelas = [fase.testes, ...(fase.alternativas ?? [])];
  let melhor = null;
  tabelas.forEach((tabela, indice) => {
    const linhas = tabela.map((t) => avaliarLinha(circ, t, fase));
    const acertos = linhas.filter((l) => l.ok).length;
    if (!melhor || acertos > melhor.acertos) {
      melhor = { indice, tabela, linhas, acertos, ok: acertos === tabela.length };
    }
  });
  return melhor;
}

// Índice da linha da tabela que corresponde ao estado atual das entradas (ou -1).
export function linhaAtual(tabela, circ) {
  const atual = {};
  for (const p of circ.pecas) {
    const v = lerEntrada(p);
    if (v !== undefined) atual[p.id] = v;
  }
  return tabela.findIndex((t) => Object.entries(t.quando ?? {}).every(([id, v]) => atual[id] === v));
}

// Próximo passo que falta para chegar a uma solução de referência (a mais parecida com o que já está montado).
// Devolve { tipo:'remover', fio } | { tipo:'virar', peca } | { tipo:'ligar', de, para } | null.
export function proximoPasso(fase, circ) {
  const tem = (de, para) => circ.fios.some((f) => mesmoFio(f, de, para));
  const solucoes = [fase.solucao, ...(fase.solucoesAlt ?? [])];
  const feitos = (s) => (s.ligar ?? []).filter(([a, b]) => tem(a, b)).length;
  const sol = solucoes.reduce((m, s) => (feitos(s) > feitos(m) ? s : m));
  for (const [de, para] of sol.remover ?? []) {
    const fio = circ.fios.find((f) => !f.fixo && mesmoFio(f, de, para));
    if (fio) return { tipo: 'remover', fio: fio.id };
  }
  for (const id of sol.virar ?? []) {
    const agora = circ.pecas.find((p) => p.id === id);
    const inicial = fase.pecas.find((p) => p.id === id);
    if ((agora?.rot ?? 0) === (inicial?.rot ?? 0)) return { tipo: 'virar', peca: id };
  }
  for (const [de, para] of sol.ligar ?? []) if (!tem(de, para)) return { tipo: 'ligar', de, para };
  for (const [id, regras] of Object.entries(sol.programa ?? {})) {
    if (!mesmoPrograma(circ.pecas.find((p) => p.id === id)?.props?.regras, regras)) return { tipo: 'programa', peca: id, regras };
  }
  // tudo que a solução pede já está lá: se ainda não passa, sobra algum fio a mais
  const pedidos = [...(fase.fios ?? []).map((f) => [f.de, f.para]), ...(sol.ligar ?? [])];
  const sobra = circ.fios.find((f) => !f.fixo && !pedidos.some(([a, b]) => mesmoFio(f, a, b)));
  return sobra ? { tipo: 'remover', fio: sobra.id } : null;
}
