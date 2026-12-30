# Faísca

Jogo web em português que ensina eletrônica ligando fios com o dedo, do liga/desliga até o ESP32.
Estado atual: 8 capítulos, 123 fases. 1 liga/desliga e lógica com chaves (18), 2 relés (15), 3 diodos, transistores e MOSFETs (15), 4 portas lógicas (15), 5 memória, tempo e sinais (15), 6 ESP32 com programa em regras e código C++ (15), 7 prototipagem com servo, ponte H, infravermelho, tela, matriz de LED e MP3 (15), 8 do bit ao computador: display, somador, contador, memória e programa guardado (15). Modo Bancada, multímetro, revisão por capítulo, som e PWA que funciona sem internet.

**Jogar:** https://joaovicentefs.github.io/faisca/

## Rodar no computador

Não tem build nem dependência. Qualquer servidor de arquivos estáticos serve:

```bash
npm start            # abre em http://localhost:5173
# ou
python3 -m http.server 5173
```

Abrir o `index.html` direto do disco não funciona, porque o navegador bloqueia módulos em `file://`.

## Verificar as fases

```bash
npm test             # node tools/verificar-fases.mjs
```

O script roda no Node, sem navegador, e confere cada fase no próprio motor de simulação: ID único, peças
no catálogo, pinos válidos, pinos longe o bastante para o dedo, estado inicial não resolvido, solução de
referência aprovada, armadilhas (LED sem resistor, curto, série no lugar de paralelo) detectadas e
ausência de fases duplicadas. Também testa a física básica do motor (LED com 220 Ω em 5 V dá 13 mA).

## Instalar como app (PWA)

O jogo é publicado no GitHub Pages a cada push na `main`: o workflow em `.github/workflows/pages.yml`
roda o verificador das fases e, se passar, publica. Abra https://joaovicentefs.github.io/faisca/ no celular.

- **iPhone (Safari):** abra o endereço, toque em Compartilhar e depois em "Adicionar à Tela de Início".
- **Android (Chrome):** abra o endereço, toque no menu de três pontos e depois em "Instalar app".

O jogo funciona sem internet, inclusive no iPhone: nada é carregado de outros sites (fontes, sons e desenhos vão junto) e o service worker guarda todos os arquivos no aparelho.

- Abra o jogo uma vez com internet e espere aparecer, no fim da tela inicial, "Jogo guardado neste aparelho: funciona sem internet".
- No iPhone, o app da Tela de Início tem armazenamento separado do Safari: depois de adicionar, abra **o app** uma vez com internet. O progresso também é separado.
- Versão nova: ao abrir com internet, o jogo baixa a atualização em segundo plano e recarrega sozinho na tela inicial.
- No iPhone, o som respeita a chave de silencioso.
Com internet o app sempre busca a versão mais nova; sem internet usa a cópia guardada. A versão em uso aparece no rodapé da tela inicial.

## Como o jogo ensina

- **Entender** (de graça): cada peça ou ideia nova abre um cartão antes de montar, com o desenho, o nome de cada pino, o que ela faz e uma comparação do dia a dia. O botão Entender reabre os cartões da fase a qualquer hora, e todos ficam guardados em Cartões.
- **Resposta** (custa uma estrela): mostra no tabuleiro o próximo fio. Depois dela, o botão vira **Fazer por mim**.
- **Medir** (de graça): o botão no canto da mesa mostra, em cada fio, a tensão em volts e a corrente em miliampères.
- **Revisão**: ao fechar um capítulo, cinco perguntas de múltipla escolha (`src/fases/revisao.js`). Errar não tira nada.
- Os textos dos cartões ficam em `src/fases/conceitos.js`. `ENSINA`, no fim do arquivo, diz em que fase cada cartão aparece.

## Como o projeto está organizado

```
index.html, css/app.css        telas e visual
src/app.js                     telas, progresso, regras de fase, cartões
src/motor/                     simulação pura (roda igual no navegador e no Node)
  solver.js                    sistema linear
  modelos.js                   modelo elétrico de cada peça
  sim.js                       análise nodal, diodos, curto, sobrecorrente
  validar.js                   tabela de testes por cenário
src/pecas/geometria.js         posição dos pinos de cada peça
src/fases/cap01.js             as 15 fases, declarativas
src/fases/conceitos.js         cartões do botão Entender
src/ui/                        tabuleiro (toque, fios, zoom), desenho das peças, som, progresso
tools/verificar-fases.mjs      verificação automática
sw.js, manifest.webmanifest    PWA
```

## Criar uma fase

Cada fase é um objeto em `src/fases/capNN.js`: peças com posição, fios iniciais, entradas, tabela de
testes (`quando` → `espera`), `par` de fios, `solucao` de referência e `armadilhas`. Rode `npm test`:
se a solução não passar no motor ou dois pinos ficarem colados, o script diz qual fase e por quê.

Para uma peça nova: modelo elétrico em `src/motor/modelos.js` (com as primitivas R, V e D), pinos em
`src/pecas/geometria.js`, desenho em `src/ui/desenho.js` e a fase que a libera em `src/fases/index.js`.

## O que ainda não existe

Ideias para depois: Wi-Fi, mais sensores e fases criadas pela comunidade.
O motor já simula peças com estado (relé), fases em sequência (selo) e o pico de bobina sem diodo.
Transistor entra como mais um modelo com estado, capacitor pede passo de tempo, e o painel de regras
do ESP32 é uma tela nova sobre o mesmo tabuleiro.

Fontes: Fredoka e JetBrains Mono (SIL Open Font License, arquivos em `fonts/`).
