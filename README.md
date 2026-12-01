# Home Expenses

A shared expense tracker for two people (or a whole household). It works on iPhone and Android as an app installed from the browser, with no App Store and no cost.

- Add an expense on one phone and it shows up on the other within a second or two.
- It works offline. Expenses added with no signal sync when you're back online.
- Stats show the month total, the change from last month, spending per day, spending by category, who paid, a 6-month trend and the biggest expenses.
- Under **Who paid**, it shows how much one person owes the other if you split everything evenly.
- You can export everything to CSV.

**Cost: ₹0.** It runs on Firebase's free Spark plan, which needs no credit card. A household uses a tiny fraction of the free limits (50,000 reads and 20,000 writes per day, 1 GB of storage).

---

## One-time setup (about 10 minutes, on a laptop)

### 1. Create a free Firebase project
1. Go to <https://console.firebase.google.com> and sign in with any Google account.
2. Click **Create a project**, give it a name (e.g. `home-expenses`) and turn **off** Google Analytics. Click **Create**.

### 2. Turn on sign-in
1. In the left menu, go to **Build → Authentication** and click **Get started**.
2. Open the **Sign-in method** tab, choose **Anonymous**, turn it **on** and click **Save**.

   Nobody needs to type a password. Each phone gets its own private ID, and the household code decides who can see what.

### 3. Create the database
1. Go to **Build → Firestore Database** and click **Create database**.
2. Choose a location close to you (e.g. `asia-south1 (Mumbai)`).
3. Choose **Start in production mode**. The real rules get uploaded in step 5.

### 4. Connect the app to your project
1. Click the gear icon, then **Project settings**. Under **Your apps**, click the **`</>`** (Web) icon.
2. Give it a nickname, leave "Firebase Hosting" unticked and click **Register app**.
3. Firebase shows you a `firebaseConfig = { ... }` block. Copy those six values into [`public/firebase-config.js`](public/firebase-config.js), replacing the `PASTE_...` placeholders.

### 5. Publish it (free hosting on Firebase)
Run these in a terminal from this folder:

```bash
npx firebase-tools login
npx firebase-tools deploy --project YOUR_PROJECT_ID
```

This uploads the app and the security rules ([`firestore.rules`](firestore.rules)). Your app is now live at:

```
https://YOUR_PROJECT_ID.web.app
```

Run the same `deploy` command whenever you change the code.

---

## Install it on both phones

**iPhone (Safari only, not Chrome):**
1. Open `https://YOUR_PROJECT_ID.web.app` in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Open the app **from the new home-screen icon**. iOS keeps the home-screen app's data separate from Safari, so set up the household in the installed app.

**Android (Chrome):**
1. Open the same link in **Chrome**.
2. Tap the **⋮** menu, then **Add to Home screen** (or **Install app**).
3. Open it from the home-screen icon.

## Link the two phones
1. **Phone 1:** choose **Start a new household** and enter your name. You'll land on Settings, which shows a code like `K7QM-3HXP-9WTR-B2NC`.
2. Tap **Share invite** (or **Copy code**) and send it to your partner.
3. **Phone 2:** choose **Join your partner**, paste the code and enter their name.

You now share one live expense list. Save the code somewhere safe (e.g. in Notes). If an app is ever deleted and reinstalled, joining again with the code brings everything back.

> Anyone with the code can see and edit your expenses, so only share it with your partner. It's 16 random characters, so nobody can guess it.

---

## Try it without Firebase
Serve the `public` folder and open it with `?demo`:

```bash
cd public && python3 -m http.server 8000
# open http://localhost:8000/?demo
```

Demo data stays in that browser only. If you open two tabs, you can watch them update each other live.

## Files

| File | What it is |
|---|---|
| `public/index.html`, `app.js`, `styles.css` | The app itself: plain HTML/JS, no build step |
| `public/firebase-config.js` | Your Firebase project's config (paste yours here) |
| `public/sw.js`, `manifest.webmanifest`, `icons/` | Lets it install to the home screen and open offline |
| `firestore.rules` | Security: only members of a household can read or write its expenses |
| `firebase.json` | Tells `firebase deploy` what to upload |

## Customising
- **Categories:** edit the `CATEGORIES` list at the top of `public/app.js`.
- **Currency:** change it in the app under Settings → Household.
- After changing the app's files, bump `CACHE` in `public/sw.js` (e.g. `-v2`) so installed apps pick up the update.
