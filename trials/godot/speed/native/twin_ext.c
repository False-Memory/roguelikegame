/* Mistbound speed trial: minimal GDExtension in plain C (no godot-cpp), against the header Godot 4.8 dumps itself.
   One class TwinNative (abstract, extends RefCounted) with one static method:
     TwinNative.run(op: int, arrs: Array, sc: PackedFloat64Array) -> void
   op 1 = move_foes (chase, push apart through the grid, contact), op 2 = step_shots (move shots, hits, damage).
   The arrays are owned by GDScript (members of fight_native.gd); C writes into them in place.
   Same arithmetic in the same order as proj/fight_soa.gd. Build: see build_ext.bat. */
#include <math.h>
#include <stdint.h>
#include <string.h>
#include "gdextension_interface.h"   /* written by Godot itself; build_ext.bat makes it in trials/godot/out/speed/api/ */

#define NFX 400
#define DROP_CAP 600
#define CELL 48.0
#define MARGIN 12.0
#define DT (1.0 / 60.0)

static GDExtensionInterfaceArrayOperatorIndex array_index;
static GDExtensionInterfacePackedFloat64ArrayOperatorIndex f64_index;
static GDExtensionInterfacePackedInt32ArrayOperatorIndex i32_index;
static GDExtensionVariantGetInternalPtrFunc get_array_ptr, get_f64_ptr, get_i32_ptr, get_int_ptr;
static GDExtensionInterfaceVariantGetType variant_get_type;
static GDExtensionInterfacePrintError print_error;

typedef struct {
  int nh, nf;
  double *hx, *hy, *hhp, *hgrace, *fx, *fy, *fr, *fhp, *fspeed, *fdmg, *sx, *sy, *svx, *svy, *slife, *sr, *sdmg;
  double *dx, *dy, *dval, *ex, *ey, *evx, *evy, *elife;
  int32_t *fdead, *fsep_k, *fsep_n, *head, *next, *items, *near_, *spierce, *slast, *sowner;
  int ns, nd, fx_next, sep_base, sep_n, sep_count; uint32_t seed; int64_t kills, downs; double sep_max_r;
} K;

static double rnd(K *f) { f->seed = f->seed * 1664525u + 1013904223u; return (double)f->seed / 4294967296.0; }
static int fl(double v) { return (int)floor(v); }
static int key(double x, double y) { return (fl(x / CELL) & 63) * 64 + (fl(y / CELL) & 63); }
static void put(K *f, int slot, int k) { f->next[slot] = f->head[k]; f->head[k] = slot; f->fsep_k[f->items[slot]] = k; }
static void move(K *f, int oi, int k) {
  int slot = f->fsep_n[oi] - f->sep_base;
  int j = f->head[f->fsep_k[oi]];
  if (j == slot) f->head[f->fsep_k[oi]] = f->next[slot];
  else { while (j >= 0 && f->next[j] != slot) j = f->next[j]; if (j >= 0) f->next[j] = f->next[slot]; }
  put(f, slot, k);
}
static void pair(K *f, int ei, int oi) {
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
static void separate(K *f, int ei) {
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
static void move_foes(K *f) {
  for (int i = 0; i < 4096; i++) f->head[i] = -1;
  f->sep_base = f->sep_n + 1; f->sep_count = 0; f->sep_max_r = 0.0;
  for (int i = 0; i < f->nf; i++) {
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
static void damage(K *f, int i, double n) {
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
static void step_shots(K *f) {
  for (int s = 0; s < f->ns; s++) {
    f->slife[s] -= DT;
    if (f->slife[s] <= 0.0) continue;
    f->sx[s] += f->svx[s] * DT; f->sy[s] += f->svy[s] * DT;
    double px = f->sx[s], py = f->sy[s], pr = f->sr[s];
    for (int i = 0; i < f->nf; i++) {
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

/* ---- glue: fetch data pointers from the GDScript-owned arrays ---- */
static double *F64(void *arr, int i) {
  GDExtensionVariantPtr v = array_index(arr, i);
  void *pa = get_f64_ptr(v);
  return f64_index(pa, 0);
}
static int32_t *I32(void *arr, int i) {
  GDExtensionVariantPtr v = array_index(arr, i);
  void *pa = get_i32_ptr(v);
  return i32_index(pa, 0);
}
static void run(int64_t op, void *arr, void *scp) {
  K f;
  double *sc = f64_index(scp, 0);
  f.nh = (int)sc[0]; f.ns = (int)sc[1]; f.nd = (int)sc[2]; f.fx_next = (int)sc[3]; f.seed = (uint32_t)sc[4];
  f.kills = (int64_t)sc[5]; f.downs = (int64_t)sc[6]; f.sep_base = (int)sc[7]; f.sep_n = (int)sc[8]; f.sep_count = (int)sc[9];
  f.sep_max_r = sc[10]; f.nf = (int)sc[11];
  double **d[] = {&f.hx, &f.hy, &f.hhp, &f.hgrace, &f.fx, &f.fy, &f.fr, &f.fhp, &f.fspeed, &f.fdmg, &f.sx, &f.sy, &f.svx, &f.svy,
                  &f.slife, &f.sr, &f.sdmg, &f.dx, &f.dy, &f.dval, &f.ex, &f.ey, &f.evx, &f.evy, &f.elife};
  int32_t **in[] = {&f.fdead, &f.fsep_k, &f.fsep_n, &f.head, &f.next, &f.items, &f.near_, &f.spierce, &f.slast, &f.sowner};
  for (int i = 0; i < 25; i++) *d[i] = F64(arr, i);
  for (int i = 0; i < 10; i++) *in[i] = I32(arr, 25 + i);
  if (op == 1) move_foes(&f);
  else if (op == 2) step_shots(&f);
  sc[1] = f.ns; sc[2] = f.nd; sc[3] = f.fx_next; sc[4] = (double)f.seed; sc[5] = (double)f.kills; sc[6] = (double)f.downs;
  sc[7] = f.sep_base; sc[8] = f.sep_n; sc[9] = f.sep_count; sc[10] = f.sep_max_r;
}

static void m_call(void *ud, GDExtensionClassInstancePtr inst, const GDExtensionConstVariantPtr *args, GDExtensionInt argc,
                   GDExtensionVariantPtr ret, GDExtensionCallError *err) {
  (void)ud; (void)inst; (void)ret;
  if (argc != 3 || variant_get_type(args[0]) != GDEXTENSION_VARIANT_TYPE_INT || variant_get_type(args[1]) != GDEXTENSION_VARIANT_TYPE_ARRAY ||
      variant_get_type(args[2]) != GDEXTENSION_VARIANT_TYPE_PACKED_FLOAT64_ARRAY) {
    err->error = GDEXTENSION_CALL_ERROR_INVALID_ARGUMENT; err->argument = 0; err->expected = 3; return;
  }
  err->error = GDEXTENSION_CALL_OK;
  run(*(int64_t *)get_int_ptr((GDExtensionVariantPtr)args[0]), get_array_ptr((GDExtensionVariantPtr)args[1]), get_f64_ptr((GDExtensionVariantPtr)args[2]));
}
static void m_ptrcall(void *ud, GDExtensionClassInstancePtr inst, const GDExtensionConstTypePtr *args, GDExtensionTypePtr ret) {
  (void)ud; (void)inst; (void)ret;
  run(*(const int64_t *)args[0], (void *)args[1], (void *)args[2]);
}
static void free_instance(void *ud, GDExtensionClassInstancePtr p) { (void)ud; (void)p; }

static GDExtensionInterfaceGetProcAddress gpa;
static GDExtensionClassLibraryPtr lib;
static uint64_t sn_class, sn_parent, sn_method, sn_a0, sn_a1, sn_a2, sn_empty, s_empty;

static void initialize(void *ud, GDExtensionInitializationLevel level) {
  (void)ud;
  if (level != GDEXTENSION_INITIALIZATION_SCENE) return;
  GDExtensionInterfaceStringNameNewWithLatin1Chars sn_new = (GDExtensionInterfaceStringNameNewWithLatin1Chars)(void *)gpa("string_name_new_with_latin1_chars");
  GDExtensionInterfaceStringNewWithLatin1Chars s_new = (GDExtensionInterfaceStringNewWithLatin1Chars)(void *)gpa("string_new_with_latin1_chars");
  GDExtensionInterfaceClassdbRegisterExtensionClass6 reg = (GDExtensionInterfaceClassdbRegisterExtensionClass6)(void *)gpa("classdb_register_extension_class6");
  GDExtensionInterfaceClassdbRegisterExtensionClassMethod reg_m = (GDExtensionInterfaceClassdbRegisterExtensionClassMethod)(void *)gpa("classdb_register_extension_class_method");
  sn_new(&sn_class, "TwinNative", 1); sn_new(&sn_parent, "RefCounted", 1); sn_new(&sn_method, "run", 1);
  sn_new(&sn_a0, "op", 1); sn_new(&sn_a1, "arrs", 1); sn_new(&sn_a2, "sc", 1); sn_new(&sn_empty, "", 1); s_new(&s_empty, "");
  GDExtensionClassCreationInfo6 ci; memset(&ci, 0, sizeof ci);
  ci.is_abstract = 1; ci.is_exposed = 1; ci.free_instance_func = free_instance;
  reg(lib, &sn_class, &sn_parent, &ci);
  static GDExtensionPropertyInfo ai[3];
  ai[0] = (GDExtensionPropertyInfo){GDEXTENSION_VARIANT_TYPE_INT, &sn_a0, &sn_empty, 0, &s_empty, 6};
  ai[1] = (GDExtensionPropertyInfo){GDEXTENSION_VARIANT_TYPE_ARRAY, &sn_a1, &sn_empty, 0, &s_empty, 6};
  ai[2] = (GDExtensionPropertyInfo){GDEXTENSION_VARIANT_TYPE_PACKED_FLOAT64_ARRAY, &sn_a2, &sn_empty, 0, &s_empty, 6};
  static GDExtensionClassMethodArgumentMetadata am[3] = {GDEXTENSION_METHOD_ARGUMENT_METADATA_INT_IS_INT64, 0, 0};
  GDExtensionClassMethodInfo mi; memset(&mi, 0, sizeof mi);
  mi.name = &sn_method; mi.call_func = m_call; mi.ptrcall_func = m_ptrcall;
  mi.method_flags = GDEXTENSION_METHOD_FLAG_NORMAL | GDEXTENSION_METHOD_FLAG_STATIC;
  mi.argument_count = 3; mi.arguments_info = ai; mi.arguments_metadata = am;
  reg_m(lib, &sn_class, &mi);
}
static void deinitialize(void *ud, GDExtensionInitializationLevel level) {
  (void)ud;
  if (level != GDEXTENSION_INITIALIZATION_SCENE) return;
  GDExtensionInterfaceClassdbUnregisterExtensionClass unreg = (GDExtensionInterfaceClassdbUnregisterExtensionClass)(void *)gpa("classdb_unregister_extension_class");
  unreg(lib, &sn_class);
}

__declspec(dllexport) GDExtensionBool twin_init(GDExtensionInterfaceGetProcAddress p_gpa, GDExtensionClassLibraryPtr p_lib, GDExtensionInitialization *r) {
  gpa = p_gpa; lib = p_lib;
  array_index = (GDExtensionInterfaceArrayOperatorIndex)(void *)gpa("array_operator_index");
  f64_index = (GDExtensionInterfacePackedFloat64ArrayOperatorIndex)(void *)gpa("packed_float64_array_operator_index");
  i32_index = (GDExtensionInterfacePackedInt32ArrayOperatorIndex)(void *)gpa("packed_int32_array_operator_index");
  variant_get_type = (GDExtensionInterfaceVariantGetType)(void *)gpa("variant_get_type");
  print_error = (GDExtensionInterfacePrintError)(void *)gpa("print_error");
  GDExtensionInterfaceGetVariantGetInternalPtrFunc gip = (GDExtensionInterfaceGetVariantGetInternalPtrFunc)(void *)gpa("variant_get_ptr_internal_getter");
  if (!array_index || !f64_index || !i32_index || !gip) return 0;
  get_array_ptr = gip(GDEXTENSION_VARIANT_TYPE_ARRAY);
  get_f64_ptr = gip(GDEXTENSION_VARIANT_TYPE_PACKED_FLOAT64_ARRAY);
  get_i32_ptr = gip(GDEXTENSION_VARIANT_TYPE_PACKED_INT32_ARRAY);
  get_int_ptr = gip(GDEXTENSION_VARIANT_TYPE_INT);
  r->minimum_initialization_level = GDEXTENSION_INITIALIZATION_SCENE;
  r->userdata = 0; r->initialize = initialize; r->deinitialize = deinitialize;
  return 1;
}
