// Faísca — telas, progresso e regras de fase. O circuito em si vive em ui/tabuleiro.js e motor/.
import { FASES, CAPITULOS, ROTEIRO, LIBERA_PECA } from './fases/index.js';
import { avaliar, circuitoDaFase, linhaAtual, confere, entradasPorPasso, picoVale, falhasQueValem, proximoPasso } from './motor/validar.js';
import { lerEntrada } from './motor/modelos.js';
import { MODELOS } from './motor/modelos.js';
import { meiaExtensao } from './pecas/geometria.js';
import { criarTabuleiro } from './ui/tabuleiro.js';
import { COR_LED, DEFS, corpoDaPeca } from './ui/desenho.js';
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
  motor: { on: 'girando', fraco: 'devagar', off: 'parado', horario: 'girando para a direita', anti: 'girando para a esquerda' },
  rele: { on: 'armado', off: 'solto', oscila: 'vibrando' },
  buzzer: { on: 'tocando', fraco: 'baixo', off: 'mudo' },
  ledlog: { on: 'acesa', off: 'apagada' },
};
const ENTRADA = {
  chave: (v) => (v ? 'ligada' : 'desligada'),
  botao: (v) => (v ? 'apertado' : 'solto'),
  chave01: (v) => (v ? 'em 1' : 'em 0'),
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

const tab = criarTabuleiro($('#tab'), {
  aoMudar, aoAviso: mostrarAviso, aoSelecionar: desenharFerramentas,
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
  if (nome === 'inicio') { tab.silenciar(); desenharInicio(); }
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
      <header><span class="cap-n mono">CAP. ${c.n}</span><h2>${esc(c.titulo)}</h2></header>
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
  $('#cartoes-sub').textContent = `${cartoes.filter((k) => prog.cartoes.includes(k.id)).length} de ${cartoes.length} · bancada real, lógica e história`;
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
  $('#btn-dica').innerHTML = icone('ideia') + '<span>Dica</span>';
  $('#btn-limpar').hidden = true;
  $('#rodape-fase').hidden = false;
  $('#rodape-bancada').hidden = true;
  $('#btn-testar').disabled = false;
  esconderAviso();
  tab.destacarFoco(false);
  tab.carregar(circuitoDaFase(f), { foco: f.foco ?? [], viraveis: f.viraveis ?? [], mostrarPico: picoVale(f) });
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
  $('#btn-desfazer').disabled = !tab.podeDesfazer();
  $('#btn-refazer').disabled = !tab.podeRefazer();
  // Na primeira vez que o jogador liga um fio, conta como se apaga um.
  if (motivo === 'fio' && !prog.viuApagar && tab.circuito().fios.some((f) => !f.fixo)) {
    prog.viuApagar = true;
    salvar();
    mostrarAviso('Errou um fio? Toque nele e depois em Apagar fio.');
  }
  if (modo === 'bancada') {
    if (motivo !== 'carga') { prog.bancada = tab.circuito(); salvar(); }
    return;
  }
  if (modo !== 'fase' || !fase) return;
  const circ = tab.circuito();
  if (usouDica && motivo !== 'entrada') atualizarPasso();
  if (['fio', 'desfazer', 'refazer', 'trocar', 'queima'].includes(motivo)) { vistos.clear(); linhaErro = -1; }
  const av = avaliar(fase, circ);
  if (av.indice !== tabelaIdx) { tabelaIdx = av.indice; vistos.clear(); }
  const tabela = av.tabela;
  let i;
  if (av.sequencial) {
    // passos em ordem: um pico de tensão no meio do caminho zera a contagem
    if (picoVale(fase) && res.eventos?.some((e) => e.tipo === 'pico')) vistos.clear();
    i = Math.min(vistos.size, tabela.length - 1);
    if (vistos.size < tabela.length && entradasBatem(circ, entradasPorPasso(fase)[i]) && linhaConfere(tabela[i], res, circ)) {
      vistos.add(i);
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
      return `<span class="sai n-${n}"><i></i>${esc(nomePeca(p))} ${PALAVRA[p.tipo][n]}</span>`;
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
  if (res.falhas.some((f) => f.tipo === 'sobrecarga')) return 'Tem saída lógica sobrecarregada. Saída só se liga em entrada de porta ou em luz, nunca em outra saída.';
  if (res.falhas.some((f) => f.tipo === 'solta')) return 'Tem porta com uma entrada solta, marcada com "?". Entrada solta não é 0 nem 1: ligue as duas.';
  if (res.falhas.some((f) => f.tipo === 'flutua')) return 'O gate do MOSFET está solto. Falta um resistor de pull-down dele até o GND.';
  if (picoVale(fase) && res.falhas.some((f) => f.tipo === 'pico')) return 'Pico de tensão ao cortar a bobina. Falta o diodo de roda-livre em paralelo com ela.';
  const quando = teste.rotulo ?? textoQuando(teste, circ);
  for (const [id, n] of Object.entries(teste.espera)) {
    if (confere(res.pecas[id], n)) continue;
    const p = circ.pecas.find((x) => x.id === id);
    const obtido = PALAVRA[p.tipo][res.pecas[id]?.sentido ?? res.pecas[id]?.nivel ?? 'off'];
    return `${quando ? (teste.rotulo ? quando : 'Com ' + quando) + ': ' : ''}${nomePeca(p)} devia ficar ${PALAVRA[p.tipo][n]}, mas está ${obtido}.`;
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
    await espera(620);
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
    for (const p of tab.circuito().pecas) if (p.tipo === 'botao' && p.estado.fechada) soltar[p.id] = false;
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
    { ok: !usouDica, texto: 'Sem abrir a dica extra' },
    { ok: fios <= fase.par, texto: `Até ${fase.par} ${fase.par === 1 ? 'fio' : 'fios'} (você usou ${fios})` },
  ];
  const n = criterios.filter((c) => c.ok).length;
  prog.fases[fase.id] = { estrelas: Math.max(n, prog.fases[fase.id]?.estrelas ?? 0) };
  const cap = CAPITULOS.find((c) => c.n === fase.cap);
  const ultima = cap.fases[cap.fases.length - 1].id === fase.id;
  const novos = ultima ? cap.cartoes.filter((k) => !prog.cartoes.includes(k.id)) : [];
  prog.cartoes.push(...novos.map((k) => k.id));
  salvar();
  tab.silenciar();
  som.vitoria();
  [0, 1, 2].slice(0, n).forEach((i) => setTimeout(() => som.estrela(i), 620 + i * 260));

  const idx = FASES.indexOf(fase);
  const seguinte = FASES[idx + 1];
  const cartoesCap = cap.cartoes.map((k) => ({ ...k, cap: cap.n }));
  abrirModal(`
    <div class="vitoria">
      ${estrelas(n, 'grande')}
      <p class="sobre mono">FASE ${fase.n} · ${esc(fase.conceito.toUpperCase())}</p>
      <h2>Circuito funcionando</h2>
      <p class="aprendeu">${esc(fase.aprendeu)}</p>
      ${fase.logica && !fase.sequencia ? tabelaVerdade(fase, av, circ) : ''}
      <ul class="criterios">${criterios.map((c) => `<li class="${c.ok ? 'ok' : 'nao'}">${esc(c.texto)}</li>`).join('')}</ul>
      <div class="acoes">
        ${ultima ? '<button class="primario" data-acao="cartoes">Ver os cartões do capítulo</button>'
          : seguinte ? `<button class="primario" data-acao="proxima">Próxima: ${esc(seguinte.titulo)}</button>` : ''}
        <button class="secundario" data-acao="repetir">Repetir</button>
        <button class="secundario" data-acao="mapa">Mapa</button>
      </div>
    </div>`, {
    proxima: () => { fecharModal(); abrirFase(seguinte.id); },
    repetir: () => { fecharModal(); abrirFase(fase.id); },
    mapa: () => { fecharModal(); mostrarTela('inicio'); },
    cartoes: () => mostrarCartoes(cartoesCap, 0, () => { fecharModal(); mostrarTela('inicio'); }),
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
  ligar: 'Ligue o fio tracejado: arraste de um pino aceso ao outro.',
  remover: 'O fio piscando está sobrando. Toque nele e depois em Apagar fio.',
  virar: 'Toque na peça que está piscando para virar.',
};
function atualizarPasso() {
  if (!fase || venceu) { tab.mostrarPasso(null); return; }
  const passo = proximoPasso(fase, tab.circuito());
  tab.mostrarPasso(passo);
  $('#dica-texto').textContent = passo ? `${fase.dica[1] ?? fase.dica[0]} ${TEXTO_PASSO[passo.tipo]}`
    : 'Os fios estão certos. Agora mexa nas chaves e botões ou toque em Testar.';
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
  abrirModal(`<div class="colecao">
    <p class="sobre mono">CARTÕES</p><h2>O que você já destravou</h2>
    <ul class="lista-cartoes">${cartoes.map((k, i) => prog.cartoes.includes(k.id)
      ? `<li><button data-acao="abrir-${i}"><span class="mono">CAP. ${k.cap}</span><b>${esc(k.titulo)}</b></button></li>`
      : `<li class="trancado">${icone('cadeado')}<span>Conclua o capítulo ${k.cap} para abrir</span></li>`).join('')}</ul>
    <div class="acoes"><button class="secundario" data-acao="fechar">Fechar</button></div></div>`, {
    fechar: fecharModal,
    ...Object.fromEntries(cartoes.map((k, i) => [`abrir-${i}`, () => mostrarCartoes([k], 0, abrirColecao)])),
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
  const p = { tipo, rot: 0, props: tipo === 'trilha' ? { n: 3, passo: 40 } : tipo === 'resistor' ? { r: 220 } : {}, estado: {} };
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
    rele: '5 V / 12 V', botao: 'NA / NF', diodo: 'Virar', trilha: 'Energia', porta: 'Trocar porta' }[p.tipo];
  const extra = rotuloValor ? `<button data-ferr="valor">${rotuloValor}</button>` : '';
  el.innerHTML = `<span class="mono">${esc(MODELOS[p.tipo].nome.toUpperCase())}</span>
    <button data-ferr="girar">Girar</button>${extra}<button data-ferr="tirar" class="perigo">Tirar</button>`;
}

// ---------- eventos ----------
for (const ev of ['pointerup', 'click', 'keydown', 'touchend']) addEventListener(ev, destravar, { capture: true, passive: true });

document.addEventListener('click', (e) => {
  const b = e.target.closest('button, [data-fase]');
  if (!b) return;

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
    case 'btn-testar': som.toque(); testar(); return;
    case 'btn-limpar': tab.limpar(); return;
    case 'btn-apagar-fio': tab.apagarFioSelecionado(); return;
    case 'btn-dica':
      if (fase?.dica[1]) {
        usouDica = true;
        som.toque();
        b.disabled = true;
        tab.destacarFoco(true);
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

// PWA: cache offline. Dentro de um iframe de visualização o registro é recusado, e tudo bem.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
