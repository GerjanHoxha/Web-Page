# Kingdom 500 Chat app: setup

The chat app lives at `/chat/` on the same site. Players install it to their home screen from that link.
It uses the same Firebase project and the same player accounts as the website.

| Feature | Needs |
| --- | --- |
| Login, sign up, chat, replies, reactions, pins, roles, mutes, bans, events | Step 1 only |
| Auto-translation | Steps 1 and 2 (Cloudflare's free AI translator, no account needed) |
| Phone notifications and event reminders | Steps 1, 2 and 3 |
| Voice rooms | Steps 1, 2 and 4 (Agora, free 10,000 minutes a month) |

Never paste these keys into a chat, an issue or the code. They only go into the Firebase console or the Cloudflare dashboard.

## 1. Database rules

Firebase console → Realtime Database → Rules. Paste `database.rules.json`, put the real admin UID and kingdom code in place of the
placeholders (as before), and click **Publish**. The new part is the `k5chat` section.

## 2. Firebase service account (lets the server send notifications and save translations)

1. Firebase console → ⚙️ Project settings → **Service accounts** → **Generate new private key**. A `.json` file downloads.
2. Cloudflare dashboard → Workers & Pages → **web-page** → Settings → **Variables and Secrets** → **Add**.
3. Type: **Secret**. Name: `FIREBASE_SERVICE_ACCOUNT`. Value: open the `.json` file in a text editor and paste everything in it.
4. Save, then delete the downloaded file from your computer.

## 3. Notifications

1. Firebase console → ⚙️ Project settings → **Cloud Messaging** → **Web Push certificates** → **Generate key pair**.
2. Copy the key (it starts with `B…`).
3. Cloudflare → same place as above → add a Secret named `FCM_VAPID_KEY` with that key.

On iPhone, players must add the app to the Home Screen first (Safari → Share → Add to Home Screen), then turn notifications on
in the app under **Me**.

## 4. Voice rooms (Agora)

1. Sign up at <https://console.agora.io> (free).
2. **Projects** → **Create a new project**. Use case: Social / Chat room. Authentication: **Secured mode: APP ID + Token**.
3. Open the project and copy the **App ID**. Turn on and copy the **Primary Certificate** (App Certificate).
4. Cloudflare → add two Secrets: `AGORA_APP_ID` (the App ID) and `AGORA_APP_CERTIFICATE` (the certificate).

## 5. First start

1. Open `https://<your site>/chat/` and sign in with the **admin account** (the one used for the website's Admin Portal).
   The app makes that account the 👑 King and creates the channels: Announcements, General, War Room and Officers.
2. Send the link to the kingdom. Players sign up with their in-game name, pick their language and type the kingdom code once.
3. Make moderators in **Members** → tap a player → **Make moderator**.

## Optional: better translations with DeepL

Create a free DeepL API key at <https://www.deepl.com/pro-api> and add it as the Secret `DEEPL_KEY`. Without it, the free
Cloudflare translator is used (about 4,000 messages a day on the free plan).

## How it works

- `chat/index.html`, `src/chat/*`: the app (Vite page). `public/chat/sw.js`: its service worker (offline shell, notifications).
- `worker/chat-api.js`: `/api/chat/config`, `/api/chat/voice-token`, `/api/chat/notify`, `/api/chat/translate`, plus a cron every
  minute for event reminders (15 minutes before) and queued notifications.
- Data lives under `k5chat/` in the Realtime Database: `channels`, `members`, `roles` (king/mod), `mutes`, `bans`, `msgs/<channel>`,
  `reacts`, `pins`, `tr` (cached translations), `events`, `rsvp`, `online`, `voice` (who is in which room), `push` (phone tokens,
  never readable by players), and server-only `queue`, `notified`, `reminded`.
- Joining needs the kingdom code once (the same `rosterJoinKeys` check as the website roster).

## Testing locally

`npm run dev`, then open `http://localhost:5173/chat/?emu=1` with the Firebase emulators running
(`firebase emulators:start --only auth,database`). Without `?emu=1` the local page talks to the real project.
