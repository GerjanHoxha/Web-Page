# Kingdom 500 Chat app: setup

The chat app is its own Cloudflare Worker (`k500-chat`) with its own address, separate from the website.
Players install it to their phone or computer from that link. It uses the same Firebase project and player accounts as the website.

## 0. Create the app's Worker (once)

1. Cloudflare dashboard → Workers & Pages → **Create** → **Import a repository** → pick `GerjanHoxha/Web-Page`.
2. Project name: `k500-chat`. Build command: `npm run build:chat`. Deploy command: `npx wrangler deploy -c wrangler.chat.jsonc`.
3. Save and deploy. Its address is shown on the Worker's page (`https://k500-chat.<your-account>.workers.dev`).
4. Firebase console → Authentication → Settings → **Authorized domains** → **Add domain** → that address without `https://`.
5. Google Cloud console → Security → reCAPTCHA (Fraud Defense) → your site key → add the same domain.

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
2. Cloudflare dashboard → Workers & Pages → **k500-chat** → Settings → **Variables and Secrets** → **Add**.
3. Type: **Secret**. Name: `FIREBASE_SERVICE_ACCOUNT`. Value: open the `.json` file in a text editor and paste everything in it.
4. Save, then delete the downloaded file from your computer.

## 3. Notifications

1. Firebase console → ⚙️ Project settings → **Cloud Messaging** → **Web Push certificates** → **Generate key pair**.
2. Copy the key (it starts with `B…`).
3. Cloudflare → same place as above → add a Secret named `FCM_VAPID_KEY` with that key.

Notifications work on Android, iPhone, Windows and Mac. Players turn them on once per device in **Me**. On iPhone, players must add the app to the Home Screen first (Safari → Share → Add to Home Screen), then turn notifications on
in the app under **Me**.

## 4. Voice rooms (Agora)

1. Sign up at <https://console.agora.io> (free).
2. **Projects** → **Create a new project**. Use case: Social / Chat room. Authentication: **Secured mode: APP ID + Token**.
3. Open the project and copy the **App ID**. Turn on and copy the **Primary Certificate** (App Certificate).
4. Cloudflare → add two Secrets: `AGORA_APP_ID` (the App ID) and `AGORA_APP_CERTIFICATE` (the certificate).

## 5. First start

1. Open the app's address and sign in with the **admin account** (the one used for the website's Admin Portal).
   The app makes that account the 👑 King and creates the channels: Announcements, General, War Room and Officers.
2. Send the link to the kingdom. Players sign up with their in-game name, pick their language and type the kingdom code once.
3. Make moderators in **Members** → tap a player → **Make moderator**.
4. Make officers in **Members** → tap a player → **Make officer**. Only the king, moderators and officers see the Officers
   channel (and any channel marked Private). Officers have no moderator powers.
   The Council voice room is for the king, moderators and R4/R5 players.
5. **Tribe bank** (🏦 tab): only players with rank **R4** or **R5** and the 👑 King see it. They write notes for resources
   given from the tribe bank, crystal loans (with a "paid back" switch) and tick who donated to the bank each month.
   Give ranks in **Members** → tap a player → Rank. The database rules block everyone else from reading it (`k5chat/bank`).
   Players link their other game accounts in **Me** → **Farm accounts**; those farms show up in the bank too. Only the player
   and the bank see them. Every account name is unique: a farm can't use another farm's or a player's name.
6. Players set their own profile picture in **Me** → tap their picture (needs Photos, below).

## Optional: better translations with DeepL

Create a free DeepL API key at <https://www.deepl.com/pro-api> and add it as the Secret `DEEPL_KEY`. Without it, the free
Cloudflare translator is used (about 4,000 messages a day on the free plan).

## GIFs (GIPHY)

1. Go to <https://developers.giphy.com/dashboard/>, sign up, click **Create an API Key**, choose **API**, and give it any name.
2. Copy the key and add it to the `k500-chat` Worker as the Secret `GIPHY_KEY`.

The **GIF** button appears in the message box once the key is set. A new GIPHY key allows 100 searches an hour; searches are
cached for an hour, so a kingdom rarely reaches that. GIPHY can raise the limit for free if you apply for a production key.

## Photos

Photos are shrunk on the phone (longest side 1600px, usually 100-400 KB) and stored in the Workers KV namespace bound as
`PHOTOS` (created automatically on the first deploy). The free plan holds 1 GB and accepts 1,000 new photos a day.

## How it works

- `chat/index.html`, `chat/src/*`: the app (`vite.chat.config.js`, built to `dist-chat/`). `chat/public/sw.js`: its service worker (offline shell, notifications).
- `worker/chat-worker.js` + `wrangler.chat.jsonc`: the app's own Worker.
- `worker/chat-api.js`: `/api/chat/config`, `/api/chat/voice-token`, `/api/chat/notify`, `/api/chat/translate`, `/api/chat/gifs`, `/api/chat/photo`, `/api/chat/push-test`, plus a cron every
  minute for event reminders (15 minutes before) and queued notifications.
- Data lives under `k5chat/` in the Realtime Database: `channels`, `members`, `roles` (king/mod), `mutes`, `bans`, `msgs/<channel>`,
  `reacts`, `pins`, `tr` (cached translations), `events`, `rsvp`, `online`, `typing` (who is typing right now), `voice` (who is in which room), `push` (phone tokens,
  never readable by players), and server-only `queue`, `notified`, `reminded`.
- Joining needs the kingdom code once (the same `rosterJoinKeys` check as the website roster).
- Spam limit: at most 5 messages in any 5 seconds per player, channels and DMs together. Every message is written together with a stamp in
  `k5chat/rate/<uid>` (five time slots); the rules refuse a message whose stamp is missing or whose reused slot is under 5 seconds old,
  so a bot cannot get around it. The app shows a short cooldown note instead of an error. Publish the rules only after the new app is live,
  or players on the old app cannot send messages until they reload.

## Testing locally

`npm run dev:chat`, then open `http://localhost:5174/?emu=1` with the Firebase emulators running
(`firebase emulators:start --only auth,database`). Without `?emu=1` the local page talks to the real project.
