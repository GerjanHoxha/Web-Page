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
- If Firebase can't be reached, chat falls back to the visitor's own browser.

## Access

- The admin panel signs in with a Firebase email and password.
- The public Warrior Roster form uses a submission password set in `src/data.js`. This check runs in the browser and is not real security, so the Firebase rules are what protect the data.
