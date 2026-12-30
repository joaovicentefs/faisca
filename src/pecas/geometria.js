// Geometria das peças no tabuleiro: posição dos pinos (relativa ao centro da peça),
// direção de saída do fio e meia-extensão do corpo. Puro, usado pela interface e pelo verificador.
import { pinosDe } from '../motor/modelos.js';

const CIMA = [0, -1], BAIXO = [0, 1], ESQ = [-1, 0], DIR = [1, 0], LIVRE = [0, 0];

export const GEOMETRIA = {
  fonte:      { meia: [56, 70], pinos: { pos: { x: -26, y: -66, dir: CIMA, rotulo: '+' }, neg: { x: 26, y: -66, dir: CIMA, rotulo: 'GND' } } },
  lampada:    { meia: [38, 50], pinos: { a: { x: -20, y: 50, dir: BAIXO }, b: { x: 20, y: 50, dir: BAIXO } } },
  led:        { meia: [26, 48], pinos: { a: { x: -20, y: 48, dir: BAIXO, rotulo: '+' }, k: { x: 20, y: 48, dir: BAIXO, rotulo: '−' } } },
  resistor:   { meia: [50, 16], pinos: { a: { x: -50, y: 0, dir: ESQ }, b: { x: 50, y: 0, dir: DIR } } },
  chave:      { meia: [50, 24], pinos: { a: { x: -50, y: 0, dir: ESQ }, b: { x: 50, y: 0, dir: DIR } } },
  botao:      { meia: [44, 30], pinos: { a: { x: -44, y: 0, dir: ESQ }, b: { x: 44, y: 0, dir: DIR } } },
  motor:      { meia: [38, 52], pinos: { a: { x: -20, y: 52, dir: BAIXO }, b: { x: 20, y: 52, dir: BAIXO } } },
  buzzer:     { meia: [32, 48], pinos: { pos: { x: -20, y: 48, dir: BAIXO, rotulo: '+' }, neg: { x: 20, y: 48, dir: BAIXO, rotulo: '−' } } },
  diodo:      { meia: [44, 14], pinos: { a: { x: -44, y: 0, dir: ESQ, rotulo: 'A' }, k: { x: 44, y: 0, dir: DIR, rotulo: 'K' } } },
  rele:       { meia: [100, 52], pinos: {
    b1: { x: -84, y: 52, dir: BAIXO }, b2: { x: -36, y: 52, dir: BAIXO },
    nf: { x: 12, y: 52, dir: BAIXO }, com: { x: 48, y: 52, dir: BAIXO }, na: { x: 84, y: 52, dir: BAIXO } } },
  npn:        { meia: [32, 40], pinos: { c: { x: 0, y: -40, dir: CIMA, rotulo: 'C' }, b: { x: -40, y: 0, dir: ESQ, rotulo: 'B' }, e: { x: 0, y: 40, dir: BAIXO, rotulo: 'E' } } },
  mosfet:     { meia: [32, 40], pinos: { d: { x: 0, y: -40, dir: CIMA, rotulo: 'D' }, g: { x: -40, y: 0, dir: ESQ, rotulo: 'G' }, s: { x: 0, y: 40, dir: BAIXO, rotulo: 'S' } } },
  capacitor:  { meia: [24, 44], pinos: { a: { x: 0, y: -44, dir: CIMA, rotulo: '+' }, b: { x: 0, y: 44, dir: BAIXO, rotulo: '−' } } },
  ldr:        { meia: [44, 22], pinos: { a: { x: -44, y: 0, dir: ESQ }, b: { x: 44, y: 0, dir: DIR } } },
  botao01:    { meia: [28, 30], pinos: { y: { x: 0, y: 30, dir: BAIXO } } },
  flipflop:   { meia: [40, 44], pinos: {
    d: { x: -20, y: -44, dir: CIMA }, ck: { x: 20, y: -44, dir: CIMA }, q: { x: -20, y: 44, dir: BAIXO }, nq: { x: 20, y: 44, dir: BAIXO } } },
  servo:      { meia: [44, 40], pinos: { s: { x: -36, y: 40, dir: BAIXO, rotulo: 'S' }, v: { x: 0, y: 40, dir: BAIXO, rotulo: '+' }, g: { x: 36, y: 40, dir: BAIXO, rotulo: '−' } } },
  ir:         { meia: [44, 40], pinos: { out: { x: -36, y: 40, dir: BAIXO, rotulo: 'S' }, g: { x: 0, y: 40, dir: BAIXO, rotulo: '−' }, v: { x: 36, y: 40, dir: BAIXO, rotulo: '+' } } },
  mp3:        { meia: [44, 40], pinos: { v: { x: -36, y: 40, dir: BAIXO, rotulo: '+' }, rx: { x: 0, y: 40, dir: BAIXO, rotulo: 'RX' }, g: { x: 36, y: 40, dir: BAIXO, rotulo: '−' } } },
  ponteh:     { meia: [50, 50], pinos: {
    in1: { x: -20, y: -50, dir: CIMA, rotulo: 'IN1' }, in2: { x: 20, y: -50, dir: CIMA, rotulo: 'IN2' },
    out1: { x: -20, y: 50, dir: BAIXO }, out2: { x: 20, y: 50, dir: BAIXO },
    vm: { x: -50, y: -20, dir: ESQ, rotulo: '+' }, gnd: { x: -50, y: 20, dir: ESQ, rotulo: '−' } } },
  oled:       { meia: [64, 44], pinos: {
    g: { x: -54, y: -44, dir: CIMA, rotulo: '−' }, v: { x: -18, y: -44, dir: CIMA, rotulo: '+' },
    scl: { x: 18, y: -44, dir: CIMA, rotulo: 'SCL' }, sda: { x: 54, y: -44, dir: CIMA, rotulo: 'SDA' } } },
  matriz:     { meia: [60, 96], pinos: {
    v: { x: -60, y: -80, dir: ESQ, rotulo: '+' }, g: { x: -60, y: -40, dir: ESQ, rotulo: '−' }, din: { x: -60, y: 0, dir: ESQ, rotulo: 'DIN' },
    cs: { x: -60, y: 40, dir: ESQ, rotulo: 'CS' }, clk: { x: -60, y: 80, dir: ESQ, rotulo: 'CLK' } } },
  pot:        { meia: [40, 40], pinos: { a: { x: -36, y: 40, dir: BAIXO, rotulo: '+' }, w: { x: 0, y: 40, dir: BAIXO }, b: { x: 36, y: 40, dir: BAIXO, rotulo: '−' } } },
  chave01:    { meia: [28, 30], pinos: { y: { x: 0, y: 30, dir: BAIXO } } },
  display:    { meia: [56, 72], pinos: {
    a: { x: -56, y: -54, dir: ESQ }, b: { x: -56, y: -18, dir: ESQ }, c: { x: -56, y: 18, dir: ESQ }, d: { x: -56, y: 54, dir: ESQ },
    e: { x: 56, y: -36, dir: DIR }, f: { x: 56, y: 0, dir: DIR }, g: { x: 56, y: 36, dir: DIR } } },
  numero:     { meia: [56, 66], pinos: { b4: { x: -40, y: -66, dir: CIMA }, b2: { x: 0, y: -66, dir: CIMA }, b1: { x: 40, y: -66, dir: CIMA } } },
  somador:    { meia: [56, 44], pinos: {
    a: { x: -40, y: -44, dir: CIMA }, b: { x: 0, y: -44, dir: CIMA }, cin: { x: 40, y: -44, dir: CIMA }, cout: { x: -20, y: 44, dir: BAIXO }, s: { x: 20, y: 44, dir: BAIXO } } },
  contador:   { meia: [56, 44], pinos: {
    ck: { x: -20, y: -44, dir: CIMA }, zera: { x: 20, y: -44, dir: CIMA }, q4: { x: -40, y: 44, dir: BAIXO }, q2: { x: 0, y: 44, dir: BAIXO }, q1: { x: 40, y: 44, dir: BAIXO } } },
  memoria:    { meia: [56, 56], pinos: {
    a2: { x: -20, y: -56, dir: CIMA }, a1: { x: 20, y: -56, dir: CIMA }, d4: { x: -40, y: 56, dir: BAIXO }, d2: { x: 0, y: 56, dir: BAIXO }, d1: { x: 40, y: 56, dir: BAIXO } } },
  ledlog:     { meia: [22, 34], pinos: { a: { x: 0, y: -34, dir: CIMA } } },
  inversor:   { meia: [28, 40], pinos: { a: { x: 0, y: -40, dir: CIMA }, y: { x: 0, y: 40, dir: BAIXO } } },
  porta:      { meia: [34, 40], pinos: { a: { x: -20, y: -40, dir: CIMA }, b: { x: 20, y: -40, dir: CIMA }, y: { x: 0, y: 40, dir: BAIXO } } },
  comutadora: { meia: [48, 40], pinos: { c: { x: 0, y: 40, dir: BAIXO, rotulo: 'C' }, a: { x: -34, y: -36, dir: CIMA, rotulo: 'A' }, b: { x: 34, y: -36, dir: CIMA, rotulo: 'B' } } },
};

function girar([x, y], rot) {
  switch (((rot % 360) + 360) % 360) {
    case 90: return [-y, x];
    case 180: return [-x, -y];
    case 270: return [y, -x];
    default: return [x, y];
  }
}

export function pinoLocal(peca, pino) {
  if (peca.tipo === 'trilha') {
    const n = peca.props?.n ?? 3;
    const passo = peca.props?.passo ?? 60;
    const i = Number(pino.slice(1));
    return { x: (i - (n - 1) / 2) * passo, y: 0, dir: LIVRE };
  }
  if (peca.tipo === 'esp32') {
    // pinos em duas colunas, de cima para baixo: props.esq à esquerda, props.dir à direita
    const esq = peca.props?.esq ?? [], dir = peca.props?.dir ?? [];
    const linhas = Math.max(esq.length, dir.length);
    const lado = esq.includes(pino) ? -1 : 1;
    const i = (lado < 0 ? esq : dir).indexOf(pino);
    if (i < 0) throw new Error(`Pino ${pino} não existe neste ESP32`);
    return { x: lado * 66, y: (i - (linhas - 1) / 2) * 40, dir: lado < 0 ? ESQ : DIR };
  }
  const g = GEOMETRIA[peca.tipo]?.pinos[pino];
  if (!g) throw new Error(`Pino ${pino} não existe em ${peca.tipo}`);
  return g;
}

// Posição do pino em coordenadas do tabuleiro, já com a rotação da peça.
export function posicaoPino(peca, pino) {
  const g = pinoLocal(peca, pino);
  const [x, y] = girar([g.x, g.y], peca.rot ?? 0);
  const dir = girar(g.dir, peca.rot ?? 0);
  return { x: peca.x + x, y: peca.y + y, dir, rotulo: g.rotulo };
}

export function meiaExtensao(peca) {
  if (peca.tipo === 'trilha') {
    const n = peca.props?.n ?? 3;
    const passo = peca.props?.passo ?? 60;
    const w = ((n - 1) * passo) / 2 + 22;
    return (peca.rot ?? 0) % 180 === 0 ? [w, 14] : [14, w];
  }
  if (peca.tipo === 'esp32') {
    const linhas = Math.max(peca.props?.esq?.length ?? 0, peca.props?.dir?.length ?? 0);
    const w = 66, h = ((linhas - 1) * 40) / 2 + 30;
    return (peca.rot ?? 0) % 180 === 0 ? [w, h] : [h, w];
  }
  const [w, h] = GEOMETRIA[peca.tipo].meia;
  return (peca.rot ?? 0) % 180 === 0 ? [w, h] : [h, w];
}

export function todosOsPinos(circ) {
  const lista = [];
  for (const p of circ.pecas) {
    for (const pino of pinosDe(p)) lista.push({ ref: p.id + '.' + pino, peca: p, pino, ...posicaoPino(p, pino) });
  }
  return lista;
}
