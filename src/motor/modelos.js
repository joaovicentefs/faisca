// Modelo elétrico de cada peça. Tudo aqui é puro (sem DOM): roda igual no navegador e no Node.
//
// Cada modelo descreve a peça com três primitivas que o simulador entende:
//   R: condutância entre dois pinos            { t:'R', a, b, g }
//   V: fonte real (tensão + resistência interna) { t:'V', p, n, v, r, imax }
//   D: diodo linear por partes (queda vf + rd)  { t:'D', a, k, vf, rd }
// Capítulos futuros (relé, transistor, capacitor, GPIO) entram como novos modelos
// usando as mesmas primitivas mais um estado interno iterado pelo simulador.

export const VF_LED = { vermelho: 2.0, amarelo: 2.0, verde: 2.1, azul: 3.0, branco: 3.0 };

const G_CONTATO = 20;        // contato fechado: 0,05 Ω
const I_LED_MAX = 0.03;      // acima de 30 mA o LED queima
const I_LED_ACESO = 0.003;   // a partir de 3 mA o brilho é útil
const I_LED_FRACO = 0.0001;

export const MODELOS = {
  fonte: {
    nome: 'Fonte 5 V',
    pinos: ['pos', 'neg'],
    elementos: (p) => [{ t: 'V', p: 'pos', n: 'neg', v: p.props?.v ?? 5, r: 0.25, imax: 1.5 }],
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: (I[0] ?? 0) > 0.0005 ? 'on' : 'off' }),
  },

  lampada: {
    nome: 'Lâmpada',
    pinos: ['a', 'b'],
    saida: true,
    elementos: () => [{ t: 'R', a: 'a', b: 'b', g: 1 / 50 }],   // 5 V, 100 mA, 0,5 W
    observar: (p, V, I) => {
      const brilho = Math.abs((V.a - V.b) * I[0]) / 0.5;
      return { i: I[0], brilho, nivel: brilho >= 0.6 ? 'on' : brilho >= 0.05 ? 'fraco' : 'off' };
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
    elementos: (p) => (p.estado?.fechada ? [{ t: 'R', a: 'a', b: 'b', g: G_CONTATO }] : []),
    observar: (p, V, I) => ({ i: I[0] ?? 0, nivel: p.estado?.fechada ? 'on' : 'off' }),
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
    elementos: () => [{ t: 'R', a: 'a', b: 'b', g: 1 / 40 }],
    observar: (p, V, I) => {
      const v = V.a - V.b;
      return { i: I[0], v, giro: v / 5, nivel: Math.abs(v) >= 2 ? 'on' : 'off' };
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

  trilha: {
    nome: 'Trilha',
    pinos: (p) => Array.from({ length: p.props?.n ?? 3 }, (_, i) => 'p' + i),
    elementos: (p) => {
      const n = p.props?.n ?? 3;
      const es = [];
      for (let i = 0; i < n - 1; i++) es.push({ t: 'R', a: 'p' + i, b: 'p' + (i + 1), g: 50 });
      return es;
    },
    observar: () => ({ nivel: 'on' }),
  },
};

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
  else throw new Error(`Peça ${peca.id} (${peca.tipo}) não é uma entrada`);
}

export function lerEntrada(peca) {
  const tipo = MODELOS[peca.tipo].entrada;
  if (tipo === 'bool') return !!peca.estado?.fechada;
  if (tipo === 'ab') return peca.estado?.pos === 'b' ? 'b' : 'a';
  return undefined;
}
