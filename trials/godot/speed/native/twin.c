/* Mistbound speed trial: the packed-array twin (proj/fight_soa.gd, js/twin.js FightSoa) in plain C.
   Same arithmetic in the same order, doubles. Build: cl /O2 /fp:precise twin.c
   Run: twin.exe [warm] [n] [reps]   prints one line per hero count with mean/median/p95 and the hashes. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#include <windows.h>

#define NF 220
#define SPH 64
#define DROP_CAP 600
#define DROP_FILL 380
#define NFX 400
#define CELL 48.0
#define MARGIN 12.0
#define DT (1.0 / 60.0)

typedef struct {
  int nh; uint32_t seed; int64_t kills, downs, ticks;
  double hx[4], hy[4], htx[4], hty[4], hhp[4], hgrace[4], hcd[4], haura[4], hxp[4], hgoal[4], hpick[4];
  int hlevel[4];
  double fx[NF], fy[NF], fr[NF], fhp[NF], fspeed[NF], fdmg[NF];
  int fdead[NF], fsep_k[NF], fsep_n[NF];
  double sx[SPH*4], sy[SPH*4], svx[SPH*4], svy[SPH*4], slife[SPH*4], sr[SPH*4], sdmg[SPH*4];
  int spierce[SPH*4], slast[SPH*4], sowner[SPH*4]; int ns;
  double dx[DROP_CAP], dy[DROP_CAP], dval[DROP_CAP]; int nd;
  double ex[NFX], ey[NFX], evx[NFX], evy[NFX], elife[NFX]; int fx_next;
  int head[4096], next[256], items[256], near_[256];
  int sep_base, sep_n, sep_count; double sep_max_r;
} F;

static double rnd(F *f) { f->seed = f->seed * 1664525u + 1013904223u; return (double)f->seed / 4294967296.0; }
static int fl(double v) { return (int)floor(v); }

static void respawn(F *f) {
  for (int i = 0; i < NF; i++) {
    if (f->fdead[i] == 0) continue;
    int h = fl(rnd(f) * f->nh);
    double ax = rnd(f) * 2.0 - 1.0, ay = rnd(f) * 2.0 - 1.0;
    double d = sqrt(ax * ax + ay * ay);
    if (d < 0.000001) d = 1.0;
    f->fx[i] = f->hx[h] + ax / d * 700.0;
    f->fy[i] = f->hy[h] + ay / d * 700.0;
    if (i == 0) { f->fr[i] = 40.0; f->fhp[i] = 4000.0; f->fspeed[i] = 70.0; f->fdmg[i] = 20.0; }
    else { f->fr[i] = 12.0 + rnd(f) * 8.0; f->fhp[i] = 30.0 + f->hlevel[0] * 2.0; f->fspeed[i] = 60.0 + rnd(f) * 50.0; f->fdmg[i] = 6.0; }
    f->fdead[i] = 0;
  }
}
static void refill(F *f) {
  while (f->nd < DROP_FILL) {
    int h = fl(rnd(f) * f->nh);
    double a = f->hx[h] + (rnd(f) * 2.0 - 1.0) * 900.0;
    f->dx[f->nd] = a;
    f->dy[f->nd] = f->hy[h] + (rnd(f) * 2.0 - 1.0) * 900.0;
    f->dval[f->nd] = 1.0; f->nd++;
  }
}
static void init(F *f, int nh, uint32_t seed) {
  memset(f, 0, sizeof *f); f->nh = nh; f->seed = seed;
  for (int i = 0; i < nh; i++) { f->hx[i] = i * 40.0; f->htx[i] = i * 40.0; f->hhp[i] = 100.0; f->hlevel[i] = 1; f->hgoal[i] = 5.0; f->hpick[i] = 120.0; }
  for (int i = 0; i < NF; i++) f->fdead[i] = 1;
  for (int i = 0; i < NFX; i++) f->elife[i] = rnd(f) * 6.0;
  respawn(f); refill(f);
}
static void move_heroes(F *f) {
  for (int i = 0; i < f->nh; i++) {
    double ddx = f->htx[i] - f->hx[i], ddy = f->hty[i] - f->hy[i];
    double d = sqrt(ddx * ddx + ddy * ddy);
    if (d < 5.0) { f->htx[i] = f->hx[i] + (rnd(f) * 2.0 - 1.0) * 600.0; f->hty[i] = f->hy[i] + (rnd(f) * 2.0 - 1.0) * 600.0; }
    else { double s = d < 220.0 * DT ? d : 220.0 * DT; f->hx[i] += ddx / d * s; f->hy[i] += ddy / d * s; }
    f->hgrace[i] -= DT; f->hcd[i] -= DT; f->haura[i] -= DT;
  }
}
static int key(double x, double y) { return (fl(x / CELL) & 63) * 64 + (fl(y / CELL) & 63); }
static void put(F *f, int slot, int k) { f->next[slot] = f->head[k]; f->head[k] = slot; f->fsep_k[f->items[slot]] = k; }
static void move(F *f, int oi, int k) {
  int slot = f->fsep_n[oi] - f->sep_base;
  int j = f->head[f->fsep_k[oi]];
  if (j == slot) f->head[f->fsep_k[oi]] = f->next[slot];
  else { while (j >= 0 && f->next[j] != slot) j = f->next[j]; if (j >= 0) f->next[j] = f->next[slot]; }
  put(f, slot, k);
}
static void pair(F *f, int ei, int oi) {
  double gap = f->fr[ei] + f->fr[oi];
  double ax = f->fx[ei] - f->fx[oi], ay = f->fy[ei] - f->fy[oi];
  if (fabs(ax) >= gap || fabs(ay) >= gap) return;
  double len = sqrt(ax * ax + ay * ay);
  if (len == 0.0) len = 1.0;
  if (len < gap) {
    double force = (gap - len) * 0.3 / len;
    f->fx[ei] += ax * force; f->fy[ei] += ay * force;
    f->fx[oi] -= ax * force; f->fy[oi] -= ay * force;
    int k = key(f->fx[oi], f->fy[oi]);
    if (k != f->fsep_k[oi]) move(f, oi, k);
  }
}
static void separate(F *f, int ei) {
  double R = f->fr[ei] + f->sep_max_r + MARGIN;
  double x0 = f->fx[ei], y0 = f->fy[ei];
  int cx0 = fl((x0 - R) / CELL), cx1 = fl((x0 + R) / CELL), cy0 = fl((y0 - R) / CELL), cy1 = fl((y0 + R) / CELL);
  double reach = f->fr[ei] + MARGIN + 1.0;
  int nn = 0;
  for (int cx = cx0; cx <= cx1; cx++)
    for (int cy = cy0; cy <= cy1; cy++) {
      int i = f->head[(cx & 63) * 64 + (cy & 63)];
      while (i >= 0) {
        int o = f->items[i];
        if (!(fabs(f->fx[o] - x0) >= reach + f->fr[o] || fabs(f->fy[o] - y0) >= reach + f->fr[o])) {
          int j = nn++;
          while (j > 0 && f->near_[j - 1] > i) { f->near_[j] = f->near_[j - 1]; j--; }
          f->near_[j] = i;
        }
        i = f->next[i];
      }
    }
  for (int k = 0; k < nn; k++) {
    pair(f, ei, f->items[f->near_[k]]);
    if (fabs(f->fx[ei] - x0) > MARGIN || fabs(f->fy[ei] - y0) > MARGIN) break;
  }
  if (f->fr[ei] > f->sep_max_r) f->sep_max_r = f->fr[ei];
  f->sep_n++; f->fsep_n[ei] = f->sep_n;
  int slot = f->sep_count++;
  f->items[slot] = ei;
  put(f, slot, key(f->fx[ei], f->fy[ei]));
}
static void move_foes(F *f) {
  for (int i = 0; i < 4096; i++) f->head[i] = -1;
  f->sep_base = f->sep_n + 1; f->sep_count = 0; f->sep_max_r = 0.0;
  for (int i = 0; i < NF; i++) {
    if (f->fdead[i] == 1) continue;
    int best = 0; double bd = 1e18;
    for (int k = 0; k < f->nh; k++) {
      double ddx = f->hx[k] - f->fx[i], ddy = f->hy[k] - f->fy[i];
      double dd = ddx * ddx + ddy * ddy;
      if (dd < bd) { bd = dd; best = k; }
    }
    double d = sqrt(bd);
    if (d > 1600.0 && i != 0) { f->fdead[i] = 1; continue; }
    if (d >= 0.001) {
      double lim = f->fspeed[i] * DT; double s = d < lim ? d : lim;
      f->fx[i] += (f->hx[best] - f->fx[i]) / d * s;
      f->fy[i] += (f->hy[best] - f->fy[i]) / d * s;
    }
    separate(f, i);
    double tx = f->hx[best] - f->fx[i], ty = f->hy[best] - f->fy[i];
    double touch = f->fr[i] + 14.0;
    if (tx * tx + ty * ty < touch * touch && f->hgrace[best] <= 0.0) {
      f->hhp[best] -= f->fdmg[i]; f->hgrace[best] = 0.4;
      if (f->hhp[best] <= 0.0) { f->hhp[best] = 100.0; f->downs++; }
    }
  }
}
static void damage(F *f, int i, double n) {
  int crit = rnd(f) < 0.2;
  f->fhp[i] -= crit ? n * 2.0 : n;
  int e = f->fx_next;
  f->ex[e] = f->fx[i]; f->ey[e] = f->fy[i];
  f->evx[e] = (rnd(f) - 0.5) * 40.0; f->evy[e] = -30.0; f->elife[e] = 6.0;
  if (++f->fx_next == NFX) f->fx_next = 0;
  if (f->fhp[i] <= 0.0) {
    f->fdead[i] = 1; f->kills++;
    if (f->nd < DROP_CAP) { f->dx[f->nd] = f->fx[i]; f->dy[f->nd] = f->fy[i]; f->dval[f->nd] = i == 0 ? 50.0 : 1.0; f->nd++; }
  }
}
static void weapons(F *f) {
  for (int hi = 0; hi < f->nh; hi++) {
    double px = f->hx[hi], py = f->hy[hi];
    if (f->hcd[hi] <= 0.0) {
      f->hcd[hi] += 0.1;
      int best = -1; double bd = 600.0 * 600.0;
      for (int i = 0; i < NF; i++) {
        if (f->fdead[i] == 1) continue;
        double ddx = f->fx[i] - px, ddy = f->fy[i] - py, dd = ddx * ddx + ddy * ddy;
        if (dd < bd) { bd = dd; best = i; }
      }
      if (best >= 0) {
        double ddx = f->fx[best] - px, ddy = f->fy[best] - py;
        double d = sqrt(ddx * ddx + ddy * ddy);
        if (d == 0.0) d = 1.0;
        for (int v = 0; v < 8; v++) {
          if (f->ns >= SPH * f->nh) break;
          double vx = ddx / d * 500.0 + (rnd(f) - 0.5) * 120.0;
          double vy = ddy / d * 500.0 + (rnd(f) - 0.5) * 120.0;
          int s = f->ns++;
          f->sx[s] = px; f->sy[s] = py; f->svx[s] = vx; f->svy[s] = vy; f->slife[s] = 0.75; f->sr[s] = 10.0;
          f->sdmg[s] = 12.0; f->spierce[s] = 1; f->slast[s] = -1; f->sowner[s] = hi;
        }
      }
    }
    if (f->haura[hi] <= 0.0) {
      f->haura[hi] += 0.5;
      for (int i = 0; i < NF; i++) {
        if (f->fdead[i] == 1) continue;
        double ddx = f->fx[i] - px, ddy = f->fy[i] - py, reach = 90.0 + f->fr[i];
        if (ddx * ddx + ddy * ddy < reach * reach) damage(f, i, 8.0);
      }
    }
  }
}
static void step_shots(F *f) {
  for (int s = 0; s < f->ns; s++) {
    f->slife[s] -= DT;
    if (f->slife[s] <= 0.0) continue;
    f->sx[s] += f->svx[s] * DT; f->sy[s] += f->svy[s] * DT;
    double px = f->sx[s], py = f->sy[s], pr = f->sr[s];
    for (int i = 0; i < NF; i++) {
      if (f->fdead[i] == 1) continue;
      double ddx = f->fx[i] - px, ddy = f->fy[i] - py, reach = f->fr[i] + pr;
      if (ddx * ddx + ddy * ddy >= reach * reach || f->slast[s] == i) continue;
      f->slast[s] = i;
      damage(f, i, f->sdmg[s]);
      if (--f->spierce[s] < 0) { f->slife[s] = 0.0; break; }
    }
  }
  int n = 0;
  for (int s = 0; s < f->ns; s++) if (f->slife[s] > 0.0) {
    f->sx[n] = f->sx[s]; f->sy[n] = f->sy[s]; f->svx[n] = f->svx[s]; f->svy[n] = f->svy[s]; f->slife[n] = f->slife[s];
    f->sr[n] = f->sr[s]; f->sdmg[n] = f->sdmg[s]; f->spierce[n] = f->spierce[s]; f->slast[n] = f->slast[s]; f->sowner[n] = f->sowner[s]; n++;
  }
  f->ns = n;
}
static void collect(F *f) {
  int n = 0;
  for (int i = 0; i < f->nd; i++) {
    double ox = f->dx[i], oy = f->dy[i];
    int best = 0; double bd = 1e18;
    for (int k = 0; k < f->nh; k++) {
      double ddx = f->hx[k] - ox, ddy = f->hy[k] - oy, dd = ddx * ddx + ddy * ddy;
      if (dd < bd) { bd = dd; best = k; }
    }
    double d = sqrt(bd);
    if (d < 24.0) { f->hxp[best] += f->dval[i]; continue; }
    double nx = ox, ny = oy;
    if (d < f->hpick[best]) {
      double lim = 460.0 * DT; double s = d < lim ? d : lim;
      nx = ox + (f->hx[best] - ox) / d * s; ny = oy + (f->hy[best] - oy) / d * s;
    }
    if (d < 2100.0) { f->dx[n] = nx; f->dy[n] = ny; f->dval[n] = f->dval[i]; n++; }
  }
  f->nd = n;
}
static void age_fx(F *f) {
  for (int i = 0; i < NFX; i++) if (f->elife[i] > 0.0) { f->elife[i] -= DT; f->ex[i] += f->evx[i] * DT; f->ey[i] += f->evy[i] * DT; }
}
static void levels(F *f) {
  for (int k = 0; k < f->nh; k++) while (f->hxp[k] >= f->hgoal[k]) { f->hxp[k] -= f->hgoal[k]; f->hlevel[k]++; f->hgoal[k] += 5.0; }
}
static void tick(F *f) {
  f->ticks++; move_heroes(f); move_foes(f); weapons(f); step_shots(f); collect(f); age_fx(f); levels(f); respawn(f); refill(f);
}
/* FNV over the 32-bit words of the state array, as bench.gd hash_state */
static double st[20000];
static uint32_t hash_state(F *f) {
  int n = 0;
  for (int i = 0; i < f->nh; i++) { st[n++] = f->hx[i]; st[n++] = f->hy[i]; st[n++] = f->hhp[i]; st[n++] = f->hxp[i]; st[n++] = (double)f->hlevel[i]; }
  for (int i = 0; i < NF; i++) { st[n++] = f->fx[i]; st[n++] = f->fy[i]; st[n++] = f->fhp[i]; }
  st[n++] = f->ns; for (int i = 0; i < f->ns; i++) { st[n++] = f->sx[i]; st[n++] = f->sy[i]; }
  st[n++] = f->nd; for (int i = 0; i < f->nd; i++) { st[n++] = f->dx[i]; st[n++] = f->dy[i]; }
  for (int i = 0; i < NFX; i++) { st[n++] = f->ex[i]; st[n++] = f->ey[i]; st[n++] = f->elife[i]; }
  st[n++] = (double)f->kills; st[n++] = (double)f->downs; st[n++] = (double)f->seed;
  uint32_t h = 2166136261u; const uint32_t *w = (const uint32_t *)st;
  for (int i = 0; i < n * 2; i++) h = (h ^ w[i]) * 16777619u;
  return h;
}
static int cmpd(const void *a, const void *b) { double x = *(const double *)a, y = *(const double *)b; return x < y ? -1 : x > y; }

int main(int argc, char **argv) {
  int warm = argc > 1 ? atoi(argv[1]) : 1000, n = argc > 2 ? atoi(argv[2]) : 10000, reps = argc > 3 ? atoi(argv[3]) : 2;
  LARGE_INTEGER fq; QueryPerformanceFrequency(&fq);
  static F f; double *per = malloc(sizeof(double) * n);
  for (int r = 0; r < reps; r++) for (int nh = 1; nh <= 4; nh += 3) {
    init(&f, nh, 12345u);
    uint32_t hh = 2166136261u, last = 0; double tot = 0;
    for (int t = 1; t <= warm + n; t++) {
      LARGE_INTEGER a, b; QueryPerformanceCounter(&a); tick(&f); QueryPerformanceCounter(&b);
      if (t > warm) { double ms = (double)(b.QuadPart - a.QuadPart) * 1000.0 / fq.QuadPart; per[t - warm - 1] = ms; tot += ms; }
      if (t % 60 == 0) { last = hash_state(&f); hh = (hh ^ last) * 16777619u; }
    }
    qsort(per, n, sizeof(double), cmpd);
    printf("C rep=%d heroes=%d mean_ms=%.4f median=%.4f p95=%.4f worst=%.3f hashes=%x last=%x kills=%lld level=%d\n",
      r, nh, tot / n, per[n / 2], per[(int)(n * 0.95)], per[n - 1], hh, last, (long long)f.kills, f.hlevel[0]);
  }
  return 0;
}
