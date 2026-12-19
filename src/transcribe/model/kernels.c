/* The drum model's arithmetic in WebAssembly SIMD (float32): matrix multiply, 3 × 3 convolution with ReLU and batch
   norm, frequency max-pooling, GRU recurrence. Same maths as the plain-TypeScript reference in frameRnn.ts, which
   stays as the fallback; frameRnnWasm.ts drives these. No libc: everything here is self-contained.
   Build: scripts/models/build-kernels.sh (clang >= 15 with the wasm32 target and wasm-ld; writes kernelsWasm.ts). */
#include <wasm_simd128.h>

#define EXPORT __attribute__((visibility("default")))

/** C[m][n] += A[m][k] · B[k][n], row-major. */
EXPORT void gemm(const float *A, int m, int k, const float *B, int n, float *C) {
  int i = 0;
  for (; i + 4 <= m; i += 4) {
    const float *a0 = A + i * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k;
    float *c0 = C + i * n, *c1 = c0 + n, *c2 = c1 + n, *c3 = c2 + n;
    int j = 0;
    for (; j + 8 <= n; j += 8) {
      v128_t s00 = wasm_f32x4_splat(0), s01 = s00, s10 = s00, s11 = s00;
      v128_t s20 = s00, s21 = s00, s30 = s00, s31 = s00;
      const float *bp = B + j;
      for (int q = 0; q < k; q++, bp += n) {
        v128_t b0 = wasm_v128_load(bp), b1 = wasm_v128_load(bp + 4);
        v128_t x0 = wasm_f32x4_splat(a0[q]), x1 = wasm_f32x4_splat(a1[q]);
        v128_t x2 = wasm_f32x4_splat(a2[q]), x3 = wasm_f32x4_splat(a3[q]);
        s00 = wasm_f32x4_add(s00, wasm_f32x4_mul(x0, b0));
        s01 = wasm_f32x4_add(s01, wasm_f32x4_mul(x0, b1));
        s10 = wasm_f32x4_add(s10, wasm_f32x4_mul(x1, b0));
        s11 = wasm_f32x4_add(s11, wasm_f32x4_mul(x1, b1));
        s20 = wasm_f32x4_add(s20, wasm_f32x4_mul(x2, b0));
        s21 = wasm_f32x4_add(s21, wasm_f32x4_mul(x2, b1));
        s30 = wasm_f32x4_add(s30, wasm_f32x4_mul(x3, b0));
        s31 = wasm_f32x4_add(s31, wasm_f32x4_mul(x3, b1));
      }
      wasm_v128_store(c0 + j, wasm_f32x4_add(wasm_v128_load(c0 + j), s00));
      wasm_v128_store(c0 + j + 4, wasm_f32x4_add(wasm_v128_load(c0 + j + 4), s01));
      wasm_v128_store(c1 + j, wasm_f32x4_add(wasm_v128_load(c1 + j), s10));
      wasm_v128_store(c1 + j + 4, wasm_f32x4_add(wasm_v128_load(c1 + j + 4), s11));
      wasm_v128_store(c2 + j, wasm_f32x4_add(wasm_v128_load(c2 + j), s20));
      wasm_v128_store(c2 + j + 4, wasm_f32x4_add(wasm_v128_load(c2 + j + 4), s21));
      wasm_v128_store(c3 + j, wasm_f32x4_add(wasm_v128_load(c3 + j), s30));
      wasm_v128_store(c3 + j + 4, wasm_f32x4_add(wasm_v128_load(c3 + j + 4), s31));
    }
    for (; j + 4 <= n; j += 4) {
      v128_t s0 = wasm_f32x4_splat(0), s1 = s0, s2 = s0, s3 = s0;
      const float *bp = B + j;
      for (int q = 0; q < k; q++, bp += n) {
        v128_t b0 = wasm_v128_load(bp);
        s0 = wasm_f32x4_add(s0, wasm_f32x4_mul(wasm_f32x4_splat(a0[q]), b0));
        s1 = wasm_f32x4_add(s1, wasm_f32x4_mul(wasm_f32x4_splat(a1[q]), b0));
        s2 = wasm_f32x4_add(s2, wasm_f32x4_mul(wasm_f32x4_splat(a2[q]), b0));
        s3 = wasm_f32x4_add(s3, wasm_f32x4_mul(wasm_f32x4_splat(a3[q]), b0));
      }
      wasm_v128_store(c0 + j, wasm_f32x4_add(wasm_v128_load(c0 + j), s0));
      wasm_v128_store(c1 + j, wasm_f32x4_add(wasm_v128_load(c1 + j), s1));
      wasm_v128_store(c2 + j, wasm_f32x4_add(wasm_v128_load(c2 + j), s2));
      wasm_v128_store(c3 + j, wasm_f32x4_add(wasm_v128_load(c3 + j), s3));
    }
    for (; j < n; j++) {
      float s0 = 0, s1 = 0, s2 = 0, s3 = 0;
      for (int q = 0; q < k; q++) {
        float b = B[q * n + j];
        s0 += a0[q] * b;
        s1 += a1[q] * b;
        s2 += a2[q] * b;
        s3 += a3[q] * b;
      }
      c0[j] += s0;
      c1[j] += s1;
      c2[j] += s2;
      c3[j] += s3;
    }
  }
  for (; i < m; i++) {
    const float *a = A + i * k;
    float *c = C + i * n;
    int j = 0;
    for (; j + 4 <= n; j += 4) {
      v128_t s = wasm_f32x4_splat(0);
      for (int q = 0; q < k; q++) s = wasm_f32x4_add(s, wasm_f32x4_mul(wasm_f32x4_splat(a[q]), wasm_v128_load(B + q * n + j)));
      wasm_v128_store(c + j, wasm_f32x4_add(wasm_v128_load(c + j), s));
    }
    for (; j < n; j++) {
      float s = 0;
      for (int q = 0; q < k; q++) s += a[q] * B[q * n + j];
      c[j] += s;
    }
  }
}

/** Each of the n rows of dst (len floats) set to row. */
EXPORT void fill_rows(float *dst, int n, const float *row, int len) {
  for (int i = 0; i < n; i++)
    for (int j = 0; j < len; j++) dst[i * len + j] = row[j];
}

/**
 * 3 × 3 convolution ("same" in frequency), then ReLU, then batch norm (y = relu · scale + shift).
 * x: [rows][f][ci]; y: [rows - 2][f][co], output row r from input rows r … r + 2. Only output rows [lo, hi) are
 * computed; the others are set to 0 (they lie outside the track: the next layer's zero padding).
 * patch: f · 9 · ci floats of scratch, acc: f · co.
 */
EXPORT void conv3x3(const float *x, int rows, int f, int ci, const float *k, const float *bias, const float *scale,
                    const float *shift, int co, float *y, int lo, int hi, float *patch, float *acc) {
  int R = 9 * ci;
  int out = rows - 2;
  for (int r = 0; r < out; r++) {
    float *yr = y + r * f * co;
    if (r < lo || r >= hi) {
      for (int i = 0; i < f * co; i++) yr[i] = 0;
      continue;
    }
    for (int ff = 0; ff < f; ff++) {
      float *p = patch + ff * R;
      for (int kt = 0; kt < 3; kt++) {
        const float *xr = x + (r + kt) * f * ci;
        for (int kf = 0; kf < 3; kf++) {
          int fin = ff + kf - 1;
          float *d = p + (kt * 3 + kf) * ci;
          if (fin < 0 || fin >= f) {
            for (int c = 0; c < ci; c++) d[c] = 0;
          } else {
            const float *s = xr + fin * ci;
            for (int c = 0; c < ci; c++) d[c] = s[c];
          }
        }
      }
    }
    fill_rows(acc, f, bias, co);
    gemm(patch, f, R, k, co, acc);
    for (int ff = 0; ff < f; ff++)
      for (int c = 0; c < co; c++) {
        float v = acc[ff * co + c];
        yr[ff * co + c] = (v > 0 ? v : 0) * scale[c] + shift[c];
      }
  }
}

/** Max over 3 frequency bins, stride 3, TensorFlow "same" padding (padded cells ignored). x: [rows][f][c]. */
EXPORT void pool3(const float *x, int rows, int f, int c, float *y) {
  int fo = (f + 2) / 3;
  int pad = ((fo - 1) * 3 + 3 - f) / 2;
  if (pad < 0) pad = 0;
  for (int r = 0; r < rows; r++)
    for (int j = 0; j < fo; j++) {
      int a = j * 3 - pad, b = j * 3 - pad + 3;
      if (a < 0) a = 0;
      if (b > f) b = f;
      float *o = y + (r * fo + j) * c;
      for (int ch = 0; ch < c; ch++) {
        float m = x[(r * f + a) * c + ch];
        for (int i = a + 1; i < b; i++) {
          float v = x[(r * f + i) * c + ch];
          if (v > m) m = v;
        }
        o[ch] = m;
      }
    }
}

/* exp for |x| <= 88 (Cephes expf: range reduction to 2^k · e^r, degree-6 polynomial; ~1e-7 relative error) */
static inline float exp_(float x) {
  if (x > 88.f) x = 88.f;
  if (x < -88.f) x = -88.f;
  float k = __builtin_floorf(x * 1.44269504088896341f + 0.5f);
  float r = x - k * 0.693359375f + k * 2.12194440e-4f;
  float p = 1.9875691500E-4f;
  p = p * r + 1.3981999507E-3f;
  p = p * r + 8.3334519073E-3f;
  p = p * r + 4.1665795894E-2f;
  p = p * r + 1.6666665459E-1f;
  p = p * r + 5.0000001201E-1f;
  float e = p * r * r + r + 1.0f;
  union { float f; int i; } u;
  u.i = ((int)k + 127) << 23;
  return e * u.f;
}
static inline float sigmoid_(float x) { return 1.0f / (1.0f + exp_(-x)); }
static inline float tanh_(float x) { return 2.0f / (1.0f + exp_(-2.0f * x)) - 1.0f; }

EXPORT void sigmoid(float *x, int n) {
  for (int i = 0; i < n; i++) x[i] = sigmoid_(x[i]);
}

#define H 60
#define G (3 * H)
/**
 * One GRU direction (Keras, reset_after): xp [n][3H] input projections (bias included), gates z, r, h; rk [H][3H]
 * recurrent kernel, rb [3H] recurrent bias. Writes h_t to out[t · stride + col …]. Runs backwards if reverse.
 */
EXPORT void gru(const float *xp, int n, int reverse, const float *rk, const float *rb, float *out, int stride, int col) {
  float h[H] __attribute__((aligned(16)));
  float rec[G] __attribute__((aligned(16)));
  for (int j = 0; j < H; j++) h[j] = 0;
  for (int s = 0; s < n; s++) {
    int t = reverse ? n - 1 - s : s;
    for (int j = 0; j < G; j += 4) wasm_v128_store(rec + j, wasm_v128_load(rb + j));
    for (int q = 0; q < H; q++) {
      v128_t hv = wasm_f32x4_splat(h[q]);
      const float *row = rk + q * G;
      for (int j = 0; j < G; j += 4)
        wasm_v128_store(rec + j, wasm_f32x4_add(wasm_v128_load(rec + j), wasm_f32x4_mul(hv, wasm_v128_load(row + j))));
    }
    const float *x = xp + t * G;
    float *o = out + t * stride + col;
    for (int j = 0; j < H; j++) {
      float z = sigmoid_(x[j] + rec[j]);
      float r = sigmoid_(x[H + j] + rec[H + j]);
      float hh = tanh_(x[2 * H + j] + r * rec[2 * H + j]);
      float v = z * h[j] + (1.0f - z) * hh;
      h[j] = v;
      o[j] = v;
    }
  }
}
