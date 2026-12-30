// Efeitos sonoros sintetizados com Web Audio: nenhum arquivo de áudio, funciona offline.
let ctx = null;
let mestre = null;
let ligado = true;
const continuos = {};

function audio() {
  if (!ligado) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      mestre = ctx.createGain();
      mestre.gain.value = 0.6;
      mestre.connect(ctx.destination);
    } catch { return null; }
  }
  return ctx.state === 'running' ? ctx : null;
}

// O navegador só libera áudio depois de um gesto. Chamado nos primeiros toques.
export function destravar() {
  if (!ligado) return;
  try {
    if (!ctx) audio();
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { /* sem áudio, o jogo segue */ }
}

export function definirSom(v) {
  ligado = v;
  if (!v) for (const nome of Object.keys(continuos)) continuo(nome, false);
}
export const somLigado = () => ligado;

function tom({ f = 440, f2, t = 0.1, tipo = 'sine', g = 0.2, atraso = 0, ataque = 0.006 }) {
  const c = audio();
  if (!c) return;
  const o = c.createOscillator();
  const a = c.createGain();
  const t0 = c.currentTime + atraso;
  o.type = tipo;
  o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + t);
  a.gain.setValueAtTime(0.0001, t0);
  a.gain.exponentialRampToValueAtTime(g, t0 + ataque);
  a.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
  o.connect(a).connect(mestre);
  o.start(t0);
  o.stop(t0 + t + 0.03);
}

let bufRuido = null;
function ruido({ t = 0.1, g = 0.2, f = 2000, f2, q = 0.8, atraso = 0, filtro = 'lowpass' }) {
  const c = audio();
  if (!c) return;
  if (!bufRuido) {
    bufRuido = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = bufRuido.getChannelData(0);
    let s = 12345;                       // ruído pseudoaleatório fixo: o som é sempre o mesmo
    for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; }
  }
  const src = c.createBufferSource();
  src.buffer = bufRuido;
  src.loop = true;
  const fl = c.createBiquadFilter();
  fl.type = filtro;
  fl.Q.value = q;
  const a = c.createGain();
  const t0 = c.currentTime + atraso;
  fl.frequency.setValueAtTime(f, t0);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + t);
  a.gain.setValueAtTime(g, t0);
  a.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
  src.connect(fl).connect(a).connect(mestre);
  src.start(t0);
  src.stop(t0 + t + 0.03);
}

export function vibrar(ms) {
  try { navigator.vibrate?.(ms); } catch { /* iOS não vibra pela web */ }
}

// Vibração curta nos aparelhos que têm (Android). No iPhone o navegador não oferece: só não acontece nada.
const vibra = (padrao) => { try { navigator.vibrate?.(padrao); } catch { /* sem vibração */ } };

export const som = {
  toque: () => tom({ f: 620, t: 0.05, tipo: 'triangle', g: 0.12 }),
  pegar: () => { tom({ f: 380, f2: 470, t: 0.06, tipo: 'triangle', g: 0.14 }); vibrar(6); },
  encaixe: () => { vibra(12);
    ruido({ t: 0.03, g: 0.18, f: 3500, filtro: 'highpass' });
    tom({ f: 520, t: 0.07, tipo: 'triangle', g: 0.2 });
    tom({ f: 780, t: 0.12, tipo: 'triangle', g: 0.2, atraso: 0.055 });
    vibrar(14);
  },
  soltar: () => { tom({ f: 460, f2: 250, t: 0.12, tipo: 'triangle', g: 0.16 }); vibrar(8); },
  cancelar: () => tom({ f: 240, f2: 190, t: 0.07, tipo: 'sine', g: 0.1 }),
  chave: (fechou) => {
    ruido({ t: 0.025, g: 0.3, f: 2600, filtro: 'bandpass', q: 1.5 });
    tom({ f: fechou ? 210 : 150, t: 0.06, tipo: 'square', g: 0.07 });
    vibrar(10);
  },
  acende: () => { tom({ f: 880, t: 0.22, g: 0.1 }); tom({ f: 1320, t: 0.3, g: 0.07, atraso: 0.03 }); },
  queima: () => { vibra([60, 40, 60]);
    ruido({ t: 0.45, g: 0.32, f: 3800, f2: 260 });
    tom({ f: 320, f2: 55, t: 0.4, tipo: 'sawtooth', g: 0.12 });
    vibrar([30, 40, 60]);
  },
  curto: () => { vibra([40, 30, 40]);
    for (let i = 0; i < 3; i++) tom({ f: 95, t: 0.07, tipo: 'sawtooth', g: 0.22, atraso: i * 0.09 });
    ruido({ t: 0.12, g: 0.25, f: 5000, f2: 900, atraso: 0.27 });
    vibrar([40, 30, 40, 30, 80]);
  },
  rele: (armou) => {
    ruido({ t: 0.02, g: 0.4, f: 1900, filtro: 'bandpass', q: 2 });
    tom({ f: armou ? 150 : 105, t: 0.05, tipo: 'square', g: 0.09 });
    vibrar(12);
  },
  pico: () => {
    ruido({ t: 0.09, g: 0.4, f: 6500, filtro: 'highpass' });
    tom({ f: 2600, f2: 240, t: 0.14, tipo: 'sawtooth', g: 0.16 });
    vibrar([20, 20, 50]);
  },
  travado: () => tom({ f: 1500, t: 0.035, tipo: 'square', g: 0.05 }),
  certo: () => { tom({ f: 990, t: 0.07, g: 0.14 }); tom({ f: 1480, t: 0.12, g: 0.12, atraso: 0.06 }); },
  erro: () => { tom({ f: 220, t: 0.12, tipo: 'square', g: 0.07 }); tom({ f: 175, t: 0.18, tipo: 'square', g: 0.07, atraso: 0.11 }); vibrar(40); },
  vitoria: () => { vibra([20, 50, 20, 50, 70]);
    [523, 659, 784, 1047].forEach((f, i) => tom({ f, t: 0.22, tipo: 'triangle', g: 0.2, atraso: i * 0.1 }));
    tom({ f: 1568, t: 0.5, g: 0.1, atraso: 0.42 });
    vibrar([20, 40, 20, 40, 60]);
  },
  // tocador de MP3 do capítulo 7: duas "faixas" curtas, feitas de notas
  musica: (faixa) => {
    const notas = faixa === 2 ? [392, 392, 440, 392, 523, 494] : [523, 587, 659, 523, 659, 784, 659, 784];
    notas.forEach((f, i) => tom({ f, t: 0.2, tipo: 'triangle', g: 0.16, atraso: i * 0.19 }));
  },
  estrela: (i) => tom({ f: [1175, 1397, 1760][i] ?? 1760, t: 0.25, tipo: 'triangle', g: 0.16 }),
  cartao: () => { tom({ f: 392, t: 0.18, tipo: 'triangle', g: 0.14 }); tom({ f: 587, t: 0.3, tipo: 'triangle', g: 0.14, atraso: 0.12 }); },
};

// Sons que duram enquanto a peça está ligada (ventoinha girando, buzzer tocando).
export function continuo(nome, ativo) {
  if (!ativo) {
    const c0 = continuos[nome];
    if (!c0) return;
    delete continuos[nome];
    try {
      c0.ganho.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
      c0.fontes.forEach((s) => s.stop(ctx.currentTime + 0.25));
    } catch { /* já parou */ }
    return;
  }
  if (continuos[nome]) return;
  const c = audio();
  if (!c) return;
  const ganho = c.createGain();
  ganho.gain.value = 0.0001;
  ganho.connect(mestre);
  const fontes = [];
  if (nome === 'zumbido') {
    // relé vibrando: o braço bate dezenas de vezes por segundo
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 47;
    const fl = c.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = 1400;
    o.connect(fl).connect(ganho);
    o.start();
    fontes.push(o);
    ganho.gain.setTargetAtTime(0.16, c.currentTime, 0.02);
  } else if (nome === 'buzzer') {
    const o = c.createOscillator();
    o.type = 'square';
    o.frequency.value = 2300;
    const fl = c.createBiquadFilter();
    fl.type = 'bandpass';
    fl.frequency.value = 2300;
    fl.Q.value = 4;
    o.connect(fl).connect(ganho);
    o.start();
    fontes.push(o);
    ganho.gain.setTargetAtTime(0.09, c.currentTime, 0.01);
  } else {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 62;
    const o2 = c.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = 186;
    const fl = c.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = 420;
    o.connect(fl);
    o2.connect(fl);
    fl.connect(ganho);
    o.start();
    o2.start();
    fontes.push(o, o2);
    ganho.gain.setTargetAtTime(0.11, c.currentTime, 0.15);
  }
  continuos[nome] = { ganho, fontes };
}
