# Kingdom 500 Firebase setup

The site uses Firebase Realtime Database for shared site content and Firebase Authentication for the admin login. The client configuration is in `src/firebase-config.js`. Firebase web API keys identify a project and are not service-account credentials.

## Setup

1. In the Firebase console, open the project and make sure Realtime Database is enabled.
2. Under Project settings → General → Your apps, check that the web app configuration matches `src/firebase-config.js`.
3. Under Authentication → Sign-in method, enable Email/Password and Anonymous.
4. Under Authentication → Settings → Authorized domains, add the domain the site is hosted on.
5. Under Authentication → Users, create the admin account.
6. Under Realtime Database → Rules, paste the contents of `database.rules.json`, replace every `REPLACE_WITH_ADMIN_UID` with the admin account's User UID (Authentication → Users), replace `REPLACE_WITH_KINGDOM_CODE` with the kingdom code, and click Publish. Keep the real values out of the repo, which is public.
7. Host the Vite site over HTTPS. The browser imports Firebase's modular SDK from `gstatic`.

## Data layout

- `siteData/stats`, `siteData/councilOfficers`, `siteData/activityFeed`, `siteData/warriors` and `siteData/dutyLog` hold the site content shared with every visitor.
- `chat/messages` holds the live chat (the latest 50 are shown). Any signed-in visitor (anonymous included) can add a message; only the admin can edit or delete one.
- `applications` holds migration requests from the Apply page. Visitors can add one but cannot read them; the admin sees them in the Duty Log tab and can export them as CSV.
- `rosterJoins/<uid>` holds warriors who added themselves on the Roster page. Anyone can read it. A visitor can add or update only their own entry, and only with the kingdom code.
- `rosterJoinKeys/<uid>` holds the code each visitor typed. Nobody can read it, and the rules accept it only if it equals the kingdom code. The repo only has the placeholder `REPLACE_WITH_KINGDOM_CODE`: put the real code there when you paste the rules into Firebase, and never commit it. Roster and Warrior Saga entries are accepted once a visitor's code is on file.
- `players/<uid>/valhalla` holds a player's Valhalla Guide data (speedups, troop numbers, building and research plans) as one JSON string. Players make their own account with email and password on the My Speedups page. Only that player can read or write it, and anonymous visitors can't write there.
- `kingdomPlayers/<uid>` holds each player's card in Warrior Saga (Home → Warrior Saga): name, rank (R1-R5), comment, a small square JPEG photo kept as text, and the time. Anyone can read it. Only a signed-in player (not anonymous) can write their own card, and only once their kingdom code is on file in `rosterJoinKeys/<uid>`. The admin can delete any card. Photos are shrunk in the browser to 480px, so Firebase Storage is not needed.
- `presence/<uid>` holds `{ ts }` for each visitor who has the site open (the online count above the chat). Each visitor can only write their own entry, refreshes it every 4 minutes, and only entries from the last 10 minutes are counted.
- If Firebase can't be reached, chat falls back to the visitor's own browser.
- `k5chat/...` holds the Kingdom 500 Chat app (its own Worker, `k500-chat`): channels, members, roles, messages, events, voice rooms and notification tokens. See [CHAT_APP_SETUP.md](CHAT_APP_SETUP.md).

## Access

- Co-admins: the owner (the `REPLACE_WITH_ADMIN_UID` account) can open the 🛡️ Admins tab in the admin panel, type a short admin name (for example `admin`) and a password, and click Create login & make admin. The site creates a Firebase Auth account `<name>@council.kingdom500.app` and adds its UID to `siteAdmins/<uid>`. Friends then type the admin name and password in the same login boxes. The rules give `siteAdmins` the same rights as the owner on the website paths (`siteData`, `chat/messages`, `applications`, `rosterJoins`, `rosterJoinKeys`, `opinions`, `kingdomPlayers`) but not on the chat app (`k5chat`). Only the owner can read or change `siteAdmins`, so a co-admin can't add or remove admins or lock the owner out. Removing a co-admin takes effect at once. Passwords are never stored in the site code.
- The admin panel signs in with a Firebase email and password. Players use email and password too, so after signing in the admin panel checks that the account can read `applications` (admin only) and signs anyone else out.
- The Apply form has no code: anyone can send a request. The Firebase rules only let visitors add requests, not read, change or delete them.
