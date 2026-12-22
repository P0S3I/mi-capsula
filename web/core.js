// Cálculos y combinación de datos. Sin pantalla ni red, para poder probarlo aparte.
// Documento: { v, wipe, cfg: {..., t} | null, log: { 'AAAA-MM-DD': { mg, t } } }
// mg > 0 = tomada, mg 0 = olvidada, mg null = registro borrado. t = cuándo se editó.
const Core = (() => {
  const pad = (n) => String(n).padStart(2, '0');
  const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return key(d); };
  const empty = () => ({ v: 1, wipe: 0, cfg: null, log: {} });
  const status = (doc, k) => {
    const e = doc.log[k];
    return !e || e.mg == null ? 'none' : e.mg > 0 ? 'taken' : 'missed';
  };

  function stats(doc, today) {
    const c = doc.cfg;
    let total = c.prevMg, taken = c.prevDays, missed = 0;
    for (const e of Object.values(doc.log)) {
      if (e.mg > 0) { total += e.mg; taken++; } else if (e.mg === 0) missed++;
    }
    const logged = status(doc, today) !== 'none';
    const daysTo = (mg) => Math.max(0, Math.ceil((mg - total) / c.dose));
    const dateAt = (n) => addDays(today, n - (logged ? 0 : 1));
    const left = daysTo(c.goal);
    return {
      total, taken, missed, logged, left,
      pct: Math.min(100, Math.floor(total / c.goal * 100)),
      end: left ? dateAt(left) : null,
      constancy: taken + missed ? Math.round(taken / (taken + missed) * 100) : null,
      miles: [25, 50, 75, 100].map((p) => { const n = daysTo(c.goal * p / 100); return { p, date: n ? dateAt(n) : null }; }),
    };
  }

  // Último día anterior a hoy que quedó sin marcar.
  function unmarked(doc, today) {
    for (let k = addDays(today, -1); k >= doc.cfg.start; k = addDays(k, -1)) if (status(doc, k) === 'none') return k;
    return null;
  }

  function months(doc) {
    const by = {};
    for (const [k, e] of Object.entries(doc.log)) if (e.mg > 0) by[k.slice(0, 7)] = (by[k.slice(0, 7)] || 0) + e.mg;
    return Object.keys(by).sort().map((id) => ({ id, mg: by[id] }));
  }

  // Gana la edición más reciente, día por día. Da igual el orden de los dispositivos.
  const newer = (a, b) => {
    if (!a || !b) return a || b || null;
    if (a.t !== b.t) return a.t > b.t ? a : b;
    return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
  };
  function merge(a, b) {
    const wipe = Math.max(a.wipe, b.wipe), live = (e) => (e && e.t > wipe ? e : null);
    const out = { v: 1, wipe, cfg: live(newer(a.cfg, b.cfg)), log: {} };
    for (const k of [...new Set([...Object.keys(a.log), ...Object.keys(b.log)])].sort()) {
      const e = live(newer(a.log[k], b.log[k]));
      if (e) out.log[k] = e;
    }
    return out;
  }

  // Todo lo que llega de un archivo o de la nube pasa por aquí.
  const num = (x, min, max) => { const n = Number(x); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
  const isDay = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && key(parse(k)) === k;
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || !raw.log || typeof raw.log !== 'object') return null;
    const doc = empty();
    doc.wipe = num(raw.wipe, 0, 1e14) || 0;
    if (raw.cfg) {
      const r = raw.cfg, goal = num(r.goal, 1, 1e6), dose = num(r.dose, 1, 500), t = num(r.t, 1, 1e14);
      if (goal == null || dose == null || t == null || !isDay(String(r.start))) return null;
      doc.cfg = {
        kg: num(r.kg, 0, 400) || 0, per: num(r.per, 0, 400) || 0, goal, dose, start: r.start, prevDays: num(r.prevDays, 0, 5000) || 0, prevMg: num(r.prevMg, 0, 1e6) || 0,
        time: /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? r.time : '13:00',
        mode: ['alarma', 'push', 'no'].includes(r.mode) ? r.mode : 'push',
        discreet: r.discreet !== false, tz: typeof r.tz === 'string' ? r.tz.slice(0, 60) : 'UTC', t,
      };
    }
    for (const [k, e] of Object.entries(raw.log)) {
      const t = e && num(e.t, 1, 1e14), mg = e && e.mg === null ? null : num(e && e.mg, 0, 500);
      if (isDay(k) && t && (mg != null || e.mg === null)) doc.log[k] = { mg, t };
    }
    return doc;
  }
  return { key, parse, addDays, empty, status, stats, unmarked, months, merge, clean, isDay };
})();
