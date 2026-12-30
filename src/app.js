// Faísca — telas, progresso e regras de fase. O circuito em si vive em ui/tabuleiro.js e motor/.
import { FASES, CAPITULOS, ROTEIRO, LIBERA_PECA } from './fases/index.js';
import { avaliar, circuitoDaFase, linhaAtual, confere, entradasPorPasso, picoVale, falhasQueValem, proximoPasso } from './motor/validar.js';
import { lerEntrada } from './motor/modelos.js';
import { MODELOS } from './motor/modelos.js';
import { ehGpio, numPino, nomePino, textoCond, textoAcao, frase, gerarArduino } from './motor/esp32.js';
import { meiaExtensao } from './pecas/geometria.js';
import { criarTabuleiro } from './ui/tabuleiro.js';
import { COR_LED, DEFS, corpoDaPeca } from './ui/desenho.js';
import { CONCEITOS, ENSINA, conceitosDaFase, conceitoDaPeca } from './fases/conceitos.js';
import { REVISAO } from './fases/revisao.js';
import { htmlConceito, ativarConceitos, capDoConceito } from './ui/conceito.js';
import { som, destravar, definirSom, somLigado } from './ui/som.js';
import { carregarProgresso, salvarProgresso } from './ui/estado.js';

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const ICONE = {
  voltar: '<path d="M15 5l-7 7 7 7"/>',
  desfazer: '<path d="M8 6L4 10l4 4"/><path d="M4 10h10a5 5 0 0 1 0 10h-3"/>',
  refazer: '<path d="M16 6l4 4-4 4"/><path d="M20 10H10a5 5 0 0 0 0 10h3"/>',
  som: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  mudo: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
  centro: '<circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>',
  livro: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v16h5.5a2.5 2.5 0 0 1 2.5 2.5z"/>',
  ideia: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  cadeado: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};
const icone = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONE[n]}</svg>`;
const ESTRELA = 'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z';
const estrelas = (n, classe = '') => `<span class="estrelas ${classe}" aria-label="${n} de 3 estrelas">${[0, 1, 2].map((i) =>
  `<svg viewBox="0 0 24 24" class="${i < n ? 'on' : ''}" aria-hidden="true"><path d="${ESTRELA}"/></svg>`).join('')}</span>`;

const PALAVRA = {
  lampada: { on: 'acesa', fraco: 'fraca', off: 'apagada' },
  led: { on: 'aceso', fraco: 'fraco', off: 'apagado' },
  motor: { on: 'girando', fraco: 'girando devagar', off: 'sem girar', horario: 'girando para a direita', anti: 'girando para a esquerda' },
  rele: { on: 'armado', off: 'solto', oscila: 'vibrando' },
  buzzer: { on: 'tocando', fraco: 'baixo', off: 'mudo' },
  ledlog: { on: 'acesa', off: 'apagada' },
  servo: { a0: 'em 0°', a90: 'em 90°', a180: 'em 180°', meio: 'entre duas posições', off: 'sem comando' },
  oled: { texto: 'mostrando o texto', numero: 'mostrando o número', off: 'apagada' },
  matriz: { feliz: 'com a carinha feliz', triste: 'com a carinha triste', coracao: 'com o coração', off: 'apagada' },
  mp3: { t1: 'tocando a faixa 1', t2: 'tocando a faixa 2', off: 'em silêncio' },
  display: { ...Object.fromEntries(Array.from({ length: 10 }, (_, n) => [`d${n}`, `mostrando ${n}`])), on: 'com traços que não formam número', off: 'apagado' },
  numero: { ...Object.fromEntries(Array.from({ length: 8 }, (_, n) => [`d${n}`, `mostrando ${n}`])), off: 'apagado', pisca: 'trocando de número sozinho' },
};
// palavras que valem para qualquer saída nas fases com relógio
const PALAVRA_TEMPO = { pisca: 'piscando', vivo: 'ainda com luz' };
const palavra = (tipo, n) => PALAVRA[tipo][n] ?? (tipo === 'buzzer' && n === 'pisca' ? 'bipando' : PALAVRA_TEMPO[n]) ?? n;
const ENTRADA = {
  chave: (v) => (v ? 'ligada' : 'desligada'),
  botao: (v) => (v ? 'apertado' : 'solto'),
  chave01: (v) => (v ? 'em 1' : 'em 0'),
  pot: (v) => ['no mínimo', 'no meio', 'no máximo'][v] ?? 'no mínimo',
  botao01: (v) => (v ? 'apertado' : 'solto'),
  ir: (v) => (v ? 'apertado' : 'solto'),
  ldr: (v) => (v ? 'tampado' : 'no claro'),
  comutadora: (v) => (v === 'b' ? 'em B' : 'em A'),
};

document.getElementById('defs').innerHTML = DEFS;

let prog = carregarProgresso();
definirSom(prog.som);
let modo = 'inicio';
let fase = null;
let vistos = new Set();
let tabelaIdx = 0;
let linhaErro = -1;
let usouDica = false;
let venceu = false;
let rodando = false;
let avisoTimer = 0;
let tRef = 0;          // instante (no relógio da simulação) em que o passo atual começou a contar
let atualizacaoPendente = false;   // saiu versão nova: recarrega quando o jogador estiver na tela inicial

const tab = criarTabuleiro($('#tab'), {
  aoMudar, aoAviso: mostrarAviso, aoSelecionar: desenharFerramentas, aoProgramar: (p) => abrirPrograma(p.id),
  aoSelecionarFio: (id) => { $('#btn-apagar-fio').hidden = !id; if (id) esconderAviso(); },
});

// ---------- progresso ----------
const feita = (id) => !!prog.fases[id];
const liberada = (i) => prog.teste || i === 0 || feita(FASES[i - 1].id);
const proximaFase = () => FASES.find((f, i) => !feita(f.id) && liberada(i)) ?? null;
const pecaLiberada = (tipo) => prog.teste || feita(LIBERA_PECA[tipo]);
const todosCartoes = () => CAPITULOS.flatMap((c) => c.cartoes.map((k) => ({ ...k, cap: c.n })));
function salvar() { salvarProgresso(prog); }

// ---------- telas ----------
function mostrarTela(nome) {
  modo = nome;
  $('#btn-apagar-fio').hidden = true;
  $('#inicio').hidden = nome !== 'inicio';
  $('#jogo').hidden = nome === 'inicio';
  $('#jogo').dataset.modo = nome;
  if (nome === 'inicio') { tab.pausar(); desenharInicio(); aplicarAtualizacao(); }
}

function desenharInicio() {
  const total = FASES.length;
  const feitas = FASES.filter((f) => feita(f.id)).length;
  const soma = FASES.reduce((s, f) => s + (prog.fases[f.id]?.estrelas ?? 0), 0);
  const prox = proximaFase();
  const cartoes = todosCartoes();
  const bancadaOk = pecaLiberada('fonte');

  $('#inicio-progresso').textContent = `${feitas} de ${total} fases · ${soma} de ${total * 3} estrelas`;
  $('#btn-continuar').innerHTML = prox
    ? `<span class="rot">${feitas ? 'Continuar' : 'Começar'} · capítulo ${prox.cap}</span><strong>Fase ${prox.n} · ${esc(prox.titulo)}</strong>`
    : '<span class="rot">Tudo concluído por enquanto</span><strong>Jogar de novo qualquer fase</strong>';
  $('#btn-continuar').dataset.fase = prox?.id ?? '';

  $('#capitulos').innerHTML = CAPITULOS.map((c) => {
    const lista = FASES.filter((f) => f.cap === c.n);
    return `<section class="cap">
      <header><span class="cap-n mono">CAP. ${c.n}</span><h2>${esc(c.titulo)}</h2>
        ${REVISAO[c.n] && (prog.teste || lista.every((f) => feita(f.id))) ? `<button class="btn-revisao${prog.revisao[c.n] === REVISAO[c.n].length ? ' completa' : ''}" data-revisao="${c.n}">
          ${icone('ideia')}<span>Revisão${prog.revisao[c.n] !== undefined ? ` · ${prog.revisao[c.n]} de ${REVISAO[c.n].length}` : ''}</span></button>` : ''}</header>
      <ol class="fases">${lista.map((f) => {
        const i = FASES.indexOf(f);
        const st = feita(f.id) ? 'feita' : liberada(i) ? 'aberta' : 'trancada';
        return `<li><button class="fase ${st}${prox?.id === f.id ? ' atual' : ''}" data-fase="${f.id}" ${st === 'trancada' ? 'aria-disabled="true"' : ''}
          aria-label="Fase ${f.n}: ${esc(f.titulo)}${st === 'trancada' ? ' (trancada)' : ''}">
          <span class="ilha"><span class="num">${f.n}</span></span>
          ${estrelas(prog.fases[f.id]?.estrelas ?? 0, 'mini')}
          <span class="nome">${esc(f.titulo)}</span></button></li>`;
      }).join('')}</ol></section>`;
  }).join('');

  $('#btn-bancada').classList.toggle('trancado', !bancadaOk);
  $('#bancada-sub').textContent = bancadaOk
    ? `${Object.keys(LIBERA_PECA).filter(pecaLiberada).length} de ${Object.keys(LIBERA_PECA).length} peças liberadas para montar o que quiser`
    : 'Libera ao concluir a fase 2';
  { const ids = Object.values(ENSINA).flat(); const n = cartoes.filter((k) => prog.cartoes.includes(k.id)).length + ids.filter((c) => prog.teste || prog.conceitos.includes(c)).length;
    $('#cartoes-sub').textContent = `${n} de ${cartoes.length + ids.length} · peças, ideias, bancada real e história`; }
  document.querySelector('.em-obra').hidden = ROTEIRO.length === 0;
  $('#roteiro').innerHTML = ROTEIRO.map((r) => `<li><span class="mono">CAP. ${r.n}</span>${esc(r.titulo)}</li>`).join('');
  $('#chk-teste').checked = !!prog.teste;
  atualizarBotaoSom();
}

function atualizarBotaoSom() {
  for (const b of document.querySelectorAll('.btn-som')) {
    b.innerHTML = icone(somLigado() ? 'som' : 'mudo');
    b.setAttribute('aria-label', somLigado() ? 'Desligar o som' : 'Ligar o som');
    b.setAttribute('aria-pressed', String(somLigado()));
  }
}

// ---------- fase ----------
function abrirFase(id) {
  const f = FASES.find((x) => x.id === id);
  if (!f) return;
  fase = f;
  vistos = new Set();
  tabelaIdx = 0;
  linhaErro = -1;
  usouDica = false;
  venceu = false;
  rodando = false;
  mostrarTela('fase');
  $('#fase-n').textContent = `${f.n}/${FASES.filter((x) => x.cap === f.cap).length}`;
  $('#fase-titulo').textContent = f.titulo;
  $('#dica-texto').textContent = f.dica[0];
  $('#btn-dica').hidden = f.dica.length < 2;
  $('#btn-dica').disabled = false;
  $('#btn-dica').innerHTML = icone('ideia') + '<span>Resposta</span>';
  $('#btn-limpar').hidden = true;
  $('#rodape-fase').hidden = false;
  $('#rodape-bancada').hidden = true;
  $('#btn-testar').disabled = false;
  esconderAviso();
  tab.destacarFoco(false);
  tab.carregar(circuitoDaFase(f), { foco: f.foco ?? [], viraveis: f.viraveis ?? [], mostrarPico: picoVale(f) });
  // primeira fase, primeira vez: um dedo mostra o gesto de puxar o fio de um pino ao outro
  if (f.id === FASES[0].id && !feita(f.id)) {
    const ps = proximoPasso(f, tab.circuito());
    if (ps?.tipo === 'ligar') tab.demonstrar(ps.de, ps.para);
  }
  // conceito novo: o cartão aparece antes de montar, uma vez só. Depois fica no botão Entender.
  const novos = (ENSINA[f.id] ?? []).filter((c) => !prog.conceitos.includes(c));
  if (novos.length) mostrarConceitos(ENSINA[f.id], 0, { estreia: true });
}

function nomePeca(p) { return p.rotulo ?? MODELOS[p.tipo].nome; }

function textoQuando(teste, circ) {
  return Object.entries(teste.quando ?? {}).map(([id, v]) => {
    const p = circ.pecas.find((x) => x.id === id);
    return `${nomePeca(p)} ${ENTRADA[p.tipo](v)}`;
  }).join(' · ');
}

const trivial = (t) => Object.values(t.espera).every((n) => n === 'off');

function linhaConfere(teste, res, circ) {
  if (falhasQueValem(res.falhas, fase).length) return false;
  if (circ.pecas.some((p) => p.estado.queimado)) return false;
  return Object.entries(teste.espera).every(([id, n]) => confere(res.pecas[id], n));
}

// Sequência: o passo i vale quando as entradas estão como ele pede e as saídas conferem.
function entradasBatem(circ, esperado) {
  return Object.entries(esperado).every(([id, v]) => lerEntrada(circ.pecas.find((p) => p.id === id)) === v);
}

function aoMudar(res, motivo) {
  $('#btn-programa').hidden = !tab.circuito().pecas.some((p) => p.tipo === 'esp32');
  $('#btn-desfazer').disabled = !tab.podeDesfazer();
  $('#btn-refazer').disabled = !tab.podeRefazer();
  // Na primeira vez que o jogador liga um fio, conta como se apaga um.
  if (motivo === 'fio' && !prog.viuApagar && tab.circuito().fios.some((f) => !f.fixo)) {
    prog.viuApagar = true;
    salvar();
    mostrarAviso('Errou um fio? Toque nele e depois em Apagar fio.');
  }
  if (modo === 'bancada') {
    if (motivo !== 'carga' && motivo !== 'tempo') { prog.bancada = tab.circuito(); salvar(); }
    return;
  }
  if (modo !== 'fase' || !fase) return;
  const circ = tab.circuito();
  if (usouDica && motivo !== 'entrada' && motivo !== 'tempo') atualizarPasso();
  if (['fio', 'desfazer', 'refazer', 'trocar', 'queima', 'programa'].includes(motivo)) { vistos.clear(); linhaErro = -1; }
  const agora = tab.tempo();
  if (motivo !== 'tempo') tRef = agora;
  const av = avaliar(fase, circ, { leve: true });
  if (av.indice !== tabelaIdx) { tabelaIdx = av.indice; vistos.clear(); }
  const tabela = av.tabela;
  let i;
  if (av.sequencial) {
    // passos em ordem: um pico de tensão no meio do caminho zera a contagem
    if (picoVale(fase) && res.eventos?.some((e) => e.tipo === 'pico')) vistos.clear();
    i = Math.min(vistos.size, tabela.length - 1);
    // passo com espera: só confere depois que o relógio andou o tempo pedido, com as entradas paradas
    const esperou = agora - tRef >= (tabela[i].aguarde ?? 0) - 1e-6;
    if (vistos.size < tabela.length && esperou && entradasBatem(circ, entradasPorPasso(fase)[i]) && linhaConfere(tabela[i], res, circ)) {
      vistos.add(i);
      tRef = agora;
      if (linhaErro === i) linhaErro = -1;
      if (motivo !== 'carga') som.certo();
      i = Math.min(vistos.size, tabela.length - 1);
    }
  } else {
    i = linhaAtual(tabela, circ);
  }
  if (!av.sequencial && i >= 0 && !vistos.has(i) && linhaConfere(tabela[i], res, circ)) {
    // "Tudo apagado" só conta depois que o circuito já provou que consegue ligar alguma coisa.
    const provou = [...vistos].some((j) => !trivial(tabela[j]));
    if (!trivial(tabela[i]) || provou) {
      vistos.add(i);
      if (linhaErro === i) linhaErro = -1;
      if (motivo !== 'carga') som.certo();
    }
  }
  desenharTestes(tabela, i, circ);
  // barra de espera no passo atual
  const atualEl = $('#testes .teste.atual');
  const aguarde = av.sequencial && !vistos.has(i) ? tabela[i]?.aguarde : 0;
  if (atualEl) atualEl.style.setProperty('--prog', aguarde && entradasBatem(circ, entradasPorPasso(fase)[i]) ? Math.min(1, (agora - tRef) / aguarde).toFixed(2) : '0');
  if (!venceu && vistos.size === tabela.length) {
    venceu = true;
    setTimeout(vencer, 850);
  }
}

// Fases de lógica pura (chaves 0/1 e luzes): os testes aparecem como tabela-verdade viva.
function testesEmTabela(tabela, atual, circ) {
  const tipo = (id) => circ.pecas.find((p) => p.id === id)?.tipo;
  const ents = fase.entradas ?? [];
  const sais = Object.keys(tabela[0].espera);
  if (fase.sequencia || !ents.length || !ents.every((id) => tipo(id) === 'chave01') || !sais.every((id) => tipo(id) === 'ledlog')) return null;
  const peca = (id) => circ.pecas.find((p) => p.id === id);
  const nome = (id) => esc(peca(id).sigla ?? nomePeca(peca(id)));
  const cab = `<div class="tv-cab"><span></span>${ents.map((id) => `<b>${nome(id)}</b>`).join('')}<i></i>${
    sais.map((id) => `<b class="s" style="color:${COR_LED[peca(id).props?.cor ?? 'amarelo']}">${nome(id)}</b>`).join('')}</div>`;
  const linha = (t, i) => {
    const st = vistos.has(i) ? 'ok' : linhaErro === i ? 'erro' : '';
    return `<button class="teste tvl ${st}${i === atual ? ' atual' : ''}" data-linha="${i}"><span class="marca" aria-hidden="true"></span>${
      ents.map((id) => `<b>${t.quando[id] ? 1 : 0}</b>`).join('')}<i></i>${
      sais.map((id) => `<b class="s v${t.espera[id] === 'on' ? 1 : 0}">${t.espera[id] === 'on' ? 1 : 0}</b>`).join('')}
      <span class="sr">${vistos.has(i) ? 'confirmado' : 'a confirmar'}</span></button>`;
  };
  const metade = tabela.length > 4 ? Math.ceil(tabela.length / 2) : tabela.length;
  const blocos = [];
  for (let i = 0; i < tabela.length; i += metade) blocos.push(tabela.slice(i, i + metade).map((t, j) => linha(t, i + j)).join(''));
  return `<div class="tv" style="--ne:${ents.length};--ns:${sais.length}">${blocos.map((b) => `<div class="tv-bloco">${cab}${b}</div>`).join('')}</div>`;
}

function desenharTestes(tabela, atual, circ) {
  const html = testesEmTabela(tabela, atual, circ) ?? tabela.map((t, i) => {
    const quando = t.rotulo ? `${i + 1}. ${t.rotulo}` : textoQuando(t, circ);
    const saidas = Object.entries(t.espera).map(([id, n]) => {
      const p = circ.pecas.find((x) => x.id === id);
      return `<span class="sai n-${n}"><i></i>${esc(nomePeca(p))} ${palavra(p.tipo, n)}</span>`;
    }).join('');
    const st = vistos.has(i) ? 'ok' : linhaErro === i ? 'erro' : '';
    return `<button class="teste ${st}${i === atual ? ' atual' : ''}" data-linha="${i}" ${quando && !t.rotulo ? '' : 'disabled'}>
      <span class="marca" aria-hidden="true"></span>
      <span class="txt">${quando ? `<span class="quando">${esc(quando)}</span>` : '<span class="quando">Meta</span>'}<span class="espera">${saidas}</span></span>
      <span class="sr">${vistos.has(i) ? 'confirmado' : 'a confirmar'}</span></button>`;
  }).join('');
  const cx = $('#testes');
  // tabela de 8 linhas ocupa a largura toda: o botão Testar sobe para a linha do título
  $('#rodape-fase').classList.toggle('larga', html.includes('tv-bloco') && tabela.length > 4);
  if (cx.dataset.html !== html) {
    cx.innerHTML = html;
    cx.dataset.html = html;
    cx.querySelector('.teste.atual')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  $('#testes-conta').textContent = `${vistos.size}/${tabela.length}`;
}

function explicar(teste, res, circ) {
  if (res.falhas.some((f) => f.tipo === 'curto')) return 'A fonte desarmou: tem um curto-circuito. Procure o fio que dá atalho.';
  if (res.falhas.some((f) => f.tipo === 'queima') || circ.pecas.some((p) => p.estado.queimado)) {
    return 'Tem peça queimada. Toque nela para trocar e corrija o que deixou passar corrente ou tensão demais.';
  }
  if (res.falhas.some((f) => f.tipo === 'quente')) return 'O resistor está torrando. Ele não pode ficar sozinho entre o + e o GND.';
  if (res.falhas.some((f) => f.tipo === 'sobretensao')) return 'Tem mais de 3,3 V chegando num pino do ESP32. Baixe a tensão com dois resistores (divisor) antes de entrar.';
  if (res.falhas.some((f) => f.tipo === 'entradaSolta')) return 'Uma entrada do ESP32 está solta. Use um resistor de pull-down até o GND ou o pull-up interno.';
  if (res.falhas.some((f) => f.tipo === 'invertido')) return 'O capacitor está ao contrário. O lado da faixa clara (−) vai para o GND.';
  if (res.falhas.some((f) => f.tipo === 'instavel')) return 'A porta está realimentada sem atraso e não assenta. O sinal volta pelo resistor, e o capacitor vai da entrada ao GND.';
  if (res.falhas.some((f) => f.tipo === 'sobrecarga')) return 'Tem saída lógica sobrecarregada. Saída só se liga em entrada de porta ou em luz, nunca em outra saída.';
  if (res.falhas.some((f) => f.tipo === 'solta')) return 'Tem entrada solta, marcada com "?". Entrada solta não é 0 nem 1: ligue todas, nem que seja no GND.';
  if (res.falhas.some((f) => f.tipo === 'flutua')) return 'O gate do MOSFET está solto. Falta um resistor de pull-down dele até o GND.';
  if (picoVale(fase) && res.falhas.some((f) => f.tipo === 'pico')) return 'Pico de tensão ao cortar a bobina. Falta o diodo de roda-livre em paralelo com ela.';
  const quando = teste.rotulo ?? textoQuando(teste, circ);
  for (const [id, n] of Object.entries(teste.espera)) {
    if (confere(res.pecas[id], n)) continue;
    const p = circ.pecas.find((x) => x.id === id);
    const obtido = palavra(p.tipo, res.pecas[id]?.sentido ?? res.pecas[id]?.nivel ?? 'off');
    return `${quando ? (teste.rotulo ? quando : 'Com ' + quando) + ': ' : ''}${nomePeca(p)} devia ficar ${palavra(p.tipo, n)}, mas está ${obtido}.`;
  }
  return 'Quase. Confira cada linha dos testes.';
}

async function testar() {
  if (rodando || venceu || !fase) return;
  rodando = true;
  $('#btn-testar').disabled = true;
  linhaErro = -1;
  const faseDoTeste = fase;
  const av0 = avaliar(fase, tab.circuito());
  const tabela = av0.tabela;
  const ordem = tabela.map((_, i) => i);
  if (av0.sequencial) {
    // sequência começa do zero: tudo solto e relés desarmados
    vistos.clear();
    tab.reiniciar();
    await espera(350);
  } else ordem.sort((a, b) => trivial(tabela[a]) - trivial(tabela[b]));
  let falhou = false;
  for (const i of ordem) {
    if (fase !== faseDoTeste || modo !== 'fase') break;
    tab.definirEntradas(tabela[i].quando ?? {});
    await espera(Math.max(620, (tabela[i].aguarde ?? 0) * 1000 + 450));
    if (fase !== faseDoTeste || modo !== 'fase') break;
    if (!vistos.has(i)) {
      linhaErro = i;
      falhou = true;
      som.erro();
      mostrarAviso(explicar(tabela[i], tab.resultado(), tab.circuito()), 'erro');
      break;
    }
  }
  rodando = false;
  if (fase !== faseDoTeste || modo !== 'fase') return;
  $('#btn-testar').disabled = false;
  if (falhou || !venceu) {
    // solta os botões para o buzzer ou a ventoinha não ficarem ligados depois do teste
    const soltar = {};
    for (const p of tab.circuito().pecas) if (MODELOS[p.tipo].momentaneo && p.estado.fechada) soltar[p.id] = false;
    if (Object.keys(soltar).length) tab.definirEntradas(soltar, { mudo: true });
    else aoMudar(tab.resultado(), 'entrada');
  }
}

function vencer() {
  if (modo !== 'fase' || !fase) return;
  const circ = tab.circuito();
  const av = avaliar(fase, circ);
  if (!av.ok || vistos.size !== av.tabela.length) { venceu = false; return; }
  const fios = circ.fios.filter((f) => !f.fixo).length;
  const criterios = [
    { ok: true, texto: 'Todos os testes confirmados' },
    { ok: !usouDica, texto: 'Sem pedir a resposta' },
    { ok: fios <= fase.par, texto: fase.par === 0 ? 'Sem fios a mais' : `Até ${fase.par} ${fase.par === 1 ? 'fio' : 'fios'} (você usou ${fios})` },
  ];
  const n = criterios.filter((c) => c.ok).length;
  prog.fases[fase.id] = { estrelas: Math.max(n, prog.fases[fase.id]?.estrelas ?? 0) };
  const cap = CAPITULOS.find((c) => c.n === fase.cap);
  const ultima = cap.fases[cap.fases.length - 1].id === fase.id;
  const novos = ultima ? cap.cartoes.filter((k) => !prog.cartoes.includes(k.id)) : [];
  prog.cartoes.push(...novos.map((k) => k.id));
  salvar();
  tab.pausar();
  som.vitoria();
  [0, 1, 2].slice(0, n).forEach((i) => setTimeout(() => som.estrela(i), 620 + i * 260));

  const idx = FASES.indexOf(fase);
  const seguinte = FASES[idx + 1];
  const cartoesCap = cap.cartoes.map((k) => ({ ...k, cap: cap.n }));
  abrirModal(`
    <div class="vitoria">
      <div class="faiscas" aria-hidden="true">${Array.from({ length: 16 }, (_, k) =>
        `<i style="--a:${Math.round(k * 22.5 + (k % 2) * 9)}deg;--d:${70 + (k * 37) % 60}px;--t:${(0.5 + (k % 4) * 0.07).toFixed(2)}s;--c:${['#ffcf3f', '#ff6b4a', '#4fb6ff', '#3ddc84'][k % 4]}"></i>`).join('')}</div>
      ${estrelas(n, 'grande')}
      <p class="sobre mono">FASE ${fase.n} · ${esc(fase.conceito.toUpperCase())}</p>
      <h2>Circuito funcionando</h2>
      <p class="aprendeu">${esc(fase.aprendeu)}</p>
      ${fase.logica && !fase.sequencia ? tabelaVerdade(fase, av, circ) : ''}
      ${codigoDaFase(circ)}
      <ul class="criterios">${criterios.map((c) => `<li class="${c.ok ? 'ok' : 'nao'}">${esc(c.texto)}</li>`).join('')}</ul>
      <div class="acoes">
        ${ultima ? '<button class="primario" data-acao="cartoes">Ver os cartões do capítulo</button>'
          : seguinte ? `<button class="primario" data-acao="proxima">Próxima: ${esc(seguinte.titulo)}</button>` : ''}
        <button class="secundario" data-acao="repetir">Repetir</button>
        <button class="secundario" data-acao="mapa">Mapa</button>
      </div>
    </div>`, {
    copiar: () => copiarCodigo(),
    proxima: () => { fecharModal(); abrirFase(seguinte.id); },
    repetir: () => { fecharModal(); abrirFase(fase.id); },
    mapa: () => { fecharModal(); mostrarTela('inicio'); },
    cartoes: () => mostrarCartoes(cartoesCap, 0, () => (REVISAO[cap.n] ? abrirRevisao(cap.n) : (fecharModal(), mostrarTela('inicio')))),
  });
}

// Tabela-verdade da fase em 0 e 1, montada a partir dos próprios testes que o jogador confirmou.
function tabelaVerdade(f, av, circ) {
  const bit = (v) => (v === true || v === 'b' || v === 'on' ? 1 : 0);
  const entradas = f.entradas ?? [];
  const saidas = Object.keys(av.tabela[0].espera);
  const nome = (id) => esc(nomePeca(circ.pecas.find((p) => p.id === id)));
  const linhas = [...av.tabela].sort((a, b) =>
    entradas.reduce((s, id) => s * 2 + bit(a.quando[id]), 0) - entradas.reduce((s, id) => s * 2 + bit(b.quando[id]), 0));
  const invertida = av.indice > 0;
  return `<figure class="verdade">
    <figcaption class="mono">TABELA-VERDADE · ${esc(f.logica.nome.toUpperCase())} (${invertida ? 'invertido' : esc(f.logica.ingles)})</figcaption>
    <table><thead><tr>${entradas.map((id) => `<th>${nome(id)}</th>`).join('')}${saidas.map((id) => `<th class="s">${nome(id)}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map((t) => `<tr>${entradas.map((id) => `<td>${bit(t.quando[id])}</td>`).join('')}${saidas.map((id) =>
      `<td class="s v${bit(t.espera[id])}">${bit(t.espera[id])}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${invertida ? '<p>Sua ligação deu o XOR invertido. Troque os dois fios do meio entre si e vira o XOR.</p>' : ''}
  </figure>`;
}

// Dica extra aberta: mostra no tabuleiro o próximo passo e diz em palavras o que fazer.
const TEXTO_PASSO = {
  ligar: 'Ligue o fio tracejado: arraste de um pino aceso ao outro, ou toque em Fazer por mim.',
  remover: 'O fio piscando está sobrando. Toque nele e depois em Apagar fio.',
  virar: 'Toque na peça que está piscando para virar.',
  programa: 'Os fios estão certos: falta o programa. Toque em Programa e monte a regra, ou toque em Fazer por mim.',
};
function atualizarPasso() {
  if (!fase || venceu) { tab.mostrarPasso(null); return; }
  const passo = proximoPasso(fase, tab.circuito());
  tab.mostrarPasso(passo);
  $('#dica-texto').textContent = passo?.tipo === 'programa' ? `${passo.regras.map(frase).join('. ')}. ${TEXTO_PASSO.programa}`
    : passo ? `${fase.dica[1] ?? fase.dica[0]} ${TEXTO_PASSO[passo.tipo]}`
    : 'Os fios estão certos. Agora mexa nas chaves e botões ou toque em Testar.';
  // com a dica aberta, o botão passa a fazer o passo mostrado
  $('#btn-dica').innerHTML = icone('ideia') + '<span>Fazer por mim</span>';
  $('#btn-dica').disabled = !passo;
}

// ---------- programa do ESP32 ----------
// O painel monta regras com caixas de escolha. O que cada fase deixa escolher vem de fase.programa;
// na Bancada, vale tudo o que a placa tem.
function opcoesDoPrograma(esp) {
  const gpios = [...(esp.props.esq ?? []), ...(esp.props.dir ?? [])].filter(ehGpio);
  const analogico = (p) => numPino(p) >= 32;
  const padrao = {
    digitais: gpios.filter((p) => !analogico(p)), analogicas: gpios.filter(analogico), saidas: gpios.filter((p) => numPino(p) < 34),
    acoes: ['liga', 'desliga', 'pisca:500', 'pisca:200', 'pwm:25', 'pwm:50', 'pwm:75', ...gpios.filter(analogico).map((p) => 'segue:' + p)],
    bordas: true, pull: true, max: 4,
  };
  const o = { ...padrao, ...(modo === 'fase' ? fase?.programa : null) };
  const conds = ['sempre'];
  for (const p of o.digitais) {
    conds.push(`${p}:alto`, `${p}:baixo`);
    if (o.pull) conds.push(`${p}:alto:pull`, `${p}:baixo:pull`);
    if (o.bordas) conds.push(`${p}:borda`, ...(o.pull ? [`${p}:borda:pull`] : []));
  }
  for (const p of o.analogicas) for (const n of [1000, 2000, 3000]) conds.push(`${p}:>:${n}`, `${p}:<:${n}`);
  // módulos de barramento têm as suas próprias ações
  const deBarra = {
    i2c: o.tela ?? ['texto:OLA', ...o.analogicas.map((p) => 'mostra:' + p), 'apaga'],
    spi: o.desenhos ?? ['desenho:feliz', 'desenho:triste', 'desenho:coracao', 'apaga'],
    serial: o.faixas ?? ['toca:1', 'toca:2', 'para'],
  };
  if (modo !== 'fase') o.saidas = [...o.saidas, 'i2c', 'spi', 'serial'];
  return { ...o, conds, acoesDe: (pino) => deBarra[pino] ?? o.acoes };
}

function abrirPrograma(id) {
  if (venceu || rodando) return;
  const esp = tab.circuito().pecas.find((p) => p.id === id);
  if (!esp) return;
  const o = opcoesDoPrograma(esp);
  let regras = (esp.props.regras ?? []).map((r) => ({ ...r }));
  const gravar = () => tab.programar(id, regras);
  const sel = (i, campo, valores, atual, texto) => `<select data-regra="${i}" data-campo="${campo}" aria-label="${campo}">${
    [...new Set([atual, ...valores])].filter((v) => v !== undefined).map((v) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(texto(v))}</option>`).join('')}</select>`;
  const desenhar = () => {
    const linhas = regras.map((r, i) => {
      const borda = String(r.se).includes(':borda');
      const sempre = (r.se ?? 'sempre') === 'sempre';
      return `<div class="regra">
        <div class="linha"><span class="rot">${sempre ? '' : borda ? '' : 'SE'}</span>${sel(i, 'se', o.conds, r.se ?? 'sempre', (v) => textoCond(v))}</div>
        <div class="linha dupla"><span class="rot">${sempre || borda ? 'FAZ' : 'ENTÃO'}</span>${sel(i, 'pino', o.saidas, r.pino, nomePino)}${
          borda ? '<select disabled><option>troca de estado</option></select>' : sel(i, 'entao', o.acoesDe(r.pino), r.entao, textoAcao)}</div>
        ${sempre || borda ? '' : `<div class="linha"><span class="rot">SENÃO</span>${sel(i, 'senao', o.acoesDe(r.pino), r.senao ?? o.acoesDe(r.pino).at(-1), textoAcao)}</div>`}
        <button class="tirar" data-acao="tirar-${i}">Apagar regra</button>
      </div>`;
    }).join('');
    const acoes = { pronto: fecharModal };
    regras.forEach((_, i) => { acoes['tirar-' + i] = () => { regras.splice(i, 1); gravar(); desenhar(); }; });
    acoes.nova = () => { regras.push({ se: 'sempre', pino: o.saidas[0], entao: o.acoesDe(o.saidas[0])[0] }); gravar(); desenhar(); };
    abrirModal(`<div class="programa">
      <p class="sobre mono">PROGRAMA DO ESP32</p>
      <h2>O que a placa deve fazer</h2>
      <p class="explica">Cada regra manda numa saída. A placa repete todas elas sem parar, milhares de vezes por segundo.</p>
      ${linhas || '<p class="explica"><b>Ainda não há regra.</b> Sem programa, a placa não faz nada.</p>'}
      <div class="acoes">
        ${regras.length < o.max ? '<button class="secundario" data-acao="nova">Nova regra</button>' : ''}
        <button class="primario" data-acao="pronto">Pronto</button>
      </div></div>`, acoes);
    for (const s of $('#modal-corpo').querySelectorAll('select[data-regra]')) {
      s.addEventListener('change', () => {
        const r = regras[Number(s.dataset.regra)];
        r[s.dataset.campo] = s.value;
        const validas = o.acoesDe(r.pino);
        const deBarra = ['i2c', 'spi', 'serial'].includes(r.pino);
        // trocou o pino por um de outro tipo: as ações antigas não servem mais
        if (s.dataset.campo === 'pino') { if (!validas.includes(r.entao)) r.entao = validas[0]; if (r.senao && !validas.includes(r.senao)) r.senao = validas.at(-1); }
        if (String(r.se).includes(':borda') && deBarra) r.se = 'sempre';   // "a cada toque" só vale para pino comum
        if (String(r.se).includes(':borda')) { r.entao = 'troca'; delete r.senao; }
        else if (r.entao === 'troca') r.entao = validas[0];
        if (r.se === 'sempre') delete r.senao; else if (!String(r.se).includes(':borda')) r.senao ??= validas.at(-1);
        gravar();
        desenhar();
      });
    }
  };
  desenhar();
}

// Recompensa das fases com ESP32: o programa do jogador escrito em C++ para a Arduino IDE.
let codigoAtual = '';
function codigoDaFase(circ) {
  const esp = circ.pecas.find((p) => p.tipo === 'esp32');
  if (!esp?.props.regras?.length) return '';
  codigoAtual = gerarArduino(esp.props.regras, `Faísca, fase ${fase.n}: ${fase.titulo}`);
  return `<figure class="codigo"><figcaption><span>O MESMO PROGRAMA EM C++ (ARDUINO IDE)</span><button data-acao="copiar">Copiar</button></figcaption><pre>${esc(codigoAtual)}</pre></figure>`;
}
function copiarCodigo() {
  navigator.clipboard?.writeText(codigoAtual).then(() => mostrarAviso('Código copiado. Cole na Arduino IDE.'), () => mostrarAviso('Não deu para copiar. Selecione o texto com o dedo.'));
}

// ---------- modal e cartões ----------
let acoesModal = {};
function abrirModal(html, acoes = {}) {
  acoesModal = acoes;
  $('#modal-corpo').innerHTML = html;
  $('#modal').hidden = false;
  $('#modal-corpo').querySelector('button')?.focus({ preventScroll: true });
}
function fecharModal() { $('#modal').hidden = true; acoesModal = {}; }

// ---------- revisão do capítulo ----------
// Cinco perguntas de múltipla escolha. Errar não tira nada: mostra a certa, explica e segue.
function abrirRevisao(n, i = 0, acertos = 0) {
  const perguntas = REVISAO[n];
  const sair = () => { fecharModal(); mostrarTela('inicio'); };
  if (i >= perguntas.length) {
    prog.revisao[n] = Math.max(acertos, prog.revisao[n] ?? 0);
    salvar();
    const tudo = acertos === perguntas.length;
    if (tudo) som.vitoria(); else som.cartao();
    abrirModal(`<div class="revisao fim">
      <p class="sobre mono">REVISÃO · CAP. ${n}</p>
      <h2>${acertos} de ${perguntas.length}</h2>
      <p class="aprendeu">${tudo ? 'Tudo certo. Este capítulo está na cabeça.' : acertos >= perguntas.length - 2 ? 'Quase tudo. Vale refazer para fechar as que escaparam.' : 'Reveja os cartões do capítulo em Cartões e tente de novo.'}</p>
      <div class="acoes">${tudo ? '' : '<button class="primario" data-acao="refazer">Refazer a revisão</button>'}
        <button class="${tudo ? 'primario' : 'secundario'}" data-acao="sair">Voltar ao mapa</button></div></div>`, {
      refazer: () => abrirRevisao(n), sair });
    return;
  }
  const q = perguntas[i];
  // embaralha as opções; a certa é sempre a primeira da lista original
  const ordem = q.o.map((_, k) => k).sort(() => Math.random() - 0.5);
  abrirModal(`<div class="revisao">
    <p class="sobre mono">REVISÃO · CAP. ${n} · ${i + 1} DE ${perguntas.length}</p>
    <h2>${esc(q.p)}</h2>
    <div class="opcoes">${ordem.map((k) => `<button data-acao="op-${k}">${esc(q.o[k])}</button>`).join('')}</div>
    <p class="explica" hidden></p>
    <div class="acoes"><button class="primario" data-acao="seguir" hidden>${i + 1 < perguntas.length ? 'Próxima' : 'Ver o resultado'}</button>
      <button class="secundario" data-acao="sair">Sair</button></div></div>`, {
    sair,
    ...Object.fromEntries(q.o.map((_, k) => [`op-${k}`, () => {
      const corpo = $('#modal-corpo');
      if (corpo.querySelector('.opcoes.respondida')) return;
      const certa = k === 0;
      corpo.querySelector('.opcoes').classList.add('respondida');
      corpo.querySelector("[data-acao='op-0']").classList.add('certa');
      if (!certa) corpo.querySelector(`[data-acao='op-${k}']`).classList.add('errada');
      const ex = corpo.querySelector('.explica');
      ex.textContent = (certa ? 'Isso. ' : 'Ainda não. ') + q.e;
      ex.hidden = false;
      const seguir = corpo.querySelector("[data-acao='seguir']");
      seguir.hidden = false;
      seguir.focus({ preventScroll: true });
      if (certa) som.certo(); else som.erro();
      acoesModal.seguir = () => abrirRevisao(n, i + 1, acertos + (certa ? 1 : 0));
    }])),
  });
}

// ---------- conceitos (botão Entender) ----------
// Explicar não custa estrela: só "Resposta" e "Fazer por mim" custam.
function mostrarConceitos(lista, i, op = {}) {
  const id = lista[i];
  if (!prog.conceitos.includes(id)) { prog.conceitos.push(id); salvar(); }
  const ultimo = i >= lista.length - 1;
  const fim = op.aoFim ?? fecharModal;
  if (!op.quieto) som.cartao();
  abrirModal(`${htmlConceito(id)}
    ${lista.length > 1 ? `<nav class="fichas" aria-label="Cartões desta fase">${lista.map((c, k) =>
      `<button data-acao="ir-${k}" class="${k === i ? 'atual' : ''}"${k === i ? ' aria-current="true"' : ''}>${esc(CONCEITOS[c].titulo)}</button>`).join('')}</nav>` : ''}
    <div class="acoes"><button class="primario" data-acao="seguir">${!ultimo ? 'Próximo' : op.estreia ? 'Entendi, vamos montar' : 'Fechar'}</button></div>`, {
    seguir: () => (ultimo ? fim() : mostrarConceitos(lista, i + 1, op)),
    ...Object.fromEntries(lista.map((c, k) => [`ir-${k}`, () => mostrarConceitos(lista, k, op)])),
  });
  ativarConceitos($('#modal-corpo'));
  $('#modal').scrollTop = 0;
}

function abrirEntender() {
  let lista;
  if (modo === 'fase' && fase) {
    const { novos, pecas } = conceitosDaFase(fase);
    lista = [...novos, ...pecas];
  } else {
    lista = [...new Set(tab.circuito().pecas.map(conceitoDaPeca).filter(Boolean))];
  }
  if (!lista.length) { mostrarAviso('Traga uma peça para a mesa e toque em Entender para ver o cartão dela.'); return; }
  mostrarConceitos(lista, 0);
}

function htmlCartao(k) {
  return `<article class="cartao-info t-${k.tipo}">
    <p class="sobre mono">CAP. ${k.cap} · ${{ bancada: 'BANCADA REAL', logica: 'LÓGICA', historia: 'HISTÓRIA' }[k.tipo]}</p>
    <h2>${esc(k.titulo)}</h2>
    <ul>${k.linhas.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    <p class="passo"><b>${{ bancada: 'Próximo passo', logica: 'Guarde isto', historia: 'E depois' }[k.tipo]}</b>${esc(k.passo)}</p>
  </article>`;
}

function mostrarCartoes(lista, i, aoFim) {
  som.cartao();
  const ultimo = i >= lista.length - 1;
  abrirModal(`${htmlCartao(lista[i])}
    <div class="acoes"><button class="primario" data-acao="seguir">${ultimo ? 'Fechar' : 'Próximo cartão'}</button></div>`, {
    seguir: () => (ultimo ? aoFim() : mostrarCartoes(lista, i + 1, aoFim)),
  });
}

function abrirColecao() {
  const cartoes = todosCartoes();
  const ids = Object.values(ENSINA).flat();
  const tem = (id) => prog.teste || prog.conceitos.includes(id);
  const vistos = ids.filter(tem);
  abrirModal(`<div class="colecao">
    <p class="sobre mono">CARTÕES</p><h2>O que você já destravou</h2>
    <h3>Entender <span class="mono">${vistos.length} de ${ids.length}</span></h3>
    ${vistos.length ? CAPITULOS.map((c) => {
      const doCap = vistos.filter((id) => capDoConceito(id) === c.n);
      return doCap.length ? `<p class="grupo mono">CAP. ${c.n}</p><nav class="fichas">${doCap.map((id) => `<button data-acao="ver-${id}">${esc(CONCEITOS[id].titulo)}</button>`).join('')}</nav>` : '';
    }).join('') : '<p class="vazio">Cada peça ou ideia nova deixa um cartão aqui, na fase em que aparece.</p>'}
    <h3>Capítulos <span class="mono">${cartoes.filter((k) => prog.cartoes.includes(k.id)).length} de ${cartoes.length}</span></h3>
    <ul class="lista-cartoes">${cartoes.map((k, i) => prog.cartoes.includes(k.id)
      ? `<li><button data-acao="abrir-${i}"><span class="mono">CAP. ${k.cap}</span><b>${esc(k.titulo)}</b></button></li>`
      : `<li class="trancado">${icone('cadeado')}<span>Conclua o capítulo ${k.cap} para abrir</span></li>`).join('')}</ul>
    <div class="acoes"><button class="secundario" data-acao="fechar">Fechar</button></div></div>`, {
    fechar: fecharModal,
    ...Object.fromEntries(cartoes.map((k, i) => [`abrir-${i}`, () => mostrarCartoes([k], 0, abrirColecao)])),
    ...Object.fromEntries(vistos.map((id) => [`ver-${id}`, () => mostrarConceitos([id], 0, { aoFim: abrirColecao })])),
  });
}

// ---------- avisos ----------
function mostrarAviso(texto, tipo = 'info') {
  const el = $('#aviso');
  el.textContent = texto;
  el.className = `aviso visivel ${tipo}`;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(esconderAviso, 5200);
}
function esconderAviso() { $('#aviso').classList.remove('visivel'); }

// ---------- bancada ----------
const BANCADA_INICIAL = {
  pecas: [{ id: 'fonte1', tipo: 'fonte', x: 180, y: 380 }, { id: 'lampada1', tipo: 'lampada', x: 180, y: 110 }],
  fios: [],
};

function abrirBancada() {
  fase = null;
  mostrarTela('bancada');
  $('#fase-n').textContent = 'LIVRE';
  $('#fase-titulo').textContent = 'Bancada';
  $('#dica-texto').textContent = 'Toque numa peça da bandeja para trazer à mesa. Arraste para mover e puxe fios de pino a pino.';
  $('#btn-dica').hidden = true;
  $('#btn-limpar').hidden = false;
  $('#rodape-fase').hidden = true;
  $('#rodape-bancada').hidden = false;
  esconderAviso();
  tab.destacarFoco(false);
  desenharBandeja();
  desenharFerramentas(null);
  const salvo = prog.bancada?.pecas?.every((p) => MODELOS[p.tipo]) ? prog.bancada : BANCADA_INICIAL;
  tab.carregar(salvo, { livre: true, mostrarPico: pecaLiberada('diodo') });
}

function miniatura(tipo) {
  const p = { tipo, rot: 0, props: tipo === 'trilha' ? { n: 3, passo: 40 } : tipo === 'resistor' ? { r: 220 } : tipo === 'esp32' ? { esq: ['3v3', 'gnd'], dir: ['g2', 'g4'] } : {}, estado: {} };
  const [w, h] = meiaExtensao(p);
  return `<svg viewBox="${-w - 6} ${-h - 8} ${2 * w + 12} ${2 * h + 16}" aria-hidden="true">${corpoDaPeca(p)}</svg>`;
}

function desenharBandeja() {
  $('#bandeja').innerHTML = Object.keys(LIBERA_PECA).map((tipo) => {
    const ok = pecaLiberada(tipo);
    const n = FASES.find((f) => f.id === LIBERA_PECA[tipo])?.n;
    return `<button class="item${ok ? '' : ' trancado'}" data-tipo="${tipo}" data-fase="${n}" aria-label="${MODELOS[tipo].nome}${ok ? '' : ` (libera na fase ${n})`}">
      ${miniatura(tipo)}<span>${ok ? esc(MODELOS[tipo].nome) : `Fase ${n}`}</span></button>`;
  }).join('');
}

function desenharFerramentas(p) {
  const el = $('#ferramentas');
  if (modo !== 'bancada' || !p) { el.hidden = true; return; }
  el.hidden = false;
  const rotuloValor = { resistor: 'Trocar valor', led: 'Trocar cor', fonte: '5 V / 12 V', lampada: '5 V / 12 V', motor: '5 V / 12 V',
    rele: '5 V / 12 V', botao: 'NA / NF', diodo: 'Virar', trilha: 'Energia', porta: 'Trocar porta', capacitor: 'Trocar valor', inversor: 'Comum / Schmitt' }[p.tipo];
  const extra = rotuloValor ? `<button data-ferr="valor">${rotuloValor}</button>` : '';
  el.innerHTML = `<span class="mono">${esc(MODELOS[p.tipo].nome.toUpperCase())}</span>
    <button data-ferr="girar">Girar</button>${extra}<button data-ferr="tirar" class="perigo">Tirar</button>`;
}

// ---------- eventos ----------
for (const ev of ['pointerup', 'click', 'keydown', 'touchend']) addEventListener(ev, destravar, { capture: true, passive: true });

document.addEventListener('click', (e) => {
  const b = e.target.closest('button, [data-fase]');
  if (!b) return;

  if (b.dataset.revisao) { som.toque(); abrirRevisao(Number(b.dataset.revisao)); return; }

  if (b.classList.contains('btn-som')) {
    prog.som = !somLigado();
    definirSom(prog.som);
    salvar();
    atualizarBotaoSom();
    if (prog.som) som.toque();
    else tab.silenciar();
    return;
  }
  if (b.dataset.acao && acoesModal[b.dataset.acao]) { som.toque(); acoesModal[b.dataset.acao](); return; }

  if (b.closest('#inicio')) {
    if (b.dataset.fase !== undefined && b.id !== 'btn-continuar' && b.classList.contains('fase')) {
      if (b.classList.contains('trancada')) { som.travado(); b.classList.remove('nega'); void b.offsetWidth; b.classList.add('nega'); return; }
      som.toque();
      abrirFase(b.dataset.fase);
    } else if (b.id === 'btn-continuar') {
      som.toque();
      if (b.dataset.fase) abrirFase(b.dataset.fase);
      else $('#capitulos').scrollIntoView({ behavior: 'smooth' });
    } else if (b.id === 'btn-bancada') {
      if (!pecaLiberada('fonte')) { som.travado(); b.classList.remove('nega'); void b.offsetWidth; b.classList.add('nega'); return; }
      som.toque();
      abrirBancada();
    } else if (b.id === 'btn-cartoes') { som.toque(); abrirColecao(); }
    return;
  }

  switch (b.id) {
    case 'btn-voltar': som.toque(); mostrarTela('inicio'); return;
    case 'btn-desfazer': tab.desfazer(); return;
    case 'btn-refazer': tab.refazer(); return;
    case 'btn-centro': som.toque(); tab.enquadrar(); return;
    case 'btn-medir': {
      const ligado = tab.medir(!tab.medir());
      som.toque();
      b.classList.toggle('on', ligado);
      b.setAttribute('aria-pressed', String(ligado));
      return;
    }
    case 'btn-programa': { const esp = tab.circuito().pecas.find((p) => p.tipo === 'esp32'); if (esp) { som.toque(); abrirPrograma(esp.id); } return; }
    case 'btn-testar': som.toque(); testar(); return;
    case 'btn-limpar': tab.limpar(); return;
    case 'btn-apagar-fio': tab.apagarFioSelecionado(); return;
    case 'btn-entender': abrirEntender(); return;
    case 'btn-dica':
      if (!fase?.dica[1] || venceu || rodando) return;
      som.toque();
      if (!usouDica) {
        // primeiro toque: mostra no tabuleiro o próximo passo
        usouDica = true;
        tab.destacarFoco(true);
        atualizarPasso();
      } else {
        // toques seguintes: o jogo faz o passo mostrado, um de cada vez
        tab.executarPasso(proximoPasso(fase, tab.circuito()));
        atualizarPasso();
      }
      return;
  }
  if (b.dataset.linha !== undefined && fase && !rodando && !fase.sequencia) {
    const tabela = avaliar(fase, tab.circuito()).tabela;
    tab.definirEntradas(tabela[Number(b.dataset.linha)].quando ?? {});
    return;
  }
  if (b.dataset.tipo) {
    if (b.classList.contains('trancado')) {
      som.travado();
      mostrarAviso(`${MODELOS[b.dataset.tipo].nome}: libera ao concluir a fase ${b.dataset.fase}.`);
    } else tab.adicionarPeca(b.dataset.tipo);
    return;
  }
  if (b.dataset.ferr === 'girar') tab.girarSelecionada();
  else if (b.dataset.ferr === 'valor') tab.alternarValor();
  else if (b.dataset.ferr === 'tirar') tab.removerSelecionada();
});

$('#chk-teste').addEventListener('change', (e) => {
  prog.teste = e.target.checked;
  salvar();
  desenharInicio();
});
$('#aviso').addEventListener('click', esconderAviso);

addEventListener('keydown', (e) => {
  if (modo === 'inicio') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) tab.refazer(); else tab.desfazer(); }
  if (e.key === 'Escape' && !$('#modal').hidden) fecharModal();
  if ((e.key === 'Delete' || e.key === 'Backspace') && tab.fioSelecionado()) { e.preventDefault(); tab.apagarFioSelecionado(); }
});

let tRedim = 0;
function reenquadrar() { clearTimeout(tRedim); tRedim = setTimeout(() => { if (modo !== 'inicio') tab.enquadrar(); }, 120); }
addEventListener('resize', reenquadrar);
addEventListener('orientationchange', reenquadrar);
document.addEventListener('visibilitychange', () => { if (document.hidden) tab.silenciar(); });

// ---------- início ----------
function iniciar(dados = {}) {
  desenharInicio();
  if (dados.faseId && FASES.some((f) => f.id === dados.faseId)) abrirFase(dados.faseId);
  else if (dados.modo === 'bancada' && pecaLiberada('fonte')) abrirBancada();
  else mostrarTela('inicio');
}
const quente = window.claude?.hot;
quente?.snapshot?.(() => ({ modo, faseId: modo === 'fase' ? fase?.id : null }));
if (quente?.ready) quente.ready(iniciar);
else iniciar(quente?.data ?? {});

// ---------- PWA: jogo guardado no aparelho ----------
// O service worker (sw.js) guarda todos os arquivos. Aqui a página: registra, avisa quando o jogo
// está pronto para abrir sem internet, e troca para a versão nova quando uma é publicada.
function aplicarAtualizacao() {
  if (!atualizacaoPendente || modo !== 'inicio' || !$('#modal').hidden) return;
  // nunca recarrega em laço: uma vez só para cada versão nova
  if (sessionStorage.getItem('faisca.recarga') === atualizacaoPendente) return;
  sessionStorage.setItem('faisca.recarga', atualizacaoPendente);
  location.reload();
}

function mostrarEstadoOffline(texto) {
  const el = $('#offline-estado');
  el.textContent = texto;
  el.hidden = !texto;
}

function dicaDeInstalar() {
  const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (instalado) return;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const el = $('#instalar-dica');
  el.textContent = ios
    ? 'Para virar app no iPhone: abra no Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início".'
    : 'Para virar app: no menu do navegador, escolha "Instalar app" ou "Adicionar à tela inicial".';
  el.hidden = false;
}

// Baixa a versão publicada para um cache novo e só então aponta o jogo para ela.
// Devolve a versão que ficou guardada, ou null se não deu (sem internet, por exemplo).
async function guardarJogo() {
  const info = await (await fetch('offline.json', { cache: 'no-store' })).json();
  const meta = await caches.open('faisca-meta');
  const guardada = await (await meta.match('atual'))?.text();
  if (guardada !== info.versao || (await (await caches.open(info.versao)).keys()).length < info.arquivos.length) {
    const novo = await caches.open(info.versao);
    // "fresco" faz o service worker deixar o pedido ir à rede; a cópia é guardada sem esse sufixo
    await Promise.all(info.arquivos.map(async (u) => {
      const res = await fetch(`${u === './' ? './' : u}?fresco=${encodeURIComponent(info.versao)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('falhou ' + u);
      await novo.put(u, res);
    }));
    await meta.put('atual', new Response(info.versao));
    navigator.serviceWorker.controller?.postMessage('trocou');
    for (const nome of await caches.keys()) {
      if (nome.startsWith('faisca-') && nome !== 'faisca-meta' && nome !== info.versao) await caches.delete(nome);
    }
  }
  return info.versao;
}

const localDeTeste = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && 'caches' in window && (location.protocol === 'https:' || localDeTeste) && window.top === window) {
  const minhaVersao = document.querySelector('meta[name="faisca-versao"]')?.content;
  // O service worker no comando é o atual? (Um antigo responderia aos downloads com arquivos velhos.)
  const swAtual = () => new Promise((ok) => {
    const c = navigator.serviceWorker.controller;
    if (!c) { ok(false); return; }
    const ouvir = (e) => { if (e.data?.sw === 2) { navigator.serviceWorker.removeEventListener('message', ouvir); ok(true); } };
    navigator.serviceWorker.addEventListener('message', ouvir);
    c.postMessage('quem?');
    setTimeout(() => { navigator.serviceWorker.removeEventListener('message', ouvir); ok(false); }, 1500);
  });
  let conferindo = false;
  const conferir = async () => {
    if (conferindo) return;
    conferindo = true;
    try {
      if (!(await swAtual())) { conferindo = false; return; }   // ainda não assumiu: tenta de novo no controllerchange
      const versao = await guardarJogo();
      if (navigator.serviceWorker.controller) mostrarEstadoOffline('Jogo guardado neste aparelho: funciona sem internet.');
      // a página aberta é de uma versão anterior à que acabou de ser guardada: recarrega na tela inicial
      if (minhaVersao && versao !== minhaVersao) { atualizacaoPendente = versao; aplicarAtualizacao(); }
    } catch {
      // sem internet: vale o que já está guardado
      const guardada = await caches.open('faisca-meta').then((c) => c.match('atual')).catch(() => null);
      if (guardada && navigator.serviceWorker.controller) mostrarEstadoOffline('Jogo guardado neste aparelho: funciona sem internet.');
    }
    conferindo = false;
  };
  const registrar = () => {
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(conferir).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', conferir);
    // ao voltar para o app (o iPhone deixa o app dormindo), confere se saiu versão nova
    document.addEventListener('visibilitychange', () => { if (!document.hidden) conferir(); });
    addEventListener('online', conferir);
    // pede ao navegador para não apagar o jogo guardado nem o progresso quando faltar espaço
    navigator.storage?.persist?.().catch(() => {});
    dicaDeInstalar();
  };
  if (document.readyState === 'complete') registrar(); else addEventListener('load', registrar);
}
