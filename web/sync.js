// Cuenta y sincronización con Supabase, por su API REST.
const Sync = (() => {
  const SK = 'capsula.sesion';
  let ses = null, busy = false, again = false, info = 'local';
  try { ses = JSON.parse(localStorage.getItem(SK)); } catch {}
  const hooks = { get: null, set: null, status: () => {} };
  const ready = () => !!(CONFIG.url && CONFIG.anon);
  const save = (s) => { ses = s; s ? localStorage.setItem(SK, JSON.stringify(s)) : localStorage.removeItem(SK); };
  const say = (s) => { info = s; hooks.status(s); };

  const ERR = {
    invalid_credentials: 'El correo o la contraseña no coinciden.',
    email_not_confirmed: 'Falta confirmar tu correo. Abre el enlace que te llegó.',
    user_already_exists: 'Ese correo ya tiene cuenta. Entra con tu contraseña.',
    weak_password: 'Usa una contraseña más larga, de 8 caracteres o más.',
    over_email_send_rate_limit: 'Ya se enviaron varios correos. Prueba de nuevo en una hora.',
    same_password: 'Esa ya es tu contraseña. Elige otra.',
  };
  async function call(path, { method = 'GET', body, token, headers } = {}) {
    let r;
    try {
      r = await fetch(CONFIG.url + path, {
        method, headers: { apikey: CONFIG.anon, Authorization: 'Bearer ' + (token || CONFIG.anon), 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch { throw Object.assign(new Error('No hay conexión. Inténtalo de nuevo cuando tengas internet.'), { offline: true }); }
    const text = await r.text(); let j = null;
    try { j = text ? JSON.parse(text) : null; } catch {}
    if (!r.ok) {
      const code = j && (j.error_code || j.code || j.error);
      throw Object.assign(new Error(ERR[code] || 'El servidor no pudo responder. Inténtalo en unos minutos.'), { status: r.status, code });
    }
    return j;
  }
  const keep = (j) => save({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in - 60) * 1000, uid: j.user.id, email: j.user.email });

  async function token() {
    if (!ses) throw new Error('Entra a tu cuenta.');
    if (Date.now() < ses.exp) return ses.access;
    try { keep(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: ses.refresh } })); }
    catch (e) {
      if (!e.offline && e.status >= 400 && e.status < 500 && e.status !== 429) { save(null); throw Object.assign(new Error('Tu sesión terminó. Entra de nuevo: tus datos siguen aquí.'), { expired: true }); }
      throw e;
    }
    return ses.access;
  }

  async function once() {
    const uid = ses.uid;
    for (let i = 0; i < 5; i++) {
      const tk = await token();
      const rows = await call(`/rest/v1/tracker?select=data,rev&user_id=eq.${uid}`, { token: tk });
      if (!ses || ses.uid !== uid) return;
      const remote = rows[0] ? Core.clean(rows[0].data) : Core.empty();
      if (!remote) throw new Error('Los datos de la nube no se pueden leer. No se cambió nada.');
      const merged = Core.merge(hooks.get(uid), remote);
      hooks.set(merged, uid);
      if (rows[0] && JSON.stringify(merged) === JSON.stringify(Core.merge(remote, remote))) return;
      if (!rows[0]) {
        try { await call('/rest/v1/tracker', { method: 'POST', token: tk, body: { user_id: uid, data: merged, rev: 1 }, headers: { Prefer: 'return=minimal' } }); return; }
        catch (e) { if (e.status === 409) continue; throw e; }
      }
      const done = await call(`/rest/v1/tracker?user_id=eq.${uid}&rev=eq.${rows[0].rev}`, { method: 'PATCH', token: tk, body: { data: merged, rev: rows[0].rev + 1 }, headers: { Prefer: 'return=representation' } });
      if (done.length) return; // si otro dispositivo guardó antes, se vuelve a leer y combinar
    }
    throw new Error('No se pudo guardar en la nube. Se intentará de nuevo.');
  }
  async function run() {
    if (!ready() || !ses) return say('local');
    if (busy) { again = true; return; }
    busy = true; say('sync');
    try { do { again = false; await once(); } while (again && ses); say(ses ? 'ok' : 'local'); }
    catch (e) { say(e.expired ? 'expired' : e.offline ? 'offline' : 'error'); }
    finally { busy = false; }
  }

  return {
    hooks, ready, run, token, call,
    get info() { return info; }, get email() { return ses && ses.email; }, get uid() { return ses && ses.uid; },
    async signIn(email, password) { keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })); await run(); },
    async signUp(email, password) {
      const j = await call('/auth/v1/signup', { method: 'POST', body: { email, password } });
      if (j.access_token) { keep(j); await run(); return true; }
      return false; // falta confirmar el correo
    },
    recover: (email) => call('/auth/v1/recover', { method: 'POST', body: { email } }),
    async setPassword(access, password) { await call('/auth/v1/user', { method: 'PUT', token: access, body: { password } }); },
    async signOut() {
      const t = ses && ses.access; save(null); say('local');
      if (t) call('/auth/v1/logout?scope=local', { method: 'POST', token: t }).catch(() => {});
    },
    async savePush(sub) {
      const j = sub.toJSON();
      await call('/rest/v1/push_subs?on_conflict=endpoint', { method: 'POST', token: await token(), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_id: ses.uid } });
    },
    async dropPush(endpoint) { await call('/rest/v1/push_subs?endpoint=eq.' + encodeURIComponent(endpoint), { method: 'DELETE', token: await token() }); },
  };
})();
