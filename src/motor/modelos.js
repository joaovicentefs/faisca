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
    // estado.fechada = apertado. Botão NF (props.nf) conduz solto e abre quando apertado.
    elementos: (p) => (!!p.estado?.fechada !== !!p.props?.nf ? [{ t: 'R', a: 'a', b: 'b', g: G_CONTATO }] : []),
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
    elementos: (p) => [{ t: 'R', a: 'a', b: 'b', g: 1 / (40 * ((p.props?.vn ?? 5) / 5) ** 2) }],
    observar: (p, V, I) => {
      const v = V.a - V.b;
      const vn = p.props?.vn ?? 5;
      const liga = Math.abs(v) >= 0.4 * vn;
      return { i: I[0], v, giro: v / vn, nivel: liga ? 'on' : 'off', sentido: liga ? (v > 0 ? 'horario' : 'anti') : null };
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
    indutivo: true,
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
