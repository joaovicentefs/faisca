import { CAPITULO_1 } from './cap01.js';
import { CAPITULO_2 } from './cap02.js';
import { CAPITULO_3 } from './cap03.js';
import { CAPITULO_4 } from './cap04.js';
import { CAPITULO_5 } from './cap05.js';
import { CAPITULO_6 } from './cap06.js';
import { CAPITULO_7 } from './cap07.js';
import { CAPITULO_8 } from './cap08.js';

export const CAPITULOS = [CAPITULO_1, CAPITULO_2, CAPITULO_3, CAPITULO_4, CAPITULO_5, CAPITULO_6, CAPITULO_7, CAPITULO_8];

// Roteiro dos próximos capítulos (ainda sem fases). Aparece no mapa como "em construção".
export const ROTEIRO = [];

export const FASES = CAPITULOS.flatMap((c) => c.fases.map((f, i) => ({ ...f, cap: c.n, n: i + 1 })));

// Em que fase cada peça passa a existir no modo Bancada.
export const LIBERA_PECA = {
  fonte: 'c1-02', lampada: 'c1-02', chave: 'c1-03', botao: 'c1-04', motor: 'c1-04',
  resistor: 'c1-06', led: 'c1-06', comutadora: 'c1-13', buzzer: 'c1-15', trilha: 'c1-15',
  rele: 'c2-01', diodo: 'c2-08',
  npn: 'c3-03', mosfet: 'c3-08',
  chave01: 'c4-01', ledlog: 'c4-01', inversor: 'c4-02', porta: 'c4-03',
  botao01: 'c5-01', flipflop: 'c5-02', capacitor: 'c5-06', ldr: 'c5-13',
  esp32: 'c6-01', pot: 'c6-10',
  servo: 'c7-01', ponteh: 'c7-04', ir: 'c7-06', oled: 'c7-08', matriz: 'c7-11', mp3: 'c7-13',
  display: 'c8-01', numero: 'c8-03', somador: 'c8-04', contador: 'c8-08', memoria: 'c8-12',
};
