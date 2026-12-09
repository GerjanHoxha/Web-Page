// Phone notifications through Firebase Cloud Messaging, delivered to the chat app's own service worker.
import { fb, ref, messaging, serverConfig } from './fb.js';

const KEY = 'k5chat.pushKey';

export const supported = () => 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
export const isOn = () => supported() && Notification.permission === 'granted' && Boolean(localStorage.getItem(KEY));
export const blocked = () => 'Notification' in window && Notification.permission === 'denied';
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

// Must be called from a tap (iPhone only shows the permission prompt after a tap).
export async function enable(uid) {
  if (!supported()) throw new Error(isIOS() && !isStandalone()
    ? 'On iPhone, add the app to your Home Screen first, then turn on notifications from the app.'
    : 'This browser cannot show notifications.');
  const cfg = await serverConfig();
  if (!cfg.push || !cfg.vapidKey) throw new Error('Notifications are not set up on the server yet.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications are blocked. Allow notifications for this app in your phone or browser settings.');
  const reg = await navigator.serviceWorker.ready;
  const m = await messaging();
  if (!m) throw new Error('This browser cannot receive notifications.');
  const token = await m.getToken(m.messaging, { vapidKey: cfg.vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw new Error('Could not turn on notifications.');
  const key = await sha(token);
  await fb.set(ref(`k5chat/push/${uid}/${key}`), { token, ts: Date.now() });
  localStorage.setItem(KEY, key);
}

export async function disable(uid) {
  const key = localStorage.getItem(KEY);
  localStorage.removeItem(KEY);
  if (key) await fb.remove(ref(`k5chat/push/${uid}/${key}`)).catch(() => {});
  try { const m = await messaging(); if (m) await m.deleteToken(m.messaging); } catch {}
}

// Keep the saved token fresh (FCM can rotate it).
export async function refresh(uid) {
  if (!isOn()) return;
  try {
    const cfg = await serverConfig();
    if (!cfg.vapidKey) return;
    const reg = await navigator.serviceWorker.ready;
    const m = await messaging();
    if (!m) return;
    const token = await m.getToken(m.messaging, { vapidKey: cfg.vapidKey, serviceWorkerRegistration: reg });
    const key = await sha(token);
    const old = localStorage.getItem(KEY);
    if (old && old !== key) await fb.remove(ref(`k5chat/push/${uid}/${old}`)).catch(() => {});
    await fb.set(ref(`k5chat/push/${uid}/${key}`), { token, ts: Date.now() });
    localStorage.setItem(KEY, key);
  } catch (error) { console.warn('[push] refresh failed', error); }
}
