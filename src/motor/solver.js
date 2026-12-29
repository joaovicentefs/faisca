// Solução de sistema linear denso A·x = b por eliminação de Gauss com pivô parcial.
// Os circuitos do jogo têm poucas dezenas de nós, então denso é rápido e determinístico.
export function resolverLinear(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    let max = Math.abs(A[c][c]);
    for (let r = c + 1; r < n; r++) {
      const v = Math.abs(A[r][c]);
      if (v > max) { max = v; p = r; }
    }
    if (max < 1e-14) continue;
    if (p !== c) {
      const t = A[p]; A[p] = A[c]; A[c] = t;
      const tb = b[p]; b[p] = b[c]; b[c] = tb;
    }
    const piv = A[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / piv;
      if (f === 0) continue;
      const Ar = A[r], Ac = A[c];
      for (let k = c; k < n; k++) Ar[k] -= f * Ac[k];
      b[r] -= f * b[c];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    const Ar = A[r];
    for (let k = r + 1; k < n; k++) s -= Ar[k] * x[k];
    x[r] = Math.abs(Ar[r]) < 1e-14 ? 0 : s / Ar[r];
  }
  return x;
}
