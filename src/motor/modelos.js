// Modelo elétrico de cada peça. Tudo aqui é puro (sem DOM): roda igual no navegador e no Node.
//
// Cada modelo descreve a peça com três primitivas que o simulador entende:
//   R: condutância entre dois pinos            { t:'R', a, b, g }
//   V: fonte real (tensão + resistência interna) { t:'V', p, n, v, r, imax }
//   D: diodo linear por partes (queda vf + rd)  { t:'D', a, k, vf, rd }
// Capítulos futuros (relé, transistor, capacitor, GPIO) entram como novos modelos
// usando as mesmas primitivas mais um estado interno iterado pelo simulador.

import { rodar, pinosDoPrograma, ehGpio, BARRAS } from './esp32.js';

export const VF_LED = { vermelho: 2.0, amarelo: 2.0, verde: 2.1, azul: 3.0, branco: 3.0 };

export const DT = 0.05;       // passo de tempo da simulação: 50 ms por tique
const G_CONTATO = 20;        // contato fechado: 0,05 Ω
const I_LED_MAX = 0.03;      // acima de 30 mA o LED queima
const I_LED_ACESO = 0.003;   // a partir de 3 mA o brilho é útil
const I_LED_FRACO = 0.0001;

// Blocos lógicos: já vêm alimentados por dentro (como um chip com +5 V e GND ligados).
// Entrada não consome corrente; saída é uma fonte fraca de 0 V ou 5 V referida ao terra da placa.
export const LOGICA = {
  e: (a, b) => a && b,
  ou: (a, b) => a || b,
  nand: (a, b) => !(a && b),
  nor: (a, b) => !(a || b),
  xor: (a, b) => a !== b,
};
const V_LOGICO = 2.5;       // acima disso a entrada lê 1
const I_LOGICA_MAX = 0.02;  // saída lógica aguenta sinal, não carga
const saidaLogica = (alto) => [{ t: 'V', p: 'y', n: '#', v: alto ? 5 : 0, r: 50, imax: 1 }];
const sobrecarga = (I) => (Math.abs(I[0] ?? 0) > I_LOGICA_MAX ? 'sobrecarga' : null);
const evoluirLogica = (p, obs) => (obs.alvo !== !!p.estado?.y ? { y: obs.alvo } : null);

// Chips do capítulo 8: várias saídas lógicas guardadas em estado.s (pino → bit), e entradas que não podem ficar soltas.
// Segmentos acesos de cada algarismo, de 0 a 9, no display de 7 segmentos.
export const SEGMENTOS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
const saidasChip = (p, pinos) => pinos.map((o) => ({ t: 'V', p: o, n: '#', v: p.estado?.s?.[o] ? 5 : 0, r: 50, imax: 1 }));
const entradasChip = (pinos) => pinos.map((i) => ({ t: 'R', a: i, b: '#', g: 1 / 1e6 }));
// Lê as entradas: devolve os bits e quais ficaram soltas. Tudo solto é chip ainda não ligado (sem falha).
const lerChip = (V, viv, pinos) => {
  const soltas = pinos.filter((i) => !viv?.[i]);
  return { soltas, bits: pinos.map((i) => V[i] > V_LOGICO), pronto: !soltas.length, falha: soltas.length && soltas.length < pinos.length ? 'solta' : null };
};
const sobrecargaChip = (I, n) => (I.slice(0, n).some((i) => Math.abs(i ?? 0) > I_LOGICA_MAX) ? 'sobrecarga' : null);
const evoluirChip = (p, obs) => (Object.keys(obs.alvo).some((o) => !!p.estado?.s?.[o] !== !!obs.alvo[o]) ? { s: obs.alvo } : null);
const bitsDe = (n, pinos) => Object.fromEntries(pinos.map((o, k) => [o, !!((n >> (pinos.length - 1 - k)) & 1)]));

export const MODELOS = {
  fonte: {
    nome: 'Fonte 5 V',
    pinos: ['pos', 'neg'],
    elementos: (p) => [{ t: 'V', p: 'pos', n: 'neg', v: p.props?.v ?? 5, r: 0.25, imax: 1.5 }],
    // (props.v: 5 V por padrão; 12 V nas fases de carga maior)
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: (I[0] ?? 0) > 0.0005 ? 'on' : 'off' }),
  },

  lampada: {
    nome: 'Lâmpada',
    pinos: ['a', 'b'],
    saida: true,
    // 0,5 W na tensão nominal (5 V por padrão, 12 V com props.vn). Tensão demais queima o filamento.
    elementos: (p) => (p.estado?.queimado ? [] : [{ t: 'R', a: 'a', b: 'b', g: 0.5 / ((p.props?.vn ?? 5) ** 2) }]),
    observar: (p, V, I) => {
      const brilho = Math.abs((V.a - V.b) * (I[0] ?? 0)) / 0.5;
      return {
        i: I[0] ?? 0, brilho, queimado: !!p.estado?.queimado,
        nivel: brilho >= 0.6 ? 'on' : brilho >= 0.05 ? 'fraco' : 'off',
        falha: brilho > 2.5 ? 'queima' : null,
      };
    },
    misturar: (a, b, d) => {
      const brilho = b.brilho + d * (a.brilho - b.brilho);
      return { brilho, nivel: brilho >= 0.6 ? 'on' : brilho >= 0.05 ? 'fraco' : 'off' };
    },
  },

  resistor: {
    nome: 'Resistor',
    pinos: ['a', 'b'],
    elementos: (p) => [{ t: 'R', a: 'a', b: 'b', g: 1 / (p.props?.r ?? 220) }],
    observar: (p, V, I) => {
      const pot = Math.abs((V.a - V.b) * I[0]);
      return { i: I[0], pot, nivel: Math.abs(I[0]) > 0.0001 ? 'on' : 'off', falha: pot > 0.6 ? 'quente' : null };
    },
  },

  led: {
    nome: 'LED',
    pinos: ['a', 'k'],
    saida: true,
    elementos: (p) => p.estado?.queimado
      ? []
      : [{ t: 'D', a: 'a', k: 'k', vf: VF_LED[p.props?.cor ?? 'vermelho'], rd: 10 }],
    observar: (p, V, I) => {
      const i = I[0] ?? 0;
      return {
        i,
        brilho: Math.min(1, i / 0.013),
        nivel: i >= I_LED_ACESO ? 'on' : i >= I_LED_FRACO ? 'fraco' : 'off',
        falha: i > I_LED_MAX ? 'queima' : null,
        queimado: !!p.estado?.queimado,
      };
    },
    // PWM: o LED pisca rápido demais para o olho, e o que se vê é a média entre ligado (a) e desligado (b).
    misturar: (a, b, d) => {
      const i = b.i + d * (a.i - b.i);
      return { i, brilho: Math.min(1, i / 0.013), nivel: i >= I_LED_ACESO ? 'on' : i >= I_LED_FRACO ? 'fraco' : 'off' };
    },
  },

  chave: {
    nome: 'Chave',
    pinos: ['a', 'b'],
    entrada: 'bool',
    elementos: (p) => (p.estado?.fechada ? [{ t: 'R', a: 'a', b: 'b', g: G_CONTATO }] : []),
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: p.estado?.fechada ? 'on' : 'off' }),
  },

  botao: {
    nome: 'Botão',
    pinos: ['a', 'b'],
    entrada: 'bool',
    momentaneo: true,
    temporal: (p) => !!p.props?.quica,
    // estado.fechada = apertado. Botão NF (props.nf) conduz solto e abre quando apertado.
    // Botão que quica (props.quica): ao apertar, o contato fecha, abre e fecha de novo (estado.tq conta os tiques).
    elementos: (p) => {
      const quicando = p.props?.quica && p.estado?.fechada && (p.estado?.tq ?? 0) === 1;
      return !!p.estado?.fechada !== !!p.props?.nf && !quicando ? [{ t: 'R', a: 'a', b: 'b', g: G_CONTATO }] : [];
    },
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: p.estado?.fechada ? 'on' : 'off' }),
    aoTique: (p) => (p.props?.quica ? { tq: p.estado?.fechada ? (p.estado.tq ?? 0) + 1 : undefined } : null),
  },

  capacitor: {
    nome: 'Capacitor',
    pinos: ['a', 'b'],
    temporal: () => true,
    // Modelo companheiro (Euler implícito): condutância C/dt em paralelo com uma fonte de corrente
    // que lembra a tensão do tique anterior (estado.vc). O pino "a" é o positivo.
    elementos: (p) => {
      const g = ((p.props?.c ?? 100) * 1e-6) / DT;
      return [{ t: 'R', a: 'a', b: 'b', g }, { t: 'I', a: 'a', b: 'b', i: -g * (p.estado?.vc ?? 0) }];
    },
    observar: (p, V) => {
      const v = V.a - V.b;
      return { v, carga: Math.max(0, Math.min(1, v / 5)), nivel: v > 0.5 ? 'on' : 'off', falha: v < -1 ? 'invertido' : null };
    },
    aoTique: (p, obs) => ({ vc: obs.v }),
  },

  ldr: {
    nome: 'Sensor de luz (LDR)',
    pinos: ['a', 'b'],
    entrada: 'bool',
    // estado.fechada = sensor tampado (escuro). No claro o LDR conduz bem; no escuro quase nada.
    elementos: (p) => [{ t: 'R', a: 'a', b: 'b', g: 1 / (p.estado?.fechada ? 200000 : 1000) }],
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: p.estado?.fechada ? 'off' : 'on' }),
  },

  comutadora: {
    nome: 'Chave de 2 posições',
    pinos: ['c', 'a', 'b'],
    entrada: 'ab',
    elementos: (p) => [{ t: 'R', a: 'c', b: p.estado?.pos === 'b' ? 'b' : 'a', g: G_CONTATO }],
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: 'on' }),
  },

  motor: {
    nome: 'Ventoinha',
    pinos: ['a', 'b'],
    saida: true,
    indutivo: ['a', 'b'],
    elementos: (p) => [{ t: 'R', a: 'a', b: 'b', g: 1 / (40 * ((p.props?.vn ?? 5) / 5) ** 2) }],
    observar: (p, V, I) => {
      const v = V.a - V.b;
      const vn = p.props?.vn ?? 5;
      const liga = Math.abs(v) >= 0.4 * vn;
      return { i: I[0], inom: vn / (40 * (vn / 5) ** 2), v, giro: v / vn, nivel: liga ? 'on' : 'off', sentido: liga ? (v > 0 ? 'horario' : 'anti') : null };
    },
    // PWM: a ventoinha gira na proporção do tempo ligado
    misturar: (a, b, d) => {
      const giro = b.giro + d * (a.giro - b.giro);
      const g = Math.abs(giro);
      return { giro, nivel: g >= 0.6 ? 'on' : g >= 0.15 ? 'fraco' : 'off', sentido: g >= 0.15 ? (giro > 0 ? 'horario' : 'anti') : null };
    },
  },

  buzzer: {
    nome: 'Buzzer',
    pinos: ['pos', 'neg'],
    saida: true,
    // Buzzer ativo tem polaridade: invertido, não toca.
    elementos: () => [{ t: 'D', a: 'pos', k: 'neg', vf: 0.7, rd: 230 }],
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: (I[0] ?? 0) >= 0.008 ? 'on' : 'off' }),
  },

  diodo: {
    nome: 'Diodo',
    pinos: ['a', 'k'],
    elementos: () => [{ t: 'D', a: 'a', k: 'k', vf: 0.7, rd: 0.5 }],
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: (I[0] ?? 0) > 0.0005 ? 'on' : 'off' }),
  },

  // Relé: uma bobina (b1-b2) que, energizada, move o contato comum (com) do NF para o NA.
  // Bobina e contatos não têm ligação elétrica entre si: é o isolamento galvânico.
  rele: {
    nome: 'Relé',
    pinos: ['b1', 'b2', 'nf', 'com', 'na'],
    saida: true,
    indutivo: ['b1', 'b2'],
    elementos: (p) => [
      { t: 'R', a: 'b1', b: 'b2', g: 1 / (70 * ((p.props?.vn ?? 5) / 5) ** 2) },
      { t: 'R', a: 'com', b: p.estado?.ativo ? 'na' : 'nf', g: G_CONTATO },
    ],
    observar: (p, V, I) => ({
      i: I[0], inom: (p.props?.vn ?? 5) / (70 * ((p.props?.vn ?? 5) / 5) ** 2),
      nivel: p.estado?.oscila ? 'oscila' : p.estado?.ativo ? 'on' : 'off',
    }),
    // arma com 60% da corrente nominal e só solta abaixo de 25% (histerese, como no relé de verdade)
    evoluir: (p, obs) => {
      const r = Math.abs(obs.i) / obs.inom;
      const ativo = p.estado?.ativo ? r >= 0.25 : r >= 0.6;
      return ativo !== !!p.estado?.ativo ? { ativo } : null;
    },
  },

  // Transistor NPN como chave: uma corrente pequena na base (B→E) libera uma corrente grande do coletor ao emissor.
  // Ganho 100. Saturado conduz como chave fechada; com pouca base, deixa passar só ganho × corrente de base.
  npn: {
    nome: 'Transistor NPN',
    pinos: ['c', 'b', 'e'],
    elementos: (p) => {
      if (p.estado?.queimado) return [];
      const es = [{ t: 'D', a: 'b', k: 'e', vf: 0.7, rd: 20 }];
      if (p.estado?.modo === 'sat') es.push({ t: 'R', a: 'c', b: 'e', g: 5 });
      else if (p.estado?.modo === 'ativo') es.push({ t: 'I', a: 'c', b: 'e', i: p.estado.ic });
      return es;
    },
    observar: (p, V, I) => {
      const ib = I[0] ?? 0;
      const ic = p.estado?.modo === 'ativo' ? p.estado.ic : (I[1] ?? 0);
      const modo = p.estado?.queimado ? 'corte' : (p.estado?.modo ?? 'corte');
      return {
        ib, ic, vce: V.c - V.e, queimado: !!p.estado?.queimado,
        nivel: modo === 'sat' ? 'on' : modo === 'ativo' ? 'fraco' : 'off',
        falha: ib > 0.05 || ic > 0.8 ? 'queima' : null,
      };
    },
    evoluir: (p, obs) => {
      if (p.estado?.queimado) return null;
      const modo = p.estado?.modo ?? 'corte';
      const teto = 100 * obs.ib;
      if (obs.ib < 2e-6) return modo === 'corte' ? null : { modo: 'corte', ic: 0 };
      if (modo === 'corte') return { modo: 'sat', ic: 0 };
      if (modo === 'sat') return obs.ic > teto * 1.05 ? { modo: 'ativo', ic: teto } : null;
      if (obs.vce < 0.1) return { modo: 'sat', ic: 0 };
      return Math.abs(p.estado.ic - teto) > teto * 0.03 ? { modo: 'ativo', ic: teto } : null;
    },
  },

  // MOSFET canal N de nível lógico: quem manda é a tensão no gate, não a corrente. O gate não consome nada,
  // mas se ficar solto ("flutuando") o MOSFET liga e desliga sozinho. Por isso o resistor de pull-down.
  mosfet: {
    nome: 'MOSFET',
    pinos: ['d', 'g', 's'],
    elementos: (p) => {
      const es = [{ t: 'D', a: 's', k: 'd', vf: 0.7, rd: 0.5 }];
      if (p.estado?.on) es.push({ t: 'R', a: 'd', b: 's', g: 10 });
      return es;
    },
    observar: (p, V, I, viv) => {
      const solto = !viv?.g;
      // Gate solto guarda a carga: o MOSFET fica como estava. Preso em "ligado", vira falha de gate flutuando.
      return { vgs: V.g - V.s, solto, i: I[1] ?? 0, nivel: p.estado?.on ? 'on' : 'off', falha: solto && p.estado?.on ? 'flutua' : null };
    },
    evoluir: (p, obs) => {
      const on = obs.solto ? !!p.estado?.on : (p.estado?.on ? obs.vgs > 1.5 : obs.vgs >= 2.5);
      return on !== !!p.estado?.on ? { on } : null;
    },
  },

  chave01: {
    nome: 'Chave 0/1',
    pinos: ['y'],
    entrada: 'bool',
    elementos: (p) => saidaLogica(p.estado?.fechada),
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: p.estado?.fechada ? 'on' : 'off', falha: sobrecarga(I) }),
  },

  botao01: {
    nome: 'Botão 0/1',
    pinos: ['y'],
    entrada: 'bool',
    momentaneo: true,
    elementos: (p) => saidaLogica(p.estado?.fechada),
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: p.estado?.fechada ? 'on' : 'off', falha: sobrecarga(I) }),
  },

  flipflop: {
    nome: 'Flip-flop D',
    pinos: ['d', 'ck', 'q', 'nq'],
    // Guarda um bit: na subida do relógio (CK), copia o que está em D para a saída Q. A outra saída é Q invertida.
    elementos: (p) => [
      { t: 'V', p: 'q', n: '#', v: p.estado?.q ? 5 : 0, r: 50, imax: 1 },
      { t: 'V', p: 'nq', n: '#', v: p.estado?.q ? 0 : 5, r: 50, imax: 1 },
    ],
    observar: (p, V, I, viv) => ({
      // o relógio tem dois limiares (sobe em 2,5 V, só desce em 1,5 V) para um sinal lento não contar duas vezes
      d: !!viv?.d && V.d > V_LOGICO, ck: !!viv?.ck && V.ck > (p.estado?.ckAnt ? 1.5 : V_LOGICO), nivel: p.estado?.q ? 'on' : 'off',
      falha: Math.max(Math.abs(I[0] ?? 0), Math.abs(I[1] ?? 0)) > I_LOGICA_MAX ? 'sobrecarga' : null,
    }),
    evoluir: (p, obs) => {
      // ao ligar, só anota como o relógio está: subida de verdade é a que acontece depois
      if (p.estado?.ckAnt === undefined) return { ckAnt: obs.ck };
      if (obs.ck && !p.estado?.ckAnt) return { ckAnt: true, q: obs.d };
      if (!obs.ck && p.estado?.ckAnt) return { ckAnt: false };
      return null;
    },
  },

  ledlog: {
    nome: 'Luz',
    pinos: ['a'],
    saida: true,
    // LED indicador com resistor e GND já embutidos: acende com nível 1.
    elementos: () => [{ t: 'R', a: 'a', b: '#', g: 1 / 1000 }],
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: V.a > V_LOGICO ? 'on' : 'off' }),
  },

  inversor: {
    nome: 'Porta NÃO',
    pinos: ['a', 'y'],
    elementos: (p) => saidaLogica(p.estado?.y),
    umPorVez: true,
    observar: (p, V, I, viv) => {
      const solta = !viv?.a;
      // Schmitt (props.schmitt): dois limiares. A entrada só "vira 1" acima de 3,3 V e só "volta a 0" abaixo de 1,7 V.
      const alto = p.props?.schmitt ? V.a > (p.estado?.y ? 3.3 : 1.7) : V.a > V_LOGICO;
      return { i: I[0] ?? 0, soltas: solta ? ['a'] : [], alvo: !solta && !alto, nivel: p.estado?.y ? 'on' : 'off', falha: sobrecarga(I) };
    },
    evoluir: evoluirLogica,
  },

  porta: {
    nome: 'Porta lógica',
    pinos: ['a', 'b', 'y'],
    umPorVez: true,
    elementos: (p) => saidaLogica(p.estado?.y),
    observar: (p, V, I, viv) => {
      const soltas = ['a', 'b'].filter((pino) => !viv?.[pino]);
      // Entrada solta não é 0 nem 1: a porta não responde. Só vira falha se a outra entrada já está ligada.
      const alvo = soltas.length ? false : !!LOGICA[p.props?.tipo ?? 'e'](V.a > V_LOGICO, V.b > V_LOGICO);
      return { i: I[0] ?? 0, soltas, alvo, nivel: p.estado?.y ? 'on' : 'off', falha: sobrecarga(I) ?? (soltas.length === 1 ? 'solta' : null) };
    },
    evoluir: evoluirLogica,
  },

  display: {
    nome: 'Display de traços',
    pinos: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    saida: true,
    // Sete LEDs em forma de traço, cada um com resistor e GND embutidos. O conjunto aceso forma (ou não) um algarismo.
    elementos: () => ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((x) => ({ t: 'R', a: x, b: '#', g: 1 / 1000 })),
    observar: (p, V) => {
      const seg = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].filter((x) => V[x] > V_LOGICO).join('');
      const n = SEGMENTOS.indexOf(seg);
      return { seg, nivel: !seg ? 'off' : n >= 0 ? `d${n}` : 'on' };
    },
  },

  numero: {
    nome: 'Display',
    pinos: ['b4', 'b2', 'b1'],
    saida: true,
    porValor: true,   // "piscar", para ele, é trocar de número
    // Display com o decodificador embutido: recebe um número em binário (pesos 4, 2 e 1) e acende os traços certos.
    // As entradas têm pull-down interno: sem fio, valem 0.
    elementos: () => ['b4', 'b2', 'b1'].map((i) => ({ t: 'R', a: i, b: '#', g: 1 / 100000 })),
    observar: (p, V, I, viv) => {
      const bit = (i) => (viv?.[i] && V[i] > V_LOGICO ? 1 : 0);
      const valor = bit('b4') * 4 + bit('b2') * 2 + bit('b1');
      return { valor, seg: SEGMENTOS[valor], nivel: `d${valor}` };
    },
  },

  somador: {
    nome: 'Somador',
    pinos: ['a', 'b', 'cin', 'cout', 's'],
    umPorVez: true,
    // Soma três bits (A, B e o vai-um que vem da casa anterior): sai a soma (S) e o vai-um para a casa seguinte.
    // A entrada "vem" tem pull-down interno: sem fio, vale 0 (é a primeira casa da conta).
    elementos: (p) => [...saidasChip(p, ['cout', 's']), ...entradasChip(['a', 'b']), { t: 'R', a: 'cin', b: '#', g: 1 / 100000 }],
    observar: (p, V, I, viv) => {
      const { soltas, bits, pronto, falha } = lerChip(V, viv, ['a', 'b']);
      const n = pronto ? bits[0] + bits[1] + (viv?.cin && V.cin > V_LOGICO ? 1 : 0) : 0;
      return { soltas, alvo: { cout: n >= 2, s: n % 2 === 1 }, valor: n, falha: sobrecargaChip(I, 2) ?? falha, nivel: n ? 'on' : 'off' };
    },
    evoluir: evoluirChip,
  },

  contador: {
    nome: 'Contador',
    pinos: ['ck', 'zera', 'q4', 'q2', 'q1'],
    // Conta de 0 a 7 em binário: soma 1 a cada subida do relógio. Zera em 1 volta a contagem para 0 na hora.
    // O pino Zera tem pull-down interno: sem fio, vale 0.
    elementos: (p) => [...saidasChip(p, ['q4', 'q2', 'q1']), ...entradasChip(['ck']), { t: 'R', a: 'zera', b: '#', g: 1 / 100000 }],
    observar: (p, V, I, viv) => ({
      ck: !!viv?.ck && V.ck > (p.estado?.ckAnt ? 1.5 : V_LOGICO), zera: !!viv?.zera && V.zera > V_LOGICO,
      valor: p.estado?.n ?? 0, falha: sobrecargaChip(I, 3), nivel: (p.estado?.n ?? 0) ? 'on' : 'off',
    }),
    evoluir: (p, obs) => {
      const n = p.estado?.n ?? 0;
      if (p.estado?.ckAnt === undefined) return { ckAnt: obs.ck, n: 0, s: bitsDe(0, ['q4', 'q2', 'q1']) };
      if (obs.zera) return n !== 0 || obs.ck !== p.estado.ckAnt ? { ckAnt: obs.ck, n: 0, s: bitsDe(0, ['q4', 'q2', 'q1']) } : null;
      if (obs.ck && !p.estado.ckAnt) { const m = (n + 1) % 8; return { ckAnt: true, n: m, s: bitsDe(m, ['q4', 'q2', 'q1']) }; }
      if (!obs.ck && p.estado.ckAnt) return { ckAnt: false };
      return null;
    },
  },

  memoria: {
    nome: 'Memória',
    pinos: ['a2', 'a1', 'd4', 'd2', 'd1'],
    umPorVez: true,
    // Memória só de leitura com 4 gavetas (props.dados, números de 0 a 7): o endereço escolhe a gaveta e o número dela sai em binário.
    elementos: (p) => [...saidasChip(p, ['d4', 'd2', 'd1']), ...entradasChip(['a2', 'a1'])],
    observar: (p, V, I, viv) => {
      const { soltas, bits, pronto, falha } = lerChip(V, viv, ['a2', 'a1']);
      const end = pronto ? bits[0] * 2 + bits[1] * 1 : null;
      const valor = end === null ? 0 : (p.props?.dados ?? [0, 0, 0, 0])[end] ?? 0;
      return { soltas, end, valor, alvo: bitsDe(valor, ['d4', 'd2', 'd1']), falha: sobrecargaChip(I, 3) ?? falha, nivel: valor ? 'on' : 'off' };
    },
    evoluir: evoluirChip,
  },

  pot: {
    nome: 'Potenciômetro',
    pinos: ['a', 'w', 'b'],
    entrada: 'n3',
    // Trilha de 10 kΩ com um cursor (w) que desliza: estado.pos 0 = mínimo, 1 = meio, 2 = máximo.
    // Com "a" no + e "b" no GND, a tensão no cursor sobe conforme o botão gira.
    elementos: (p) => {
      const k = [0.01, 0.5, 0.99][p.estado?.pos ?? 0];
      return [{ t: 'R', a: 'a', b: 'w', g: 1 / (10000 * (1 - k)) }, { t: 'R', a: 'w', b: 'b', g: 1 / (10000 * k) }];
    },
    observar: (p, V) => ({ v: V.w, nivel: 'on' }),
  },

  esp32: {
    nome: 'ESP32',
    pinos: (p) => [...(p.props?.esq ?? []), ...(p.props?.dir ?? [])],
    temporal: (p) => (p.props?.regras ?? []).some((r) => `${r.entao}|${r.senao}`.includes('pisca')),
    // saídas em PWM parcial: o simulador resolve a fase ligada e a desligada e mistura (ver assentar)
    dutyParcial: (p) => Object.values(p.estado?.out ?? {}).filter((d) => typeof d === 'number' && d > 0 && d < 1),
    elementos: (p) => planoEsp(p).map((x) => x.el),
    observar: (p, V, I, viv) => {
      const plano = planoEsp(p);
      const { saidas, entradas } = pinosDoPrograma(p.props?.regras);
      const leituras = {};
      let falha = null;
      for (const pino of pinosDe(p)) {
        if (!ehGpio(pino)) continue;
        const v = V[pino] ?? 0;
        leituras[pino] = { v, d: v > 1.65 ? 1 : 0, a: Math.max(0, Math.min(4095, Math.round((v / 3.3) * 4095))), vivo: !!viv?.[pino] };
        if (v > 3.6 || v < -0.3) falha = 'sobretensao';
      }
      plano.forEach((x, k) => {
        const i = Math.abs(I[k] ?? 0);
        if (!falha && ((x.papel === 'saida' && i > 0.03) || (x.papel === 'fonte' && i > 0.5))) falha = 'sobrecarga';
      });
      for (const [pino, e] of entradas) if (!falha && !e.pull && leituras[pino] && !leituras[pino].vivo) falha = 'entradaSolta';
      return { leituras, out: p.estado?.out ?? {}, saidas: [...saidas], nivel: 'on', falha };
    },
    evoluir: (p, obs) => {
      const r = rodar(p.props?.regras, (pino) => obs.leituras[pino] ?? { d: 0, a: 0 }, p.estado?.t ?? 0, p.estado?.mem);
      const prog = JSON.stringify(r);
      return prog !== p.estado?.prog ? { out: r.out, mem: r.mem, prog } : null;
    },
    aoTique: (p) => ({ t: (p.estado?.t ?? 0) + DT }),
  },

  servo: {
    nome: 'Servo',
    pinos: ['s', 'v', 'g'],
    saida: true,
    // Servo de modelismo: + e − em 5 V, e um fio de sinal. O ângulo vem da largura do pulso que chega no sinal.
    elementos: () => [{ t: 'R', a: 'v', b: 'g', g: 1 / 500 }],
    observar: (p, V) => ({ alimentado: V.v - V.g >= 4, sinal: V.s - V.g > 1.65, angulo: null, nivel: 'off' }),
    misturar: (a, b, d) => {
      if (!a.alimentado || !a.sinal || b.sinal) return { angulo: null, nivel: 'off' };
      const angulo = Math.max(0, Math.min(180, ((d - 0.025) / 0.1) * 180));
      return { angulo, nivel: angulo < 20 ? 'a0' : Math.abs(angulo - 90) < 20 ? 'a90' : angulo > 160 ? 'a180' : 'meio' };
    },
  },

  ponteh: {
    nome: 'Ponte H',
    pinos: ['in1', 'in2', 'out1', 'out2', 'vm', 'gnd'],
    // Quatro chaves eletrônicas em volta do motor. Cada entrada em 1 leva a sua saída ao + do motor; em 0, ao GND.
    elementos: (p) => [1, 2].map((k) => (p.estado?.['a' + k]
      ? { t: 'R', a: 'vm', b: 'out' + k, g: 2 }
      : { t: 'R', a: 'out' + k, b: 'gnd', g: 2 })),
    observar: (p, V) => ({ in1: V.in1 - V.gnd > 1.65, in2: V.in2 - V.gnd > 1.65, nivel: 'on' }),
    evoluir: (p, obs) => (obs.in1 !== !!p.estado?.a1 || obs.in2 !== !!p.estado?.a2 ? { a1: obs.in1, a2: obs.in2 } : null),
  },

  ir: {
    nome: 'Receptor infravermelho',
    pinos: ['out', 'g', 'v'],
    entrada: 'bool',
    // Receptor de controle remoto: a saída descansa em nível alto e cai para 0 enquanto chega sinal (estado.fechada).
    elementos: (p) => [
      { t: 'R', a: 'v', b: 'g', g: 1 / 5000 },
      { t: 'R', a: 'v', b: 'out', g: 1 / 10000 },
      ...(p.estado?.fechada ? [{ t: 'R', a: 'out', b: 'g', g: 1 / 100 }] : []),
    ],
    observar: (p) => ({ nivel: p.estado?.fechada ? 'on' : 'off' }),
  },

  oled: moduloDeDados('Tela OLED', 'i2c', { sda: 'g21', scl: 'g22' }),
  matriz: moduloDeDados('Matriz de LED', 'spi', { din: 'g23', clk: 'g18', cs: 'g5' }),
  mp3: moduloDeDados('Tocador de MP3', 'serial', { rx: 'g17' }),

  trilha: {
    nome: 'Trilha',
    pinos: (p) => Array.from({ length: p.props?.n ?? 3 }, (_, i) => 'p' + i),
    elementos: (p) => {
      const n = p.props?.n ?? 3;
      const es = [];
      // Trilha alimentada: como na protoboard com fonte encaixada, a régua já entrega +5 V, +12 V ou GND.
      if (p.props?.v !== undefined) es.push({ t: 'V', p: 'p0', n: '#', v: p.props.v, r: 0.25, imax: 1.5 });
      else if (p.props?.terra) es.push({ t: 'R', a: 'p0', b: '#', g: 1000 });
      for (let i = 0; i < n - 1; i++) es.push({ t: 'R', a: 'p' + i, b: 'p' + (i + 1), g: 50 });
      return es;
    },
    observar: () => ({ nivel: 'on' }),
  },
};

// Módulo que recebe dados do ESP32 por um barramento. Funciona quando está alimentado (3,3 V ou 5 V)
// e cada fio de dados chega ao pino certo da placa (reconhecido pela tensão de assinatura daquela linha).
function moduloDeDados(nome, barra, linhas) {
  const dados = Object.keys(linhas);
  return {
    nome, barra,
    pinos: ['v', 'g', ...dados],
    saida: true,
    elementos: () => [{ t: 'R', a: 'v', b: 'g', g: 1 / 1000 }],
    observar: (p, V) => {
      const alimentado = V.v - V.g > 2.8 && V.v - V.g < 5.6;
      const ligado = dados.every((d) => Math.abs((V[d] - V.g) - BARRAS[barra].pinos[linhas[d]]) < 0.2);
      return { alimentado, ligado, nivel: alimentado && ligado ? 'on' : 'off' };
    },
  };
}

// Elementos elétricos do ESP32, pino a pino: fontes de 3,3 V e 5 V, GND, saídas (0 V ou 3,3 V, fracas) e pull-ups internos.
function planoEsp(p) {
  const { saidas, entradas, linhas } = pinosDoPrograma(p.props?.regras);
  const plano = [];
  // barramento só "fala" quando há conteúdo para mandar (tela apagada e MP3 parado ficam mudos)
  const falando = (pino) => Object.entries(BARRAS).some(([b, def]) => pino in def.pinos && typeof p.estado?.out?.[b] === 'string');
  for (const pino of pinosDe(p)) {
    if (pino in linhas) {
      if (falando(pino)) plano.push({ pino, papel: 'barra', el: { t: 'V', p: pino, n: '#', v: linhas[pino], r: 1000, imax: 1 } });
      continue;
    }
    if (pino === '3v3') plano.push({ pino, papel: 'fonte', el: { t: 'V', p: pino, n: '#', v: 3.3, r: 0.5, imax: 0.8 } });
    else if (pino === '5v') plano.push({ pino, papel: 'fonte', el: { t: 'V', p: pino, n: '#', v: 5, r: 0.5, imax: 1 } });
    else if (pino.startsWith('gnd')) plano.push({ pino, papel: 'gnd', el: { t: 'R', a: pino, b: '#', g: 1000 } });
    else if (saidas.has(pino)) {
      const d = p.estado?.out?.[pino] ?? 0;
      const alto = d >= 1 || (d > 0 && p.estado?.fase !== 'baixa');
      plano.push({ pino, papel: 'saida', el: { t: 'V', p: pino, n: '#', v: alto ? 3.3 : 0, r: 40, imax: 1 } });
    } else if (entradas.get(pino)?.pull) plano.push({ pino, papel: 'pull', el: { t: 'V', p: pino, n: '#', v: 3.3, r: 45000, imax: 1 } });
  }
  return plano;
}

export function pinosDe(peca) {
  const m = MODELOS[peca.tipo];
  if (!m) throw new Error('Peça desconhecida: ' + peca.tipo);
  return typeof m.pinos === 'function' ? m.pinos(peca) : m.pinos;
}

// Aplica um valor de entrada (vindo de um teste ou do toque) ao estado da peça.
export function definirEntrada(peca, valor) {
  const tipo = MODELOS[peca.tipo].entrada;
  if (tipo === 'bool') peca.estado = { ...peca.estado, fechada: !!valor };
  else if (tipo === 'ab') peca.estado = { ...peca.estado, pos: valor === 'b' ? 'b' : 'a' };
  else if (tipo === 'n3') peca.estado = { ...peca.estado, pos: Math.max(0, Math.min(2, Number(valor) || 0)) };
  else throw new Error(`Peça ${peca.id} (${peca.tipo}) não é uma entrada`);
}

export function lerEntrada(peca) {
  const tipo = MODELOS[peca.tipo].entrada;
  if (tipo === 'bool') return !!peca.estado?.fechada;
  if (tipo === 'ab') return peca.estado?.pos === 'b' ? 'b' : 'a';
  if (tipo === 'n3') return peca.estado?.pos ?? 0;
  return undefined;
}
