// Cartões de conceito: a explicação que vem ANTES de montar.
// Cada cartão apresenta uma peça ou uma ideia: o que é, o nome de cada pino, uma comparação do dia a dia
// e como se liga. Aparecem sozinhos na primeira vez que a fase estreia o assunto (ver ENSINA, no fim)
// e ficam sempre à mão no botão "Entender", que não custa estrela.
//
// Formato:
//   titulo   nome curto
//   peca     { tipo, props } para desenhar (opcional: conceito sem peça não tem desenho)
//   quadros  [{ legenda, estado, obs }] estados para mostrar lado a lado (ex.: aberta / fechada)
//   oque     o que é e o que faz, em até 3 frases curtas
//   pinos    [[idDoPino, sigla, explicação]] — a sigla aparece no desenho, no lugar do pino
//   notas    [[rótulo, texto]] — "É como", "Como se liga", "Cuidado", "Regra prática"...
//   tipos    tipos de peça que este cartão explica (para listar "as peças desta fase")

const N = (rotulo, texto) => [rotulo, texto];
const COMO = (t) => N('É como', t);
const LIGA = (t) => N('Como se liga', t);
const CUIDADO = (t) => N('Cuidado', t);
const REGRA = (t) => N('Regra prática', t);

export const CONCEITOS = {
  // ---------- capítulo 1 ----------
  circuito: {
    titulo: 'Fonte e caminho fechado', peca: { tipo: 'fonte' }, tipos: ['fonte'],
    oque: 'A fonte empurra a corrente pelos fios. Ela sai do +, atravessa as peças e precisa voltar ao GND. Se o caminho tiver um buraco, nada funciona.',
    pinos: [['pos', '+', 'de onde a corrente sai (5 volts)'], ['neg', 'GND', 'por onde a corrente volta (0 volt)']],
    notas: [COMO('Uma pista de autorama: o carrinho só anda se a pista fechar a volta inteira.')],
  },
  lampada: {
    titulo: 'Lâmpada', peca: { tipo: 'lampada' }, tipos: ['lampada'],
    quadros: [{ legenda: 'sem corrente' }, { legenda: 'com corrente', obs: { brilho: 1, nivel: 'on' } }],
    oque: 'Acende quando a corrente passa por dentro dela. Tem duas pernas, e tanto faz qual é a de entrada.',
    notas: [LIGA('Uma perna no fio que vem do +, a outra no fio que volta ao GND.')],
  },
  chave: {
    titulo: 'Chave', peca: { tipo: 'chave' }, tipos: ['chave'],
    quadros: [{ legenda: 'aberta: não passa' }, { legenda: 'fechada: passa', estado: { fechada: true } }],
    oque: 'A chave é uma ponte que você abre e fecha com um toque. Fechada, a corrente passa. Aberta, o caminho fica com um buraco.',
    notas: [COMO('Uma ponte levadiça: levantada, ninguém atravessa.'), LIGA('No meio do caminho, entre a fonte e a peça que você quer ligar e desligar.')],
  },
  botao: {
    titulo: 'Botão', peca: { tipo: 'botao' }, tipos: ['botao'],
    quadros: [{ legenda: 'solto: não passa' }, { legenda: 'apertado: passa', estado: { fechada: true } }],
    oque: 'O botão é uma chave com mola: só fecha o caminho enquanto você segura. Soltou, ele abre de novo.',
    notas: [COMO('A campainha de casa: toca só enquanto o dedo aperta.')],
  },
  motor: {
    titulo: 'Motor', peca: { tipo: 'motor' }, tipos: ['motor'],
    oque: 'O motor gira quando a corrente passa por ele. Se você trocar os dois fios de lugar, ele gira para o outro lado.',
    notas: [LIGA('Como a lâmpada: um fio vindo do +, o outro voltando ao GND.')],
  },
  curto: {
    titulo: 'Curto-circuito',
    oque: 'Curto é um fio ligando o + direto ao GND, sem nenhuma peça no meio. A corrente toda corre por ali, as outras peças ficam sem nada e a fonte desliga para se proteger.',
    notas: [COMO('Um cano furado: a água escapa toda pelo furo e não chega à torneira.'),
            CUIDADO('Na bancada de verdade, curto esquenta o fio e estraga a fonte. Confira o caminho antes de ligar.')],
  },
  resistor: {
    titulo: 'Resistor', peca: { tipo: 'resistor', props: { r: 220 } }, tipos: ['resistor'],
    oque: 'O resistor aperta o caminho e deixa passar menos corrente. Serve para proteger peças delicadas. Tanto faz o lado.',
    notas: [COMO('Apertar uma mangueira: a água continua passando, só que menos.'),
            N('As faixas', 'As cores dizem o valor, que se mede em ohms (Ω). Quanto mais ohms, mais ele segura.')],
  },
  led: {
    titulo: 'LED', peca: { tipo: 'led', props: { cor: 'vermelho' } }, tipos: ['led'],
    quadros: [{ legenda: 'apagado' }, { legenda: 'aceso', obs: { nivel: 'on', brilho: 1 } }],
    oque: 'O LED é uma luzinha que gasta pouco. Ele só acende com a corrente no sentido certo e queima se passar corrente demais.',
    pinos: [['a', '+', 'perna comprida: fica do lado do +'], ['k', '−', 'perna curta: fica do lado do GND']],
    notas: [LIGA('Sempre com um resistor em fila: + → resistor → LED → GND.'), CUIDADO('Sem resistor, o LED queima na hora.')],
  },
  ohms: {
    titulo: 'Quantos ohms?', peca: { tipo: 'resistor', props: { r: 1000 } },
    oque: 'Mais ohms, menos corrente. Resistor pequeno demais deixa passar corrente de sobra e o LED queima. Grande demais, o LED mal acende.',
    notas: [REGRA('Para um LED comum em 5 V, use entre 220 Ω e 330 Ω.')],
  },
  medir: {
    titulo: 'Medir: volts e miliampères',
    oque: 'Tensão, em volts (V), é a força com que a fonte empurra. Corrente, em miliampères (mA), é o quanto passa de verdade. Toque em Medir e cada fio mostra os dois números.',
    notas: [COMO('Um cano de água: os volts são a pressão, os miliampères são a água correndo.'),
            N('Repare', 'Fio ligado ao + marca perto de 5 V. Fio ligado ao GND marca 0 V. A cada peça no caminho, a tensão cai um pouco.')],
  },
  serie: {
    titulo: 'Em série',
    oque: 'Em série, as peças ficam em fila no mesmo caminho. A mesma corrente passa por todas, e elas repartem a tensão da fonte entre si.',
    notas: [COMO('Uma fila única: se alguém sai, a fila inteira para.'), N('O que você vai ver', 'Duas lâmpadas em série acendem mais fracas do que uma sozinha.')],
  },
  paralelo: {
    titulo: 'Em paralelo',
    oque: 'Em paralelo, cada peça tem o seu próprio caminho entre o + e o GND. Todas recebem a tensão inteira e uma não depende da outra.',
    notas: [COMO('As tomadas de casa: desligar o abajur não apaga a televisão.')],
  },
  logica: {
    titulo: 'Decidir com chaves',
    oque: 'Com duas chaves o circuito já toma decisões. Em fila, só liga com as duas fechadas: é o E. Lado a lado, basta uma: é o OU.',
    notas: [COMO('E é uma porta com duas fechaduras. OU é uma casa com duas portas.'),
            N('Por que importa', 'Todo computador é feito de milhões dessas duas decisões, mais a do NÃO.')],
  },
  comutadora: {
    titulo: 'Chave de duas posições', peca: { tipo: 'comutadora' }, tipos: ['comutadora'],
    quadros: [{ legenda: 'vai para A', estado: { pos: 'a' } }, { legenda: 'vai para B', estado: { pos: 'b' } }],
    oque: 'Esta chave nunca abre o caminho: ela escolhe para qual dos dois lados a corrente vai.',
    pinos: [['c', 'C', 'comum: por onde a corrente entra'], ['a', 'A', 'saída da posição A'], ['b', 'B', 'saída da posição B']],
    notas: [COMO('Um desvio de trilho de trem: o trem sempre passa, você escolhe para onde.')],
  },
  trilha: {
    titulo: 'Trilha', peca: { tipo: 'trilha', props: { n: 3, passo: 40, cor: 'gnd' } }, tipos: ['trilha'],
    oque: 'A trilha é uma barra de metal com vários furos. Tudo o que você liga nela fica ligado junto. Serve para repartir o + ou o GND entre muitas peças.',
    notas: [COMO('Uma régua de tomadas: várias coisas penduradas na mesma energia.')],
  },
  buzzer: {
    titulo: 'Buzzer', peca: { tipo: 'buzzer' }, tipos: ['buzzer'],
    oque: 'O buzzer apita enquanto a corrente passa por ele. Como o LED, tem lado certo.',
    pinos: [['pos', '+', 'lado do +'], ['neg', '−', 'lado do GND']],
  },

  // ---------- capítulo 2 ----------
  rele: {
    titulo: 'Relé', peca: { tipo: 'rele' }, tipos: ['rele'],
    oque: 'O relé é uma chave movida por um ímã elétrico. Quando passa corrente na bobina, ela puxa uma lingueta de metal, que troca o contato de lugar. É esse o clique.',
    pinos: [['b1', 'B1', 'bobina: uma ponta do ímã'], ['b2', 'B2', 'bobina: a outra ponta'],
            ['com', 'COM', 'comum do contato'], ['na', 'NA', 'só encosta com a bobina ligada'], ['nf', 'NF', 'encostado com a bobina desligada']],
    notas: [COMO('Um dedo de robô que aperta o interruptor por você.'),
            N('Para que serve', 'Bobina e contato não se tocam: um circuito fraco comanda outro, mais forte, sem os dois se misturarem.')],
  },
  contatos: {
    titulo: 'NA e NF', peca: { tipo: 'rele' },
    quadros: [{ legenda: 'repouso: COM no NF' }, { legenda: 'armado: COM no NA', estado: { ativo: true } }],
    oque: 'NA é normalmente aberto: em repouso não conduz, e liga quando o relé arma. NF é normalmente fechado: conduz em repouso e desliga quando o relé arma.',
    notas: [N('"Normalmente"', 'Quer dizer "com a bobina desligada". É o estado de descanso da peça.')],
  },
  duasfontes: {
    titulo: 'Dois circuitos separados',
    oque: 'O relé separa dois mundos. De um lado, a bobina e o botão, com pouca corrente. Do outro, o contato e a carga, que pode ter outra fonte e muito mais força.',
    notas: [COMO('O botãozinho do controle e o motor do portão: o dedo não precisa ter a força do motor.'),
            REGRA('Cada carga na fonte certa: lâmpada de 12 V na fonte de 12 V.')],
  },
  diodo: {
    titulo: 'Diodo', peca: { tipo: 'diodo' }, tipos: ['diodo'],
    oque: 'O diodo é uma rua de mão única: deixa a corrente passar do A para o K e barra o sentido contrário.',
    pinos: [['a', 'A', 'anodo: por onde a corrente entra'], ['k', 'K', 'catodo, o lado da faixa: por onde ela sai']],
    notas: [COMO('O bico do pneu da bicicleta: o ar entra e não volta.')],
  },
  pico: {
    titulo: 'O pico da bobina',
    oque: 'Toda bobina guarda energia enquanto está ligada. Quando você corta a corrente, ela devolve tudo de uma vez, num pico de tensão que estraga botões, transistores e chips.',
    notas: [COMO('Fechar a torneira de repente: o cano dá um tranco.'),
            N('A solução', 'Um diodo ao lado da bobina, com o K virado para o +. Ligado, ele não faz nada. Desligou, o pico dá a volta por ele e some.')],
  },
  selo: {
    titulo: 'Selo',
    oque: 'No selo, o próprio contato do relé passa a alimentar a bobina. Um toque no botão liga, e o relé se segura sozinho depois que você solta.',
    notas: [COMO('Uma porta com trinco: você empurra uma vez e ela fica.'), N('Por que importa', 'É a primeira memória do jogo: o circuito lembra que foi ligado.')],
  },
  botaonf: {
    titulo: 'Botão NF', peca: { tipo: 'botao', props: { nf: true } }, tipos: ['botao:nf'],
    quadros: [{ legenda: 'solto: passa' }, { legenda: 'apertado: não passa', estado: { fechada: true } }],
    oque: 'O botão NF, de tampa vermelha, funciona ao contrário: deixa passar enquanto está solto e abre o caminho quando você aperta. Serve para desligar.',
    notas: [COMO('O botão de emergência das máquinas: apertou, parou tudo.')],
  },

  // ---------- capítulo 3 ----------
  trilhas: {
    titulo: 'Trilhas com energia', peca: { tipo: 'trilha', props: { n: 3, passo: 40, v: 5 } }, tipos: ['trilha:v'],
    oque: 'Daqui em diante a energia já vem em trilhas, como na protoboard: a vermelha entrega +5 V, a laranja +12 V e a azul é o GND. Qualquer furo da trilha serve.',
    notas: [REGRA('Tudo começa numa trilha de + e termina na trilha de GND.')],
  },
  npn: {
    titulo: 'Transistor NPN', peca: { tipo: 'npn' }, tipos: ['npn'],
    oque: 'O transistor é uma chave sem partes móveis. Uma corrente bem pequena entrando na base libera uma corrente grande do coletor para o emissor.',
    pinos: [['b', 'B', 'base: o comando'], ['c', 'C', 'coletor: entra a corrente da carga'], ['e', 'E', 'emissor: sai para o GND']],
    notas: [COMO('Uma torneira: um giro leve do dedo solta muita água.'),
            LIGA('+ → carga → C, e E → GND. O sinal chega em B sempre por um resistor.'),
            CUIDADO('Base ligada direto no +, sem resistor, queima o transistor.')],
  },
  base: {
    titulo: 'Resistor de base', peca: { tipo: 'resistor', props: { r: 1000 } },
    oque: 'A corrente do coletor é no máximo umas 100 vezes a da base. Resistor de base grande demais: o transistor abre só um pouco. Pequeno demais: a base queima.',
    notas: [REGRA('Com sinal de 5 V ou de 3,3 V, 1 kΩ na base resolve quase sempre.')],
  },
  gndcomum: {
    titulo: 'GND comum',
    oque: 'A corrente que entra pela base precisa voltar para a fonte que mandou o sinal. Por isso o GND do comando e o GND da carga têm de estar ligados um ao outro.',
    notas: [COMO('Medir altura: só dá para comparar se os dois medem a partir do mesmo chão.'),
            N('Diferença do relé', 'O relé isola os dois circuitos. O transistor não: eles dividem o GND.')],
  },
  mosfet: {
    titulo: 'MOSFET', peca: { tipo: 'mosfet' }, tipos: ['mosfet'],
    oque: 'O MOSFET é um transistor comandado por tensão: bastam 5 V no gate, sem gastar corrente. Aguenta cargas bem maiores que o NPN.',
    pinos: [['g', 'G', 'gate: o comando'], ['d', 'D', 'dreno: lado da carga'], ['s', 'S', 'fonte: vai ao GND']],
    notas: [LIGA('+ → carga → D, e S → GND. O sinal vai direto no G.'),
            CUIDADO('O gate guarda carga como um balão guarda ar. Se ficar solto, o MOSFET não desliga.')],
  },
  pulldown: {
    titulo: 'Pull-down',
    oque: 'Entrada solta não é 0 nem 1: fica boiando. O resistor de pull-down liga a entrada ao GND e garante o 0 quando ninguém está mandando sinal.',
    notas: [COMO('A mola de uma porta: sem ninguém empurrando, ela volta para o lugar.'), REGRA('10 kΩ entre a entrada e o GND.')],
  },
  pullup: {
    titulo: 'Pull-up',
    oque: 'O pull-up é o contrário do pull-down: o resistor puxa a entrada para o +, e ela descansa em 1. O botão, ligado ao GND, derruba a entrada para 0 quando apertado.',
    notas: [CUIDADO('A lógica fica invertida: apertado vale 0, solto vale 1.')],
  },

  // ---------- capítulo 4 ----------
  bit: {
    titulo: 'Zero e um', peca: { tipo: 'chave01' }, tipos: ['chave01'],
    quadros: [{ legenda: 'manda 0 (0 V)' }, { legenda: 'manda 1 (5 V)', estado: { fechada: true } }],
    oque: 'No mundo digital só existem dois valores: 0, que é o fio em 0 V, e 1, que é o fio em 5 V. Cada fio carrega um bit. Esta chave manda o valor que você escolher.',
    notas: [N('Mudou o jeito', 'As peças deste capítulo já vêm com energia por dentro. Você só liga os sinais, de cima para baixo.')],
  },
  luz: {
    titulo: 'Luz', peca: { tipo: 'ledlog' }, tipos: ['ledlog'],
    quadros: [{ legenda: 'recebe 0' }, { legenda: 'recebe 1', obs: { nivel: 'on' } }],
    oque: 'A luz acende quando recebe 1. Ela já traz o resistor e o GND por dentro, por isso tem um pino só.',
  },
  portanao: {
    titulo: 'Porta NÃO', peca: { tipo: 'inversor' }, tipos: ['inversor'],
    oque: 'A porta NÃO inverte o sinal: entra 0, sai 1; entra 1, sai 0.',
    pinos: [['a', 'entra', 'o sinal original'], ['y', 'sai', 'o sinal invertido']],
    notas: [N('A bolinha', 'No desenho de qualquer porta, bolinha na saída quer dizer "invertido".')],
  },
  portae: {
    titulo: 'Porta E', peca: { tipo: 'porta', props: { tipo: 'e' } }, tipos: ['porta:e'],
    oque: 'A porta E só solta 1 quando as duas entradas estão em 1. Tem o fundo arredondado.',
    notas: [COMO('Duas chaves em fila, do capítulo 1.'),
            N('Tabela-verdade', 'A tabela embaixo da tela lista todas as combinações das entradas e o que deve sair em cada uma.')],
  },
  portaou: {
    titulo: 'Porta OU', peca: { tipo: 'porta', props: { tipo: 'ou' } }, tipos: ['porta:ou'],
    oque: 'A porta OU solta 1 quando pelo menos uma das entradas está em 1. Tem o fundo pontudo.',
    notas: [COMO('Duas chaves lado a lado, do capítulo 1.')],
  },
  nand: {
    titulo: 'Porta NÃO-E', peca: { tipo: 'porta', props: { tipo: 'nand' } }, tipos: ['porta:nand'],
    oque: 'A NÃO-E é a porta E com a saída invertida: só solta 0 quando as duas entradas estão em 1. Em inglês, NAND.',
    notas: [N('Por que importa', 'Com ela sozinha dá para montar todas as outras portas. Por isso é a mais fabricada.'),
            CUIDADO('Entrada de porta nunca fica solta. Se sobrar uma, junte com a outra.')],
  },
  binario: {
    titulo: 'Contar com 0 e 1',
    oque: 'Em binário só há dois algarismos. Contando: 0, 1, 10, 11. Por isso 1 + 1 dá 10: zero nesta casa e vai um para a casa seguinte.',
    notas: [COMO('O 9 + 1 que você já conhece: acabam os algarismos, vira 0 e vai um.')],
  },
  xor: {
    titulo: 'Porta XOR', peca: { tipo: 'porta', props: { tipo: 'xor' } }, tipos: ['porta:xor'],
    oque: 'A XOR, ou OU exclusivo, solta 1 quando as duas entradas são diferentes. Iguais, solta 0.',
    notas: [N('Na soma', 'Ela dá o algarismo da soma de dois bits. A porta E dá o "vai um".')],
  },
  nor: {
    titulo: 'Porta NÃO-OU', peca: { tipo: 'porta', props: { tipo: 'nor' } }, tipos: ['porta:nor'],
    oque: 'A NÃO-OU é a porta OU com a saída invertida: só solta 1 quando as duas entradas estão em 0. Em inglês, NOR.',
  },

  // ---------- capítulo 5 ----------
  trava: {
    titulo: 'Memória com portas',
    oque: 'Quando a saída de uma porta volta para a entrada de outra, o circuito passa a se segurar: guarda um bit mesmo depois que você solta o botão.',
    notas: [COMO('O selo do relé, agora feito com duas portas.'), N('O nome', 'Saída que volta para a entrada se chama realimentação.')],
  },
  botao01: {
    titulo: 'Botão 0/1', peca: { tipo: 'botao01' }, tipos: ['botao01'],
    quadros: [{ legenda: 'solto: manda 0' }, { legenda: 'apertado: manda 1', estado: { fechada: true } }],
    oque: 'Como a chave 0/1, mas com mola: manda 1 só enquanto você aperta.',
  },
  flipflop: {
    titulo: 'Flip-flop', peca: { tipo: 'flipflop' }, tipos: ['flipflop'],
    quadros: [{ legenda: 'guardando 0' }, { legenda: 'guardando 1', estado: { q: true } }],
    oque: 'O flip-flop guarda um bit. Ele só olha para D no instante em que o relógio sobe de 0 para 1. No resto do tempo, D pode mudar à vontade.',
    pinos: [['d', 'D', 'o bit que será copiado'], ['ck', 'relógio', 'copia quando sobe de 0 para 1'],
            ['q', 'Q', 'o bit guardado'], ['nq', 'não-Q', 'o contrário de Q (o Q com traço em cima)']],
    notas: [COMO('Tirar uma foto: o que vale é o instante do clique.')],
  },
  contador: {
    titulo: 'Contador',
    oque: 'Um flip-flop ligado para alternar troca de estado a cada pulso. Um segundo, que recebe um pulso quando o primeiro volta a 0, troca na metade do ritmo. Juntos, contam em binário.',
    notas: [COMO('O hodômetro do carro: quando uma casa dá a volta, empurra a seguinte.')],
  },
  capacitor: {
    titulo: 'Capacitor', peca: { tipo: 'capacitor', props: { c: 1000 } }, tipos: ['capacitor'],
    quadros: [{ legenda: 'vazio' }, { legenda: 'cheio', obs: { carga: 1 } }],
    oque: 'O capacitor guarda energia: enche quando recebe tensão e devolve depois, aos poucos. O valor, em microfarads (µF), diz quanto cabe.',
    pinos: [['a', '+', 'lado positivo'], ['b', '−', 'lado da faixa clara: vai ao GND']],
    notas: [COMO('Um balde: enche na torneira e depois dá para regar com ele.'), CUIDADO('Este tipo tem lado certo. Ao contrário, ele estufa.')],
  },
  rc: {
    titulo: 'Tempo: R × C',
    oque: 'Com um resistor no caminho, o capacitor enche e esvazia devagar. O tempo é mais ou menos o resistor vezes o capacitor: aumentou um dos dois, demora mais.',
    notas: [COMO('Encher o balde por uma torneira fina: quanto mais fina, mais demora.'), N('Exemplo', '10 kΩ × 470 µF dá uns 5 segundos.')],
  },
  quique: {
    titulo: 'O botão quica',
    oque: 'Dentro de todo botão, o contato de metal treme por alguns milésimos de segundo ao fechar. Para um circuito rápido, um aperto parece vários.',
    notas: [N('A solução', 'Um resistor e um capacitor alisam o tremor: a tensão sobe devagar e só passa do ponto uma vez.')],
  },
  oscilador: {
    titulo: 'Pisca-pisca', peca: { tipo: 'inversor', props: { schmitt: true } }, tipos: ['inversor:schmitt'],
    oque: 'Esta porta NÃO é do tipo Schmitt: só vira quando a entrada passa bem para um lado ou para o outro. Com um resistor e um capacitor, ela fica enchendo e esvaziando o capacitor sem parar.',
    notas: [LIGA('A saída volta para a entrada pelo resistor. O capacitor vai da entrada ao GND.'), N('O ritmo', 'Resistor ou capacitor maior, pisca mais devagar.')],
  },
  relogio: {
    titulo: 'Relógio',
    oque: 'Relógio, ou clock, é um sinal que fica alternando entre 0 e 1 num ritmo fixo. É ele que avisa contadores e processadores da hora de dar o próximo passo.',
    notas: [COMO('O maestro batendo o compasso: todos tocam a nota seguinte na mesma batida.')],
  },
  ldr: {
    titulo: 'Sensor de luz', peca: { tipo: 'ldr' }, tipos: ['ldr'],
    quadros: [{ legenda: 'no claro: conduz bem' }, { legenda: 'tampado: quase nada', estado: { fechada: true } }],
    oque: 'O LDR é um resistor que muda com a luz: no claro conduz bem, no escuro quase não deixa passar. Toque nele para tampar.',
  },
  divisor: {
    titulo: 'Divisor de tensão',
    oque: 'Dois resistores em fila entre o + e o GND repartem a tensão. O ponto do meio fica com um valor entre 0 e o +, conforme o tamanho de cada um.',
    notas: [N('Com sensor', 'Se um dos dois for um sensor, a tensão do meio sobe e desce com o que ele mede.'), LIGA('+ → sensor → resistor → GND. A leitura sai do ponto entre os dois.')],
  },

  // ---------- capítulo 6 ----------
  esp32: {
    titulo: 'ESP32', peca: { tipo: 'esp32', props: { esq: ['3v3', 'gnd'], dir: ['g2', 'g4'] } }, tipos: ['esp32'],
    oque: 'O ESP32 é um computador inteiro numa plaquinha. Ele trabalha em 3,3 V e faz o que o programa mandar.',
    pinos: [['3v3', '3V3', 'saída de 3,3 V para o seu circuito'], ['gnd', 'GND', 'o GND da placa'], ['g2', 'GPIO', 'pinos que o programa controla ou lê']],
    notas: [N('E o 5V?', 'É a energia do cabo USB. Serve para motor e servo, nunca para ligar num GPIO.')],
  },
  programa: {
    titulo: 'Programa',
    oque: 'O programa é uma lista de regras que a placa repete sem parar. Cada regra manda num pino. Um GPIO usado como saída vira uma fonte de 0 V ou 3,3 V.',
    notas: [N('Onde fica', 'Toque em { } Programa, crie uma regra e escolha: quando, qual pino e o que fazer.'), CUIDADO('Sem regra, o pino não faz nada.')],
  },
  entrada: {
    titulo: 'Entrada digital',
    oque: 'Um GPIO também lê. Perto de 3,3 V ele entende 1; perto de 0 V, entende 0. O programa usa essa leitura para decidir.',
    notas: [CUIDADO('Entrada solta lê qualquer coisa. Ela precisa de pull-down ou pull-up, como no capítulo 3.')],
  },
  pullupinterno: {
    titulo: 'Pull-up interno',
    oque: 'Cada pino do ESP32 tem por dentro um resistor de pull-up que o programa pode ligar. Com ele, o botão vai só entre o pino e o GND.',
    notas: [N('Como ler', 'Solto, o pino lê 1. Apertado, lê 0. A regra fica "se lê 0".')],
  },
  niveis: {
    titulo: '3,3 V e 5 V',
    oque: 'Os pinos do ESP32 só aguentam 3,3 V. Um sinal de 5 V ligado direto queima a entrada.',
    notas: [N('A solução', 'Divisor de tensão: 10 kΩ em cima e 20 kΩ embaixo transformam 5 V em 3,3 V.')],
  },
  pinofraco: {
    titulo: 'O pino é fraco',
    oque: 'Um GPIO fornece só alguns miliampères. Dá para um LED, mas não para motor nem relé. Para carga, o pino comanda um transistor e a força vem do 5V.',
    notas: [COMO('O apito do juiz: ele não chuta a bola, só manda quem chuta.')],
  },
  pwm: {
    titulo: 'PWM',
    oque: 'PWM é ligar e desligar o pino milhares de vezes por segundo. O olho e o motor só percebem a média: ligado um quarto do tempo, parece um quarto da força.',
    notas: [COMO('Piscar a lanterna rápido demais para ver: ela só parece mais fraca.')],
  },
  pot: {
    titulo: 'Potenciômetro', peca: { tipo: 'pot' }, tipos: ['pot'],
    quadros: [{ legenda: 'no mínimo' }, { legenda: 'no máximo', estado: { pos: 2 } }],
    oque: 'O potenciômetro é um divisor de tensão que você gira. Conforme o botão, o pino do meio vai de 0 V até a tensão do pino +. Toque nele para girar.',
    pinos: [['a', '+', 'vai ao 3V3'], ['w', 'meio', 'a tensão que você escolheu'], ['b', '−', 'vai ao GND']],
  },
  adc: {
    titulo: 'Entrada analógica',
    oque: 'A entrada analógica não lê só 0 ou 1: ela mede a tensão e devolve um número, de 0 (para 0 V) até 4095 (para 3,3 V).',
    notas: [REGRA('No ESP32, use os pinos de 32 a 39 para medir.')],
  },

  // ---------- capítulo 7 ----------
  servo: {
    titulo: 'Servo', peca: { tipo: 'servo' }, tipos: ['servo'],
    quadros: [{ legenda: 'em 0°', obs: { angulo: 0 } }, { legenda: 'em 90°', obs: { angulo: 90 } }],
    oque: 'O servo é um motorzinho com engrenagens que vai para o ângulo pedido, de 0° a 180°, e fica parado lá.',
    pinos: [['s', 'S', 'sinal: vem de um GPIO'], ['v', '+', 'força: 5 V'], ['g', '−', 'GND']],
    notas: [N('O sinal', 'É um PWM especial: a largura do pulso diz o ângulo.')],
  },
  ponteh: {
    titulo: 'Ponte H', peca: { tipo: 'ponteh' }, tipos: ['ponteh'],
    oque: 'A ponte H são quatro chaves eletrônicas em volta do motor. Conforme as duas entradas, a corrente atravessa o motor num sentido ou no outro.',
    pinos: [['in1', 'IN1', 'comando, vem de um GPIO'], ['in2', 'IN2', 'comando, vem de outro GPIO'],
            ['vm', '+', 'força do motor'], ['gnd', '−', 'GND'], ['out1', 'motor', 'as duas saídas vão ao motor']],
    notas: [N('Tabela', 'Uma entrada em 1 e a outra em 0: gira. Trocou: gira ao contrário. As duas iguais: para.')],
  },
  ir: {
    titulo: 'Receptor infravermelho', peca: { tipo: 'ir' }, tipos: ['ir'],
    quadros: [{ legenda: 'sem sinal: saída em 1' }, { legenda: 'recebendo: saída em 0', estado: { fechada: true } }],
    oque: 'O receptor enxerga a luz invisível do controle remoto. A saída dele descansa em 1 e cai para 0 enquanto chega sinal.',
    pinos: [['out', 'S', 'sinal: vai a um GPIO'], ['g', '−', 'GND'], ['v', '+', '3,3 V']],
  },
  oled: {
    titulo: 'Tela e I2C', peca: { tipo: 'oled' }, tipos: ['oled'],
    oque: 'A tela conversa com a placa por I2C: só dois fios de dados, que servem para vários módulos ao mesmo tempo.',
    pinos: [['v', '+', 'energia'], ['g', '−', 'GND'], ['scl', 'SCL', 'o ritmo: vai ao GPIO22'], ['sda', 'SDA', 'os dados: vai ao GPIO21']],
    notas: [CUIDADO('SDA e SCL trocados: a tela fica apagada. É o engano mais comum.')],
  },
  matriz: {
    titulo: 'Matriz e SPI', peca: { tipo: 'matriz' }, tipos: ['matriz'],
    oque: 'São 64 LEDs comandados por um chip só, o MAX7219. Os bits chegam em fila por três fios, num jeito de conversar chamado SPI.',
    pinos: [['din', 'DIN', 'os dados: GPIO23'], ['cs', 'CS', 'avisa que a fila acabou: GPIO5'], ['clk', 'CLK', 'o ritmo: GPIO18'], ['v', '+', '5 V'], ['g', '−', 'GND']],
  },
  mp3: {
    titulo: 'Tocador de MP3', peca: { tipo: 'mp3' }, tipos: ['mp3'],
    oque: 'Toca as músicas de um cartão de memória. Recebe as ordens por serial: um fio só, em que a placa fala e o módulo escuta.',
    pinos: [['v', '+', '5 V'], ['rx', 'RX', 'escuta: vem do GPIO17 da placa'], ['g', '−', 'GND']],
    notas: [REGRA('Quem fala (TX) liga em quem escuta (RX).')],
  },

  // ---------- capítulo 8 ----------
  display: {
    titulo: 'Display de 7 segmentos', peca: { tipo: 'display' }, tipos: ['display'],
    quadros: [{ legenda: 'tudo apagado' }, { legenda: 'b e c acesos: 1', obs: { seg: 'bc' } }],
    oque: 'São sete LEDs em forma de traço, cada um com uma letra, de a até g. Cada traço acende quando o pino dele recebe 1. O número aparece conforme os traços acesos.',
    notas: [COMO('O placar de um ginásio ou o visor do micro-ondas.'), N('As letras', 'Começam no traço de cima (a) e rodam como o ponteiro do relógio. O traço do meio é o g.')],
  },
  numero: {
    titulo: 'Display numérico', peca: { tipo: 'numero' }, tipos: ['numero'],
    quadros: [{ legenda: 'entradas em 0' }, { legenda: 'entradas 4 e 1 em 1', obs: { seg: 'acdfg' } }],
    oque: 'É o display com um tradutor embutido, o decodificador. Ele recebe um número em binário por três entradas e acende sozinho os traços certos.',
    pinos: [['b4', '4', 'vale 4 quando está em 1'], ['b2', '2', 'vale 2'], ['b1', '1', 'vale 1']],
    notas: [N('Como ler', 'Some o peso das entradas que estão em 1. Com 4 e 1 ligadas, aparece 5.'), N('Sem fio', 'As entradas têm pull-down por dentro: sem fio, valem 0.')],
  },
  somador: {
    titulo: 'Somador', peca: { tipo: 'somador' }, tipos: ['somador'],
    oque: 'É o somador completo que você montou com portas no capítulo 4, dentro de um chip. Soma três bits e dá o resultado em dois: a soma e o vai-um.',
    pinos: [['a', 'A', 'primeiro bit'], ['b', 'B', 'segundo bit'], ['cin', 'vem', 'o vai-um da casa anterior (sem fio, vale 0)'],
            ['s', 'S', 'a soma: vale 1'], ['cout', 'vai', 'o vai-um: vale 2']],
    notas: [COMO('Uma casa da conta armada: soma os algarismos e leva um para a casa do lado.')],
  },
  chipcontador: {
    titulo: 'Contador num chip', peca: { tipo: 'contador' }, tipos: ['contador'],
    oque: 'São os flip-flops em fila do capítulo 5, num chip. A cada subida do relógio ele soma 1, de 0 até 7, e depois recomeça. O visor do meio mostra onde está.',
    pinos: [['ck', 'CK', 'relógio: cada subida de 0 para 1 soma 1'], ['zera', 'zera', 'em 1, volta para 0 na hora (sem fio, vale 0)'],
            ['q4', '4', 'saída que vale 4'], ['q2', '2', 'saída que vale 2'], ['q1', '1', 'saída que vale 1']],
  },
  laco: {
    titulo: 'Laço',
    oque: 'Laço é fazer a contagem voltar ao começo quando chega a um ponto. Uma porta reconhece o número combinado e aperta o Zera do contador.',
    notas: [COMO('A pista de corrida: passou pela linha de chegada, começa outra volta.'), N('Em programa', 'É o "repita" de qualquer linguagem. No Arduino, a função loop() é um laço que nunca termina.')],
  },
  memoria: {
    titulo: 'Memória', peca: { tipo: 'memoria', props: { dados: [3, 1, 4, 1] } }, tipos: ['memoria'],
    quadros: [{ legenda: 'endereço 0' }, { legenda: 'endereço 2', obs: { end: 2 } }],
    oque: 'A memória é um armário de gavetas numeradas, cada uma com um número gravado. Você diz o número da gaveta, o endereço, e o que está nela sai em binário.',
    pinos: [['a2', '2', 'endereço: bit que vale 2'], ['a1', '1', 'endereço: bit que vale 1'], ['d4', '4', 'dado: bit que vale 4'], ['d2', '2', 'dado: vale 2'], ['d1', '1', 'dado: vale 1']],
    notas: [N('Este tipo', 'É só de leitura (ROM): o conteúdo já vem gravado e não se perde sem energia.')],
  },
  programa8: {
    titulo: 'Programa guardado',
    oque: 'Um contador ligado ao endereço da memória abre uma gaveta depois da outra, no ritmo do relógio. A lista de números gravados é o programa.',
    notas: [COMO('Uma caixinha de música: o cilindro gira e cada pino toca a sua nota na hora certa.'),
            N('O nome', 'Esse contador se chama contador de programa. Todo processador tem um.')],
  },
  instrucao: {
    titulo: 'Instrução',
    oque: 'Cada bit do número que sai da memória pode mandar numa coisa diferente. Um liga a luz, outros formam um número. Assim, um número só já é uma ordem completa.',
    notas: [N('Exemplo', 'O 6 é 110 em binário: o bit 4 acende a luz e os bits 2 e 1 formam o número 2.'),
            N('No processador', 'Uma parte da instrução diz o que fazer (somar, guardar, pular) e a outra diz com qual dado.')],
  },
};

// Em que fase cada cartão aparece pela primeira vez, antes de montar.
export const ENSINA = {
  'c1-01': ['circuito', 'lampada'], 'c1-03': ['chave'], 'c1-04': ['botao', 'motor'], 'c1-05': ['curto'], 'c1-06': ['resistor', 'led'], 'c1-08': ['ohms', 'medir'],
  'c1-09': ['serie'], 'c1-10': ['paralelo'], 'c1-e': ['logica'], 'c1-13': ['comutadora'], 'c1-15': ['trilha', 'buzzer'],
  'c2-01': ['rele'], 'c2-02': ['contatos'], 'c2-04': ['duasfontes'], 'c2-08': ['diodo', 'pico'], 'c2-10': ['selo'], 'c2-11': ['botaonf'],
  'c3-01': ['trilhas'], 'c3-03': ['npn'], 'c3-04': ['base'], 'c3-05': ['gndcomum'], 'c3-08': ['mosfet'], 'c3-09': ['pulldown'], 'c3-13': ['pullup'],
  'c4-01': ['bit', 'luz'], 'c4-02': ['portanao'], 'c4-03': ['portae'], 'c4-04': ['portaou'], 'c4-07': ['nand'], 'c4-11': ['binario', 'xor'],
  'c5-01': ['trava', 'nor', 'botao01'], 'c5-02': ['flipflop'], 'c5-04': ['contador'], 'c5-06': ['capacitor'], 'c5-07': ['rc'], 'c5-09': ['quique'],
  'c5-10': ['oscilador'], 'c5-11': ['relogio'], 'c5-13': ['ldr', 'divisor'],
  'c6-01': ['esp32'], 'c6-02': ['programa'], 'c6-04': ['entrada'], 'c6-05': ['pullupinterno'], 'c6-06': ['niveis'], 'c6-07': ['pinofraco'],
  'c6-09': ['pwm'], 'c6-10': ['pot', 'adc'],
  'c8-01': ['display'], 'c8-03': ['numero'], 'c8-04': ['somador'], 'c8-08': ['chipcontador'], 'c8-11': ['laco'], 'c8-12': ['memoria'],
  'c8-13': ['programa8'], 'c8-14': ['instrucao'],
  'c7-01': ['servo'], 'c7-04': ['ponteh'], 'c7-06': ['ir'], 'c7-08': ['oled'], 'c7-11': ['matriz'], 'c7-13': ['mp3'],
};

// Chave do tipo de uma peça, com a variante quando ela muda o que a peça é (porta E × porta OU, botão NF...).
export function tipoDaPeca(p) {
  if (p.tipo === 'porta') return 'porta:' + (p.props?.tipo ?? 'e');
  if (p.tipo === 'inversor' && p.props?.schmitt) return 'inversor:schmitt';
  if (p.tipo === 'botao' && p.props?.nf) return 'botao:nf';
  if (p.tipo === 'trilha' && (p.props?.v !== undefined || p.props?.terra)) return 'trilha:v';
  return p.tipo;
}

const POR_TIPO = Object.fromEntries(Object.entries(CONCEITOS).flatMap(([id, c]) => (c.tipos ?? []).map((t) => [t, id])));
// Cartão que explica uma peça: primeiro a variante exata, depois o tipo geral.
export const conceitoDaPeca = (p) => POR_TIPO[tipoDaPeca(p)] ?? POR_TIPO[p.tipo] ?? null;

// Cartões de uma fase: primeiro os que ela estreia, depois os das peças que estão na mesa.
export function conceitosDaFase(fase) {
  const novos = ENSINA[fase.id] ?? [];
  const pecas = [...new Set(fase.pecas.map(conceitoDaPeca).filter(Boolean))].filter((id) => !novos.includes(id));
  return { novos, pecas };
}
