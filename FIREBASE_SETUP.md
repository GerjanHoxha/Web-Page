# Kingdom 500 Firebase setup

The site uses Firebase Realtime Database for shared site content and Firebase Authentication for the admin login. The client configuration is in `src/firebase-config.js`. Firebase web API keys identify a project and are not service-account credentials.

## Setup

1. In the Firebase console, open the project and make sure Realtime Database is enabled.
2. Under Project settings → General → Your apps, check that the web app configuration matches `src/firebase-config.js`.
3. Under Authentication → Sign-in method, enable Email/Password and Anonymous.
4. Under Authentication → Settings → Authorized domains, add the domain the site is hosted on.
5. Under Authentication → Users, create the admin account.
6. Under Realtime Database → Rules, paste the contents of `database.rules.json`, replace every `REPLACE_WITH_ADMIN_UID` with the admin account's User UID (Authentication → Users), and click Publish.
7. Host the Vite site over HTTPS. The browser imports Firebase's modular SDK from `gstatic`.

## Data layout

- `siteData/stats`, `siteData/councilOfficers`, `siteData/activityFeed`, `siteData/warriors` and `siteData/dutyLog` hold the site content shared with every visitor.
- `chat/messages` holds the live chat (the latest 50 are shown). Any signed-in visitor (anonymous included) can add a message; only the admin can edit or delete one.
- `applications` holds migration requests from the Apply page. Visitors can add one but cannot read them; the admin sees them in the Duty Log tab and can export them as CSV.
- `rosterJoins/<uid>` holds warriors who added themselves on the Roster page. Anyone can read it. A visitor can add or update only their own entry, and only with the kingdom code.
- `rosterJoinKeys/<uid>` holds the code each visitor typed. Nobody can read it; the rules accept it only if it equals the kingdom code (`'500'` in `database.rules.json`). To change the code, edit that value in the rules and publish. It never appears in the site's source code.
- `players/<uid>/valhalla` holds a player's Valhalla Guide data (speedups, troop numbers, building and research plans) as one JSON string. Players make their own account with email and password on the My Speedups page. Only that player can read or write it, and anonymous visitors can't write there.
- `kingdomPlayers/<uid>` holds each player's card in Warrior Saga (Home → Warrior Saga): name, rank (R1-R5), comment, a small square JPEG photo kept as text, and the time. Anyone can read it. Only a signed-in player (not anonymous) can write their own card, and only once their kingdom code is on file in `rosterJoinKeys/<uid>`. The admin can delete any card. Photos are shrunk in the browser to 480px, so Firebase Storage is not needed.
- If Firebase can't be reached, chat falls back to the visitor's own browser.

## Access

- The admin panel signs in with a Firebase email and password. Players use email and password too, so after signing in the admin panel checks that the account can read `applications` (admin only) and signs anyone else out.
- The Apply form has no code: anyone can send a request. The Firebase rules only let visitors add requests, not read, change or delete them.
