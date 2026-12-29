// Progresso salvo no aparelho (localStorage). Tudo com try/catch: sem armazenamento, o jogo funciona igual.
const CHAVE = 'faisca.v1';
const PADRAO = { fases: {}, som: true, cartoes: [], bancada: null, teste: false, viuApagar: false };

export function carregarProgresso() {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE) || '{}');
    return { ...PADRAO, ...bruto, fases: { ...bruto.fases }, cartoes: [...(bruto.cartoes ?? [])] };
  } catch {
    return { ...PADRAO, fases: {}, cartoes: [] };
  }
}

export function salvarProgresso(dados) {
  try { localStorage.setItem(CHAVE, JSON.stringify(dados)); } catch { /* modo privado ou sem espaço */ }
}
