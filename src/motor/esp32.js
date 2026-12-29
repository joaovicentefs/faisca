// Programa do ESP32 em forma de regras. Puro (sem DOM): serve ao simulador, ao painel e ao verificador.
//
// Cada regra manda numa saída:
//   { se, pino, entao, senao }
// se:     'sempre'
//         'g4:alto' | 'g4:baixo'            leitura digital (acrescente ':pull' para ligar o pull-up interno)
//         'g4:borda'                         a cada toque (subida); com ':pull', botão ligado ao GND
//         'g34:>:2000' | 'g34:<:2000'        leitura analógica de 0 a 4095
// entao / senao:
//         'liga' | 'desliga' | 'pwm:25' | 'pisca:500' (meio período em ms) | 'segue:g34' | 'troca'
// Se duas regras mandam no mesmo pino, vale a última, como no código.

// A placa pode ter mais de um pino de GND (gnd, gnd2), como as de verdade.
export const nomePino = (p) => (p.startsWith('gnd') ? 'GND' : { '3v3': '3V3', '5v': '5V' }[p] ?? 'GPIO' + p.slice(1));
export const siglaPino = (p) => (p.startsWith('gnd') ? 'GND' : { '3v3': '3V3', '5v': '5V' }[p] ?? 'G' + p.slice(1));
export const numPino = (p) => Number(p.slice(1));
export const ehGpio = (p) => /^g\d+$/.test(p);

export function lerCond(se) {
  if (!se || se === 'sempre') return null;
  const [pino, op, a, b] = se.split(':');
  const analogica = op === '>' || op === '<';
  return { pino, op, valor: analogica ? Number(a) : undefined, pull: !analogica && (a === 'pull' || b === 'pull') };
}

export function lerAcao(acao) {
  const [tipo, v] = (acao ?? 'desliga').split(':');
  return { tipo, valor: tipo === 'segue' ? v : Number(v) };
}

// Quais pinos o programa usa como saída e como entrada (e quais entradas pedem pull-up interno).
export function pinosDoPrograma(regras = []) {
  const saidas = new Set(regras.map((r) => r.pino));
  const entradas = new Map();
  for (const r of regras) {
    const c = lerCond(r.se);
    if (c) entradas.set(c.pino, { pull: c.pull || !!entradas.get(c.pino)?.pull });
    for (const a of [r.entao, r.senao]) {
      const acao = lerAcao(a);
      if (acao.tipo === 'segue' && !entradas.has(acao.valor)) entradas.set(acao.valor, { pull: false });
    }
  }
  for (const s of saidas) entradas.delete(s);
  return { saidas, entradas };
}

function nivelDaAcao(acao, ler, t) {
  const a = lerAcao(acao);
  if (a.tipo === 'liga' || a.tipo === 'troca') return 1;
  if (a.tipo === 'pwm') return Math.max(0, Math.min(1, a.valor / 100));
  if (a.tipo === 'pisca') return Math.floor((t * 1000 + 1e-6) / a.valor) % 2 === 0 ? 1 : 0;
  if (a.tipo === 'segue') return Math.round((ler(a.valor).a / 4095) * 100) / 100;
  return 0;
}

// Roda o programa uma vez. ler(pino) devolve { d: 0 ou 1, a: 0 a 4095 }. t é o tempo em segundos.
// mem guarda o que o programa precisa lembrar entre voltas: leitura anterior (para achar a borda) e estados que trocam.
export function rodar(regras = [], ler, t = 0, mem = {}) {
  const ant = { ...mem.ant }, tog = { ...mem.tog };
  const apertado = (c) => (c.pull ? !ler(c.pino).d : !!ler(c.pino).d);
  const subiu = {};
  for (const r of regras) {
    const c = lerCond(r.se);
    if (c?.op !== 'borda' || c.pino in subiu) continue;
    const agora = apertado(c);
    subiu[c.pino] = ant[c.pino] !== undefined && agora && !ant[c.pino];
    ant[c.pino] = agora;
  }
  const out = {};
  for (const r of regras) {
    const c = lerCond(r.se);
    if (!c) out[r.pino] = nivelDaAcao(r.entao, ler, t);
    else if (c.op === 'borda') {
      if (subiu[c.pino]) tog[r.pino] = !tog[r.pino];
      out[r.pino] = tog[r.pino] ? 1 : 0;
    } else {
      const l = ler(c.pino);
      const vale = c.op === 'alto' ? !!l.d : c.op === 'baixo' ? !l.d : c.op === '>' ? l.a > c.valor : l.a < c.valor;
      out[r.pino] = nivelDaAcao(vale ? r.entao : (r.senao ?? 'desliga'), ler, t);
    }
  }
  return { out, mem: { ant, tog } };
}

// ---------- textos ----------
export function textoCond(se) {
  const c = lerCond(se);
  if (!c) return 'sempre';
  const pull = c.pull ? ', com pull-up interno' : '';
  if (c.op === 'borda') return `a cada toque em ${nomePino(c.pino)}${pull}`;
  if (c.op === 'alto') return `${nomePino(c.pino)} lê 1${pull}`;
  if (c.op === 'baixo') return `${nomePino(c.pino)} lê 0${pull}`;
  return `${nomePino(c.pino)} ${c.op === '>' ? 'maior' : 'menor'} que ${c.valor}`;
}

export function textoAcao(acao) {
  const a = lerAcao(acao);
  if (a.tipo === 'liga') return 'liga';
  if (a.tipo === 'pwm') return `PWM ${a.valor}%`;
  if (a.tipo === 'pisca') return a.valor >= 400 ? 'pisca devagar' : 'pisca rápido';
  if (a.tipo === 'segue') return `acompanha ${nomePino(a.valor)}`;
  if (a.tipo === 'troca') return 'troca de estado';
  return 'desliga';
}

export function frase(r) {
  const c = lerCond(r.se);
  if (!c) return `SEMPRE: ${nomePino(r.pino)} ${textoAcao(r.entao)}`;
  if (c.op === 'borda') return `A CADA TOQUE em ${nomePino(c.pino)}${c.pull ? ' (pull-up)' : ''}: ${nomePino(r.pino)} troca de estado`;
  return `SE ${textoCond(r.se)} ENTÃO ${nomePino(r.pino)} ${textoAcao(r.entao)} SENÃO ${textoAcao(r.senao ?? 'desliga')}`;
}

// ---------- o mesmo programa em C++ para a Arduino IDE ----------
function codigoDaAcao(pino, acao) {
  const a = lerAcao(acao), n = numPino(pino);
  if (a.tipo === 'liga' || a.tipo === 'troca') return `digitalWrite(${n}, HIGH);`;
  if (a.tipo === 'pwm') return `analogWrite(${n}, ${Math.round(a.valor * 2.55)});   // ${a.valor}% de 255`;
  if (a.tipo === 'pisca') return `digitalWrite(${n}, (millis() / ${a.valor}) % 2 == 0 ? HIGH : LOW);   // troca a cada ${a.valor} ms`;
  if (a.tipo === 'segue') return `analogWrite(${n}, analogRead(${numPino(a.valor)}) / 16);   // leitura de 0 a 4095 vira 0 a 255`;
  return `digitalWrite(${n}, LOW);`;
}

export function gerarArduino(regras = [], titulo = '') {
  const { saidas, entradas } = pinosDoPrograma(regras);
  const globais = [], laco = [];
  let temBorda = false;
  for (const r of regras) {
    const c = lerCond(r.se);
    if (!c) laco.push(codigoDaAcao(r.pino, r.entao));
    else if (c.op === 'borda') {
      const e = numPino(c.pino), s = numPino(r.pino);
      temBorda = true;
      if (!globais.includes(`bool antes${e} = false;`)) globais.push(`bool antes${e} = false;`);
      globais.push(`bool ligado${s} = false;`);
      laco.push(`bool agora${e} = digitalRead(${e}) == ${c.pull ? 'LOW' : 'HIGH'};   // apertado?`,
        `if (agora${e} && !antes${e}) ligado${s} = !ligado${s};   // só no instante do toque`,
        `antes${e} = agora${e};`,
        `digitalWrite(${s}, ligado${s} ? HIGH : LOW);`);
    } else {
      const teste = c.op === 'alto' ? `digitalRead(${numPino(c.pino)}) == HIGH` : c.op === 'baixo' ? `digitalRead(${numPino(c.pino)}) == LOW`
        : `analogRead(${numPino(c.pino)}) ${c.op} ${c.valor}`;
      laco.push(`if (${teste}) {`, '  ' + codigoDaAcao(r.pino, r.entao), '} else {', '  ' + codigoDaAcao(r.pino, r.senao ?? 'desliga'), '}');
    }
  }
  if (temBorda) laco.push('delay(20);   // espera o botão parar de quicar');
  const preparo = [
    ...[...saidas].map((p) => `pinMode(${numPino(p)}, OUTPUT);`),
    ...[...entradas].filter(([p]) => regras.some((r) => { const c = lerCond(r.se); return c && c.pino === p && c.op !== '>' && c.op !== '<'; }))
      .map(([p, e]) => `pinMode(${numPino(p)}, ${e.pull ? 'INPUT_PULLUP' : 'INPUT'});`),
  ];
  return [
    titulo ? `// ${titulo}` : null,
    ...globais, globais.length ? '' : null,
    'void setup() {', ...preparo.map((l) => '  ' + l), '}', '',
    'void loop() {', ...laco.map((l) => '  ' + l), '}',
  ].filter((l) => l !== null).join('\n');
}
