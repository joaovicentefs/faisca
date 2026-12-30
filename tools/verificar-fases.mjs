#!/usr/bin/env node
// Verificação automática das fases: roda em Node, sem navegador.
//   node tools/verificar-fases.mjs
// Confere, para cada fase: ID único, peças no catálogo, pinos válidos, layout tocável,
// estado inicial NÃO resolvido, solução de referência aprovada pelo motor,
// armadilhas detectadas pelo motor e ausência de fases duplicadas.
import { CAPITULOS, FASES, LIBERA_PECA } from '../src/fases/index.js';
import { MODELOS, pinosDe } from '../src/motor/modelos.js';
import { simular, assentar } from '../src/motor/sim.js';
import { definirPrograma, avaliar, circuitoDaFase, aplicarPassos, proximoPasso, virarPeca } from '../src/motor/validar.js';
import { todosOsPinos, meiaExtensao, pinoLocal } from '../src/pecas/geometria.js';
import { REVISAO } from '../src/fases/revisao.js';
import { CONCEITOS, ENSINA, tipoDaPeca, conceitoDaPeca, conceitosDaFase } from '../src/fases/conceitos.js';

const NIVEIS = new Set(['on', 'fraco', 'off', 'horario', 'anti', 'oscila', 'pisca', 'vivo', 'a0', 'a90', 'a180', 'texto', 'numero', 'feliz', 'triste', 'coracao', 't1', 't2', ...Array.from({ length: 10 }, (_, n) => `d${n}`)]);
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
        else if (passo.tipo === 'programa') definirPrograma(c, passo.peca, passo.regras);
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
    fase.pecas.map((p) => [p.tipo, p.props ?? {}]).sort(), (fase.fios ?? []).map((f) => [f.de, f.para]).sort(), fase.testes ?? fase.sequencia, fase.programa ?? null,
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

// Física dos semicondutores: ganho do NPN, queima da base, gate solto do MOSFET e pico em carga indutiva
{
  const F = 'motor';
  const mk = (pecas, fios) => ({ pecas: pecas.map((p) => ({ props: {}, estado: {}, ...p })), fios: fios.map(([de, para], i) => ({ id: 'f' + i, de, para })) });
  const trilhas = [{ id: 'vcc', tipo: 'trilha', props: { n: 5, v: 5 } }, { id: 'gnd', tipo: 'trilha', props: { n: 5, terra: true } }];
  const npn = (rb) => mk([...trilhas, { id: 'r', tipo: 'resistor', props: { r: rb } }, { id: 'q', tipo: 'npn' }, { id: 'l', tipo: 'lampada' }],
    [['vcc.p0', 'r.a'], ['r.b', 'q.b'], ['q.e', 'gnd.p0'], ['vcc.p1', 'l.a'], ['l.b', 'q.c']]);
  let r = assentar(npn(1000));
  ok(r.pecas.l.nivel === 'on' && Math.abs(r.pecas.q.ib - 0.0042) < 0.0005, F, 'NPN com 1 kΩ na base deveria saturar com ~4 mA de base');
  ok(assentar(npn(10000)).pecas.l.nivel === 'fraco', F, 'NPN com 10 kΩ na base deveria deixar a lâmpada fraca (região ativa)');
  ok(assentar(npn(100000)).pecas.l.nivel === 'off', F, 'NPN com 100 kΩ na base não deveria acender a lâmpada');
  ok(assentar(npn(10)).falhas.some((f) => f.tipo === 'queima'), F, 'NPN com 10 Ω na base deveria queimar');
  let c = mk([...trilhas, { id: 'l', tipo: 'lampada' }], [['vcc.p0', 'l.a'], ['l.b', 'gnd.p0']]);
  r = assentar(c);
  ok(r.pecas.l.nivel === 'on' && r.falhas.length === 0, F, 'lâmpada entre a trilha +5 V e a trilha GND deveria acender');
  c = mk(trilhas, [['vcc.p0', 'gnd.p0']]);
  ok(assentar(c).falhas.some((f) => f.tipo === 'curto'), F, 'trilha + ligada direto na trilha GND deveria dar curto');

  const mos = (pulldown, diodo) => mk([...trilhas, { id: 'v12', tipo: 'trilha', props: { n: 4, v: 12 } }, { id: 'b', tipo: 'botao' }, { id: 'm', tipo: 'mosfet' },
    { id: 'mt', tipo: 'motor', props: { vn: 12 } }, { id: 'rp', tipo: 'resistor', props: { r: 10000 } }, { id: 'd', tipo: 'diodo' }],
    [['vcc.p0', 'b.a'], ['b.b', 'm.g'], ['m.s', 'gnd.p0'], ['v12.p0', 'mt.a'], ['mt.b', 'm.d'],
     ...(pulldown ? [['m.g', 'rp.a'], ['rp.b', 'gnd.p1']] : []), ...(diodo ? [['d.k', 'mt.a'], ['d.a', 'mt.b']] : [])]);
  const aperta = (circ, v) => { circ.pecas.find((p) => p.id === 'b').estado.fechada = v; return assentar(circ); };
  c = mos(false, true);
  ok(assentar(c).pecas.mt.nivel === 'off', F, 'MOSFET nunca acionado deveria começar desligado, mesmo com o gate solto');
  aperta(c, true);
  r = aperta(c, false);
  ok(r.pecas.mt.nivel === 'on' && r.falhas.some((f) => f.tipo === 'flutua'), F, 'MOSFET sem pull-down deveria continuar ligado ao soltar o botão (gate flutuando)');
  c = mos(true, true);
  ok(assentar(c).pecas.mt.nivel === 'off', F, 'MOSFET com pull-down e botão solto deveria ficar desligado');
  ok(aperta(c, true).pecas.mt.nivel === 'on', F, 'MOSFET com 5 V no gate deveria ligar o motor de 12 V');
  r = aperta(c, false);
  ok(r.pecas.mt.nivel === 'off' && r.falhas.length === 0, F, 'MOSFET com pull-down e diodo deveria desligar o motor sem falhas');
  c = mos(true, false);
  aperta(c, true);
  ok(aperta(c, false).falhas.some((f) => f.tipo === 'pico'), F, 'motor desligado por MOSFET sem diodo deveria dar pico');
}

// Lógica: portas respondem a 0 V e 5 V, entrada solta não vale e saída não aguenta carga
{
  const F = 'motor';
  const mk = (pecas, fios) => ({ pecas: pecas.map((p) => ({ props: {}, estado: {}, ...p })), fios: fios.map(([de, para], i) => ({ id: 'f' + i, de, para })) });
  const tabela = { e: [0, 0, 0, 1], ou: [0, 1, 1, 1], nand: [1, 1, 1, 0], nor: [1, 0, 0, 0], xor: [0, 1, 1, 0] };
  for (const [tipo, saidas] of Object.entries(tabela)) {
    saidas.forEach((esperado, n) => {
      const c = mk([{ id: 'a', tipo: 'chave01', estado: { fechada: !!(n & 2) } }, { id: 'b', tipo: 'chave01', estado: { fechada: !!(n & 1) } },
        { id: 'p', tipo: 'porta', props: { tipo } }, { id: 's', tipo: 'ledlog' }], [['a.y', 'p.a'], ['b.y', 'p.b'], ['p.y', 's.a']]);
      const r = assentar(c);
      ok((r.pecas.s.nivel === 'on') === !!esperado && r.falhas.length === 0, F, `porta ${tipo} com entradas ${n >> 1}${n & 1} deveria dar ${esperado}`);
    });
  }
  let c = mk([{ id: 'a', tipo: 'chave01', estado: { fechada: true } }, { id: 'p', tipo: 'porta', props: { tipo: 'ou' } }, { id: 's', tipo: 'ledlog' }], [['a.y', 'p.a'], ['p.y', 's.a']]);
  let r = assentar(c);
  ok(r.pecas.s.nivel === 'off' && r.falhas.some((f) => f.tipo === 'solta'), F, 'porta com uma entrada solta não deveria responder e deveria acusar entrada solta');
  c = mk([{ id: 'a', tipo: 'chave01', estado: { fechada: true } }, { id: 'n1', tipo: 'inversor' }, { id: 'n2', tipo: 'inversor' }, { id: 's', tipo: 'ledlog' }],
    [['a.y', 'n1.a'], ['n1.y', 'n2.a'], ['n2.y', 's.a']]);
  ok(assentar(c).pecas.s.nivel === 'on', F, 'dois inversores em fila deveriam devolver o sinal original');
  c = mk([{ id: 'a', tipo: 'chave01', estado: { fechada: true } }, { id: 'b', tipo: 'chave01' }], [['a.y', 'b.y']]);
  ok(assentar(c).falhas.some((f) => f.tipo === 'sobrecarga'), F, 'duas saídas lógicas ligadas uma na outra deveriam acusar sobrecarga');
  c = mk([{ id: 'a', tipo: 'chave01', estado: { fechada: true } }, { id: 'l', tipo: 'lampada' }, { id: 'g', tipo: 'trilha', props: { n: 3, terra: true } }], [['a.y', 'l.a'], ['l.b', 'g.p0']]);
  ok(assentar(c).falhas.some((f) => f.tipo === 'sobrecarga'), F, 'saída lógica ligada direto numa lâmpada deveria acusar sobrecarga');
  c = mk([{ id: 'a', tipo: 'chave01', estado: { fechada: true } }, { id: 'r', tipo: 'resistor', props: { r: 1000 } }, { id: 'q', tipo: 'npn' }, { id: 'l', tipo: 'lampada' },
    { id: 'v', tipo: 'trilha', props: { n: 3, v: 5 } }, { id: 'g', tipo: 'trilha', props: { n: 3, terra: true } }],
    [['a.y', 'r.a'], ['r.b', 'q.b'], ['q.e', 'g.p0'], ['v.p0', 'l.a'], ['l.b', 'q.c']]);
  r = assentar(c);
  ok(r.pecas.l.nivel === 'on' && r.falhas.length === 0, F, 'saída lógica com resistor e transistor deveria acender a lâmpada sem sobrecarga');
}

// ESP32: níveis de 3,3 V, pull-up interno, limite de tensão e de corrente, leitura analógica, PWM e o gerador de C++
{
  const F = 'motor';
  const { rodar, gerarArduino, frase } = await import('../src/motor/esp32.js');
  const mk = (pecas, fios) => ({ pecas: pecas.map((p) => ({ props: {}, estado: {}, ...p })), fios: fios.map(([de, para], i) => ({ id: 'f' + i, de, para })) });
  const esp = (regras, esq = ['3v3', 'g34', 'g4', 'gnd'], dir = ['g2', 'g18', '5v']) => ({ id: 'e', tipo: 'esp32', props: { esq, dir, regras } });
  const led = [{ id: 'r', tipo: 'resistor', props: { r: 220 } }, { id: 'l', tipo: 'led' }];
  const fiosLed = (pino) => [[`e.${pino}`, 'r.a'], ['r.b', 'l.a'], ['l.k', 'e.gnd']];
  let r = assentar(mk([esp([{ se: 'sempre', pino: 'g2', entao: 'liga' }]), ...led], fiosLed('g2')));
  ok(r.pecas.l.nivel === 'on' && Math.abs(r.pecas.l.i - 0.0048) < 0.0006 && r.falhas.length === 0, F, 'LED vermelho com 220 Ω num GPIO em 3,3 V deveria acender com ~5 mA');
  r = assentar(mk([esp([]), ...led], fiosLed('g2')));
  ok(r.pecas.l.nivel === 'off', F, 'GPIO sem programa não deveria acender nada');
  const comBotao = (se, fios) => mk([esp([{ se, pino: 'g2', entao: 'liga', senao: 'desliga' }]), ...led, { id: 'b', tipo: 'botao' }], [...fiosLed('g2'), ...fios]);
  let c = comBotao('g4:baixo:pull', [['e.g4', 'b.a'], ['b.b', 'e.gnd']]);
  ok(assentar(c).pecas.l.nivel === 'off', F, 'com pull-up interno e botão solto, o pino lê 1');
  c.pecas.find((p) => p.id === 'b').estado.fechada = true;
  r = assentar(c);
  ok(r.pecas.l.nivel === 'on' && r.falhas.length === 0, F, 'com pull-up interno e botão no GND apertado, o pino lê 0');
  c = comBotao('g4:alto', [['e.3v3', 'b.a'], ['b.b', 'e.g4']]);
  ok(assentar(c).falhas.some((f) => f.tipo === 'entradaSolta'), F, 'entrada usada pelo programa e sem pull deveria acusar entrada solta');
  c = comBotao('g4:alto', [['e.5v', 'b.a'], ['b.b', 'e.g4']]);
  c.pecas.find((p) => p.id === 'b').estado.fechada = true;
  ok(assentar(c).falhas.some((f) => f.tipo === 'sobretensao'), F, '5 V direto num GPIO deveria acusar tensão alta demais');
  r = assentar(mk([esp([{ se: 'sempre', pino: 'g2', entao: 'liga' }]), { id: 'm', tipo: 'motor' }], [['e.g2', 'm.a'], ['m.b', 'e.gnd']]));
  ok(r.falhas.some((f) => f.tipo === 'sobrecarga'), F, 'ventoinha direto num GPIO deveria acusar sobrecarga');
  for (const [pwm, nivel] of [[25, 'fraco'], [75, 'on']]) {
    r = assentar(mk([esp([{ se: 'sempre', pino: 'g18', entao: 'pwm:' + pwm }]), ...led], fiosLed('g18')));
    ok(r.pecas.l.nivel === nivel && Math.abs(r.pecas.l.i - 0.0048 * pwm / 100) < 0.0004, F, `LED em PWM ${pwm}% deveria ficar "${nivel}" com corrente média proporcional`);
  }
  const pot = (pos, regras) => mk([esp(regras), ...led, { id: 'p', tipo: 'pot', estado: { pos } }], [...fiosLed('g18'), ['p.a', 'e.3v3'], ['p.w', 'e.g34'], ['p.b', 'e.gnd']]);
  r = assentar(pot(1, []));
  ok(Math.abs(r.pecas.e.leituras.g34.a - 2048) < 30, F, 'potenciômetro no meio deveria dar leitura analógica perto de 2048');
  ok(assentar(pot(2, [{ se: 'sempre', pino: 'g18', entao: 'segue:g34' }])).pecas.l.nivel === 'on'
    && assentar(pot(0, [{ se: 'sempre', pino: 'g18', entao: 'segue:g34' }])).pecas.l.nivel === 'off', F, 'saída que acompanha o potenciômetro deveria ir de apagado a aceso');
  // regras: borda só conta no instante do toque
  const ler = (d) => () => ({ d, a: 0 });
  const toque = [{ se: 'g4:borda', pino: 'g2', entao: 'troca' }];
  let m = rodar(toque, ler(0), 0, {}).mem;
  let x = rodar(toque, ler(1), 0, m);
  ok(x.out.g2 === 1, F, 'regra "a cada toque" deveria ligar no primeiro toque');
  x = rodar(toque, ler(1), 0, x.mem);
  ok(x.out.g2 === 1, F, 'regra "a cada toque" não pode trocar de novo enquanto o botão continua apertado');
  x = rodar(toque, ler(1), 0, rodar(toque, ler(0), 0, x.mem).mem);
  ok(x.out.g2 === 0, F, 'regra "a cada toque" deveria desligar no segundo toque');
  const cod = gerarArduino([{ se: 'g4:baixo:pull', pino: 'g2', entao: 'liga', senao: 'pwm:25' }, { se: 'g34:>:2000', pino: 'g18', entao: 'pisca:500', senao: 'desliga' }]);
  for (const trecho of ['pinMode(2, OUTPUT);', 'pinMode(4, INPUT_PULLUP);', 'digitalRead(4) == LOW', 'analogWrite(2, 64);', 'analogRead(34) > 2000', '(millis() / 500) % 2']) {
    ok(cod.includes(trecho), F, `o C++ gerado deveria conter "${trecho}"`);
  }
  ok(cod.split('{').length === cod.split('}').length, F, 'o C++ gerado tem chaves desbalanceadas');
  ok(frase({ se: 'g4:alto', pino: 'g2', entao: 'liga', senao: 'desliga' }) === 'SE GPIO4 lê 1 ENTÃO GPIO2 liga SENÃO desliga', F, 'frase da regra mudou');
  // todo programa de referência do jogo vira C++ sem sobrar pino por configurar
  for (const fase of FASES) {
    for (const regras of Object.values(fase.solucao?.programa ?? {})) {
      const codigo = gerarArduino(regras);
      ok(regras.every((rg) => !/^g\d+$/.test(rg.pino) || codigo.includes(`pinMode(${rg.pino.slice(1)}, OUTPUT);`) || codigo.includes(`servo${rg.pino.slice(1)}.attach(`)), fase.id, 'o C++ da solução não configura todas as saídas');
      ok(codigo.split('{').length === codigo.split('}').length && codigo.split('(').length === codigo.split(')').length, fase.id, 'o C++ da solução tem chaves ou parênteses desbalanceados');
    }
  }
}

// Capítulo 7: servo pelo pulso, ponte H nos dois sentidos, receptor ativo em 0 e módulos de dados no pino certo
{
  const F = 'motor';
  const mk = (pecas, fios) => ({ pecas: pecas.map((p) => ({ props: {}, estado: {}, ...p })), fios: fios.map(([de, para], i) => ({ id: 'f' + i, de, para })) });
  const esp = (regras, dir) => ({ id: 'e', tipo: 'esp32', props: { esq: ['3v3', 'g34', 'g4', 'gnd'], dir, regras } });
  const servo = (acao, fios = [['e.g18', 's.s'], ['e.5v', 's.v'], ['e.gnd', 's.g']]) => assentar(mk([esp([{ se: 'sempre', pino: 'g18', entao: acao }], ['g18', '5v']), { id: 's', tipo: 'servo' }], fios)).pecas.s;
  ok(servo('servo:0').nivel === 'a0' && servo('servo:90').nivel === 'a90' && servo('servo:180').nivel === 'a180', F, 'servo deveria ir para 0°, 90° e 180° conforme o pulso');
  ok(servo('liga').nivel === 'off', F, 'servo com o sinal parado em 1 não tem ângulo definido');
  ok(servo('servo:90', [['e.g18', 's.s'], ['e.3v3', 's.v'], ['e.gnd', 's.g']]).nivel === 'off', F, 'servo alimentado em 3,3 V não deveria funcionar');
  const ponte = (r1, r2) => assentar(mk([esp([{ se: 'sempre', pino: 'g26', entao: r1 }, { se: 'sempre', pino: 'g27', entao: r2 }], ['g26', 'g27', '5v']), { id: 'h', tipo: 'ponteh' }, { id: 'm', tipo: 'motor' }],
    [['e.g26', 'h.in1'], ['e.g27', 'h.in2'], ['e.5v', 'h.vm'], ['e.gnd', 'h.gnd'], ['h.out1', 'm.a'], ['h.out2', 'm.b']]));
  ok(ponte('liga', 'desliga').pecas.m.sentido === 'horario' && ponte('desliga', 'liga').pecas.m.sentido === 'anti', F, 'ponte H deveria girar o motor para um lado e para o outro');
  ok(ponte('liga', 'liga').pecas.m.nivel === 'off' && ponte('desliga', 'desliga').pecas.m.nivel === 'off', F, 'ponte H com as duas entradas iguais deveria parar o motor');
  ok(ponte('pwm:50', 'desliga').pecas.m.nivel === 'fraco' && ponte('liga', 'desliga').falhas.length === 0, F, 'PWM na ponte H deveria deixar o motor devagar, sem falhas');
  const tela = (fios, regras = [{ se: 'sempre', pino: 'i2c', entao: 'texto:OI' }]) => assentar(mk([esp(regras, ['g21', 'g22', '5v']), { id: 't', tipo: 'oled' }], fios)).pecas.t.nivel;
  const certo = [['e.3v3', 't.v'], ['e.gnd', 't.g'], ['e.g21', 't.sda'], ['e.g22', 't.scl']];
  ok(tela(certo) === 'texto', F, 'tela com SDA no 21 e SCL no 22 deveria mostrar o texto');
  ok(tela(certo, [{ se: 'sempre', pino: 'i2c', entao: 'mostra:g34' }]) === 'numero', F, 'tela deveria mostrar o número quando o programa pede a leitura');
  ok(tela([['e.3v3', 't.v'], ['e.gnd', 't.g'], ['e.g21', 't.scl'], ['e.g22', 't.sda']]) === 'off', F, 'tela com SDA e SCL trocados não deveria funcionar');
  ok(tela([['e.gnd', 't.g'], ['e.g21', 't.sda'], ['e.g22', 't.scl']]) === 'off', F, 'tela sem alimentação não deveria funcionar');
  ok(tela(certo, []) === 'off' && tela(certo, [{ se: 'sempre', pino: 'i2c', entao: 'apaga' }]) === 'off', F, 'tela sem programa (ou mandada apagar) fica apagada');
  const ir = mk([esp([], ['g2']), { id: 'i', tipo: 'ir' }], [['e.3v3', 'i.v'], ['e.gnd', 'i.g'], ['e.g4', 'i.out']]);
  ok(assentar(ir).pecas.e.leituras.g4.d === 1, F, 'receptor infravermelho em repouso deveria dar 1');
  ir.pecas[1].estado.fechada = true;
  ok(assentar(ir).pecas.e.leituras.g4.d === 0, F, 'receptor infravermelho recebendo sinal deveria dar 0');
}

// Cartões de conceito ("Entender"): toda peça é explicada antes de (ou na fase em que) aparece, e nenhum cartão fica órfão.
{
  const ordem = new Map(FASES.map((f, i) => [f.id, i]));
  const ensinadoEm = new Map();
  for (const [faseId, ids] of Object.entries(ENSINA)) {
    ok(ordem.has(faseId), 'conceitos', `ENSINA cita a fase "${faseId}", que não existe`);
    for (const id of ids) {
      ok(!!CONCEITOS[id], 'conceitos', `a fase ${faseId} ensina "${id}", que não está em CONCEITOS`);
      ok(!ensinadoEm.has(id), 'conceitos', `"${id}" é ensinado em duas fases`);
      ensinadoEm.set(id, faseId);
    }
    ok(ids.length <= 3, 'conceitos', `a fase ${faseId} abre com ${ids.length} cartões: no máximo 3`);
  }
  const frases = (t) => t.split(/(?<=[.!?])\s+/).filter(Boolean).length;
  for (const [id, c] of Object.entries(CONCEITOS)) {
    ok(ensinadoEm.has(id), 'conceitos', `o cartão "${id}" não aparece em nenhuma fase`);
    ok(c.titulo && c.oque, 'conceitos', `"${id}" precisa de título e explicação`);
    ok(frases(c.oque) <= 3 && c.oque.length <= 230, 'conceitos', `"${id}": explicação com ${frases(c.oque)} frases e ${c.oque.length} letras (máx. 3 e 230)`);
    ok((c.notas ?? []).length <= 3, 'conceitos', `"${id}": no máximo 3 notas`);
    for (const [rot, texto] of c.notas ?? []) ok(rot && texto && texto.length <= 170, 'conceitos', `"${id}": nota "${rot}" com ${texto?.length} letras (máx. 170)`);
    if (c.peca) {
      ok(!!MODELOS[c.peca.tipo], 'conceitos', `"${id}" desenha "${c.peca.tipo}", que não existe`);
      const p = { tipo: c.peca.tipo, props: c.peca.props ?? {}, estado: {} };
      for (const [pino, sigla, texto] of c.pinos ?? []) {
        ok(pinosDe(p).includes(pino) && sigla && texto, 'conceitos', `"${id}": o pino "${pino}" não existe em ${c.peca.tipo}`);
        try { pinoLocal(p, pino); } catch { ok(false, 'conceitos', `"${id}": pino "${pino}" sem posição`); }
      }
    } else {
      ok(!c.pinos && !c.quadros && !c.tipos, 'conceitos', `"${id}" tem pinos, quadros ou tipos, mas não tem peça para desenhar`);
    }
  }
  for (const f of FASES) {
    for (const p of f.pecas) {
      const c = conceitoDaPeca(p);
      ok(!!c, f.id, `a peça "${tipoDaPeca(p)}" não tem cartão de conceito`);
      if (c && ensinadoEm.has(c)) ok(ordem.get(ensinadoEm.get(c)) <= ordem.get(f.id), f.id, `usa "${tipoDaPeca(p)}", mas o cartão "${c}" só aparece em ${ensinadoEm.get(c)}`);
    }
    const { novos, pecas } = conceitosDaFase(f);
    ok(novos.length + pecas.length >= 1, f.id, 'o botão Entender ficaria vazio nesta fase');
  }
}

// Revisão: todo capítulo tem perguntas, com três opções diferentes e a explicação da certa.
for (const c of CAPITULOS) {
  const qs = REVISAO[c.n] ?? [];
  ok(qs.length >= 5, 'revisão', `o capítulo ${c.n} tem ${qs.length} perguntas (mínimo 5)`);
  for (const q of qs) {
    ok(q.p?.endsWith('?') && q.p.length <= 90, 'revisão', `cap. ${c.n}: pergunta sem "?" ou longa demais: ${q.p}`);
    ok(q.o?.length === 3 && new Set(q.o).size === 3 && q.o.every((o) => o && o.length <= 60), 'revisão', `cap. ${c.n}: "${q.p}" precisa de 3 opções diferentes, de até 60 letras`);
    ok(q.e && q.e.length <= 110, 'revisão', `cap. ${c.n}: "${q.p}" sem explicação ou com explicação longa (${q.e?.length})`);
  }
}

// Offline: tudo o que o jogo carrega precisa estar na lista do offline.json, senão ele não abre sem internet
{
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const { join, relative } = await import('node:path');
  const raiz = new URL('..', import.meta.url).pathname;
  const andar = (dir) => readdirSync(join(raiz, dir)).flatMap((n) => {
    const rel = join(dir, n);
    return statSync(join(raiz, rel)).isDirectory() ? andar(rel) : [relative('.', rel)];
  });
  const offline = JSON.parse(readFileSync(join(raiz, 'offline.json'), 'utf8'));
  const lista = new Set(offline.arquivos.filter((f) => f !== './'));
  ok(offline.arquivos.includes('./') && /^faisca-/.test(offline.versao), 'offline', 'offline.json precisa da página inicial ("./") e de uma versão');
  ok(readFileSync(join(raiz, 'index.html'), 'utf8').includes(`name="faisca-versao" content="${offline.versao}"`), 'offline', 'a versão do index.html não bate com a do offline.json');
  const precisa = ['index.html', 'manifest.webmanifest', ...andar('css'), ...andar('src'),
    ...andar('fonts').filter((f) => f.endsWith('.woff2')), ...andar('icons').filter((f) => f !== 'icons/icone-mascara.svg')];
  for (const f of precisa) ok(lista.has(f), 'offline', `"${f}" não está na lista de arquivos do offline.json`);
  for (const f of lista) ok(precisa.includes(f), 'offline', `offline.json lista "${f}", que não existe`);
  const html = readFileSync(join(raiz, 'index.html'), 'utf8');
  const css = readFileSync(join(raiz, 'css/app.css'), 'utf8');
  ok(!/(?:href|src)="https?:\/\//.test(html) && !/url\(["']?https?:\/\//.test(css), 'offline', 'a página carrega algo de outro site: sem internet isso trava ou falha');
}

if (erros.length) {
  console.error(`✗ ${erros.length} problema(s) em ${FASES.length} fases:\n` + erros.map((e) => '  ' + e).join('\n'));
  process.exit(1);
}
console.log(`✓ ${FASES.length} fases verificadas, ${checagens} checagens, 0 problemas.`);
