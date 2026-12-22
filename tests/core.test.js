{
let n = 0;
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); n++; };
const T = '2026-12-22', mk = () => ({ v: 1, wipe: 0, cfg: { goal: 7200, dose: 40, prevDays: 0, prevMg: 0, start: '2026-10-19', time: '13:00', mode: 'push', discreet: true, tz: 'America/La_Paz', t: 5 }, log: {} });
const full = mk(); for (let k = '2026-10-19'; k < T; k = Core.addDays(k, 1)) full.log[k] = { mg: ['2026-11-14', '2026-12-09'].includes(k) ? 0 : 40, t: 5 };
let s = Core.stats(full, T);
eq([s.total, s.pct, s.left, s.end, s.taken, s.missed, s.constancy], [2480, 34, 118, '2027-04-18', 62, 2, 97], 'ejemplo');
eq(s.miles.map((x) => x.date), [null, '2027-01-18', '2027-03-04', '2027-04-18'], 'hitos');
full.log[T] = { mg: 40, t: 6 }; s = Core.stats(full, T); eq([s.pct, s.left, s.end], [35, 117, '2027-04-18'], 'tomada hoy');
full.log[T] = { mg: 0, t: 7 }; eq(Core.stats(full, T).end, '2027-04-19', 'omitir corre un día');
full.log[T] = { mg: null, t: 8 }; eq(Core.stats(full, T).end, '2027-04-18', 'deshacer');
const p = mk(); p.cfg.prevDays = 62; p.cfg.prevMg = 2480; p.cfg.start = T; eq([Core.stats(p, T).pct, Core.stats(p, T).left, Core.stats(p, T).constancy], [34, 118, 100], 'dosis anteriores');
p.cfg.goal = 2480; eq([Core.stats(p, T).left, Core.stats(p, T).end, Core.stats(p, T).pct], [0, null, 100], 'meta');
eq(Core.unmarked(full, T), null, 'nada pendiente'); full.log['2026-12-20'].mg = null; eq(Core.unmarked(full, T), '2026-12-20', 'pendiente');
eq(Core.addDays('2028-02-28', 1), '2028-02-29', 'bisiesto'); eq(Core.addDays('2026-12-31', 1), '2027-01-01', 'año');
const a = mk(), b = mk(); a.log = { '2026-12-01': { mg: 40, t: 10 }, '2026-12-02': { mg: 40, t: 10 } }; b.log = { '2026-12-01': { mg: null, t: 12 }, '2026-12-03': { mg: 20, t: 9 } }; b.cfg.dose = 60; b.cfg.t = 9;
const m = Core.merge(a, b); eq(m, Core.merge(b, a), 'mismo resultado en ambos'); eq(Core.merge(m, a), m, 'repetir no cambia');
eq([m.cfg.dose, m.log['2026-12-01'].mg, Object.keys(m.log).length], [60, null, 3], 'gana lo último');
const w = Core.merge({ ...Core.empty(), wipe: 20 }, a); eq([w.cfg, w.log], [null, {}], 'borrado no revive');
const c1 = Core.clean(m), re = (o) => (o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).reverse().map(([k, v]) => [k, re(v)])) : o); eq(Core.merge(Core.clean(re(c1)), Core.clean(re(c1))), Core.merge(c1, c1), 'ida y vuelta con otro orden');
eq([Core.clean(null), Core.clean({}), Core.clean({ log: {}, cfg: { goal: 'x' } })], [null, null, null], 'archivo malo');
eq(Core.clean({ log: { '<img>': { mg: 1, t: 1 }, '2026-02-31': { mg: 1, t: 1 }, '2026-02-01': { mg: '40', t: 1 } } }).log, { '2026-02-01': { mg: 40, t: 1 } }, 'filtra días falsos');
const out = `OK: ${n} comprobaciones`; if (typeof document === 'undefined') console.log(out); else document.title = out;
}
