// Validação de fase por cenários, como uma tabela-verdade ao vivo:
// para cada linha, ajusta as entradas, simula e compara as saídas esperadas.
import { simular } from './sim.js';
import { definirEntrada, lerEntrada } from './modelos.js';

export function clonar(circ) {
  return {
    pecas: circ.pecas.map((p) => ({ ...p, props: { ...p.props }, estado: { ...p.estado } })),
    fios: circ.fios.map((f) => ({ ...f })),
  };
}

// Monta o circuito inicial de uma fase a partir da descrição declarativa.
export function circuitoDaFase(fase) {
  let n = 0;
  return {
    pecas: fase.pecas.map((p) => ({
      id: p.id, tipo: p.tipo, x: p.x, y: p.y, rot: p.rot ?? 0,
      rotulo: p.rotulo, props: { ...p.props }, estado: { ...p.estado },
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
  return c;
}

export function avaliarLinha(circ, teste) {
  const c = clonar(circ);
  for (const p of c.pecas) {
    if (p.estado.queimado) p.estado.queimado = false;     // a avaliação ideal usa peças novas
    if (teste.quando && p.id in teste.quando) definirEntrada(p, teste.quando[p.id]);
  }
  const r = simular(c);
  const obtido = {};
  let ok = r.falhas.length === 0;
  for (const [id, esperado] of Object.entries(teste.espera)) {
    obtido[id] = r.pecas[id]?.nivel;
    if (obtido[id] !== esperado) ok = false;
  }
  return { ok, obtido, falhas: r.falhas };
}

// Avalia todas as tabelas aceitas pela fase e devolve a que mais combina com o circuito.
export function avaliar(fase, circ) {
  const tabelas = [fase.testes, ...(fase.alternativas ?? [])];
  let melhor = null;
  tabelas.forEach((tabela, indice) => {
    const linhas = tabela.map((t) => avaliarLinha(circ, t));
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
