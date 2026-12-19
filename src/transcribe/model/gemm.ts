/* Matrix multiply for the plain-TypeScript model (the reference and fallback; kernels.c has the SIMD one):
   C[m][n] += A[m][k] · B[k][n], row-major Float32Arrays. */

export type Gemm = (a: Float32Array, m: number, kk: number, b: Float32Array, n: number, c: Float32Array) => void;

/** Plain JavaScript, 4 × 4 register blocks. */
// prettier-ignore
export const jsGemm: Gemm = (a, m, kk, b, n, c) => {
  const n4 = n & ~3;
  let i = 0;
  for (; i + 4 <= m; i += 4) {
    const a0 = i * kk;
    const a1 = a0 + kk;
    const a2 = a1 + kk;
    const a3 = a2 + kk;
    for (let j = 0; j < n4; j += 4) {
      let c00 = 0, c01 = 0, c02 = 0, c03 = 0;
      let c10 = 0, c11 = 0, c12 = 0, c13 = 0;
      let c20 = 0, c21 = 0, c22 = 0, c23 = 0;
      let c30 = 0, c31 = 0, c32 = 0, c33 = 0;
      for (let k = 0, bp = j; k < kk; k++, bp += n) {
        const b0 = b[bp]!;
        const b1 = b[bp + 1]!;
        const b2 = b[bp + 2]!;
        const b3 = b[bp + 3]!;
        const x0 = a[a0 + k]!;
        const x1 = a[a1 + k]!;
        const x2 = a[a2 + k]!;
        const x3 = a[a3 + k]!;
        c00 += x0 * b0; c01 += x0 * b1; c02 += x0 * b2; c03 += x0 * b3;
        c10 += x1 * b0; c11 += x1 * b1; c12 += x1 * b2; c13 += x1 * b3;
        c20 += x2 * b0; c21 += x2 * b1; c22 += x2 * b2; c23 += x2 * b3;
        c30 += x3 * b0; c31 += x3 * b1; c32 += x3 * b2; c33 += x3 * b3;
      }
      let o = i * n + j;
      c[o]! += c00; c[o + 1]! += c01; c[o + 2]! += c02; c[o + 3]! += c03;
      o += n;
      c[o]! += c10; c[o + 1]! += c11; c[o + 2]! += c12; c[o + 3]! += c13;
      o += n;
      c[o]! += c20; c[o + 1]! += c21; c[o + 2]! += c22; c[o + 3]! += c23;
      o += n;
      c[o]! += c30; c[o + 1]! += c31; c[o + 2]! += c32; c[o + 3]! += c33;
    }
    for (let j = n4; j < n; j++) {
      for (let r = 0; r < 4; r++) {
        let s = 0;
        const ar = (i + r) * kk;
        for (let k = 0; k < kk; k++) s += a[ar + k]! * b[k * n + j]!;
        c[(i + r) * n + j]! += s;
      }
    }
  }
  for (; i < m; i++) {
    const ar = i * kk;
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let k = 0; k < kk; k++) s += a[ar + k]! * b[k * n + j]!;
      c[i * n + j]! += s;
    }
  }
};
