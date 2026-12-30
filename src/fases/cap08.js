// Capítulo 8 — Do bit ao computador.
// Junta tudo o que os capítulos 4 e 5 ensinaram (portas, soma, memória, relógio) em blocos maiores:
// mostrar um número, somar, contar, guardar um programa e deixá-lo andar sozinho.
// Os blocos deste capítulo têm pull-down interno nas entradas opcionais (display, "vem" do somador,
// "zera" do contador): sem fio, valem 0.

const CH = (id, x, rotulo, y = 60, sigla) => ({ id, tipo: 'chave01', x, y, rotulo, ...(sigla ? { sigla } : {}) });
const BT = (id, x, rotulo, y = 60) => ({ id, tipo: 'botao01', x, y, rotulo });
const LUZ = (id, x, y, rotulo, cor = 'amarelo', sigla) => ({ id, tipo: 'ledlog', x, y, rotulo, props: { cor }, ...(sigla ? { sigla } : {}) });
const P = (id, tipo, x, y) => ({ id, tipo: 'porta', x, y, props: { tipo } });
const NAO = (id, x, y, schmitt = false) => ({ id, tipo: 'inversor', x, y, props: schmitt ? { schmitt: true } : {} });
const DISP = (id, x, y) => ({ id, tipo: 'display', x, y });
const NUM = (id, x, y, rotulo) => ({ id, tipo: 'numero', x, y, ...(rotulo ? { rotulo } : {}) });
const SOMA = (id, x, y) => ({ id, tipo: 'somador', x, y });
const CONTA = (id, x, y) => ({ id, tipo: 'contador', x, y });
const MEM = (id, x, y, dados) => ({ id, tipo: 'memoria', x, y, props: { dados } });
const fixos = (lista) => lista.map(([de, para]) => ({ de, para, fixo: true }));
const d = (n) => `d${n}`;

// Aperta e solta o botão do relógio: dois passos de teste por pulso.
const pulso = (bt, rotulo, espera) => [
  { rotulo, quando: { [bt]: true }, espera },
  { rotulo: 'Solte', quando: { [bt]: false }, espera },
];

// Pisca-pisca pronto (inversor Schmitt + resistor + capacitor), como no capítulo 5. A saída é osc.y.
const GND = (y) => ({ id: 'gnd', tipo: 'trilha', x: 190, y, props: { n: 5, passo: 80, terra: true } });
const RELOGIO = (c) => [
  { id: 'oc', tipo: 'capacitor', x: 40, y: 130, props: { c } }, NAO('osc', 150, 130, true),
  { id: 'or', tipo: 'resistor', x: 230, y: 130, rot: 90, props: { r: 10000 } },
];
const FIOS_RELOGIO = [['osc.y', 'or.b'], ['or.a', 'osc.a'], ['osc.a', 'oc.a'], ['oc.b', 'gnd.p0']];

const PI = [3, 1, 4, 1];        // o que está gravado na memória das fases 12 e 13
const PROGRAMA = [1, 6, 3, 4];  // fases 14 e 15: o bit 4 de cada número manda na luz; os bits 2 e 1 vão para o display

export const CAPITULO_8 = {
  n: 8,
  titulo: 'Do bit ao computador',
  fases: [
    {
      id: 'c8-01', titulo: 'Sete traços', conceito: 'Display de 7 segmentos',
      dica: ['Cada traço do display é um LED com letra. O número 1 usa só os dois traços da direita: b e c.',
             'Chave → pino b. Chave → pino c.'],
      foco: ['liga.y', 'disp.b', 'disp.c'],
      pecas: [CH('liga', 190, 'Liga'), DISP('disp', 200, 300)],
      entradas: ['liga'],
      testes: [{ quando: { liga: true }, espera: { disp: d(1) } }, { quando: { liga: false }, espera: { disp: 'off' } }],
      par: 2,
      solucao: { ligar: [['liga.y', 'disp.b'], ['liga.y', 'disp.c']] },
      armadilhas: [{ nome: 'traços a e b', ligar: [['liga.y', 'disp.a'], ['liga.y', 'disp.b']], falha: 'teste' }],
      aprendeu: 'Um número no display é só um conjunto de LEDs acesos. O formato do traço faz o resto.',
    },
    {
      id: 'c8-02', titulo: 'De 1 para 7', conceito: 'Um traço muda o número',
      dica: ['A chave Um acende o 1. Com a chave Teto junto, tem de aparecer o 7: é o 1 com o traço de cima (a).',
             'Um → b e Um → c. Teto → a.'],
      foco: ['um.y', 'teto.y', 'disp.a', 'disp.b', 'disp.c'],
      pecas: [CH('um', 110, 'Um'), CH('teto', 270, 'Teto'), DISP('disp', 200, 300)],
      entradas: ['um', 'teto'],
      testes: [
        { quando: { um: true, teto: false }, espera: { disp: d(1) } },
        { quando: { um: true, teto: true }, espera: { disp: d(7) } },
        { quando: { um: false, teto: false }, espera: { disp: 'off' } },
      ],
      par: 3,
      solucao: { ligar: [['um.y', 'disp.b'], ['um.y', 'disp.c'], ['teto.y', 'disp.a']] },
      armadilhas: [{ nome: 'teto no traço do meio', ligar: [['um.y', 'disp.b'], ['um.y', 'disp.c'], ['teto.y', 'disp.g']], falha: 'teste' }],
      aprendeu: 'Para mostrar os dez algarismos assim, seria uma fiação diferente para cada um. Falta alguém que traduza.',
    },
    {
      id: 'c8-03', titulo: 'O tradutor', conceito: 'Decodificador e peso dos bits',
      dica: ['Este display traz um tradutor: recebe o número em binário e acende os traços certos. Cada entrada tem um peso.',
             'Chave Vale 4 → entrada 4; Vale 2 → entrada 2; Vale 1 → entrada 1.'],
      foco: ['c4.y', 'c2.y', 'c1.y', 'n.b4', 'n.b2', 'n.b1'],
      pecas: [CH('c4', 70, 'Vale 4'), CH('c2', 190, 'Vale 2'), CH('c1', 310, 'Vale 1'), NUM('n', 190, 320)],
      entradas: ['c4', 'c2', 'c1'],
      testes: [[0, 0, 0], [0, 0, 1], [0, 1, 0], [1, 0, 1], [1, 1, 1]].map(([a, b, c]) => ({ quando: { c4: !!a, c2: !!b, c1: !!c }, espera: { n: d(a * 4 + b * 2 + c) } })),
      par: 3,
      solucao: { ligar: [['c4.y', 'n.b4'], ['c2.y', 'n.b2'], ['c1.y', 'n.b1']] },
      armadilhas: [{ nome: 'pesos 4 e 1 trocados', ligar: [['c4.y', 'n.b1'], ['c2.y', 'n.b2'], ['c1.y', 'n.b4']], falha: 'teste' }],
      aprendeu: 'Três fios mostram de 0 a 7: some o peso das chaves em 1. 101 é 4 + 1, que dá 5.',
    },
    {
      id: 'c8-04', titulo: 'Somar dois bits', conceito: 'Somador num chip',
      dica: ['O somador é o circuito do capítulo 4 dentro de um chip. A soma S vale 1; o vai-um vale 2.',
             'A e B → entradas do somador. S → entrada 1 do display; Vai → entrada 2.'],
      foco: ['a.y', 'b.y', 'som.a', 'som.b', 'som.s', 'som.cout'],
      pecas: [CH('a', 110, 'A'), CH('b', 270, 'B'), SOMA('som', 190, 230), NUM('n', 190, 430)],
      entradas: ['a', 'b'],
      testes: [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => ({ quando: { a: !!a, b: !!b }, espera: { n: d(a + b) } })),
      par: 4,
      solucao: { ligar: [['a.y', 'som.a'], ['b.y', 'som.b'], ['som.s', 'n.b1'], ['som.cout', 'n.b2']] },
      armadilhas: [
        { nome: 'saídas trocadas', ligar: [['a.y', 'som.a'], ['b.y', 'som.b'], ['som.s', 'n.b2'], ['som.cout', 'n.b1']], falha: 'teste' },
        { nome: 'entrada B solta', ligar: [['a.y', 'som.a'], ['som.s', 'n.b1'], ['som.cout', 'n.b2']], falha: 'solta' },
      ],
      aprendeu: '1 + 1 apareceu como 2. O display leu o vai-um como o bit que vale 2.',
    },
    {
      id: 'c8-05', titulo: 'Vem um', conceito: 'Somar três bits',
      dica: ['A entrada "vem" recebe o vai-um da casa anterior. Com ela, o somador soma três bits e o display vai até 3.',
             'Vem → entrada "vem" do somador. S → entrada 1 do display; Vai → entrada 2.'],
      foco: ['v.y', 'som.cin'],
      pecas: [CH('a', 70, 'A'), CH('b', 190, 'B'), CH('v', 310, 'Vem'), SOMA('som', 190, 230), NUM('n', 190, 430)],
      fios: fixos([['a.y', 'som.a'], ['b.y', 'som.b']]),
      entradas: ['a', 'b', 'v'],
      testes: [[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 1, 0], [1, 1, 1]].map(([a, b, v]) => ({ quando: { a: !!a, b: !!b, v: !!v }, espera: { n: d(a + b + v) } })),
      par: 3,
      solucao: { ligar: [['v.y', 'som.cin'], ['som.s', 'n.b1'], ['som.cout', 'n.b2']] },
      armadilhas: [{ nome: 'sem ligar o Vem', ligar: [['som.s', 'n.b1'], ['som.cout', 'n.b2']], falha: 'teste' }],
      aprendeu: 'Três bits somados dão no máximo 3, que é 11 em binário. Cabe certinho nas duas saídas.',
    },
    {
      id: 'c8-06', titulo: 'Dois mais dois', conceito: 'Somadores em cadeia',
      dica: ['Cada somador cuida de uma casa. O vai-um da casa da direita entra no "vem" da casa da esquerda.',
             'Vai da direita → Vem da esquerda. S da direita → 1; S da esquerda → 2; Vai da esquerda → 4.'],
      foco: ['s1.cout', 's2.cin'],
      pecas: [CH('a2', 50, 'A vale 2', 60, 'A2'), CH('b2', 140, 'B vale 2', 60, 'B2'), CH('a1', 240, 'A vale 1', 60, 'A1'), CH('b1', 330, 'B vale 1', 60, 'B1'),
              SOMA('s2', 100, 240), SOMA('s1', 280, 240), NUM('n', 190, 450)],
      fios: fixos([['a2.y', 's2.a'], ['b2.y', 's2.b'], ['a1.y', 's1.a'], ['b1.y', 's1.b']]),
      entradas: ['a2', 'a1', 'b2', 'b1'],
      testes: [[1, 1], [2, 1], [2, 2], [3, 1], [3, 3]].map(([a, b]) => ({
        rotulo: `${a} + ${b}`, quando: { a2: a >= 2, a1: a % 2 === 1, b2: b >= 2, b1: b % 2 === 1 }, espera: { n: d(a + b) } })),
      par: 4,
      solucao: { ligar: [['s1.cout', 's2.cin'], ['s1.s', 'n.b1'], ['s2.s', 'n.b2'], ['s2.cout', 'n.b4']] },
      armadilhas: [{ nome: 'sem passar o vai-um', ligar: [['s1.s', 'n.b1'], ['s2.s', 'n.b2'], ['s2.cout', 'n.b4']], falha: 'teste' }],
      aprendeu: 'É a conta armada da escola: casa por casa, levando o vai-um. Com 64 casas em fila, é o somador do seu computador.',
    },
    {
      id: 'c8-07', titulo: 'Escolher', conceito: 'Seletor',
      dica: ['A chave Escolhe decide quem chega à luz: em 0 passa A, em 1 passa B. Cada porta E é uma cancela.',
             'Escolhe → NÃO → E de A; Escolhe direto → E de B. As duas E → OU → luz.'],
      foco: ['s.y', 'inv.a', 'e2.b'],
      pecas: [CH('a', 70, 'A', 50), CH('s', 190, 'Escolhe', 50, 'Esc'), CH('b', 310, 'B', 50), NAO('inv', 150, 180),
              P('e1', 'e', 90, 310), P('e2', 'e', 290, 310), P('ou', 'ou', 190, 440), LUZ('luz', 190, 580, 'Saída', 'amarelo', 'Sai')],
      fios: fixos([['a.y', 'e1.a'], ['b.y', 'e2.b']]),
      entradas: ['s', 'a', 'b'],
      testes: [[0, 0, 0], [0, 0, 1], [0, 1, 0], [0, 1, 1], [1, 0, 0], [1, 0, 1], [1, 1, 0], [1, 1, 1]].map(([s, a, b]) => ({
        quando: { s: !!s, a: !!a, b: !!b }, espera: { luz: (s ? b : a) ? 'on' : 'off' } })),
      logica: { nome: 'SELETOR', ingles: 'MUX' },
      par: 6,
      solucao: { ligar: [['s.y', 'inv.a'], ['inv.y', 'e1.b'], ['s.y', 'e2.a'], ['e1.y', 'ou.a'], ['e2.y', 'ou.b'], ['ou.y', 'luz.a']] },
      armadilhas: [{ nome: 'sem inverter o Escolhe', ligar: [['s.y', 'e1.b'], ['s.y', 'e2.a'], ['e1.y', 'ou.a'], ['e2.y', 'ou.b'], ['ou.y', 'luz.a']], falha: 'teste' }],
      aprendeu: 'Um seletor é um desvio de trilho feito de portas. O processador usa milhares para decidir de onde vem cada dado.',
    },
    {
      id: 'c8-08', titulo: 'Contar', conceito: 'Contador num chip',
      dica: ['O contador são os flip-flops do capítulo 5 num chip: cada toque no relógio soma 1. As saídas têm peso 4, 2 e 1.',
             'Botão → triângulo do contador. Saídas 4, 2 e 1 → entradas 4, 2 e 1 do display.'],
      foco: ['bt.y', 'c.ck'],
      pecas: [BT('bt', 130, 'Conta'), CONTA('c', 190, 220), NUM('n', 190, 430)],
      entradas: ['bt'],
      sequencia: [...pulso('bt', 'Toque em Conta', { n: d(1) }), ...pulso('bt', 'Toque de novo', { n: d(2) }), ...pulso('bt', 'Mais um', { n: d(3) }), ...pulso('bt', 'E mais um', { n: d(4) })],
      par: 4,
      solucao: { ligar: [['bt.y', 'c.ck'], ['c.q4', 'n.b4'], ['c.q2', 'n.b2'], ['c.q1', 'n.b1']] },
      armadilhas: [{ nome: 'sem a saída 4', ligar: [['bt.y', 'c.ck'], ['c.q2', 'n.b2'], ['c.q1', 'n.b1']], falha: 'teste' }],
      aprendeu: 'Depois do 7, o contador dá a volta e recomeça do 0, como o hodômetro de um carro.',
    },
    {
      id: 'c8-09', titulo: 'De dois em dois', conceito: 'Deslocar dobra',
      dica: ['Faça o display andar de 2 em 2: 2, 4, 6. Empurre cada bit uma casa para a esquerda, e ele passa a valer o dobro.',
             'Saída 1 do contador → entrada 2 do display. Saída 2 → entrada 4.'],
      foco: ['c.q1', 'c.q2', 'n.b2', 'n.b4'],
      pecas: [BT('bt', 130, 'Conta'), CONTA('c', 190, 220), NUM('n', 190, 430)],
      fios: fixos([['bt.y', 'c.ck']]),
      entradas: ['bt'],
      sequencia: [...pulso('bt', 'Toque em Conta', { n: d(2) }), ...pulso('bt', 'Toque de novo', { n: d(4) }), ...pulso('bt', 'Mais um', { n: d(6) }), ...pulso('bt', 'E mais um', { n: d(0) })],
      par: 2,
      solucao: { ligar: [['c.q1', 'n.b2'], ['c.q2', 'n.b4']] },
      armadilhas: [{ nome: 'ligado reto, sem deslocar', ligar: [['c.q1', 'n.b1'], ['c.q2', 'n.b2']], falha: 'teste' }],
      aprendeu: 'Deslocar os bits uma casa multiplica por 2, sem fazer conta nenhuma. É o truque mais rápido de um processador.',
    },
    {
      id: 'c8-10', titulo: 'Contagem regressiva', conceito: 'Inverter os bits',
      dica: ['O contador só sabe subir. Invertendo cada bit a contagem desce: 3, 2, 1, 0; no zero, a luz Decolar acende.',
             'Saída 1 → NÃO → entrada 1 do display. Saída 2 → outra NÃO → entrada 2.'],
      foco: ['c.q1', 'c.q2', 'i1.a', 'i2.a'],
      pecas: [BT('bt', 110, 'Conta'), CONTA('c', 170, 200), NAO('i2', 110, 340), NAO('i1', 230, 340), P('e', 'e', 330, 340),
              NUM('n', 170, 520), LUZ('luz', 330, 500, 'Decolar', 'vermelho')],
      fios: fixos([['bt.y', 'c.ck'], ['c.q1', 'e.b'], ['c.q2', 'e.a'], ['e.y', 'luz.a']]),
      entradas: ['bt'],
      sequencia: [
        { rotulo: 'Comece em 3', quando: { bt: false }, espera: { n: d(3), luz: 'off' } },
        ...pulso('bt', 'Toque em Conta', { n: d(2), luz: 'off' }), ...pulso('bt', 'Toque de novo', { n: d(1), luz: 'off' }), ...pulso('bt', 'Último toque', { n: d(0), luz: 'on' }),
      ],
      par: 4,
      solucao: { ligar: [['c.q1', 'i1.a'], ['i1.y', 'n.b1'], ['c.q2', 'i2.a'], ['i2.y', 'n.b2']] },
      armadilhas: [{ nome: 'só um bit invertido', ligar: [['c.q1', 'i1.a'], ['i1.y', 'n.b1'], ['c.q2', 'n.b2']], falha: 'teste' }],
      aprendeu: 'Inverter todos os bits espelha a contagem. A porta E reconheceu o 11 do contador e avisou que chegou a hora.',
    },
    {
      id: 'c8-11', titulo: 'Voltar ao começo', conceito: 'Laço',
      dica: ['Faça a contagem ser 0, 1, 2 e voltar ao 0. A porta E percebe quando chega o 3 e aperta o Zera na mesma hora.',
             'Saída 1 e saída 2 do contador → porta E. Saída da E → Zera.'],
      foco: ['c.q1', 'c.q2', 'e.a', 'e.b', 'e.y', 'c.zera'],
      pecas: [BT('bt', 90, 'Conta'), CONTA('c', 150, 220), { ...P('e', 'e', 310, 240), rot: 180 }, NUM('n', 150, 450)],
      fios: fixos([['bt.y', 'c.ck'], ['c.q2', 'n.b2'], ['c.q1', 'n.b1']]),
      entradas: ['bt'],
      sequencia: [...pulso('bt', 'Toque em Conta', { n: d(1) }), ...pulso('bt', 'Toque de novo', { n: d(2) }), ...pulso('bt', 'Mais um: volta', { n: d(0) }), ...pulso('bt', 'E recomeça', { n: d(1) })],
      par: 3,
      solucao: { ligar: [['c.q1', 'e.a'], ['c.q2', 'e.b'], ['e.y', 'c.zera']] },
      armadilhas: [{ nome: 'Zera ligado só na saída 2', ligar: [['c.q2', 'c.zera']], falha: 'teste' }],
      aprendeu: 'Isto é um laço: quando a contagem chega a um ponto, volta ao início. Todo programa que repete algo faz assim.',
    },
    {
      id: 'c8-12', titulo: 'Gavetas numeradas', conceito: 'Memória e endereço',
      dica: ['A memória tem 4 gavetas, de 0 a 3, cada uma com um número gravado. As chaves dizem qual gaveta abrir.',
             'Chaves → entradas de cima da memória (2 e 1). Saídas 4, 2 e 1 → display.'],
      foco: ['e2.y', 'e1.y', 'm.a2', 'm.a1'],
      pecas: [CH('e2', 130, 'Vale 2'), CH('e1', 250, 'Vale 1'), MEM('m', 190, 230, PI), NUM('n', 190, 450)],
      entradas: ['e2', 'e1'],
      testes: [[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => ({ quando: { e2: !!a, e1: !!b }, espera: { n: d(PI[a * 2 + b]) } })),
      par: 5,
      solucao: { ligar: [['e2.y', 'm.a2'], ['e1.y', 'm.a1'], ['m.d4', 'n.b4'], ['m.d2', 'n.b2'], ['m.d1', 'n.b1']] },
      armadilhas: [
        { nome: 'endereço trocado', ligar: [['e2.y', 'm.a1'], ['e1.y', 'm.a2'], ['m.d4', 'n.b4'], ['m.d2', 'n.b2'], ['m.d1', 'n.b1']], falha: 'teste' },
        { nome: 'endereço pela metade', ligar: [['e2.y', 'm.a2'], ['m.d4', 'n.b4'], ['m.d2', 'n.b2'], ['m.d1', 'n.b1']], falha: 'solta' },
      ],
      aprendeu: 'O número que escolhe a gaveta se chama endereço. O que está guardado nela é o dado.',
    },
    {
      id: 'c8-13', titulo: 'O programa anda', conceito: 'Contador de programa',
      dica: ['Troque as chaves pelo contador: a cada toque ele abre a gaveta seguinte, na ordem, e o display mostra 3, 1, 4, 1.',
             'Botão → triângulo do contador. Saída 2 → endereço 2; saída 1 → endereço 1.'],
      foco: ['bt.y', 'c.ck', 'c.q2', 'c.q1', 'm.a2', 'm.a1'],
      pecas: [BT('bt', 130, 'Passo'), CONTA('c', 190, 200), MEM('m', 190, 350, PI), NUM('n', 190, 560)],
      fios: fixos([['m.d4', 'n.b4'], ['m.d2', 'n.b2'], ['m.d1', 'n.b1']]),
      entradas: ['bt'],
      sequencia: [
        { rotulo: 'Começa na gaveta 0', quando: { bt: false }, espera: { n: d(3) } },
        ...pulso('bt', 'Toque em Passo', { n: d(1) }), ...pulso('bt', 'Outro passo', { n: d(4) }), ...pulso('bt', 'Mais um', { n: d(1) }), ...pulso('bt', 'Volta ao início', { n: d(3) }),
      ],
      par: 3,
      solucao: { ligar: [['bt.y', 'c.ck'], ['c.q2', 'm.a2'], ['c.q1', 'm.a1']] },
      armadilhas: [{ nome: 'endereço trocado', ligar: [['bt.y', 'c.ck'], ['c.q2', 'm.a1'], ['c.q1', 'm.a2']], falha: 'teste' }],
      aprendeu: 'Um contador apontando para a memória é o coração de todo processador: ele diz qual é o próximo passo do programa.',
    },
    {
      id: 'c8-14', titulo: 'Instrução e dado', conceito: 'Cada bit manda numa coisa',
      dica: ['Agora cada número da memória é uma ordem: o bit 4 manda na luz e os bits 2 e 1 formam o número. O 6 é 110: luz acesa, mostra 2.',
             'Saída 4 da memória → luz. Saída 2 → entrada 2 do display; saída 1 → entrada 1.'],
      foco: ['m.d4', 'm.d2', 'm.d1', 'luz.a'],
      pecas: [BT('bt', 110, 'Passo'), CONTA('c', 170, 200), MEM('m', 170, 350, PROGRAMA), NUM('n', 230, 560), LUZ('luz', 70, 540, 'Luz', 'azul')],
      fios: fixos([['bt.y', 'c.ck'], ['c.q2', 'm.a2'], ['c.q1', 'm.a1']]),
      entradas: ['bt'],
      sequencia: [
        { rotulo: 'Gaveta 0: guarda 1', quando: { bt: false }, espera: { n: d(1), luz: 'off' } },
        ...pulso('bt', 'Passo: guarda 6', { n: d(2), luz: 'on' }), ...pulso('bt', 'Passo: guarda 3', { n: d(3), luz: 'off' }), ...pulso('bt', 'Passo: guarda 4', { n: d(0), luz: 'on' }),
      ],
      par: 3,
      solucao: { ligar: [['m.d4', 'luz.a'], ['m.d2', 'n.b2'], ['m.d1', 'n.b1']] },
      armadilhas: [{ nome: 'tudo no display', ligar: [['m.d4', 'n.b4'], ['m.d2', 'n.b2'], ['m.d1', 'n.b1']], falha: 'teste' }],
      aprendeu: 'O mesmo número virou ordem e dado ao mesmo tempo. Num processador de verdade, é assim que uma instrução diz o que fazer e com quê.',
    },
    {
      id: 'c8-15', titulo: 'Projeto: computador mínimo', conceito: 'Relógio, contador, memória e saída',
      dica: ['Monte tudo: o pisca-pisca marca o passo, o contador escolhe a gaveta e a memória manda na luz e no display. Sem botão.',
             'Pisca-pisca → triângulo; saídas 2 e 1 do contador → endereço. Memória: 4 → luz, 2 e 1 → display.'],
      foco: ['osc.y', 'c.ck'],
      pecas: [GND(730), ...RELOGIO(47), CONTA('c', 250, 290), MEM('m', 250, 440, PROGRAMA), NUM('n', 290, 640), LUZ('luz', 130, 620, 'Luz', 'azul')],
      fios: fixos(FIOS_RELOGIO),
      entradas: [],
      sequencia: [{ rotulo: 'Espere 6 segundos', aguarde: 6, espera: { n: 'pisca', luz: 'pisca' } }],
      par: 6,
      solucao: { ligar: [['osc.y', 'c.ck'], ['c.q2', 'm.a2'], ['c.q1', 'm.a1'], ['m.d4', 'luz.a'], ['m.d2', 'n.b2'], ['m.d1', 'n.b1']] },
      armadilhas: [{ nome: 'sem o relógio', ligar: [['c.q2', 'm.a2'], ['c.q1', 'm.a1'], ['m.d4', 'luz.a'], ['m.d2', 'n.b2'], ['m.d1', 'n.b1']], falha: 'teste' }],
      aprendeu: 'Relógio, contador de programa, memória e saída: é um computador, só que minúsculo. O do seu celular faz o mesmo, bilhões de vezes por segundo.',
    },
  ],
  cartoes: [
    {
      id: 'bancada-8', tipo: 'bancada', titulo: 'Na bancada real',
      linhas: [
        'Display de 7 segmentos comum: 10 pinos. Use um resistor de 330 Ω em cada traço.',
        'CD4511 ou 74HC4511: o tradutor de binário para os sete traços.',
        '74HC283: somador de 4 bits. 74HC161: contador de 4 bits com Zera.',
        '28C16 ou AT28C64: memórias que guardam o programa mesmo sem energia.',
        'O display pode ser de catodo comum ou de anodo comum. Confira antes de ligar.',
      ],
      passo: 'Ligue um contador 74HC161 a um CD4511 e a um display de catodo comum, com o pisca-pisca do capítulo 5 no relógio. São três chips e sete resistores para ver os números correrem sozinhos.',
    },
    {
      id: 'logica-8', tipo: 'logica', titulo: 'As peças de um computador',
      linhas: [
        'Somador: faz a conta, casa por casa, levando o vai-um.',
        'Seletor: escolhe de onde vem o dado.',
        'Contador de programa: aponta o próximo passo.',
        'Memória: guarda as ordens, uma por endereço.',
        'Relógio: faz tudo andar no mesmo compasso.',
      ],
      passo: 'Busca a ordem na memória, executa, soma 1 ao contador e repete. Esse ciclo é tudo o que um processador faz, do ENIAC ao ESP32.',
    },
    {
      id: 'historia-8', tipo: 'historia', titulo: 'Do painel de chaves ao chip',
      linhas: [
        '1945: John von Neumann descreve o computador com o programa guardado na memória, junto com os dados.',
        '1948: em Manchester, o "Baby" roda o primeiro programa guardado em memória.',
        '1971: o Intel 4004 põe um processador inteiro num chip, com 2.300 transistores.',
        '1975: o Altair 8800 era programado por chaves no painel, um bit de cada vez.',
        '2016: o ESP32 chega com dois núcleos e Wi-Fi, por poucos dólares.',
      ],
      passo: 'No Altair você fazia com chaves o que fez neste capítulo: escolhia o endereço, punha o dado e avançava um passo. Foi para ele que Bill Gates e Paul Allen escreveram o primeiro produto da Microsoft.',
    },
  ],
};
