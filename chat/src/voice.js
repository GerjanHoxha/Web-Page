// Voice rooms with Agora. The SDK is only downloaded when someone joins a room.
import { fb, ref, api } from './fb.js';

const listeners = new Set();
export const call = { room: null, joining: false, muted: false, listener: false, speaking: new Set(), error: '' };
let client = null, mic = null, presence = null, AgoraRTC = null, myAid = 0;

export const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const changed = () => listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });

export async function join(room, me) {
  if (call.joining) return;
  if (call.room === room) return;
  if (call.room) await leave();
  call.joining = true; call.error = ''; changed();
  try {
    const grant = await api('voice-token', { room });
    AgoraRTC ||= (await import('agora-rtc-sdk-ng')).default;
    AgoraRTC.setLogLevel(3);
    client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
    client.on('user-published', async (user, type) => {
      if (type !== 'audio') return;
      await client.subscribe(user, type);
      user.audioTrack?.play();
    });
    client.on('token-privilege-will-expire', async () => {
      try { const g = await api('voice-token', { room }); if (g.token) await client.renewToken(g.token); } catch (e) { console.warn(e); }
    });
    client.enableAudioVolumeIndicator();
    client.on('volume-indicator', levels => {
      const now = new Set(levels.filter(l => l.level > 8).map(l => (l.uid === 0 ? myAid : Number(l.uid))));
      const same = now.size === call.speaking.size && [...now].every(x => call.speaking.has(x));
      if (!same) { call.speaking = now; changed(); }
    });
    client.on('connection-state-change', state => { if (state === 'DISCONNECTED' && call.room) { call.room = null; cleanupPresence(); changed(); } });

    myAid = grant.uid;
    await client.join(grant.appId, grant.channel, grant.token, grant.uid);
    call.listener = grant.canSpeak === false;
    if (!call.listener) {
      mic = await AgoraRTC.createMicrophoneAudioTrack({ AEC: true, ANS: true, AGC: true, encoderConfig: 'speech_standard' });
      await client.publish([mic]);
    }
    call.room = room; call.muted = call.listener;

    presence = ref(`k5chat/voice/${room}/${me.uid}`);
    await fb.set(presence, { name: me.name, aid: grant.uid, ts: fb.serverTimestamp(), muted: call.listener });
    fb.onDisconnect(presence).remove();
  } catch (error) {
    console.error('[voice]', error);
    call.error = /permission|NotAllowed/i.test(String(error?.message || error?.code))
      ? 'Microphone access was blocked. Allow the microphone for this app and try again.'
      : (error?.message || 'Could not join the voice room.');
    await leave(true);
  } finally {
    call.joining = false; changed();
  }
}

export async function leave(silent) {
  const c = client; client = null;
  try { mic?.stop(); mic?.close(); } catch {}
  mic = null;
  try { await c?.leave(); } catch {}
  await cleanupPresence();
  call.room = null; call.speaking = new Set(); call.muted = false; call.listener = false;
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
  changed();
}

export const myAgoraId = () => myAid;
