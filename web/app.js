{
const LS = 'capsula.datos', OWN = 'capsula.dueno';
const native = window.Android || null;
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const nf = (n) => String(Math.round(n * 10) / 10);
const day = (k) => { const d = Core.parse(k); return `${d.getDate()} de ${MES[d.getMonth()]}`; };
const short = (k) => { const d = Core.parse(k); return `${d.getDate()} ${MES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`; };
const today = () => Core.key(new Date());

let doc = load(), broken = false;
let ui = { tab: 'hoy', month: today().slice(0, 7), pick: null, dose: null, msg: '', form: null, wipe: false, push: false, seen: today() };
const setup = { kg: '', per: '120', goal: '', unit: 'mg', dose: '', days: '0' };

function load() {
  const raw = localStorage.getItem(LS);
  if (!raw) return Core.empty();
  let d = null; try { d = Core.clean(JSON.parse(raw)); } catch {}
  if (!d) { try { localStorage.setItem(LS + '.dañado', raw); } catch {} return Core.empty(); }
  return d;
}
function store(d) {
  doc = d = Core.clean(d) || d; // mismo orden interno siempre: así la comparación con la nube es exacta
  try { localStorage.setItem(LS, JSON.stringify(d)); broken = false; } catch { broken = true; }
  remind();
}
const edit = (d) => { store(d); render(); Sync.run(); };
// Siempre posterior a la edición anterior, aunque el reloj del dispositivo se haya atrasado.
const stamp = (old) => Math.max(Date.now(), (old ? old.t : 0) + 1, doc.wipe + 1);
const mark = (k, mg) => edit({ ...doc, log: { ...doc.log, [k]: { mg, t: stamp(doc.log[k]) } } });
const setCfg = (o) => edit({ ...doc, cfg: { ...doc.cfg, ...o, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', t: stamp(doc.cfg) } });

function remind() {
  if (!native) return;
  const c = doc.cfg;
  native.setReminder(JSON.stringify(c ? { on: c.mode !== 'no', alarm: c.mode === 'alarma', time: c.time, discreet: c.discreet, done: Core.status(doc, today()) !== 'none' ? today() : '' } : { on: false }));
}
// Dosis marcadas desde la alarma o la notificación, con la app cerrada.
function inbox() {
  if (!native || !doc.cfg) return;
  let list = []; try { list = JSON.parse(native.takePending()); } catch {}
  let log = doc.log, n = 0;
  for (const { day: k, t } of list) if (Core.isDay(k) && Core.status(doc, k) === 'none') { log = { ...log, [k]: { mg: doc.cfg.dose, t: Math.max(t, stamp(log[k])) } }; n++; }
  if (n) edit({ ...doc, log });
}

/* ---------- pantallas ---------- */
const step = (act, label) => `<div class="step"><button data-a="${act}" data-v="-5" aria-label="Bajar ${label}">−</button><button data-a="${act}" data-v="5" aria-label="Subir ${label}">+</button></div>`;

function vHoy() {
  const t = today(), c = doc.cfg, s = Core.stats(doc, t), st = Core.status(doc, t), d = new Date(), gap = Core.unmarked(doc, t);
  const dose = ui.dose ?? c.dose;
  const title = !s.left ? 'Llegaste a la meta' : st === 'taken' ? 'Listo por hoy' : st === 'missed' ? 'Mañana sigues' : 'Toca la de hoy';
  const next = c.mode === 'no' ? 'Mañana sigues con tu dosis normal.' : `Mañana te aviso a las ${c.time}.`;
  const card = st === 'none'
    ? `<div class="row"><div><b class="fig">${nf(dose)} mg</b><small>Tu dosis de hoy</small></div>${step('today', 'la dosis de hoy')}</div>
       <button class="main" data-a="take">Ya la tomé</button><button class="quiet" data-a="skip">Hoy no la tomé</button>`
    : `<div class="said"><b class="fig">${st === 'taken' ? `Sumaste ${nf(doc.log[t].mg)} mg` : 'Anotado: hoy no la tomaste'}</b>
       <p>${st === 'taken' ? next : 'No tomes doble mañana para compensar. Si tienes dudas, pregúntale a tu dermatólogo.'}</p></div>
       <button class="line" data-a="undo">Deshacer</button>`;
  return `<div class="field"><header><p>${DIA[d.getDay()]} ${day(t)}</p><h1>${title}</h1></header>
    ${s.left ? '' : '<p class="note">Antes de parar o seguir, confírmalo con tu dermatólogo.</p>'}
    <div class="hero"><div class="pill" role="img" aria-label="${s.pct} % del tratamiento completado"><i class="gel" style="height:${s.pct}%"></i><i class="seam"></i><i class="shine"></i><b>${s.pct}<span> %</span></b></div>
    <dl><div><dd class="big">${s.left}</dd><dt>${s.left === 1 ? 'día por delante' : 'días por delante'}</dt></div><div><dd>${nf(s.total)} mg</dd><dt>de ${nf(c.goal)} mg</dt></div><div><dd>${s.end ? short(s.end) : 'Meta lista'}</dd><dt>fin estimado</dt></div></dl></div>
    ${gap ? `<div class="gap"><p>El ${day(gap)} quedó sin marcar</p><div class="two"><button class="line" data-a="gapT" data-v="${gap}">La tomé</button><button class="line" data-a="gapM" data-v="${gap}">La olvidé</button></div></div>` : ''}</div>
    <div class="card">${card}</div>`;
}

function vCal() {
  const [y, m] = ui.month.split('-').map(Number), t = today(), start = doc.cfg.start;
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, n = new Date(y, m, 0).getDate();
  let ok = 0, no = 0, cells = '';
  for (let i = 1; i <= n; i++) {
    const k = `${ui.month}-${String(i).padStart(2, '0')}`, s = Core.status(doc, k), off = s === 'none' && (k > t || k < start);
    if (s === 'taken') ok++; if (s === 'missed') no++;
    const word = { taken: 'tomada', missed: 'olvidada', none: 'sin registro' }[s];
    cells += `<button class="day ${s}${k === t ? ' now' : ''}${k === ui.pick ? ' sel' : ''}"${i === 1 ? ` style="grid-column:${lead + 1}"` : ''} ${off ? 'disabled' : ''} data-a="pick" data-v="${k}" aria-label="${day(k)}, ${word}">${i}</button>`;
  }
  const p = ui.pick, ps = p && Core.status(doc, p);
  return `<div class="row"><h2>${cap(MES[m - 1])} ${y}</h2><div class="step"><button data-a="month" data-v="-1" aria-label="Mes anterior">‹</button><button data-a="month" data-v="1" aria-label="Mes siguiente">›</button></div></div>
    <p class="soft">${ok} ${ok === 1 ? 'tomada' : 'tomadas'}, ${no} ${no === 1 ? 'olvidada' : 'olvidadas'}</p>
    <div class="cal">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => `<span>${x}</span>`).join('')}${cells}</div>
    <div class="key"><span><i class="k1"></i>Tomada</span><span><i class="k2"></i>Olvidada</span><span><i class="k3"></i>Hoy</span></div>
    ${p ? `<div class="pick"><div class="row"><b class="fig">${day(p)}</b>${ps === 'taken' ? `<span>${nf(doc.log[p].mg)} mg</span>` : ''}</div>
      ${ps === 'taken' ? `<div class="row"><span>Dosis de ese día</span>${step('dayDose', 'la dosis de ese día')}</div>` : ''}
      <div class="two"><button class="main sm" data-a="dayT">La tomé</button><button class="line" data-a="dayM">La olvidé</button></div>
      ${ps !== 'none' ? '<button class="quiet" data-a="dayX">Quitar el registro</button>' : ''}</div>`
    : `<p class="soft">¿Algo no coincide? Toca el día y corrígelo.${doc.cfg.prevDays ? ` Lo anterior al ${day(start)} está sumado en Ajustes.` : ''}</p>`}`;
}

function vAv() {
  const s = Core.stats(doc, today()), c = doc.cfg, rows = Core.months(doc).map((x) => ({ name: cap(MES[+x.id.slice(5) - 1]) + (x.id.slice(0, 4) === today().slice(0, 4) ? '' : ' ' + x.id.slice(0, 4)), mg: x.mg }));
  if (c.prevMg) rows.unshift({ name: 'Antes de la app', mg: c.prevMg });
  const top = Math.max(1, ...rows.map((r) => r.mg));
  return `<h2>Llevas ${nf(s.total)} mg de ${nf(c.goal)}</h2>
    <div class="nums"><div><b>${s.taken}</b><small>${s.taken === 1 ? 'día tomado' : 'días tomados'}</small></div><div><b>${s.missed}</b><small>${s.missed === 1 ? 'olvidado' : 'olvidados'}</small></div><div><b>${s.constancy == null ? '–' : s.constancy + ' %'}</b><small>constancia</small></div></div>
    <h3>Miligramos por mes</h3>
    ${rows.length ? rows.map((r) => `<div class="bar"><span>${r.name}</span><i><i style="width:${r.mg / top * 100}%"></i></i><b>${nf(r.mg)} mg</b></div>`).join('') : '<p class="soft">Marca tu primera dosis y aquí verás cuánto sumas cada mes.</p>'}
    <h3>Lo que viene</h3><div>${s.miles.map((x) => `<div class="mile${x.date ? '' : ' got'}"><i></i><b>${x.p === 100 ? 'Meta completa' : x.p + ' %'}</b><span>${x.date ? short(x.date) : 'Logrado'}</span></div>`).join('')}</div>
    <p class="soft">Fechas estimadas con tu dosis actual. Tu dermatólogo decide cuándo terminas.</p>`;
}

const ICON = { alarma: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M3 6l3-3M21 6l-3-3', push: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4' };
const svg = (d) => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const field = (id, label, val, hint, attr = 'type="number" inputmode="decimal" min="0"') => `<div class="inp"><label for="${id}">${label}</label><div><input id="${id}" ${attr} value="${esc(val)}"><small>${hint}</small></div></div>`;

function vCuenta() {
  if (!Sync.ready()) return '<p>Guardado en este dispositivo. La sincronización con tu otro dispositivo todavía no está conectada.</p>';
  if (Sync.email) {
    const w = { sync: 'Guardando en tu cuenta…', ok: 'Guardado aquí y en tu cuenta.', offline: 'Guardado aquí. Se subirá cuando tengas internet.', error: 'Guardado aquí, pero no se pudo subir.', local: 'Guardado en este dispositivo.' }[Sync.info] || '';
    return `<p id="sync">${w}</p><p class="soft">${esc(Sync.email)}</p><div class="two"><button class="line" data-a="syncNow">Sincronizar</button><button class="line" data-a="signOut">Cerrar sesión</button></div>`;
  }
  return `${Sync.info === 'expired' ? '<p>Tu sesión terminó. Entra de nuevo: tus datos siguen aquí.</p>' : '<p>Entra con la misma cuenta en tu celular y tu iPad para ver lo mismo en los dos.</p>'}
    <form id="acc"><div class="inp"><label for="mail">Correo</label><input id="mail" type="email" autocomplete="email" required></div>
    <div class="inp"><label for="pass">Contraseña</label><input id="pass" type="password" autocomplete="current-password" minlength="8" required></div>
    <button class="main sm" type="submit">Entrar</button><button class="line" type="button" data-a="signUp">Crear cuenta</button><button class="quiet" type="button" data-a="recover">Olvidé mi contraseña</button></form>`;
}
function vPush() {
  if (native) return doc.cfg.mode === 'no' || native.canRemind() ? '' : '<div class="pick"><p>Android está bloqueando el recordatorio.</p><button class="main sm" data-a="perm">Dar permiso</button></div>';
  if (doc.cfg.mode !== 'push') return doc.cfg.mode === 'alarma' ? '<p class="soft">La alarma suena en tu Android, no en este dispositivo.</p>' : '';
  if (!CONFIG.vapid || !Sync.ready()) return '<p class="soft">Las notificaciones en este dispositivo todavía no están conectadas.</p>';
  if (!('PushManager' in window)) return '<p class="soft">Para recibir avisos en el iPad: toca Compartir, luego «Agregar a inicio», y abre la app desde ahí.</p>';
  if (!Sync.email) return '<p class="soft">Entra a tu cuenta para recibir avisos en este dispositivo.</p>';
  return `<button class="line" data-a="${ui.push ? 'pushOff' : 'pushOn'}">${ui.push ? 'Quitar avisos de este dispositivo' : 'Activar avisos en este dispositivo'}</button>`;
}
function vAj() {
  const c = doc.cfg, opt = (id, name, text) => `<button class="opt" aria-pressed="${c.mode === id}" data-a="mode" data-v="${id}">${svg(ICON[id])}<b>${name}</b><span>${text}</span></button>`;
  return `<h2>Recordatorio</h2>
    <div class="row"><label for="hora"><b>Todos los días a las</b></label><input id="hora" type="time" value="${c.time}" required></div>
    <div class="opts">${opt('alarma', 'Alarma', 'Suena en tu Android hasta que la apagues.')}${opt('push', 'Notificación', 'Un aviso breve en tu Android y tu iPad.')}</div>
    <button class="quiet" data-a="mode" data-v="no" aria-pressed="${c.mode === 'no'}">${c.mode === 'no' ? 'Sin recordatorio' : 'Quitar el recordatorio'}</button>
    ${vPush()}
    <button class="sw" role="switch" aria-checked="${c.discreet}" data-a="discreet"><span><b>Aviso discreto</b><small>Dirá: «${c.discreet ? 'Es hora de tu cápsula' : 'Toma tu isotretinoína'}»</small></span><i></i></button>
    <h3>Mi tratamiento</h3>
    <div class="row"><div><b>Dosis diaria: ${nf(c.dose)} mg</b><small>Cambia desde hoy, no lo anterior</small></div>${step('dose', 'la dosis diaria')}</div>
    ${field('kg', 'Peso', c.kg || '', 'kg')}
    ${field('goal', 'Meta total', c.goal, c.per ? `mg, a ${c.per} por kilo` : 'mg')}
    ${c.kg ? `<p class="soft">${rangeText(c.kg)} Tu dosis la decide tu dermatólogo.</p>` : ''}
    ${field('prevDays', 'Días tomados antes de la app', c.prevDays, 'días')}
    ${field('prevMg', 'Miligramos tomados antes de la app', c.prevMg, 'mg')}
    <h3>Mi cuenta</h3>${vCuenta()}
    <h3>Mis datos</h3>
    <button class="line" data-a="export">Descargar respaldo</button>
    <button class="line" data-a="import">Restaurar un respaldo</button>
    ${ui.wipe ? `<div class="pick"><b>¿Borrar todo tu registro?</b><p>Se borra aquí${Sync.email ? ', en tu cuenta y en tus otros dispositivos' : ''}. No se puede deshacer.</p><div class="two"><button class="main sm" data-a="wipeYes">Borrar todo</button><button class="line" data-a="wipeNo">Conservarlo</button></div></div>` : '<button class="quiet" data-a="wipeAsk">Borrar todo mi registro</button>'}`;
}


const okKg = (k) => k >= 30 && k <= 250;
const goalMg = () => (setup.per !== 'x' ? (okKg(+setup.kg) ? Math.round(+setup.kg * +setup.per) : 0) : setup.unit === 'mg' ? +setup.goal : +setup.goal * +setup.dose);
// Referencias: 0,5 a 1 mg/kg al día (ficha técnica) y 120 a 150 mg/kg en total. Informan; no eligen la dosis.
const rangeText = (k) => (okKg(k) ? `Para ${nf(k)} kg, lo habitual es de ${Math.round(k * .5)} a ${Math.round(k)} mg al día y de ${Math.round(k * 120)} a ${Math.round(k * 150)} mg en total.` : 'Con tu peso calculo tu meta y el rango habitual de dosis.');
const doseText = (k, d) => (!okKg(k) || !(d > 0) ? 'La que dice tu receta. El rango es solo una referencia.' : d > k ? 'Es más que lo habitual para tu peso. Revisa tu receta antes de guardar.' : d < k * .5 ? 'Es menos que lo habitual para tu peso. Hay tratamientos así: confírmalo con tu receta.' : 'Está dentro de lo habitual para tu peso.');
function setupText() {
  const g = goalMg(), d = +setup.dose, n = +setup.days, p = g > 0 && d > 0 ? Math.min(100, Math.floor(d * n / g * 100)) : 0;
  return { p, text: g > 0 && d > 0 ? `${n ? `Ya llevas ${nf(d * n)} mg. ` : ''}Te quedan unos ${Math.max(0, Math.ceil((g - d * n) / d))} días.` : g > 0 ? `Tu meta: ${nf(g)} mg. Falta tu dosis diaria.` : setup.per === 'x' ? 'Completa tu meta y tu dosis para ver tu avance.' : 'Pon tu peso y tu dosis para ver tu avance.', range: rangeText(+setup.kg), dose: doseText(+setup.kg, d) };
}
function vSetup() {
  const x = setupText();
  return `<div class="setup"><div class="field"><h1>Retoma donde te quedaste</h1><div class="lying"><i class="gel" style="width:${x.p}%"></i><b id="sp">${x.p} %</b></div><p id="st">${x.text}</p></div>
    <form id="start" class="pad" novalidate>
    ${field('s-kg', 'Tu peso', setup.kg, 'kg')}
    <p class="soft" id="sr">${x.range}</p>
    <div class="inp"><b id="lm">Meta total</b><div class="seg" role="group" aria-labelledby="lm">${[['120', '120 mg/kg'], ['150', '150 mg/kg'], ['x', 'Otra']].map(([v, t]) => `<button type="button" aria-pressed="${setup.per === v}" data-a="per" data-v="${v}">${t}</button>`).join('')}</div><small>${setup.per === 'x' ? 'Pon la que te dio tu dermatólogo, en mg o en días.' : 'Si tu dermatólogo te dio otra meta, elige «Otra».'}</small></div>
    ${setup.per === 'x' ? `<div class="inp"><label for="s-goal">Meta de tu dermatólogo</label><div><input id="s-goal" type="number" inputmode="decimal" min="1" value="${esc(setup.goal)}"><div class="seg">${['mg', 'días'].map((u) => `<button type="button" aria-pressed="${setup.unit === u}" data-a="unit" data-v="${u}">${u}</button>`).join('')}</div></div></div>` : ''}
    ${field('s-dose', 'Dosis diaria de tu receta', setup.dose, 'mg al día')}
    <p class="soft" id="sd">${x.dose}</p>
    ${field('s-days', 'Días que ya la tomaste', setup.days, 'días')}
    <p class="soft">¿No recuerdas los días exactos? Pon un aproximado. Lo puedes cambiar en Ajustes. Si tomaste hoy, márcalo después de guardar.</p>
    <button class="main" type="submit">Guardar y empezar</button></form>
    <div class="pad">${Sync.ready() ? `<h3>¿Ya usas la app en otro dispositivo?</h3>${vCuenta()}` : ''}<button class="line" data-a="import">Restaurar un respaldo</button></div></div>`;
}
function vReset() {
  return `<div class="setup"><div class="field"><h1>Elige una contraseña nueva</h1></div><form id="newpass" class="pad"><div class="inp"><label for="np">Contraseña nueva</label><input id="np" type="password" autocomplete="new-password" minlength="8" required></div><button class="main" type="submit">Guardar contraseña</button></form></div>`;
}

const TABS = [['hoy', 'Hoy', 'M8.5 3h7a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM8.5 12l2.5 2.5 4.5-5'], ['cal', 'Calendario', 'M4 6h16v14H4zM4 10.5h16M8.5 3v4M15.5 3v4'], ['av', 'Avance', 'M5 20v-6M12 20V9M19 20V4'], ['aj', 'Ajustes', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4']];
let last = '';
function render() {
  const app = $('#app');
  if (ui.form === 'reset') { app.className = ''; app.innerHTML = vReset(); last = ''; return; }
  if (!doc.cfg) { app.className = ''; app.innerHTML = vSetup(); last = ''; return; }
  const side = ui.tab === 'hoy' ? 'cal' : ui.tab;
  if (last !== 'app') {
    app.innerHTML = '<section id="hoy"></section><section id="side"></section><nav aria-label="Secciones"></nav>'; last = 'app';
  }
  app.className = 'on'; app.dataset.tab = ui.tab;
  const foc = document.activeElement && document.activeElement.id, a = document.activeElement && document.activeElement.dataset, y = $('#side').scrollTop, was = $('#side').dataset.v;
  const gel = $('#hoy .gel'), h = gel && gel.style.height;
  $('#hoy').innerHTML = vHoy();
  if (h) { const g = $('#hoy .gel'), to = g.style.height; if (to !== h) { g.style.height = h; g.offsetHeight; g.style.height = to; } }
  $('#side').innerHTML = { cal: vCal, av: vAv, aj: vAj }[side](); $('#side').dataset.v = side;
  $('#side').scrollTop = was === side ? y : 0;
  $('nav').innerHTML = TABS.map(([id, name, d]) => `<button class="t-${id}" data-a="tab" data-v="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}${side === id ? ' data-side' : ''}><span>${svg(d)}</span>${name}</button>`).join('');
  const back = foc ? document.getElementById(foc) : a && a.a ? $(`[data-a="${a.a}"]${a.v ? `[data-v="${CSS.escape(a.v)}"]` : ''}`) : null;
  if (back) back.focus({ preventScroll: true });
  if (broken) toast('Este dispositivo no tiene espacio para guardar. Descarga un respaldo.');
}
let tm;
function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('show'); clearTimeout(tm); tm = setTimeout(() => e.classList.remove('show'), 5000); }
const typing = () => /^(INPUT)$/.test((document.activeElement || {}).tagName || '');

/* ---------- acciones ---------- */
const clampDose = (x) => Math.min(200, Math.max(5, x));
async function tryIt(f) { try { await f(); } catch (e) { toast(e.message || 'No se pudo completar. Inténtalo de nuevo.'); } }
const creds = () => { const f = $('#acc'); return f.reportValidity() ? [$('#mail').value.trim(), $('#pass').value] : null; };
const A = {
  tab: (v) => { ui.tab = v; ui.pick = null; ui.wipe = false; render(); },
  today: (v) => { ui.dose = clampDose((ui.dose ?? doc.cfg.dose) + +v); render(); },
  take: () => { const mg = ui.dose ?? doc.cfg.dose; ui.dose = null; mark(today(), mg); },
  skip: () => mark(today(), 0),
  undo: () => mark(today(), null),
  gapT: (v) => mark(v, doc.cfg.dose), gapM: (v) => mark(v, 0),
  month: (v) => { const [y, m] = ui.month.split('-').map(Number), d = new Date(y, m - 1 + +v, 1); ui.month = Core.key(d).slice(0, 7); ui.pick = null; render(); },
  pick: (v) => { ui.pick = ui.pick === v ? null : v; render(); },
  dayT: () => mark(ui.pick, (doc.log[ui.pick] || {}).mg || doc.cfg.dose), dayM: () => mark(ui.pick, 0), dayX: () => mark(ui.pick, null),
  dayDose: (v) => mark(ui.pick, clampDose(doc.log[ui.pick].mg + +v)),
  mode: (v) => { setCfg({ mode: v }); if (native && v !== 'no' && !native.canRemind()) native.askPermission(); },
  perm: () => native.askPermission(),
  discreet: () => setCfg({ discreet: !doc.cfg.discreet }),
  dose: (v) => { ui.dose = null; setCfg({ dose: clampDose(doc.cfg.dose + +v) }); },
  per: (v) => { setup.per = v; render(); },
  unit: (v) => { setup.unit = v; render(); },
  syncNow: () => Sync.run(),
  signOut: () => tryIt(async () => { await pushOff().catch(() => {}); await Sync.signOut(); render(); toast('Cerraste sesión. Tu registro sigue en este dispositivo.'); }),
  signUp: () => { const c = creds(); if (c) tryIt(async () => { const ok = await Sync.signUp(...c); render(); toast(ok ? 'Cuenta creada. Ya se está guardando.' : 'Te enviamos un correo. Ábrelo para confirmar y luego entra aquí.'); }); },
  recover: () => { const m = $('#mail'); if (m.reportValidity()) tryIt(async () => { await Sync.recover(m.value.trim()); toast('Si ese correo tiene cuenta, te llegará un enlace para cambiar la contraseña.'); }); },
  export: () => {
    const name = `respaldo-capsula-${today()}.json`, text = JSON.stringify(doc, null, 1);
    if (native) return native.saveFile(name, text);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000);
  },
  import: () => $('#file').click(),
  wipeAsk: () => { ui.wipe = true; render(); }, wipeNo: () => { ui.wipe = false; render(); },
  wipeYes: () => { ui.wipe = false; ui.tab = 'hoy'; const ts = [doc.cfg.t, ...Object.values(doc.log).map((e) => e.t)]; edit({ ...Core.empty(), wipe: Math.max(Date.now(), ...ts) }); },
  pushOn: () => tryIt(async () => {
    if (await Notification.requestPermission() !== 'granted') return toast('Los avisos están bloqueados. Actívalos en Ajustes del iPad, en Notificaciones.');
    const reg = await navigator.serviceWorker.ready, b = atob(CONFIG.vapid.replace(/-/g, '+').replace(/_/g, '/'));
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(b, (c) => c.charCodeAt(0)) });
    await Sync.savePush(sub); ui.push = true; render(); toast(`Listo. Te avisaré a las ${doc.cfg.time}.`);
  }),
  pushOff: () => tryIt(async () => { await pushOff(); render(); }),
};
async function pushOff() {
  if (native || !navigator.serviceWorker) return;
  const reg = await navigator.serviceWorker.getRegistration(), sub = reg && reg.pushManager && await reg.pushManager.getSubscription();
  if (sub) { await Sync.dropPush(sub.endpoint).catch(() => {}); await sub.unsubscribe(); }
  ui.push = false;
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](b.dataset.v); });
document.addEventListener('input', (e) => {
  const k = { 's-kg': 'kg', 's-goal': 'goal', 's-dose': 'dose', 's-days': 'days' }[e.target.id];
  if (!k) return;
  setup[k] = e.target.value; const x = setupText(); $('#st').textContent = x.text; $('#sr').textContent = x.range; $('#sd').textContent = x.dose; $('#sp').textContent = x.p + ' %'; $('.lying .gel').style.width = x.p + '%';
});
document.addEventListener('change', (e) => {
  const { id, value } = e.target;
  if (id === 'hora') { if (value) setCfg({ time: value.slice(0, 5) }); else render(); }
  const lim = { kg: [30, 250], goal: [1, 1e6], prevDays: [0, 5000], prevMg: [0, 1e6] }[id];
  if (lim) { const n = parseFloat(value); if (n >= lim[0] && n <= lim[1]) { const per = doc.cfg.per; setCfg({ [id]: id === 'prevDays' ? Math.round(n) : n, ...(id === 'goal' ? { per: 0 } : id === 'kg' && per ? { goal: Math.round(n * per) } : {}) }); if (id === 'kg' && per) toast(`Meta actualizada: ${nf(doc.cfg.goal)} mg.`); } else { render(); toast('Ese número no es válido. Dejé el anterior.'); } }
  if (id === 'file' && e.target.files[0]) {
    const f = e.target.files[0]; e.target.value = '';
    tryIt(async () => {
      let d = null; try { d = Core.clean(JSON.parse(await f.text())); } catch {}
      if (!d || !d.cfg) throw new Error('Ese archivo no es un respaldo de la app. No cambié nada.');
      // Un respaldo se suma a lo que hay; si antes se borró todo, sus fechas se renuevan para que vuelva a contar.
      const up = (x) => (x.t > doc.wipe ? x : { ...x, t: doc.wipe + 1 });
      d.cfg = up(d.cfg); for (const k in d.log) d.log[k] = up(d.log[k]); d.wipe = 0;
      edit(Core.merge(doc, d)); toast('Respaldo restaurado.');
    });
  }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'start') {
    const g = goalMg(), d = +setup.dose, n = Math.round(+setup.days);
    if (setup.per !== 'x' && !okKg(+setup.kg)) { $('#s-kg').focus(); return toast('Falta tu peso, en kilos.'); }
    if (!(d > 0 && d <= 200)) { $('#s-dose').focus(); return toast('Pon la dosis diaria de tu receta.'); }
    if (!(g > 0 && g <= 1e6)) { $('#s-goal').focus(); return toast('Falta tu meta total.'); }
    if (!(n >= 0 && n <= 5000)) { $('#s-days').focus(); return toast('Revisa los días que ya la tomaste.'); }
    doc.cfg = { kg: okKg(+setup.kg) ? +setup.kg : 0, per: setup.per === 'x' ? 0 : +setup.per, goal: g, dose: d, prevDays: n, prevMg: n * d, start: today(), time: '13:00', mode: native ? 'alarma' : 'push', discreet: true, t: 0 };
    setCfg({}); if (native && !native.canRemind()) native.askPermission();
  }
  if (e.target.id === 'acc') { const c = creds(); if (c) tryIt(async () => { await Sync.signIn(...c); render(); if (!doc.cfg) toast('Entraste, pero esta cuenta aún no tiene registro. Completa tus datos.'); }); }
  if (e.target.id === 'newpass') tryIt(async () => { await Sync.setPassword(recovery, $('#np').value); ui.form = null; render(); toast('Contraseña cambiada. Ya puedes entrar.'); });
});

/* ---------- arranque ---------- */
Sync.hooks.get = (uid) => { const o = localStorage.getItem(OWN); return o && o !== uid ? Core.empty() : doc; };
Sync.hooks.set = (d, uid) => { const changed = JSON.stringify(d) !== JSON.stringify(doc); localStorage.setItem(OWN, uid); if (changed) { store(d); if (!typing()) render(); } };
Sync.hooks.status = () => { if (doc.cfg && ui.tab === 'aj' && !typing()) render(); };
let recovery = null;
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.get('type') === 'recovery' && hash.get('access_token')) { recovery = hash.get('access_token'); ui.form = 'reset'; }
if (location.hash) history.replaceState(null, '', location.pathname);
function wake() {
  inbox();
  if (ui.seen !== today()) { ui.seen = today(); ui.month = today().slice(0, 7); ui.pick = null; ui.dose = null; remind(); }
  if (!typing()) render();
  Sync.run();
}
window.onNativeResume = wake;
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
addEventListener('online', () => Sync.run());
setInterval(() => { if (ui.seen !== today()) wake(); }, 30000);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if (!native && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => r.pushManager && r.pushManager.getSubscription()).then((s) => { if (s) { ui.push = true; if (!typing()) render(); } }).catch(() => {});
}
remind(); render(); inbox(); Sync.run();
}
