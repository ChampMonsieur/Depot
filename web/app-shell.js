/* Raccordement de l'application « Dépôt Champ Monsieur » à Firebase.
   L'application a été écrite pour les artefacts Claude : elle demande window.claude.use('db'|'user'|'assets'|'downloads').
   Ce fichier fournit les mêmes objets, branchés sur Firebase (connexion, base Firestore), et affiche
   l'écran de connexion (e-mail + mot de passe, vérification de l'adresse, mot de passe oublié, Google). */
(function () {
  'use strict';
  const cfg = window.FIREBASE_CONFIG || {};
  const EMU = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('emu');
  let ready, readyOk;
  ready = new Promise(r => (readyOk = r));
  const nul = () => Promise.resolve(null);

  /* téléchargement d'un fichier fabriqué par la page (ex. bilan Excel) : data = Blob, texte, ArrayBuffer ou tableau d'octets */
  const downloads = Object.freeze({
    async save({ filename, data } = {}) {
      if (data == null) throw Object.assign(new Error('Aucun contenu à télécharger.'), { code: 'invalid_argument' });
      const blob = data instanceof Blob ? data : new Blob([data], { type: typeof data === 'string' ? 'text/plain;charset=utf-8' : 'application/octet-stream' });
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url;
      a.download = String(filename || 'fichier').replace(/[\\/:*?"<>|]+/g, '-');
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  });

  /* ---------- objets attendus par l'application ---------- */
  window.claude = {
    use(name) {
      if (name === 'assets') return nul(); /* photos rangées dans la base, compressées */
      if (name === 'downloads') return Promise.resolve(downloads);
      return ready.then(x => (x ? x[name] || null : null));
    }
  };

  /* application installable : fonctionne aussi hors ligne au démarrage */
  if ('serviceWorker' in navigator && !EMU && location.protocol === 'https:') {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  if (!(cfg.apiKey || EMU) || !window.firebase) {
    document.addEventListener('DOMContentLoaded', () => screen('cfg'));
    return;
  }

  /* essais locaux : base factice « demo-depot », jamais le vrai projet */
  firebase.initializeApp(EMU ? { apiKey: 'demo', authDomain: 'localhost', projectId: 'demo-depot', appId: 'demo' } : cfg);
  const auth = firebase.auth(), db = firebase.firestore();
  auth.languageCode = 'fr';
  db.settings({ ignoreUndefinedProperties: true, ...(EMU ? { host: '127.0.0.1:8080', ssl: false } : {}) });
  if (EMU) auth.useEmulator('http://127.0.0.1:9099', { disableWarnings: true });
  else db.enablePersistence({ synchronizeTabs: true }).catch(() => {});

  /* verrou court sur un article : un seul collègue l'écrit à la fois (comme acquire() des artefacts) */
  firebase.firestore.DocumentReference.prototype.acquire = async function ({ holder, ttlMs = 4000 } = {}) {
    const ref = db.doc('verrous/' + this.path.replace(/\//g, '~'));
    try {
      return await db.runTransaction(async t => {
        const s = await t.get(ref), d = s.exists ? s.data() : null, now = Date.now();
        if (d && d.holder !== holder && d.exp > now) return { acquired: false };
        t.set(ref, { holder, exp: now + ttlMs });
        return { acquired: true };
      });
    } catch (e) { return { acquired: false }; }
  };

  window.depotAuth = { signOut: () => auth.signOut() };

  /* ---------- connexion ---------- */
  let started = null;
  auth.onAuthStateChanged(async u => {
    if (started) { if (!u || u.uid !== started) { history.replaceState(null, '', location.pathname + location.search + '#catalogue'); location.reload(); } return; }
    if (!u) return screen('login');
    const google = u.providerData.some(p => p.providerId === 'google.com');
    if (!u.emailVerified && !google) return screen('verify', u);
    await u.getIdToken(true).catch(() => {});
    started = u.uid;
    let own = false;
    try {
      const ref = db.doc('meta/owner');
      let s = await ref.get();
      /* le premier compte qui ouvre le dépôt en devient l'administrateur */
      if (!s.exists) { await ref.set({ uid: u.uid, mail: u.email || '', at: Date.now() }); s = await ref.get(); }
      own = s.exists && s.data().uid === u.uid;
    } catch (e) { console.warn(e); }
    const user = {
      id: async () => u.uid,
      isOwner: async () => own,
      can: async () => true,
      profiles: async ids => Object.fromEntries(ids.filter(i => i === u.uid).map(i => [i, { name: u.displayName || '', mail: u.email || '' }]))
    };
    hide();
    readyOk({ db, user });
  });

  /* ---------- écrans ---------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ERR = {
    'auth/invalid-email': 'Cette adresse e-mail n’est pas valable.',
    'auth/missing-email': 'Indique ton adresse e-mail.',
    'auth/missing-password': 'Indique ton mot de passe.',
    'auth/user-not-found': 'Adresse e-mail ou mot de passe incorrect.',
    'auth/wrong-password': 'Adresse e-mail ou mot de passe incorrect.',
    'auth/invalid-credential': 'Adresse e-mail ou mot de passe incorrect.',
    'auth/invalid-login-credentials': 'Adresse e-mail ou mot de passe incorrect.',
    'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse. Connecte-toi, ou utilise « Mot de passe oublié ».',
    'auth/weak-password': 'Le mot de passe doit contenir au moins 8 caractères.',
    'auth/too-many-requests': 'Trop d’essais d’un coup. Attends 5 à 10 minutes, puis réessaie.',
    'auth/unauthorized-continue-uri': 'Ce site n’est pas encore autorisé dans Firebase (Authentication > Paramètres > Domaines autorisés).',
    'auth/network-request-failed': 'Pas de connexion Internet. Vérifie ton réseau et réessaie.',
    'auth/popup-closed-by-user': 'La fenêtre Google a été fermée avant la fin.',
    'auth/cancelled-popup-request': 'La fenêtre Google a été fermée avant la fin.',
    'auth/popup-blocked': 'Le navigateur a bloqué la fenêtre Google. Autorise les fenêtres pour ce site, ou utilise ton e-mail.',
    'auth/unauthorized-domain': 'Ce site n’est pas encore autorisé dans Firebase (Authentication > Paramètres > Domaines autorisés).',
    'auth/operation-not-allowed': 'Ce mode de connexion n’est pas activé dans Firebase (Authentication > Mode de connexion).',
    'auth/account-exists-with-different-credential': 'Cette adresse est déjà utilisée avec un mot de passe. Connecte-toi avec ton e-mail.'
  };
  const msg = e => ERR[e && e.code] || 'Une erreur s’est produite. Réessaie.' + (e && e.code ? ' (' + e.code + ')' : '');
  const ART = '<div class="gi"><svg viewBox="0 0 200 200" role="img" aria-label="Le dépôt Champ Monsieur"><use href="#sc" width="200" height="200"/><use href="#lo" x="50" y="90" width="100" height="100"/></svg></div>';
  const G = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';
  let box, last = '';

  function mount() {
    if (box) return box;
    const st = document.createElement('style');
    st.textContent = '#auth{position:fixed;inset:0;z-index:100;background:var(--bg);overflow:auto}#auth .gt{min-height:100vh;min-height:100dvh}#auth .gf form{display:grid;gap:14px}#auth .gf h1{margin-bottom:2px}#auth .lk2{border:0;background:none;color:var(--acc);text-decoration:underline;padding:8px 0;min-height:40px;font-weight:600;text-align:left;justify-self:start}#auth .sep{display:flex;align-items:center;gap:12px;color:var(--mute);font-size:14px}#auth .sep::before,#auth .sep::after{content:"";flex:1;border-top:1px solid var(--line)}#auth .gbtn{display:flex;gap:10px;align-items:center;justify-content:center;width:100%}#auth .ok{color:var(--ok);font-weight:600}#auth .pw{position:relative}#auth .pw input{padding-right:92px}#auth .pw button{position:absolute;right:4px;bottom:4px;min-height:36px;border:0;background:none;color:var(--acc);font-weight:600;padding:0 10px}@media(max-width:760px){#auth .gt{min-height:0}}';
    document.head.append(st);
    box = document.createElement('div');
    box.id = 'auth';
    box.setAttribute('role', 'main');
    document.body.append(box);
    box.addEventListener('click', onClick);
    box.addEventListener('submit', onSubmit);
    return box;
  }
  function hide() { if (box) { box.remove(); box = null; } }
  const when = f => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', f) : f());
  const pw = (id, ac, lb) => `<label class="pw">${lb}<input id="${id}" type="password" required minlength="${ac === 'new-password' ? 8 : 1}" autocomplete="${ac}"><button type="button" data-x="see" data-f="${id}">Afficher</button></label>`;
  const out = (h, focus) => when(() => {
    const b = mount();
    b.innerHTML = `<div class="gt">${ART}<div class="gf">${h}</div></div>`;
    const f = focus && b.querySelector(focus);
    if (f) f.focus();
  });
  const errP = '<p class="err" id="au_ae" role="alert" hidden></p>';
  const gBtn = '<p class="sep">ou</p><button type="button" class="b gbtn" data-x="google">' + G + '<span>Continuer avec Google</span></button>';

  function screen(k, u) {
    last = k;
    if (k === 'cfg') return out('<h1>Configuration manquante</h1><p>Le fichier <b>firebase-config.js</b> ne contient pas encore la configuration du projet Firebase.</p>');
    if (k === 'login') return out(`<h1>S. Facchinetti SA<br>Dépôt Champ Monsieur</h1><p>Connecte-toi pour voir le stock, réserver du matériel ou en apporter.</p><form data-f="login"><label>Adresse e-mail<input id="au_am" type="email" required autocomplete="email" inputmode="email"></label>${pw('au_ap', 'current-password', 'Mot de passe')}${errP}<button class="b p">Se connecter</button><button type="button" class="lk2" data-x="forgot">Mot de passe oublié ?</button></form>${gBtn}<p style="margin-top:8px">Pas encore de compte ? <button type="button" class="lk2" style="display:inline;padding:0" data-x="signup">Créer un compte</button></p>`);
    if (k === 'signup') return out(`<h1>Créer un compte</h1><p>Utilise ton adresse e-mail. Tu recevras un message pour la confirmer, puis l’administrateur validera ton accès au dépôt.</p><form data-f="signup"><label>Nom et prénom<input id="au_n" required maxlength="60" autocomplete="name"></label><label>Adresse e-mail<input id="au_am" type="email" required autocomplete="email" inputmode="email"></label>${pw('au_ap', 'new-password', 'Mot de passe (8 caractères au moins)')}${pw('au_ap2', 'new-password', 'Confirme le mot de passe')}${errP}<button class="b p">Créer mon compte</button></form>${gBtn}<p style="margin-top:8px">Déjà un compte ? <button type="button" class="lk2" style="display:inline;padding:0" data-x="login">Se connecter</button></p>`, '#au_n');
    if (k === 'forgot') return out(`<h1>Mot de passe oublié</h1><p>Indique ton adresse e-mail : tu recevras un lien pour choisir un nouveau mot de passe.</p><form data-f="forgot"><label>Adresse e-mail<input id="au_am" type="email" required autocomplete="email" inputmode="email"></label>${errP}<p class="ok" id="au_ao" role="status" hidden></p><button class="b p">Envoyer le lien</button><button type="button" class="lk2" data-x="login">Retour à la connexion</button></form>`, '#au_am');
    if (k === 'verify') return out(`<h1>Confirme ton adresse e-mail</h1><p>Un message a été envoyé à <b>${esc(u && u.email)}</b>. Ouvre-le et clique sur le lien, puis reviens ici.</p><p class="m">Rien reçu ? Regarde dans les courriers indésirables (spam).</p><form data-f="verify">${errP}<p class="ok" id="au_ao" role="status" hidden></p><button class="b p">J’ai cliqué sur le lien</button><button type="button" class="b" data-x="resend">Renvoyer le message</button><button type="button" class="lk2" data-x="logout">Utiliser une autre adresse</button></form>`);
  }

  const $ = s => box && box.querySelector(s);
  const err = e => { const p = $('#au_ae'); if (p) { p.textContent = typeof e === 'string' ? e : msg(e); p.hidden = false; } };
  const okM = t => { const p = $('#au_ao'); if (p) { p.textContent = t; p.hidden = false; } };
  const busy = async (fn, btn) => { const b = btn || $('form .p'); if (b) b.disabled = true; const e0 = $('#au_ae'); if (e0) e0.hidden = true; try { await fn(); } catch (e) { console.warn(e); err(e); } if (b && b.isConnected) b.disabled = false; };
  /* le lien de retour vers le site n'est accepté que si le domaine est autorisé dans Firebase : sinon, envoi sans lien de retour */
  const back = () => ({ url: location.origin + location.pathname });
  const noBack = e => e && /unauthorized-continue-uri|invalid-continue-uri|unauthorized-domain/.test(e.code || '');
  const sendVerif = u => u.sendEmailVerification(back()).catch(e => { if (noBack(e)) return u.sendEmailVerification(); throw e; });

  function onClick(e) {
    const b = e.target.closest('[data-x]');
    if (!b) return;
    const x = b.dataset.x, mail = $('#au_am') && $('#au_am').value.trim();
    if (x === 'see') { const i = $('#' + b.dataset.f), s = i.type === 'password'; i.type = s ? 'text' : 'password'; b.textContent = s ? 'Masquer' : 'Afficher'; return; }
    if (x === 'signup' || x === 'login' || x === 'forgot') { screen(x); if (mail && $('#au_am')) $('#au_am').value = mail; return; }
    if (x === 'google') return busy(() => auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()), b);
    if (x === 'resend') return busy(async () => { await sendVerif(auth.currentUser); okM('Message renvoyé. Regarde aussi dans les spams.'); }, b);
    if (x === 'logout') return auth.signOut();
  }
  function onSubmit(e) {
    e.preventDefault();
    /* les champs sont lus tout de suite : l'écran peut changer pendant l'envoi */
    const k = e.target.dataset.f, F = {};
    e.target.querySelectorAll('input[id]').forEach(i => (F[i.id] = i.value));
    const v = id => F[id] || '';
    if (k === 'login') return busy(() => auth.signInWithEmailAndPassword(v('au_am').trim(), v('au_ap')));
    if (k === 'forgot') return busy(async () => {
      try { await auth.sendPasswordResetEmail(v('au_am').trim(), back()).catch(e => { if (noBack(e)) return auth.sendPasswordResetEmail(v('au_am').trim()); throw e; }); }
      catch (x) { if (x.code !== 'auth/user-not-found') throw x; }
      okM('Si un compte existe pour cette adresse, un lien vient d’être envoyé. Regarde aussi dans les spams.');
    });
    if (k === 'signup') return busy(async () => {
      if (v('au_ap') !== v('au_ap2')) throw 'Les deux mots de passe ne sont pas identiques.';
      if (v('au_ap').length < 8) throw ERR['auth/weak-password'];
      const c = await auth.createUserWithEmailAndPassword(v('au_am').trim(), v('au_ap'));
      await c.user.updateProfile({ displayName: v('au_n').trim() });
      await sendVerif(c.user);
      screen('verify', c.user);
    });
    if (k === 'verify') return busy(async () => {
      const u = auth.currentUser;
      await u.reload();
      if (!u.emailVerified) throw 'L’adresse n’est pas encore confirmée. Clique sur le lien du message, puis réessaie.';
      location.reload();
    });
  }
})();
