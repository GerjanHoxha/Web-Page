// Agora RTC token (AccessToken2, "007" tokens) built with Web Crypto, matching Agora's own
// RtcTokenBuilder2.buildTokenWithUid(appId, cert, channel, uid, PUBLISHER, expire, expire).

const enc = new TextEncoder();

class Buf {
  constructor() { this.parts = []; }
  u16(v) { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v, true); this.parts.push(b); return this; }
  u32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); this.parts.push(b); return this; }
  bytes(b) { this.u16(b.length); this.parts.push(b); return this; }
  str(s) { return this.bytes(enc.encode(s)); }
  raw(b) { this.parts.push(b); return this; }
  pack() {
    const len = this.parts.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(len);
    let o = 0;
    for (const p of this.parts) { out.set(p, o); o += p.length; }
    return out;
  }
}

async function hmac(key, message) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, message));
}

async function deflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const toBase64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};

// expire: seconds from now. salt/issueTs can be passed for tests.
// publish: false gives a listen-only token (join privilege only).
export async function buildRtcToken({ appId, appCertificate, channel, uid, expire = 3600, issueTs, salt, publish = true }) {
  issueTs = issueTs ?? Math.floor(Date.now() / 1000);
  salt = salt ?? (Math.floor(Math.random() * 99999999) + 1);

  // RTC service: type 1, privileges join(1), publish audio(2), video(3), data(4), channel, uid.
  const privileges = publish ? [1, 2, 3, 4] : [1];
  const service = new Buf().u16(1).u16(privileges.length);
  for (const p of privileges) service.u16(p).u32(expire);
  service.str(channel).str(uid === 0 ? '' : String(uid));

  const signingInfo = new Buf().str(appId).u32(issueTs).u32(expire).u32(salt).u16(1).raw(service.pack()).pack();
  let signing = await hmac(new Buf().u32(issueTs).pack(), enc.encode(appCertificate));
  signing = await hmac(new Buf().u32(salt).pack(), signing);
  const signature = await hmac(signing, signingInfo);
  const content = new Buf().bytes(signature).raw(signingInfo).pack();
  return '007' + toBase64(await deflate(content));
}

// A stable 32-bit Agora user id for a Firebase uid (never 0).
export function agoraUid(firebaseUid) {
  let h = 0x811c9dc5;
  for (let i = 0; i < firebaseUid.length; i++) { h ^= firebaseUid.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0) % 4000000000 + 1;
}
