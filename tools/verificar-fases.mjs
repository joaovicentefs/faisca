#!/usr/bin/env node
// Verificação automática das fases: roda em Node, sem navegador.
//   node tools/verificar-fases.mjs
// Confere, para cada fase: ID único, peças no catálogo, pinos válidos, layout tocável,
// estado inicial NÃO resolvido, solução de referência aprovada pelo motor,
// armadilhas detectadas pelo motor e ausência de fases duplicadas.
import { CAPITULOS, FASES, LIBERA_PECA } from '../src/fases/index.js';
import { MODELOS, pinosDe } from '../src/motor/modelos.js';
import { simular, assentar } from '../src/motor/sim.js';
import { avaliar, circuitoDaFase, aplicarPassos, proximoPasso, virarPeca } from '../src/motor/validar.js';
import { todosOsPinos, meiaExtensao } from '../src/pecas/geometria.js';

const NIVEIS = new Set(['on', 'fraco', 'off', 'horario', 'anti', 'oscila']);
const erros = [];
let checagens = 0;
const ok = (cond, fase, msg) => { checagens++; if (!cond) erros.push(`[${fase}] ${msg}`); };

const ids = new Set();
const assinaturas = new Map();

for (const fase of FASES) {
  const F = fase.id;
  ok(!ids.has(F), F, 'ID repetido');
  ids.add(F);
  ok(fase.titulo && fase.conceito && fase.aprendeu, F, 'faltam título, conceito ou "aprendeu"');
  ok(Array.isArray(fase.dica) && fase.dica.length >= 1 && fase.dica.length <= 2, F, 'a fase precisa de 1 ou 2 dicas');
  for (const d of fase.dica ?? []) ok(d.split(/[.!?]\s/).length <= 2 && d.length <= 130, F, `dica longa demais: "${d}"`);

  // Peças e pinos
  const idsPecas = new Set();
  for (const p of fase.pecas) {
    ok(MODELOS[p.tipo], F, `peça "${p.tipo}" não existe no catálogo`);
    ok(!idsPecas.has(p.id), F, `peça com id repetido: ${p.id}`);
    idsPecas.add(p.id);
    ok(p.tipo in LIBERA_PECA, F, `peça "${p.tipo}" não tem fase de liberação na Bancada`);
  }
  let circ;
  try { circ = circuitoDaFase(fase); } catch (e) { erros.push(`[${F}] ${e.message}`); continue; }
  const refs = new Set(circ.pecas.flatMap((p) => pinosDe(p).map((pino) => p.id + '.' + pino)));
  const pinoValido = (r) => refs.has(r);
  for (const f of circ.fios) ok(pinoValido(f.de) && pinoValido(f.para), F, `fio inicial inválido: ${f.de} ↔ ${f.para}`);
  for (const r of fase.foco ?? []) ok(pinoValido(r), F, `foco em pino inexistente: ${r}`);
  for (const [a, b] of [...(fase.solucao.ligar ?? []), ...(fase.solucao.remover ?? [])]) {
    ok(pinoValido(a) && pinoValido(b), F, `solução usa pino inexistente: ${a} ↔ ${b}`);
  }
  for (const id of [...(fase.solucao.virar ?? []), ...(fase.viraveis ?? [])]) ok(idsPecas.has(id), F, `peça a virar não existe: ${id}`);
  ok(!!fase.testes !== !!fase.sequencia, F, 'a fase precisa de "testes" ou de "sequencia" (um dos dois)');

  // Entradas e testes
  for (const id of fase.entradas ?? []) {
    const p = fase.pecas.find((q) => q.id === id);
    ok(p && MODELOS[p.tipo].entrada, F, `entrada "${id}" não é chave, botão ou seletor`);
  }
  const tabelas = fase.sequencia ? [fase.sequencia] : [fase.testes, ...(fase.alternativas ?? [])];
  for (const tabela of tabelas) {
    ok(tabela.length >= 1, F, 'tabela de testes vazia');
    const vistos = new Set();
    for (const t of tabela) {
      const chave = JSON.stringify(t.quando ?? {});
      if (!fase.sequencia) {
        ok(!vistos.has(chave), F, `cenário repetido na tabela: ${chave}`);
        ok((fase.entradas ?? []).every((id) => id in (t.quando ?? {})), F, 'teste não define todas as entradas');
      } else ok(t.rotulo, F, 'passo de sequência sem rótulo');
      vistos.add(chave);
      ok(Object.keys(t.quando ?? {}).every((id) => (fase.entradas ?? []).includes(id)), F, 'teste usa entrada não declarada');
      for (const [id, nivel] of Object.entries(t.espera)) {
        const p = fase.pecas.find((q) => q.id === id);
        ok(p && MODELOS[p.tipo].saida, F, `teste espera saída em "${id}", que não é uma saída`);
        ok(NIVEIS.has(nivel), F, `nível desconhecido: ${nivel}`);
      }
    }
  }

  // Layout: pinos de peças diferentes longe o bastante para o dedo, peças sem sobreposição
  const pinos = todosOsPinos(circ);
  for (let i = 0; i < pinos.length; i++) {
    for (let j = i + 1; j < pinos.length; j++) {
      const d = Math.hypot(pinos[i].x - pinos[j].x, pinos[i].y - pinos[j].y);
      ok(d >= 34, F, `pinos colados (${d.toFixed(0)} px): ${pinos[i].ref} e ${pinos[j].ref}`);
    }
  }
  for (let i = 0; i < circ.pecas.length; i++) {
    for (let j = i + 1; j < circ.pecas.length; j++) {
      const a = circ.pecas[i], b = circ.pecas[j];
      const [aw, ah] = meiaExtensao(a), [bw, bh] = meiaExtensao(b);
      const sobrepoe = Math.abs(a.x - b.x) < aw + bw - 6 && Math.abs(a.y - b.y) < ah + bh - 6;
      ok(!sobrepoe, F, `peças sobrepostas: ${a.id} e ${b.id}`);
    }
  }

  // O motor precisa: rejeitar o estado inicial, aprovar a solução e pegar as armadilhas
  try {
    ok(!avaliar(fase, circ).ok, F, 'a fase já começa resolvida');
    const resolvido = aplicarPassos(circ, fase.solucao);
    const r = avaliar(fase, resolvido);
    ok(r.ok, F, `solução de referência reprovada (${r.acertos}/${r.tabela.length} cenários): ` +
      JSON.stringify(r.linhas.filter((l) => !l.ok).map((l) => ({ obtido: l.obtido, falhas: l.falhas.map((f) => f.tipo) }))));
    const fiosDoJogador = resolvido.fios.filter((f) => !f.fixo).length;
    ok(fiosDoJogador <= fase.par, F, `par (${fase.par}) menor que a solução de referência (${fiosDoJogador} fios)`);
    ok(JSON.stringify(avaliar(fase, resolvido)) === JSON.stringify(avaliar(fase, resolvido)), F, 'simulação não determinística');

    for (const alt of fase.solucoesAlt ?? []) ok(avaliar(fase, aplicarPassos(circ, alt)).ok, F, 'solução alternativa reprovada');

    // A dica visual (um passo por vez) tem de levar do estado inicial até a fase resolvida,
    // inclusive partindo de cada armadilha (o jogador pede a dica depois de errar).
    const seguirDica = (inicio, rotulo) => {
      const c = JSON.parse(JSON.stringify(inicio));
      let n = 0;
      for (; n < 40; n++) {
        const passo = proximoPasso(fase, c);
        if (!passo) break;
        if (passo.tipo === 'remover') c.fios = c.fios.filter((f) => f.id !== passo.fio);
        else if (passo.tipo === 'virar') virarPeca(c, passo.peca);
        else c.fios.push({ id: 'dica' + n, de: passo.de, para: passo.para });
      }
      ok(n < 40 && avaliar(fase, c).ok, F, `seguir a dica passo a passo não resolve a fase (${rotulo})`);
    };
    seguirDica(circ, 'do início');
    for (const arm of fase.armadilhas ?? []) seguirDica(aplicarPassos(circ, arm), `depois de "${arm.nome}"`);

    for (const arm of fase.armadilhas ?? []) {
      const errado = aplicarPassos(circ, arm);
      const ra = avaliar(fase, errado);
      ok(!ra.ok, F, `armadilha "${arm.nome}" passou nos testes`);
      const tipos = new Set(ra.linhas.flatMap((l) => l.falhas.map((f) => f.tipo)));
      if (arm.falha === 'teste') ok(tipos.size === 0, F, `armadilha "${arm.nome}" deveria só reprovar, mas causou ${[...tipos]}`);
      else ok(tipos.has(arm.falha), F, `armadilha "${arm.nome}" deveria causar "${arm.falha}", causou ${[...tipos].join(',') || 'nada'}`);
    }
  } catch (e) {
    erros.push(`[${F}] erro no motor: ${e.message}`);
  }

  // Fases duplicadas: mesmas peças, mesmos fios iniciais e mesmos testes
  const assinatura = JSON.stringify([
    fase.pecas.map((p) => [p.tipo, p.props ?? {}]).sort(), (fase.fios ?? []).map((f) => [f.de, f.para]).sort(), fase.testes ?? fase.sequencia,
  ]);
  ok(!assinaturas.has(assinatura), F, `fase duplicada de ${assinaturas.get(assinatura)}`);
  assinaturas.set(assinatura, F);
}

// Progressão: toda peça usada numa fase já foi liberada até ela, e cada capítulo tem cartões
const ordem = FASES.map((f) => f.id);
for (const [tipo, id] of Object.entries(LIBERA_PECA)) ok(ordem.includes(id), 'catálogo', `peça "${tipo}" é liberada por fase inexistente (${id})`);
for (const cap of CAPITULOS) {
  ok(cap.fases.length >= 15, `cap ${cap.n}`, `capítulo com ${cap.fases.length} fases (mínimo: 15)`);
  ok(cap.cartoes?.some((c) => c.tipo === 'bancada'), `cap ${cap.n}`, 'capítulo sem cartão "Na bancada real"');
}

// Física básica do motor: números que qualquer bancada confirma
{
  const F = 'motor';
  const mk = (pecas, fios) => ({ pecas: pecas.map((p) => ({ props: {}, estado: {}, ...p })), fios: fios.map(([de, para], i) => ({ id: 'f' + i, de, para })) });
  const fonteP = { id: 'v', tipo: 'fonte' };
  const led = { id: 'd', tipo: 'led', props: { cor: 'vermelho' } };
  const r220 = { id: 'r', tipo: 'resistor', props: { r: 220 } };
  let r = simular(mk([fonteP, r220, led], [['v.pos', 'r.a'], ['r.b', 'd.a'], ['d.k', 'v.neg']]));
  ok(r.pecas.d.i > 0.0125 && r.pecas.d.i < 0.0135, F, `LED vermelho com 220 Ω em 5 V deveria dar ~13 mA, deu ${(r.pecas.d.i * 1000).toFixed(2)} mA`);
  ok(r.falhas.length === 0, F, 'LED com resistor não pode gerar falha');
  r = simular(mk([fonteP, r220, led], [['v.pos', 'r.a'], ['r.b', 'd.k'], ['d.a', 'v.neg']]));
  ok(r.pecas.d.i === 0 && r.pecas.d.nivel === 'off', F, 'LED invertido não pode conduzir');
  r = simular(mk([fonteP, led], [['v.pos', 'd.a'], ['d.k', 'v.neg']]));
  ok(r.falhas.some((f) => f.tipo === 'queima'), F, 'LED sem resistor deveria queimar');
  r = simular(mk([fonteP, { id: 'a', tipo: 'lampada' }, { id: 'b', tipo: 'lampada' }], [['v.pos', 'a.a'], ['a.b', 'b.a'], ['b.b', 'v.neg']]));
  const meio = r.v['a.b'];
  ok(meio > 2.4 && meio < 2.6, F, `duas lâmpadas iguais em série deveriam dividir 5 V ao meio, ponto central em ${meio.toFixed(2)} V`);
  r = simular(mk([fonteP], [['v.pos', 'v.neg']]));
  ok(r.pecas.v.desarmada && r.falhas[0]?.tipo === 'curto', F, 'fio direto do + ao GND deveria desarmar a fonte');
  r = simular(mk([fonteP, { id: 'a', tipo: 'lampada' }], [['v.pos', 'a.a']]));
  ok(Math.abs(r.pecas.a.i) < 1e-6, F, 'sem caminho de volta ao GND não pode haver corrente');
}

// Física do relé: arma, solta, isola, dá pico sem diodo e oscila quando corta a própria bobina
{
  const F = 'motor';
  const mk = (pecas, fios) => ({ pecas: pecas.map((p) => ({ props: {}, estado: {}, ...p })), fios: fios.map(([de, para], i) => ({ id: 'f' + i, de, para })) });
  const base = [{ id: 'v', tipo: 'fonte' }, { id: 'b', tipo: 'botao' }, { id: 'k', tipo: 'rele' }];
  const fiosBobina = [['v.pos', 'b.a'], ['b.b', 'k.b1'], ['k.b2', 'v.neg']];
  let c = mk(base, fiosBobina);
  ok(assentar(c).pecas.k.nivel === 'off', F, 'relé sem corrente deveria ficar solto');
  c.pecas[1].estado.fechada = true;
  let r = assentar(c);
  ok(r.pecas.k.nivel === 'on' && Math.abs(r.pecas.k.i - 0.071) < 0.002, F, 'relé de 5 V deveria armar com ~71 mA');
  c.pecas[1].estado.fechada = false;
  ok(assentar(c).falhas.some((f) => f.tipo === 'pico'), F, 'bobina cortada sem diodo deveria dar pico');
  c = mk([...base, { id: 'd', tipo: 'diodo' }], [...fiosBobina, ['d.k', 'k.b1'], ['d.a', 'k.b2']]);
  assentar(c); c.pecas[1].estado.fechada = true; assentar(c); c.pecas[1].estado.fechada = false;
  ok(assentar(c).falhas.length === 0, F, 'com diodo de roda-livre não pode haver pico');
  c = mk([...base, { id: 'v2', tipo: 'fonte', props: { v: 12 } }, { id: 'l', tipo: 'lampada', props: { vn: 12 } }],
    [...fiosBobina, ['v2.pos', 'k.com'], ['k.na', 'l.a'], ['l.b', 'v2.neg']]);
  c.pecas[1].estado.fechada = true;
  r = assentar(c);
  ok(r.pecas.l.nivel === 'on' && Math.abs(r.pecas.v.i - 0.071) < 0.002, F, 'carga de 12 V pelo contato não pode puxar corrente da fonte de comando (isolamento)');
  c = mk([{ id: 'v', tipo: 'fonte' }, { id: 'k', tipo: 'rele' }], [['v.pos', 'k.com'], ['k.nf', 'k.b2'], ['k.b1', 'v.neg']]);
  ok(assentar(c).pecas.k.nivel === 'oscila', F, 'relé que corta a própria bobina deveria oscilar');
  c = mk([{ id: 'v', tipo: 'fonte', props: { v: 12 } }, { id: 'l', tipo: 'lampada' }], [['v.pos', 'l.a'], ['l.b', 'v.neg']]);
  ok(assentar(c).falhas.some((f) => f.tipo === 'queima'), F, 'lâmpada de 5 V em 12 V deveria queimar');
}

if (erros.length) {
  console.error(`✗ ${erros.length} problema(s) em ${FASES.length} fases:\n` + erros.map((e) => '  ' + e).join('\n'));
  process.exit(1);
}
console.log(`✓ ${FASES.length} fases verificadas, ${checagens} checagens, 0 problemas.`);
