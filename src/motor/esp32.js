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
//         'servo:90' (ângulo) | 'servosegue:g34' (ângulo acompanha a leitura)
// Se duas regras mandam no mesmo pino, vale a última, como no código.
//
// Módulos que conversam por barramento usam um "pino" de mentira, porque ocupam vários pinos de uma vez:
//   pino 'i2c'    tela OLED (SDA no GPIO21, SCL no GPIO22)   ações: 'texto:OLA' | 'mostra:g34' | 'apaga'
//   pino 'spi'    matriz de LED MAX7219 (DIN 23, CLK 18, CS 5) ações: 'desenho:feliz' | ... | 'apaga'
//   pino 'serial' tocador de MP3 (TX no GPIO17)                ações: 'toca:1' | 'toca:2' | 'para'
// Para o simulador, cada linha de barramento em uso aparece com uma tensão própria (a "assinatura" do sinal),
// e é por ela que o módulo sabe se os fios de dados estão nos pinos certos.
export const BARRAS = {
  i2c: { nome: 'Tela', pinos: { g21: 2.2, g22: 1.1 } },
  spi: { nome: 'Matriz', pinos: { g23: 2.2, g18: 1.1, g5: 0.55 } },
  serial: { nome: 'MP3', pinos: { g17: 2.2 } },
};
export const ehBarra = (p) => p in BARRAS;
const CONTEUDO = new Set(['texto', 'mostra', 'desenho', 'toca']);

// Desenhos da matriz 8×8: uma linha por byte, bit mais alto à esquerda.
export const DESENHOS = {
  feliz: { nome: 'carinha feliz', linhas: [0x3c, 0x42, 0xa5, 0x81, 0xa5, 0x99, 0x42, 0x3c] },
  triste: { nome: 'carinha triste', linhas: [0x3c, 0x42, 0xa5, 0x81, 0x99, 0xa5, 0x42, 0x3c] },
  coracao: { nome: 'coração', linhas: [0x00, 0x66, 0xff, 0xff, 0xff, 0x7e, 0x3c, 0x18] },
};

// A placa pode ter mais de um pino de GND (gnd, gnd2), como as de verdade.
export const nomePino = (p) => (BARRAS[p]?.nome ?? (p.startsWith('gnd') ? 'GND' : { '3v3': '3V3', '5v': '5V' }[p] ?? 'GPIO' + p.slice(1)));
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
  return { tipo, valor: ['segue', 'servosegue', 'mostra', 'texto', 'desenho'].includes(tipo) ? v : Number(v) };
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
      if (['segue', 'servosegue', 'mostra'].includes(acao.tipo) && !entradas.has(acao.valor)) entradas.set(acao.valor, { pull: false });
    }
  }
  for (const s of saidas) entradas.delete(s);
  // linhas de barramento em uso: pino real → tensão de assinatura
  const linhas = {};
  for (const s of saidas) if (ehBarra(s)) Object.assign(linhas, BARRAS[s].pinos);
  return { saidas, entradas, linhas };
}

function nivelDaAcao(acao, ler, t) {
  const a = lerAcao(acao);
  if (a.tipo === 'liga' || a.tipo === 'troca') return 1;
  if (a.tipo === 'pwm') return Math.max(0, Math.min(1, a.valor / 100));
  if (a.tipo === 'pisca') return Math.floor((t * 1000 + 1e-6) / a.valor) % 2 === 0 ? 1 : 0;
  if (a.tipo === 'segue') return Math.round((ler(a.valor).a / 4095) * 100) / 100;
  // servo: o ângulo vai na largura do pulso, de 2,5% (0°) a 12,5% (180°) do tempo
  if (a.tipo === 'servo') return 0.025 + (Math.max(0, Math.min(180, a.valor)) / 180) * 0.1;
  if (a.tipo === 'servosegue') return Math.round((0.025 + (ler(a.valor).a / 4095) * 0.1) * 1000) / 1000;
  if (CONTEUDO.has(a.tipo)) return acao;   // barramento: o "nível" é o próprio conteúdo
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
  if (a.tipo === 'servo') return `vai para ${a.valor}°`;
  if (a.tipo === 'servosegue') return `ângulo acompanha ${nomePino(a.valor)}`;
  if (a.tipo === 'texto') return `mostra "${a.valor}"`;
  if (a.tipo === 'mostra') return `mostra a leitura de ${nomePino(a.valor)}`;
  if (a.tipo === 'desenho') return `desenha ${DESENHOS[a.valor]?.nome ?? a.valor}`;
  if (a.tipo === 'toca') return `toca a faixa ${a.valor}`;
  if (a.tipo === 'apaga') return 'fica apagada';
  if (a.tipo === 'para') return 'fica em silêncio';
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
  const a = lerAcao(acao);
  if (pino === 'i2c') {
    if (a.tipo === 'texto') return `tela.clearDisplay(); tela.setCursor(0, 0); tela.print("${a.valor}"); tela.display();`;
    if (a.tipo === 'mostra') return `tela.clearDisplay(); tela.setCursor(0, 0); tela.print(analogRead(${numPino(a.valor)})); tela.display();`;
    return 'tela.clearDisplay(); tela.display();';
  }
  if (pino === 'spi') {
    if (a.tipo === 'desenho') return `for (int i = 0; i < 8; i++) matriz.setRow(0, i, ${a.valor.toUpperCase()}[i]);`;
    return 'matriz.clearDisplay(0);';
  }
  if (pino === 'serial') {
    if (a.tipo === 'toca') return `if (tocando != ${a.valor}) { mp3.play(${a.valor}); tocando = ${a.valor}; }   // manda tocar uma vez só`;
    return 'if (tocando != 0) { mp3.stop(); tocando = 0; }';
  }
  const n = numPino(pino);
  if (a.tipo === 'liga' || a.tipo === 'troca') return `digitalWrite(${n}, HIGH);`;
  if (a.tipo === 'pwm') return `analogWrite(${n}, ${Math.round(a.valor * 2.55)});   // ${a.valor}% de 255`;
  if (a.tipo === 'pisca') return `digitalWrite(${n}, (millis() / ${a.valor}) % 2 == 0 ? HIGH : LOW);   // troca a cada ${a.valor} ms`;
  if (a.tipo === 'segue') return `analogWrite(${n}, analogRead(${numPino(a.valor)}) / 16);   // leitura de 0 a 4095 vira 0 a 255`;
  if (a.tipo === 'servo') return `servo${n}.write(${a.valor});`;
  if (a.tipo === 'servosegue') return `servo${n}.write(map(analogRead(${numPino(a.valor)}), 0, 4095, 0, 180));`;
  return `digitalWrite(${n}, LOW);`;
}

export function gerarArduino(regras = [], titulo = '') {
  const { saidas, entradas } = pinosDoPrograma(regras);
  const acoes = regras.flatMap((r) => [[r.pino, lerAcao(r.entao)], [r.pino, lerAcao(r.senao)]]);
  const servos = new Set(acoes.filter(([, a]) => a.tipo === 'servo' || a.tipo === 'servosegue').map(([p]) => p));
  const desenhos = new Set(acoes.filter(([, a]) => a.tipo === 'desenho').map(([, a]) => a.valor));
  const inclui = [], globais = [], preparo = [], laco = [];
  if (servos.size) inclui.push('#include <ESP32Servo.h>');
  for (const p of servos) { globais.push(`Servo servo${numPino(p)};`); preparo.push(`servo${numPino(p)}.attach(${numPino(p)});`); }
  if (saidas.has('i2c')) {
    inclui.push('#include <Wire.h>', '#include <Adafruit_GFX.h>', '#include <Adafruit_SSD1306.h>');
    globais.push('Adafruit_SSD1306 tela(128, 64, &Wire, -1);');
    preparo.push('tela.begin(SSD1306_SWITCHCAPVCC, 0x3C);   // SDA no 21, SCL no 22', 'tela.setTextSize(2);', 'tela.setTextColor(SSD1306_WHITE);');
  }
  if (saidas.has('spi')) {
    inclui.push('#include <LedControl.h>');
    globais.push('LedControl matriz(23, 18, 5, 1);   // DIN, CLK, CS, um módulo');
    for (const d of desenhos) globais.push(`const byte ${d.toUpperCase()}[8] = { ${DESENHOS[d].linhas.map((b) => '0x' + b.toString(16).padStart(2, '0')).join(', ')} };`);
    preparo.push('matriz.shutdown(0, false);', 'matriz.setIntensity(0, 4);', 'matriz.clearDisplay(0);');
  }
  if (saidas.has('serial')) {
    inclui.push('#include <DFRobotDFPlayerMini.h>');
    globais.push('DFRobotDFPlayerMini mp3;', 'int tocando = 0;');
    preparo.push('Serial2.begin(9600, SERIAL_8N1, 16, 17);   // RX no 16, TX no 17', 'mp3.begin(Serial2);', 'mp3.volume(20);');
  }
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
  preparo.unshift(
    ...[...saidas].filter((p) => ehGpio(p) && !servos.has(p)).map((p) => `pinMode(${numPino(p)}, OUTPUT);`),
    ...[...entradas].filter(([p]) => regras.some((r) => { const c = lerCond(r.se); return c && c.pino === p && c.op !== '>' && c.op !== '<'; }))
      .map(([p, e]) => `pinMode(${numPino(p)}, ${e.pull ? 'INPUT_PULLUP' : 'INPUT'});`),
  );
  return [
    titulo ? `// ${titulo}` : null,
    ...inclui, inclui.length ? '' : null,
    ...globais, globais.length ? '' : null,
    'void setup() {', ...preparo.map((l) => '  ' + l), '}', '',
    'void loop() {', ...laco.map((l) => '  ' + l), '}',
  ].filter((l) => l !== null).join('\n');
}
