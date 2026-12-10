// Voice rooms with Agora. The SDK is only downloaded when someone joins a room.
//
// Staying in the room while the player switches to the game:
// - Android (Chrome or the installed app): a page with a live microphone keeps running in the
//   background. We also mark the call as playing media (silent audio + Media Session) so Android
//   treats it like a music/call app and is less likely to pause or freeze it.
// - iPhone (Safari or the home-screen app): we tell iOS this is a call (Audio Session API,
//   "play-and-record"). iOS may still pause web pages in the background, so when the player
//   comes back we repair everything at once: rejoin the room, restart the microphone,
//   resume the speaker and put the player back on the "in the room" list.
import { fb, ref, api } from './fb.js';

const listeners = new Set();
export const call = { room: null, joining: false, reconnecting: false, muted: false, listener: false, speaking: new Set(), error: '' };
let client = null, mic = null, presence = null, AgoraRTC = null, myAid = 0;
let want = null;          // { room, me }: the room the player chose and has not left
let retryTimer = 0, retries = 0, offConnected = null, repairing = false;

export const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const changed = () => listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const visible = () => document.visibilityState === 'visible';

export async function join(room, me) {
  if (call.joining) return;
  if (call.room === room && !call.reconnecting) return;
  if (call.room || client) await leave(true);
  want = { room, me };
  retries = 0;
  keepAlive.start(room);        // inside the tap, so the browser lets the silent audio start
  await connect();
}

// Connects to want.room. Used for the first join and for every reconnect.
async function connect() {
  if (!want || call.joining) return;
  const { room, me } = want;
  call.joining = true; call.error = ''; changed();
  try {
    await teardown();
    const grant = await api('voice-token', { room });
    AgoraRTC ||= (await import('agora-rtc-sdk-ng')).default;
    AgoraRTC.setLogLevel(3);
    AgoraRTC.onAudioContextStateChanged = state => { if (want && state !== 'running' && visible()) resumeSpeaker(); };
    const c = client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
    c.on('user-published', async (user, type) => {
      if (type !== 'audio') return;
      await c.subscribe(user, type);
      user.audioTrack?.play();
    });
    c.on('token-privilege-will-expire', async () => {
      try { const g = await api('voice-token', { room }); if (g.token) await c.renewToken(g.token); } catch (e) { console.warn(e); }
    });
    c.enableAudioVolumeIndicator();
    c.on('volume-indicator', levels => {
      const now = new Set(levels.filter(l => l.level > 8).map(l => (l.uid === 0 ? myAid : Number(l.uid))));
      const same = now.size === call.speaking.size && [...now].every(x => call.speaking.has(x));
      if (!same) { call.speaking = now; changed(); }
    });
    c.on('connection-state-change', (state, prev, reason) => {
      if (c !== client) return;
      if (state === 'RECONNECTING') { call.reconnecting = true; changed(); }
      if (state === 'CONNECTED' && call.reconnecting) { call.reconnecting = false; retries = 0; changed(); }
      // The connection was lost for good (often after a long time in the background). Keep the
      // player in the room and connect again, instead of dropping them out of the call.
      if (state === 'DISCONNECTED' && reason !== 'LEAVE' && want) {
        if (['UID_BANNED', 'IP_BANNED', 'CHANNEL_BANNED'].includes(reason)) { leave(); return; }
        call.reconnecting = true; changed();
        scheduleReconnect();
      }
    });

    myAid = grant.uid;
    await c.join(grant.appId, grant.channel, grant.token, grant.uid);
    if (c !== client || !want) { try { await c.leave(); } catch {} return; }
    call.listener = grant.canSpeak === false;
    if (!call.listener) {
      await startMic();
      if (call.muted) await mic?.setMuted(true);
    } else call.muted = true;
    call.room = room; call.reconnecting = false; retries = 0;
    await setPresence();
    watchFirebase();
  } catch (error) {
    console.error('[voice]', error);
    // In the background iOS can refuse the microphone too; that is not the player blocking it.
    if (/permission|NotAllowed/i.test(String(error?.message || error?.code)) && (!call.room || visible())) {
      call.error = 'Microphone access was blocked. Allow the microphone for this app and try again.';
      await leave(true);
    } else if (call.room && want) {
      call.reconnecting = true;        // was already in the room: keep trying quietly
      scheduleReconnect();
    } else {
      call.error = error?.message || 'Could not join the voice room.';
      await leave(true);
    }
  } finally {
    call.joining = false; changed();
  }
}

async function startMic() {
  try { mic?.stop(); mic?.close(); } catch {}
  mic = await AgoraRTC.createMicrophoneAudioTrack({ AEC: true, ANS: true, AGC: true, encoderConfig: 'speech_standard' });
  // The phone can take the microphone away (a phone call, or iOS pausing the page).
  mic.on('track-ended', () => { if (want && visible()) repair(); });
  await client.publish([mic]);
}

function scheduleReconnect() {
  clearTimeout(retryTimer);
  if (!want) return;
  // In the background the browser may not run timers; repair() runs again when the app comes back.
  const wait = Math.min(30000, 1000 * 2 ** retries++);
  retryTimer = setTimeout(() => connect(), wait);
}

// Runs when the player comes back to the app (or the network comes back).
// Fixes whatever the phone switched off while the app was in the background.
async function repair() {
  if (!want || call.joining || repairing) return;
  repairing = true;
  try { await fixCall(); } finally { repairing = false; }
}

async function fixCall() {
  keepAlive.resume();
  const state = client?.connectionState;
  if (!client || state === 'DISCONNECTED' || state === 'DISCONNECTING') { retries = 0; clearTimeout(retryTimer); call.reconnecting = true; changed(); await connect(); return; }
  if (state !== 'CONNECTED') return;     // Agora is reconnecting by itself
  resumeSpeaker();
  const track = mic?.getMediaStreamTrack?.();
  if (!call.listener && (!mic || !track || track.readyState === 'ended' || track.muted)) {
    try {
      if (mic) { try { await client.unpublish([mic]); } catch {} }
      await startMic();
      if (call.muted) await mic.setMuted(true);
    } catch (e) { console.warn('[voice] mic restart', e); }
  }
  await setPresence();
}

function resumeSpeaker() {
  try { AgoraRTC?.resumeAudioContext?.(); } catch {}
  for (const u of client?.remoteUsers || []) { try { if (u.audioTrack && !u.audioTrack.isPlaying) u.audioTrack.play(); } catch {} }
}

async function setPresence() {
  if (!want || !call.room) return;
  const { room, me } = want;
  presence ||= ref(`k5chat/voice/${room}/${me.uid}`);
  try {
    await fb.set(presence, { name: me.name, aid: myAid, ts: fb.serverTimestamp(), muted: call.muted });
    await fb.onDisconnect(presence).remove();
  } catch (e) { console.warn('[voice] presence', e); }
}

// If the phone dropped the Firebase connection in the background, the server removed us from the
// room list. Put us back as soon as Firebase is connected again.
function watchFirebase() {
  if (offConnected) return;
  let first = true;
  offConnected = fb.onValue(ref('.info/connected'), snap => {
    if (first) { first = false; return; }
    if (snap.val() === true) setPresence();
  });
}

async function teardown() {
  const c = client; client = null;
  try { mic?.stop(); mic?.close(); } catch {}
  mic = null;
  try { await c?.leave(); } catch {}
}

export async function leave(silent) {
  want = null;
  clearTimeout(retryTimer);
  offConnected?.(); offConnected = null;
  keepAlive.stop();
  await teardown();
  await cleanupPresence();
  call.room = null; call.reconnecting = false; call.speaking = new Set(); call.muted = false; call.listener = false;
  if (!silent) changed();
}

async function cleanupPresence() {
  const p = presence; presence = null;
  if (p) { try { await fb.onDisconnect(p).cancel(); await fb.remove(p); } catch {} }
}

export async function toggleMute() {
  if (!mic) return;
  call.muted = !call.muted;
  await mic.setMuted(call.muted);
  if (presence) fb.update(presence, { muted: call.muted }).catch(() => {});
  keepAlive.mic();
  changed();
}

export const myAgoraId = () => myAid;

// ---------- keep the call alive while the player is in another app ----------
const keepAlive = (() => {
  let audio = null, on = false;

  // Six seconds of silence, played on a loop. Android then shows the call as playing media, with
  // the room name and Leave / mute buttons in the notifications.
  function silence() {
    const rate = 8000, n = rate * 6, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const str = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }

  function play() { if (on && audio && audio.paused) audio.play().catch(() => {}); }

  function mediaSession(room) {
    const ms = navigator.mediaSession;
    if (!ms) return;
    try {
      ms.metadata = new MediaMetadata({ title: `Voice room: ${want?.me?.roomName || room}`, artist: 'Kingdom 500 Chat', artwork: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
      ms.playbackState = 'playing';
      // The notification's pause button would otherwise stop nothing useful; keep the call going.
      const set = (a, fn) => { try { ms.setActionHandler(a, fn); } catch {} };
      set('play', play);
      set('pause', play);
      set('stop', () => leave());
      set('hangup', () => leave());
      set('togglemicrophone', () => toggleMute());
      try { ms.setMicrophoneActive?.(!call.muted && !call.listener); } catch {}
    } catch {}
  }

  return {
    start(room) {
      on = true;
      // iPhone and iPad: this is a call, so keep the microphone and speaker together.
      try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch {}
      if (!isIOS) {
        // On iPhone a playing <audio> can switch the phone out of call mode, so only Android/desktop use it.
        audio ||= Object.assign(new Audio(silence()), { loop: true });
        audio.setAttribute('playsinline', '');
        // If the game takes the sound, Chrome pauses this silence. We do not fight the game for it:
        // the call keeps running without it, and the silence starts again when the player comes back.
        play();
      }
      mediaSession(room);
    },
    resume() { if (on) { play(); try { if (navigator.mediaSession) navigator.mediaSession.playbackState = 'playing'; } catch {} } },
    mic() { try { navigator.mediaSession?.setMicrophoneActive?.(!call.muted && !call.listener); } catch {} },
    stop() {
      on = false;
      audio?.pause();
      try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch {}
      const ms = navigator.mediaSession;
      if (ms) {
        try { ms.metadata = null; ms.playbackState = 'none'; } catch {}
        for (const a of ['play', 'pause', 'stop', 'hangup', 'togglemicrophone']) { try { ms.setActionHandler(a, null); } catch {} }
      }
    }
  };
})();

// Coming back to the app, or the network returning: repair the call.
document.addEventListener('visibilitychange', () => { if (visible()) repair(); });
window.addEventListener('pageshow', () => repair());
window.addEventListener('online', () => repair());
window.addEventListener('focus', () => repair());
