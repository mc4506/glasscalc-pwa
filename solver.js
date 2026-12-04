/* Glass stress & deflection solver: JavaScript port of solver.py (itself a port of GlassCalc2). */
(function (root) {
'use strict';
// The iOS app mixed ksi Young's modulus with MPa shear modulus G in Imperial mode. Set false to reproduce that.
const CONVERT_G_FOR_IMPERIAL = true;
const MPA_TO_KSI = 0.145038;

const SYSTEMS = {
  metric:   { length: 'mm', pressure: 'kPa', stress: 'MPa', weight: 'kg', E: 70000.0, glass_density: 2.5e-6, interlayer_density: 9.5e-7 },
  imperial: { length: 'in', pressure: 'psf', stress: 'ksi', weight: 'lb', E: 10100.0, glass_density: 0.09031823, interlayer_density: 0.0343209274 },
};
const GLASS_LABELS = {
  metric: ['2.0mm', '2.5mm', '3.0mm', '4.0mm', '6.0mm', '8.0mm', '10.0mm', '12.0mm', '15.0mm', '16.0mm', '19.0mm', '22.0mm', '25.0mm'],
  imperial: ['3/32"', '1/8"', '5/32"', '3/16"', '1/4"', '5/16"', '3/8"', '1/2"', '5/8"', '3/4"', '7/8"', '1"'],
};
const MIN_T = {
  metric: [1.80, 2.16, 2.92, 3.78, 5.56, 7.42, 9.02, 11.91, 14.50, 15.09, 18.26, 21.44, 24.61],
  imperial: [0.085, 0.115, 0.149, 0.18, 0.219, 0.292, 0.355, 0.469, 0.595, 0.719, 0.844, 0.969],
};
const NOM_T = {
  metric: [2.0, 2.5, 3.0, 4.0, 6.0, 8.0, 10.0, 12.0, 15.0, 16.0, 19.0, 22.0, 25.0],
  imperial: [0.09375, 0.125, 0.15625, 0.1875, 0.25, 0.3125, 0.375, 0.5, 0.625, 0.75, 0.875, 1.0],
};
const INTERLAYER_LABELS = { metric: ['0.38mm', '0.76mm', '1.52mm', '2.28mm'], imperial: ['0.015"', '0.030"', '0.060"', '0.090"'] };
const INTERLAYER_T = { metric: [0.38, 0.76, 1.52, 2.28], imperial: [0.015, 0.03, 0.06, 0.09] };
const GLASS_TYPES = ['Annealed', 'Heat Strengthened', 'Fully Tempered'];
const INTERLAYERS = ['Saflex (Clear PVB)', 'Saflex DG (Stiff PVB)', 'SentryGlass Plus', 'SentryGlass Xtra'];
const TEMPS = ['10\u00b0C', '20\u00b0C', '25\u00b0C', '30\u00b0C', '40\u00b0C', '50\u00b0C'];
const DURATIONS = ['3 seconds', '1 minute', '1 hour', '1 day', '1 week', '1 month', '1 year', '10 years'];
const DURATION_S = [3, 60, 3600, 86400, 604800, 2592000, 31536000, 315360000];

// Interlayer shear modulus G (MPa). Rows: 10,20,25,30,40,50 C. Columns: DURATIONS.
const SAFLEX_G = [[52.0, 18.0, 1.8, 0.57, 0.44, 0.38, 0.30, 0.14], [11.0, 2.1, 0.51, 0.37, 0.31, 0.22, 0.02, 0.02],
  [4.2, 0.90, 0.42, 0.31, 0.20, 0.07, 0.02, 0.02], [1.7, 0.58, 0.37, 0.22, 0.05, 0.02, 0.02, 0.02],
  [0.56, 0.39, 0.22, 0.02, 0.02, 0.02, 0.02, 0.02], [0.40, 0.29, 0.02, 0.02, 0.02, 0.02, 0.02, 0.02]];
// Saflex DG: typo fixed in row 5; the missing 8th value in row 6 is assumed to repeat 0.24 (check your source data).
const SAFLEX_DG_G = [[576, 566, 422, 259, 163, 97, 27, 5.4], [335, 185, 31, 4.1, 1.2, 0.69, 0.41, 0.39],
  [163, 46, 3.5, 0.67, 0.44, 0.40, 0.38, 0.29], [46, 6.3, 0.72, 0.40, 0.37, 0.37, 0.37, 0.37],
  [1.8, 0.56, 0.39, 0.31, 0.30, 0.30, 0.30, 0.30], [0.47, 0.39, 0.26, 0.24, 0.24, 0.24, 0.24, 0.24]];
const SGP_G = [[236.0, 225.0, 206, 190, 180, 171, 161, 153], [211, 195, 169, 146, 127, 112, 96.5, 86.6],
  [167, 142, 101, 80.5, 55.1, 42.4, 32.1, 24.3], [141, 110, 59.5, 49.7, 22.5, 11.6, 6.8, 5.31],
  [63.0, 30.7, 9.28, 4.54, 3.66, 3.29, 3.1, 2.95], [26.4, 11.3, 4.20, 2.82, 2.42, 2.18, 2.0, 2.0]];
const SGX_G = [[179.0, 170.0, 120.0, 67.2, 42.6, 34.1, 22.6, 16.5], [155.0, 125.0, 80.1, 39.9, 26.9, 18.4, 11.1, 6.69],
  [136, 97.9, 37.2, 18.6, 14.2, 10.5, 5.61, 3.31], [101.0, 80.1, 26.0, 8.97, 6.18, 5.17, 3.07, 1.98],
  [46.3, 27.0, 5.20, 1.86, 1.39, 1.11, 0.70, 0.47], [12.7, 3.89, 1.70, 1.05, 0.74, 0.54, 0.43, 0.23]];
const G_TABLES = [SAFLEX_G, SAFLEX_DG_G, SGP_G, SGX_G];

const PB_FACTORS = [[0.679, 0.786, 0.839, 0.893, 0.929, 0.964, 0.982, 1.0],
  [0.839, 0.893, 0.920, 0.946, 0.964, 0.973, 0.991, 1.0], [0.911, 0.938, 0.955, 0.969, 0.978, 0.987, 0.996, 1.0]];
const SIGMA_BASE = [23.3, 46.6, 93.1]; // MPa
const LD_N = [16.0, 31.7, 47.5];

function effPair(t1, t2, tInt, a, itype, dur, temp, E, gscale) {
  const G = G_TABLES[itype][temp][dur] * gscale;
  const hs = 0.5 * (t1 + t2) + tInt;
  const hs1 = t1 * hs / (t1 + t2), hs2 = t2 * hs / (t1 + t2);
  const I = t1 * hs2 ** 2 + t2 * hs1 ** 2;
  const tau = 1 / (1 + 9.6 * (E * I * tInt / (G * hs * hs * a * a)));
  const d = (t1 ** 3 + t2 ** 3 + 12 * tau * I) ** (1 / 3);
  const s1 = Math.sqrt(d ** 3 / (t1 + 2 * tau * hs2));
  const s2 = Math.sqrt(d ** 3 / (t2 + 2 * tau * hs1));
  return [d, Math.min(s1, s2)];
}

// tarr = [min thickness of each ply..., sum of nominal thicknesses]
function effectiveThickness(tarr, itype, tInt, a, dur, temp, E, gscale) {
  const n = tarr.length;
  if (n === 2) return [tarr[0], tarr[0]];
  const td = tarr.slice(), ts = tarr.slice();
  let d = 0, s = 0;
  for (let i = 0; i < n - 2; i++) {
    d = effPair(td[i], td[i + 1], tInt, a, itype, dur, temp, E, gscale)[0];
    s = effPair(ts[i], ts[i + 1], tInt, a, itype, dur, temp, E, gscale)[1];
    td[i + 1] = d; ts[i + 1] = s;
  }
  return [d, s];
}

function ssssUdl(width, length, nu) {
  const a = Math.min(width, length), b = Math.max(width, length);
  let alpha = 0, betaX = 0;
  const x = a / 2;
  for (let i = 0; i < 6; i++) {
    const m = 2 * i + 1;
    const am = m * Math.PI * (b / a) / 2;
    const A = -2 * (am * Math.tanh(am) + 2) / (Math.PI ** 5 * m ** 5 * Math.cosh(am));
    const B = 2 / (Math.PI ** 5 * m ** 5 * Math.cosh(am));
    betaX += m ** 2 * (2 * nu * B - (1 - nu) * A) * Math.sin(m * Math.PI * x / a);
    alpha += (-1) ** ((m - 1) / 2) / m ** 5 * (am * Math.tanh(am) + 2) / (2 * Math.cosh(am));
  }
  return [5 / 384 - 4 / Math.PI ** 5 * alpha, 0.125 - Math.PI ** 2 * betaX];
}

function ssffUdl(width, length, nu) {
  const a = length, b = width; // a = free-edge span, b = supported edges
  let omega = 0, betaX = 0;
  const x = a / 2, y = b / 2;
  for (let i = 0; i < 6; i++) {
    const m = 2 * i + 1;
    const al = m * Math.PI * b / 2 / a;
    const den = (3 + nu) * (1 - nu) * Math.sinh(al) * Math.cosh(al) - (1 - nu) ** 2 * al;
    const k = 4 / m ** 5 / Math.PI ** 5;
    const Am = k * (nu * (1 + nu) * Math.sinh(al) - nu * (1 - nu) * al * Math.cosh(al)) / den;
    const Bm = k * nu * (1 - nu) * Math.sinh(al) / den;
    const u = m * Math.PI * y / a;
    omega += (k + Am * Math.cosh(u) + Bm * u * Math.sinh(u)) * Math.sin(m * Math.PI * x / a);
    betaX += m ** 2 * (((nu - 1) * Am + 2 * nu * Bm) * Math.cosh(u) + (nu - 1) * Bm * u * Math.sinh(u) - k) * Math.sin(m * Math.PI * x / a);
  }
  return [omega, -betaX * Math.PI ** 2];
}

function allowableStress(gtype, pb, durationS) {
  const ld = (1 / (durationS / 3) ** (7 / LD_N[gtype])) ** (1 / 7);
  return SIGMA_BASE[gtype] * PB_FACTORS[gtype][pb - 1] * ld;
}

function thicknessArray(lite, system) {
  const idx = lite.thickness.slice(0, Number(lite.plies));
  return idx.map(k => MIN_T[system][k]).concat([idx.reduce((s, k) => s + NOM_T[system][k], 0)]);
}

function config() {
  return { glass_labels: GLASS_LABELS, interlayer_labels: INTERLAYER_LABELS, glass_types: GLASS_TYPES,
           interlayers: INTERLAYERS, temps: TEMPS, durations: DURATIONS, units: SYSTEMS };
}

function solve(p) {
  const system = p.unit, cs = Number(p.case);
  const sysd = SYSTEMS[system];
  const w = Number(p.width), l = Number(p.length), press = Number(p.pressure);
  if (![w, l, press].every(v => v > 0)) throw new Error('Width, length and pressure must be greater than zero.');
  const nu = Number(p.poisson ?? 23) / 100;
  const pb = Number(p.pb ?? 8), dur = Number(p.duration ?? 0), temp = Number(p.temperature ?? 5);
  if (!(pb >= 1 && pb <= 8 && nu >= 0.195 && nu <= 0.305)) throw new Error("Probability of breakage must be 1-8 and Poisson's ratio 0.20-0.30.");
  const igu = Boolean(p.igu) && cs !== 2;
  const iguType = Number(p.igu_type ?? 0);
  const n = !igu ? 1 : (iguType === 1 ? 3 : 2);
  const lites = p.lites.slice(0, n);

  const E = sysd.E;
  const gscale = (system === 'imperial' && CONVERT_G_FOR_IMPERIAL) ? MPA_TO_KSI : 1.0;
  const pr = system === 'metric' ? press / 1000 : press * 6.9444445923245e-6; // kPa->MPa, psf->ksi

  let a, alpha, beta;
  if (cs === 0) { a = Math.min(w, l); [alpha, beta] = ssssUdl(w, l, nu); }
  else if (cs === 1) { a = l; [alpha, beta] = ssffUdl(w, l, nu); }
  else { a = l; alpha = 0.125; beta = 0.5; }

  const tarrs = [], effs = [];
  for (const L of lites) {
    const ta = thicknessArray(L, system);
    const tInt = INTERLAYER_T[system][Number(L.interlayer_thickness)];
    effs.push(effectiveThickness(ta, Number(L.interlayer_type), tInt, a, dur, temp, E, gscale));
    tarrs.push([ta, tInt]);
  }
  const cubes = effs.map(([d]) => d ** 3);
  const total = cubes.reduce((s, c) => s + c, 0);
  const lsf = igu ? cubes.map(c => c / total) : [1.0];

  const flex = t => E * t ** 3 / (12 * (1 - nu ** 2));
  const omegas = effs.map(([d], i) => alpha * pr * lsf[i] * a ** 4 / flex(d));
  const sigmas = effs.map(([, s], i) => beta * pr * lsf[i] * a ** 2 * 6 / s ** 2);
  let allow = Math.min(...lites.map(L => allowableStress(Number(L.glass_type), pb, DURATION_S[dur])));
  if (system === 'imperial') allow *= MPA_TO_KSI;

  const weight = tarrs.reduce((s, [ta, ti]) =>
    s + w * l * (ta[ta.length - 1] * sysd.glass_density + (ta.length - 2) * ti * sysd.interlayer_density), 0);
  const omega = Math.max(...omegas);
  return {
    case: cs, igu, units: sysd,
    lites: tarrs.map(([ta], i) => ({ laminated: ta.length > 2, t_defl: effs[i][0], t_stress: effs[i][1], lsf: lsf[i] })),
    weight, deflection: omega, ratio: Math.round(a / omega), stress: Math.max(...sigmas), allowable: allow,
  };
}

const api = { config, solve };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.GlassSolver = api;
})(typeof self !== 'undefined' ? self : this);
