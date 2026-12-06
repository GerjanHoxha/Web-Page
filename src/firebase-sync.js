import { firebaseConfig } from './firebase-config.js';

// Firebase is loaded lazily from gstatic. If that CDN is blocked (ad blockers, school or office
// networks), the rest of the site keeps working from the local cache instead of going blank.
const SDK = 'https://www.gstatic.com/firebasejs/11.10.0';
let db = null;
let fb = null;

const sdkReady = (async () => {
  try {
    const [appMod, authMod, dbMod] = await Promise.all([
      import(/* @vite-ignore */ `${SDK}/firebase-app.js`),
      import(/* @vite-ignore */ `${SDK}/firebase-auth.js`),
      import(/* @vite-ignore */ `${SDK}/firebase-database.js`)
    ]);
    const app = appMod.initializeApp(firebaseConfig);
    fb = { ...authMod, ...dbMod, auth: authMod.getAuth(app) };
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
      fb.signInAnonymously(fb.auth).catch(error => { console.error('[Kingdom 500 Firebase] anonymous sign-in failed', error); resolve(null); });
    });
  });
});

window.firebaseAuth = {
  ready: authReady,
  // Admin login: real Firebase email + password.
  login: async (email, password) => {
    if (!(await sdkReady)) throw Object.assign(new Error('Firebase is unavailable.'), { code: 'k500/unavailable' });
    await fb.signInWithEmailAndPassword(fb.auth, email, password);
  },
  logout: async () => {
    if (!(await sdkReady)) return;
    await fb.signOut(fb.auth);
    await fb.signInAnonymously(fb.auth);
  }
};

const state = {
  stats: null,
  councilOfficers: null,
  warriors: null,
  dutyLog: null,
  activityFeed: null,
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
  stats: 'k500_custom_stats'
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
  ['councilOfficers', 'warriors', 'dutyLog', 'activityFeed', 'stats'].forEach(listen);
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
