import { firebaseConfig } from './firebase-config.js';

// Firebase is loaded lazily from gstatic. If that CDN is blocked (ad blockers, school or office
// networks), the rest of the site keeps working from the local cache instead of going blank.
const SDK = 'https://www.gstatic.com/firebasejs/11.10.0';
let db = null;
let fb = null;

// Firebase App Check: proves requests come from this site (reCAPTCHA Enterprise / Fraud Defense), so bots can't flood the
// chat, notes or applications once App Check is enforced in the Firebase console.
// reCAPTCHA is loaded first: if it is blocked (ad blockers, some networks), App Check is skipped,
// because Firebase would otherwise wait for it forever and the chat and logins would hang.
function loadRecaptcha(key) {
  return new Promise((resolve, reject) => {
    if (window.grecaptcha?.enterprise?.execute) { resolve(); return; }
    const s = document.createElement('script');
    s.src = `https://www.google.com/recaptcha/enterprise.js?render=${encodeURIComponent(key)}`;
    s.async = true;
    s.onload = () => (window.grecaptcha?.enterprise ? resolve() : reject(new Error('reCAPTCHA did not start')));
    s.onerror = () => reject(new Error('reCAPTCHA is blocked'));
    setTimeout(() => reject(new Error('reCAPTCHA took too long')), 8000);
    document.head.appendChild(s);
  });
}

const appCheckReady = (async () => {
  const key = firebaseConfig.recaptchaSiteKey;
  if (!key) return null;
  try {
    // On a local dev server, print a debug token instead; add it under App Check → Apps → Manage debug tokens.
    if (['localhost', '127.0.0.1'].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    else await loadRecaptcha(key);
    return await import(/* @vite-ignore */ `${SDK}/firebase-app-check.js`);
  } catch (error) {
    console.warn('[Kingdom 500 Firebase] App Check is off for this visit:', error?.message || error);
    return null;
  }
})();

async function startAppCheck(app) {
  const ac = await appCheckReady;
  if (!ac) return;
  try {
    ac.initializeAppCheck(app, { provider: new ac.ReCaptchaEnterpriseProvider(firebaseConfig.recaptchaSiteKey), isTokenAutoRefreshEnabled: true });
  } catch (error) {
    console.warn('[Kingdom 500 Firebase] App Check could not start.', error);
  }
}

const sdkReady = (async () => {
  try {
    const [appMod, authMod, dbMod] = await Promise.all([
      import(/* @vite-ignore */ `${SDK}/firebase-app.js`),
      import(/* @vite-ignore */ `${SDK}/firebase-auth.js`),
      import(/* @vite-ignore */ `${SDK}/firebase-database.js`)
    ]);
    const app = appMod.initializeApp(firebaseConfig);
    await startAppCheck(app);
    fb = { ...authMod, ...dbMod, auth: authMod.getAuth(app), initializeApp: appMod.initializeApp, deleteApp: appMod.deleteApp };
    db = dbMod.getDatabase(app);
    return true;
  } catch (error) {
    console.error('[Kingdom 500 Firebase] SDK failed to load; using local data only.', error);
    return false;
  }
})();

// Every visitor gets an anonymous Firebase identity so security rules can tell "a visitor" from "nobody".
const authReady = sdkReady.then(ok => {
  if (!ok) return null;
  return new Promise(resolve => {
    const stop = fb.onAuthStateChanged(fb.auth, user => {
      if (user) { stop(); resolve(user); return; }
      fb.signInAnonymously(fb.auth).catch(error => { lastAuthError = error; console.error('[Kingdom 500 Firebase] anonymous sign-in failed', error); resolve(null); });
    });
  });
});

let lastAuthError = null;

// Returns the signed-in user, trying anonymous sign-in again if the first attempt failed.
// Throws an error whose code is Firebase's own (e.g. auth/operation-not-allowed) so the page can show it.
async function ensureUser() {
  if (!(await sdkReady)) throw Object.assign(new Error('Firebase is unavailable.'), { code: 'k500/unavailable' });
  await authReady;
  if (fb.auth.currentUser) return fb.auth.currentUser;
  try {
    const cred = await fb.signInAnonymously(fb.auth);
    return cred.user;
  } catch (error) {
    lastAuthError = error;
    console.error('[Kingdom 500 Firebase] anonymous sign-in failed', error);
    throw Object.assign(new Error('Not signed in to Firebase.'), { code: 'k500/no-auth', cause: error, authCode: error?.code || 'unknown' });
  }
}

// Co-admins sign in with a short login name such as "admin" instead of an email. The name is turned
// into an email on a domain that no real person uses, so it never clashes with a player's or chat account.
// The password is never kept in the site code: it lives only in Firebase Authentication.
const ADMIN_LOGIN_DOMAIN = 'council.kingdom500.app';
const loginName = value => String(value || '').trim().toLowerCase();
const isLoginName = value => /^[a-z0-9._-]{2,30}$/.test(loginName(value));
const loginEmail = value => (String(value || '').includes('@') ? String(value).trim() : `${loginName(value)}@${ADMIN_LOGIN_DOMAIN}`);

window.firebaseAuth = {
  ready: authReady,
  // Admin login: the owner's Firebase email + password, or a co-admin's login name + password.
  login: async (email, password) => {
    if (!(await sdkReady)) throw Object.assign(new Error('Firebase is unavailable.'), { code: 'k500/unavailable' });
    await fb.signInWithEmailAndPassword(fb.auth, loginEmail(email), password);
    // Players also sign in with email and password, so check that this account is an admin:
    // only the owner and the co-admins in siteAdmins may read applications. Anyone else is signed out again.
    try {
      await fb.get(fb.query(fb.ref(db, 'applications'), fb.limitToFirst(1)));
    } catch (error) {
      await fb.signOut(fb.auth);
      await fb.signInAnonymously(fb.auth).catch(() => {});
      throw Object.assign(new Error('This account is not an admin.'), { code: 'k500/not-admin', cause: error });
    }
  },
  logout: async () => {
    if (!(await sdkReady)) return;
    await fb.signOut(fb.auth);
    await fb.signInAnonymously(fb.auth);
  }
};

// ---- Co-admins: siteAdmins/<uid> = { name, ts }. Only the owner can read or change this list (see the rules),
// so a co-admin can never add admins, remove anyone, or lock the owner out. ----
window.firebaseAdmins = {
  isLoginName,
  // The list of co-admins, or null when the signed-in account is not the owner.
  list: async () => {
    await ensureUser();
    try {
      const snap = await fb.get(fb.ref(db, 'siteAdmins'));
      const list = [];
      snap.forEach(child => { list.push({ uid: child.key, ...child.val() }); });
      return list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    } catch (error) {
      if (error?.code === 'PERMISSION_DENIED' || /permission/i.test(error?.message || '')) return null;
      throw error;
    }
  },
  // Creates the login (or reuses it when it already exists and the password matches) and gives it admin rights.
  // A separate, throwaway Firebase app does the sign-up so the owner stays signed in.
  add: async (name, password) => {
    await ensureUser();
    const clean = loginName(name);
    if (!isLoginName(clean)) throw Object.assign(new Error('Bad login name.'), { code: 'k500/bad-name' });
    const app = fb.initializeApp(firebaseConfig, `k500-coadmin-${Date.now()}`);
    try {
      await startAppCheck(app);
      const auth = fb.initializeAuth(app, { persistence: fb.inMemoryPersistence });
      let cred;
      try {
        cred = await fb.createUserWithEmailAndPassword(auth, loginEmail(clean), password);
      } catch (error) {
        if (error?.code !== 'auth/email-already-in-use') throw error;
        cred = await fb.signInWithEmailAndPassword(auth, loginEmail(clean), password)
          .catch(() => { throw Object.assign(new Error('Login exists with another password.'), { code: 'k500/name-taken' }); });
      }
      const uid = cred.user.uid;
      await fb.signOut(auth).catch(() => {});
      await fb.set(fb.ref(db, `siteAdmins/${uid}`), { name: clean, ts: fb.serverTimestamp() });
      return { uid, name: clean };
    } finally {
      fb.deleteApp(app).catch(() => {});
    }
  },
  // Takes admin rights away at once. The login itself stays in Firebase Authentication but can no longer change anything.
  remove: async (uid) => {
    await ensureUser();
    await fb.remove(fb.ref(db, `siteAdmins/${uid}`));
  }
};

const state = {
  stats: null,
  councilOfficers: null,
  warriors: null,
  dutyLog: null,
  activityFeed: null,
  gallery: null,
  extras: null,
  chatMessages: []
};

const defaultSections = {
  councilOfficers: [
    { name: '', role: '', alliance: 'xHTx', photo: '', desc: '' },
    { name: '', role: '', alliance: 'xHTx', photo: '', desc: '' },
    { name: '', role: '', alliance: 'xVGx', photo: '', desc: '' },
    { name: '', role: '', alliance: 'xNKx', photo: '', desc: '' },
    { name: '', role: '', alliance: 'xVGx', photo: '', desc: '' },
    { name: '', role: '', alliance: 'xHTx', photo: '', desc: '' },
    { name: '', role: '', alliance: 'xNKx', photo: '', desc: '' },
    { name: '', role: '', alliance: 'xRAx', photo: '', desc: '' }
  ],
  warriors: [],
  dutyLog: [],
  activityFeed: []
};

const sectionKeys = {
  councilOfficers: 'k500_officers',
  warriors: 'k500_players',
  dutyLog: 'k500_duty_log',
  activityFeed: 'k500_activity_feed',
  stats: 'k500_custom_stats',
  gallery: 'k500_gallery',
  extras: 'k500_extras'
};

function safeJson(value) {
  try { return JSON.parse(value); } catch { return null; }
}

function logError(message, error) {
  console.error('[Kingdom 500 Firebase]', message, error);
}

function announce(section) {
  window.dispatchEvent(new CustomEvent('firebase-data-updated', { detail: { section } }));
}

function seedIfMissing(section, currentValue) {
  if (currentValue !== null && currentValue !== undefined) return false;
  const fallback = defaultSections[section];
  if (typeof fallback === 'undefined') return false;
  if (db) {
    fb.set(fb.ref(db, `siteData/${section}`), fallback)
      .then(() => {
        state[section] = fallback;
        const localKey = sectionKeys[section];
        if (localKey) localStorage.setItem(localKey, JSON.stringify(fallback));
        announce(section);
      })
      .catch(error => logError(`Unable to seed ${section}`, error));
  }
  return true;
}

function cacheFromLocal(section, value) {
  const localKey = sectionKeys[section];
  if (!localKey || value === null || value === undefined) return;
  try { localStorage.setItem(localKey, JSON.stringify(value)); } catch (error) { logError('Cache write failed', error); }
}

function listen(section) {
  if (!db) return;
  const dbRef = fb.ref(db, `siteData/${section}`);
  fb.onValue(dbRef, snapshot => {
    const raw = snapshot.exists() ? snapshot.val() : null;
    const next = raw === null || raw === undefined ? null : raw;
    state[section] = next;
    if (next !== null && next !== undefined) {
      cacheFromLocal(section, next);
    }
    if (next === null || next === undefined) {
      seedIfMissing(section, next);
    }
    announce(section);
  }, error => logError(`Firebase listener failed for ${section}`, error));
}

sdkReady.then(ok => {
  if (!ok) return;
  ['councilOfficers', 'warriors', 'dutyLog', 'activityFeed', 'stats', 'gallery', 'extras'].forEach(listen);
});

window.firebaseData = {
  state,
  write: async (path, value) => {
    await sdkReady;
    if (!db) throw new Error('Firebase is unavailable.');
    if (value === null || value === undefined || (typeof value === 'string' && !value.trim())) {
      throw new Error('Empty values are not allowed. Use a real value or delete via admin control.');
    }
    await authReady;
    await fb.set(fb.ref(db, path), value);
    return value;
  },
  writeSection: async (section, value) => {
    // Update the in-memory copy first so the page shows the change immediately.
    state[section] = value;
    cacheFromLocal(section, value);
    announce(section);
    if (!(await sdkReady)) return value;
    await authReady;
    await fb.set(fb.ref(db, `siteData/${section}`), value);
    return value;
  },
  read: (section) => {
    if (state[section] !== null && state[section] !== undefined) return state[section];
    const localKey = sectionKeys[section];
    if (!localKey) return defaultSections[section] || null;
    const cached = safeJson(localStorage.getItem(localKey));
    if (cached !== null) return cached;
    return defaultSections[section] || null;
  }
};

// ---- Live chat: shared by every visitor through chat/messages ----
const CHAT_LIMIT = 50;
window.firebaseChat = {
  // Calls onMessages(list) with the latest messages, now and on every change.
  // Returns false when Firebase is unavailable, so the page can fall back to local chat.
  subscribe: async (onMessages) => {
    if (!(await sdkReady)) return false;
    await authReady;
    const q = fb.query(fb.ref(db, 'chat/messages'), fb.orderByChild('ts'), fb.limitToLast(CHAT_LIMIT));
    fb.onValue(q, snapshot => {
      const list = [];
      snapshot.forEach(child => { list.push({ id: child.key, ...child.val() }); });
      onMessages(list);
    }, error => logError('Chat listener failed', error));
    return true;
  },
  send: async ({ nick, text }) => {
    if (!(await sdkReady)) throw new Error('Firebase is unavailable.');
    // Use whoever is signed in right now (an admin login replaces the anonymous visitor);
    // the rules require this uid to match the account that writes the message.
    const user = await ensureUser();
    await fb.push(fb.ref(db, 'chat/messages'), {
      nick: String(nick).slice(0, 16),
      text: String(text).slice(0, 200),
      ts: fb.serverTimestamp(),
      uid: user.uid
    });
  }
};

// ---- Opinion notes about each council leader: opinions/<slot>/<id> ----
const OPINION_LIMIT = 12;
const localOpinions = () => { try { return JSON.parse(localStorage.getItem('k500_opinions') || '{}'); } catch { return {}; } };
window.firebaseOpinions = {
  get live() { return !!db; },
  // Calls onNotes(list) with the newest notes (oldest first) for one leader. Returns an unsubscribe function.
  watch: async (slot, onNotes) => {
    if (!(await sdkReady)) { onNotes((localOpinions()[slot] || []).slice(-OPINION_LIMIT)); return () => {}; }
    await authReady;
    const q = fb.query(fb.ref(db, `opinions/${slot}`), fb.orderByChild('ts'), fb.limitToLast(OPINION_LIMIT));
    return fb.onValue(q, snapshot => {
      const list = [];
      snapshot.forEach(child => { list.push({ id: child.key, ...child.val() }); });
      onNotes(list);
    }, error => logError('Opinion listener failed', error));
  },
  post: async (slot, { nick, text }) => {
    const entry = { nick: String(nick || 'Anonymous').slice(0, 16), text: String(text).slice(0, 140) };
    if (!(await sdkReady)) {
      const all = localOpinions();
      all[slot] = [...(all[slot] || []), { id: 'l' + Date.now(), ...entry, ts: Date.now() }].slice(-OPINION_LIMIT);
      localStorage.setItem('k500_opinions', JSON.stringify(all));
      return;
    }
    const user = await ensureUser();
    await fb.push(fb.ref(db, `opinions/${slot}`), { ...entry, ts: fb.serverTimestamp(), uid: user.uid });
  },
  // Admin only: every note, newest first.
  listAll: async () => {
    if (!(await sdkReady)) throw new Error('Firebase is unavailable.');
    const snapshot = await fb.get(fb.ref(db, 'opinions'));
    const list = [];
    snapshot.forEach(leader => { leader.forEach(n => { list.push({ slot: leader.key, id: n.key, ...n.val() }); }); });
    return list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  },
  remove: async (slot, id) => {
    if (!(await sdkReady)) throw new Error('Firebase is unavailable.');
    await fb.remove(fb.ref(db, `opinions/${slot}/${id}`));
  }
};

// ---- Migration applications: visitors can add one, only the admin can read them ----
window.firebaseApplications = {
  submit: async (entry) => {
    if (!(await sdkReady)) throw new Error('Firebase is unavailable.');
    await authReady;
    await fb.push(fb.ref(db, 'applications'), { ...entry, ts: fb.serverTimestamp() });
  },
  // Admin only (the security rules refuse anyone else). Resolves to newest-first list.
  list: async () => {
    if (!(await sdkReady)) throw new Error('Firebase is unavailable.');
    const snapshot = await fb.get(fb.ref(db, 'applications'));
    const list = [];
    snapshot.forEach(child => { list.push({ key: child.key, ...child.val() }); });
    return list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  }
};

// ---- Public roster sign-up: any visitor with the kingdom code can add themselves ----
// The code is never stored in this file. It is written to rosterJoinKeys/<uid>, which nobody can
// read, and the database rules only accept the entry when that key matches the kingdom code.
const rosterJoins = { list: [] };
window.firebaseRoster = {
  get joins() { return rosterJoins.list; },
  join: async ({ name, rank, power }, code) => {
    if (!(await sdkReady)) throw Object.assign(new Error('Firebase is unavailable.'), { code: 'k500/unavailable' });
    const user = await ensureUser();
    await fb.update(fb.ref(db), {
      [`rosterJoinKeys/${user.uid}`]: String(code),
      [`rosterJoins/${user.uid}`]: {
        name: String(name).slice(0, 24),
        rank: String(rank),
        power: Number(power) || 0,
        ts: fb.serverTimestamp()
      }
    });
  }
};

sdkReady.then(ok => {
  if (!ok) return;
  fb.onValue(fb.ref(db, 'rosterJoins'), snapshot => {
    const list = [];
    snapshot.forEach(child => { list.push({ uid: child.key, ...child.val(), status: 'Joined' }); });
    rosterJoins.list = list;
    announce('rosterJoins');
  }, error => logError('Roster listener failed', error));
});

// ---- Player accounts: email + password, each player's own data in players/<uid> ----
// Only the signed-in player can read or write their own entry (see database.rules.json).
const playerWatchers = new Set();
let playerNow = null;
const asPlayer = user => user && !user.isAnonymous ? { uid: user.uid, email: user.email || '', name: user.displayName || (user.email || '').split('@')[0] } : null;
sdkReady.then(ok => {
  if (!ok) return;
  fb.onAuthStateChanged(fb.auth, user => {
    playerNow = asPlayer(user);
    playerWatchers.forEach(cb => { try { cb(playerNow); } catch (error) { logError('Player watcher failed', error); } });
  });
});
const needSdk = async () => {
  if (!(await sdkReady)) throw Object.assign(new Error('Firebase is unavailable.'), { code: 'k500/unavailable' });
};
window.firebasePlayer = {
  get current() { return playerNow; },
  // Calls cb(player or null) now and whenever the player signs in or out. Returns an unsubscribe function.
  watch(cb) { playerWatchers.add(cb); cb(playerNow); return () => playerWatchers.delete(cb); },
  signUp: async (name, email, password) => {
    await needSdk();
    const cred = await fb.createUserWithEmailAndPassword(fb.auth, email, password);
    if (name) await fb.updateProfile(cred.user, { displayName: String(name).slice(0, 24) });
    playerNow = asPlayer(fb.auth.currentUser);
    playerWatchers.forEach(cb => cb(playerNow));
  },
  signIn: async (email, password) => { await needSdk(); await fb.signInWithEmailAndPassword(fb.auth, email, password); },
  signOut: async () => { await needSdk(); await fb.signOut(fb.auth); await fb.signInAnonymously(fb.auth).catch(() => {}); },
  resetPassword: async (email) => { await needSdk(); await fb.sendPasswordResetEmail(fb.auth, email); },
  // Reads this player's saved Valhalla Guide data (a JSON string) or null.
  load: async () => {
    await needSdk();
    const user = fb.auth.currentUser;
    if (!user || user.isAnonymous) return null;
    const snap = await fb.get(fb.ref(db, `players/${user.uid}/valhalla`));
    return snap.exists() ? snap.val() : null;
  },
  save: async (data) => {
    await needSdk();
    const user = fb.auth.currentUser;
    if (!user || user.isAnonymous) throw Object.assign(new Error('Not signed in.'), { code: 'k500/no-player' });
    await fb.set(fb.ref(db, `players/${user.uid}/valhalla`), { data: String(data), ts: fb.serverTimestamp() });
  }
};

// ---- Warrior Saga cards: kingdomPlayers/<uid> = { name, rank, comment, photo, ts } ----
// Anyone can read it. A signed-in player (not anonymous) can write only their own card, and only
// after their kingdom code is on file (rosterJoinKeys/<uid>, same code as the Roster page).
// The photo is a small JPEG shrunk in the browser and kept as text, so no Firebase Storage is needed.
window.firebaseKingdomPlayers = {
  // Calls onList(list) now and on every change. Returns an unsubscribe function.
  watch: async (onList) => {
    if (!(await sdkReady)) { onList(null); return () => {}; }
    await authReady;
    return fb.onValue(fb.ref(db, 'kingdomPlayers'), snapshot => {
      const list = [];
      snapshot.forEach(child => { list.push({ uid: child.key, ...child.val() }); });
      onList(list.sort((a, b) => (a.ts || 0) - (b.ts || 0)));
    }, error => { logError('Kingdom Players listener failed', error); onList(null); });
  },
  // Saves the signed-in player's own card. `code` is only sent the first time (or when it changed).
  save: async ({ name, rank, comment, photo }, code) => {
    await needSdk();
    const user = fb.auth.currentUser;
    if (!user || user.isAnonymous) throw Object.assign(new Error('Not signed in.'), { code: 'k500/no-player' });
    const updates = {
      [`kingdomPlayers/${user.uid}`]: {
        name: String(name).slice(0, 24),
        rank: String(rank),
        comment: String(comment).slice(0, 300),
        photo: String(photo),
        ts: fb.serverTimestamp()
      }
    };
    if (code) updates[`rosterJoinKeys/${user.uid}`] = String(code);
    await fb.update(fb.ref(db), updates);
  },
  removeMine: async () => {
    await needSdk();
    const user = fb.auth.currentUser;
    if (!user || user.isAnonymous) throw Object.assign(new Error('Not signed in.'), { code: 'k500/no-player' });
    await fb.remove(fb.ref(db, `kingdomPlayers/${user.uid}`));
  },
  // Admin only (the rules refuse anyone else). Adds a card (key = null) or replaces card `key`.
  adminSave: async (key, { name, rank, comment, photo }) => {
    await needSdk();
    const ref = key ? fb.ref(db, `kingdomPlayers/${key}`) : fb.push(fb.ref(db, 'kingdomPlayers'));
    await fb.set(ref, {
      name: String(name).slice(0, 24),
      rank: String(rank),
      comment: String(comment).slice(0, 300),
      photo: String(photo),
      ts: fb.serverTimestamp()
    });
    return ref.key;
  },
  remove: async (uid) => {
    await needSdk();
    await fb.remove(fb.ref(db, `kingdomPlayers/${uid}`));
  }
};

// ---- Visitors online: presence/<uid> = { ts } for every visitor (guests too), removed by the server on disconnect ----
// Each visitor can only write their own entry (see database.rules.json), so nobody can wipe or fake
// other visitors. The entry is refreshed every few minutes and only fresh entries are counted, so an
// entry left behind (for example after signing in, which changes the uid) drops out of the count.
const PRESENCE_BEAT_MS = 4 * 60 * 1000;
const PRESENCE_FRESH_MS = 10 * 60 * 1000;
window.firebasePresence = {
  watch: async (onCount) => {
    if (!(await sdkReady)) return;
    await authReady;
    let connected = false, mineUid = null, offset = 0, last = null;
    const announce = async () => {
      if (!connected) return;
      try {
        const user = fb.auth.currentUser || await ensureUser();
        const ref = fb.ref(db, `presence/${user.uid}`);
        if (mineUid !== user.uid) { mineUid = user.uid; await fb.onDisconnect(ref).remove(); }
        await fb.set(ref, { ts: fb.serverTimestamp() });
      } catch (error) { logError('Presence failed', error); }
    };
    const count = () => {
      if (!last) return;
      const now = Date.now() + offset;
      let n = 0;
      last.forEach(child => { const ts = child.child('ts').val(); if (typeof ts === 'number' && now - ts < PRESENCE_FRESH_MS) n++; });
      onCount(n);
    };
    fb.onValue(fb.ref(db, '.info/serverTimeOffset'), snap => { offset = Number(snap.val()) || 0; });
    fb.onValue(fb.ref(db, '.info/connected'), snap => {
      connected = snap.val() === true;
      if (connected) { mineUid = null; announce(); }
    });
    fb.onAuthStateChanged(fb.auth, () => { if (fb.auth.currentUser && fb.auth.currentUser.uid !== mineUid) announce(); });
    setInterval(() => { announce(); count(); }, PRESENCE_BEAT_MS);
    fb.onValue(fb.ref(db, 'presence'), snap => { last = snap; count(); },
      error => logError('Presence listener failed', error));
  }
};
