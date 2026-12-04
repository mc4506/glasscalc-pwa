const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const S = {
  unit: 'metric', case: 0, igu: false, iguType: 0,
  lites: [0, 1, 2].map(() => ({ plies: 1, thickness: [4, 4, 4], glass_type: 0, interlayer_type: 2, interlayer_thickness: 2 })),
};
let cfg;

// <option>s for a list; the option value is index + base
const opts = (arr, sel, base = 0) =>
  arr.map((t, i) => `<option value="${i + base}"${i + base === sel ? ' selected' : ''}>${t}</option>`).join('');

cfg = GlassSolver.config();
init();

function init() {
  $('#temp').innerHTML = opts(cfg.temps, 5);
  $('#pb').innerHTML = opts([1, 2, 3, 4, 5, 6, 7, 8].map(n => `${n}/1000`), 8, 1);
  $('#poisson').innerHTML = opts([...Array(11)].map((_, i) => (0.20 + i / 100).toFixed(2)), 23, 20);
  $('#duration').innerHTML = opts(cfg.durations, 0);
  $('#form').addEventListener('change', onChange);
  $('#form').addEventListener('submit', onSubmit);
  relabel(); renderLites();
}

function onChange(e) {
  const t = e.target;
  if (t.name === 'unit') {
    S.unit = t.value;
    const max = cfg.glass_labels[S.unit].length - 1;     // keep thickness picks within the shorter imperial list
    S.lites.forEach(L => { L.thickness = L.thickness.map(i => Math.min(i, max)); });
    relabel(); renderLites();
  } else if (t.name === 'case') {
    S.case = +t.value; relabel(); renderLites();
  } else if (t.id === 'igu') {
    S.igu = t.checked; relabel(); renderLites();
  } else if (t.name === 'igu_type') {
    S.iguType = +t.value; relabel(); renderLites();
  }
}

function relabel() {
  const u = cfg.units[S.unit];
  $('#u-pressure').textContent = u.pressure;
  $$('.u-len').forEach(el => el.textContent = u.length);
  $('#l-width').textContent = S.case === 0 ? 'Width' : 'Supported side';
  $('#l-length').textContent = S.case === 0 ? 'Length' : 'Unsupported side';
  $('#iguBox').hidden = S.case === 2;                    // cantilever is always monolithic/laminated
  const igu = S.igu && S.case !== 2;
  $('#iguType').hidden = !igu;
  const g = !igu ? 'monolithic' : S.iguType === 1 ? 'tgu' : 'dgu';
  const c = ['ssss', 'ssff', 'cantilever'][S.case];
  $('#img-glass').src = `img/${g}.png`;
  $('#img-glass').alt = { monolithic: 'Single lite of glass', dgu: 'Double insulated glass unit', tgu: 'Triple insulated glass unit' }[g];
  $('#img-case').src = `img/${c}.png`;
  $('#img-case').alt = ['Plate supported on all four sides', 'Plate supported on two opposite sides', 'Plate fixed along one edge'][S.case];
}

function renderLites() {
  const igu = S.igu && S.case !== 2;
  const n = !igu ? 1 : S.iguType === 1 ? 3 : 2;
  $('#lites').innerHTML = S.lites.slice(0, n).map((L, i) => {
    const thk = [...Array(L.plies)].map((_, j) =>
      `<label class="row">Thickness${L.plies > 1 ? ' ' + (j + 1) : ''}
         <select data-k="thickness" data-j="${j}">${opts(cfg.glass_labels[S.unit], L.thickness[j])}</select></label>`).join('');
    const lam = L.plies > 1 ? `
      <label class="row">Interlayer <select data-k="interlayer_type">${opts(cfg.interlayers, L.interlayer_type)}</select></label>
      <label class="row">Interlayer thickness <select data-k="interlayer_thickness">${opts(cfg.interlayer_labels[S.unit], L.interlayer_thickness)}</select></label>` : '';
    return `<fieldset class="lite" data-i="${i}"><legend>${n > 1 ? 'Lite ' + (i + 1) : 'Glass'}</legend>
      <label class="row">Plies of glass <select data-k="plies">${opts(['1', '2', '3'], L.plies, 1)}</select></label>
      ${thk}${lam}
      <label class="row">Glass type <select data-k="glass_type">${opts(cfg.glass_types, L.glass_type)}</select></label>
    </fieldset>`;
  }).join('');
  $('#tempRow').hidden = !S.lites.slice(0, n).some(L => L.plies > 1);
}

$('#lites').addEventListener('change', e => {
  const k = e.target.dataset.k;
  if (!k) return;
  const L = S.lites[+e.target.closest('.lite').dataset.i];
  if (k === 'thickness') L.thickness[+e.target.dataset.j] = +e.target.value;
  else L[k] = +e.target.value;
  if (k === 'plies') renderLites();
});

async function onSubmit(e) {
  e.preventDefault();
  const err = $('#error');
  err.hidden = true;
  const num = id => parseFloat($('#' + id).value);
  if (![num('pressure'), num('width'), num('length')].every(v => v > 0)) {
    err.textContent = 'Enter a pressure, width and length greater than zero.';
    err.hidden = false;
    return;
  }
  const body = {
    unit: S.unit, case: S.case, pressure: num('pressure'), width: num('width'), length: num('length'),
    pb: +$('#pb').value, poisson: +$('#poisson').value, duration: +$('#duration').value,
    temperature: +$('#temp').value, igu: S.igu, igu_type: S.iguType, lites: S.lites,
  };
  try {
    showResults(GlassSolver.solve(body), body);
  } catch (ex) {
    err.textContent = ex.message || 'Could not solve. Check your inputs.';
    err.hidden = false;
  }
}

const CASES = ['Four sides simply supported', 'Two sides simply supported', 'Cantilever'];

function showResults(r, b) {
  const u = r.units, nl = r.lites.length;
  const row = (k, v, cls = '') => `<div class="r ${cls}"><dt>${k}</dt><dd>${v}</dd></div>`;
  const ratio = r.stress / r.allowable, pct = Math.round(ratio * 100), pass = ratio <= 1;
  const status = `<div class="status ${pass ? 'pass' : 'fail'}" role="status"><span>${pass ? 'Pass' : 'Fail'}</span>
    <small>Max surface stress is ${pct}% of the allowable stress${pass ? '.' : ', which exceeds it.'}</small></div>`;

  const T = cfg.glass_labels[b.unit], IT = cfg.interlayer_labels[b.unit];
  const used = b.lites.slice(0, nl);
  const liteInputs = used.map((L, i) => row(nl > 1 ? `Lite ${i + 1}` : 'Glass',
    `${L.plies} ${L.plies > 1 ? 'plies' : 'ply'}: ${L.thickness.slice(0, L.plies).map(j => T[j]).join(' + ')}` +
    `${L.plies > 1 ? `, ${cfg.interlayers[L.interlayer_type]} ${IT[L.interlayer_thickness]}` : ''}, ${cfg.glass_types[L.glass_type]}`)).join('');
  const inputs = `<div class="report-only"><h2>Inputs</h2><dl>
    ${row('Support condition', CASES[b.case])}
    ${row('Units', b.unit === 'metric' ? 'Metric' : 'Imperial')}
    ${row('Uniform pressure', `${b.pressure} ${u.pressure}`)}
    ${row(b.case === 0 ? 'Width' : 'Supported side', `${b.width} ${u.length}`)}
    ${row(b.case === 0 ? 'Length' : 'Unsupported side', `${b.length} ${u.length}`)}
    ${row('Probability of breakage', `${b.pb}/1000`)}
    ${row("Poisson's ratio", (b.poisson / 100).toFixed(2))}
    ${row('Load duration', cfg.durations[b.duration])}
    ${used.some(L => L.plies > 1) ? row('Interlayer temperature', cfg.temps[b.temperature]) : ''}
    ${b.case !== 2 ? row('Insulated glass unit', r.igu ? (b.igu_type === 1 ? 'Triple' : 'Double') : 'No') : ''}
    ${liteInputs}</dl></div>`;

  const lites = r.lites.map((L, i) => `<h2>${nl > 1 ? 'Lite ' + (i + 1) : 'Glass'}</h2><dl>
    ${L.laminated
      ? row('Effective thickness, deflection', `${L.t_defl.toFixed(2)} ${u.length}`) + row('Effective thickness, stress', `${L.t_stress.toFixed(2)} ${u.length}`)
      : row('Minimum thickness', `${L.t_defl.toFixed(2)} ${u.length}`)}
    ${r.igu ? row('Load share factor', L.lsf.toFixed(2)) : ''}</dl>`).join('');

  $('#results').innerHTML = `
    <div class="report-only"><p class="meta">Glass calculation, ${new Date().toLocaleString()}</p>
      <div class="report-graphics"><img src="${$('#img-glass').getAttribute('src')}" alt=""><img src="${$('#img-case').getAttribute('src')}" alt=""></div></div>
    ${status}${inputs}${lites}<h2>Results</h2><dl>
    ${row('Glass weight', `${r.weight.toFixed(3)} ${u.weight}`)}
    ${row(r.case === 2 ? 'Tip deflection' : 'Max glass deflection', `${r.deflection.toFixed(3)} ${u.length}`, 'big')}
    ${row(r.case === 0 ? 'Short span to deflection ratio' : 'Unsupported span to deflection ratio', `L/${r.ratio}`)}
    ${row('Max surface stress', `${r.stress.toFixed(2)} ${u.stress}`, 'big')}
    ${row('Allowable surface stress', `${r.allowable.toFixed(2)} ${u.stress}`)}</dl>
    <button type="button" id="print" class="ghost">Print or save as PDF</button>
    <p class="hint">Computer: choose “Save as PDF” as the destination. iPhone: pinch outward on the print preview, then tap Share.</p>
    <p class="report-only note">Preliminary design check only. Not for final or critical design; see ASTM E1300-16.</p>`;
}

$('#results').addEventListener('click', e => {
  if (e.target.id !== 'print') return;
  const t = document.title;
  document.title = 'Glass calculation';          // becomes the suggested PDF file name
  window.print();
  document.title = t;
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
