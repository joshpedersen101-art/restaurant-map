# 🍽️ Our Food Map

A free app for two people to save every restaurant they've eaten at on a shared Google map, with ratings, notes, dishes and photos.

It's a **web app that installs to your home screen** (a "PWA"), so it works on iPhone and Android **without the App Store** and costs **$0**.

**Features**
- 🗺️ Map of all your restaurants. Pin color shows the rating (red / yellow / green, gold = favorite, dashed = want to try). Pins group into numbered bubbles when you zoom out.
- 🔍 Search any restaurant in the world (Google Places), or see "restaurants near me".
- 📌 Long-press the map to drop a pin for food trucks or places Google doesn't know.
- 👆 Tap a restaurant icon on Google's map to add it straight away.
- ⭐ Each of you rates separately (1–10, quarter points like 7.25). One visit holds both of your ratings, and you can rate a place without logging a visit, with optional food / service / atmosphere / value stars.
- 📝 Notes, dishes ("would order again"), photos, and multiple visits per place.
- 🏆 Rankings: "Our top 10 burgers in Utah", switchable between mine, hers and combined.
- 📊 Stats, ❤️ favorites, 🔖 want-to-try list, filters, dark mode, miles/km.
- 🔄 Live sync: when one of you adds a place, it appears on the other's phone.
- ✨ One-tap grammar & spelling fix for notes (free, via LanguageTool; it leaves restaurant and dish names alone).
- 📲 Built-in "Add to home screen?" prompt (one tap on Android; step-by-step on iPhone, since Apple doesn't let websites do it automatically).
- 💾 Export everything to JSON or a spreadsheet (CSV).

---

## Setup (one time, about 30–45 minutes)

You'll set up three free accounts: **Supabase** (stores your data), **Google Cloud** (the map), and **GitHub** (hosts the app). Do them in this order.

### Step 1: Supabase (your database)

1. Go to **supabase.com** → **Start your project** → sign up (GitHub login is easiest).
2. Click **New project**. Name it `food-map`, make up a database password (save it somewhere), pick the region closest to you (e.g. *West US*), and click **Create new project**. Wait about 2 minutes.
3. In the left menu open **SQL Editor** → **New query**.
4. Open the file [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) in this repository, copy **all** of it, paste it into the editor, and click **Run**. You should see "Success. No rows returned."
5. **Tell Supabase your app's address:** **Authentication** → **URL Configuration**.
   - **Site URL:** `https://YOUR-GITHUB-USERNAME.github.io/YOUR-REPO-NAME/`
   - **Redirect URLs:** add that same address, plus `http://localhost:5173` (for testing on a computer).
6. **Copy your keys:** **Project Settings** (gear icon) → **API** (or **API Keys**). Keep this tab open; you'll need:
   - **Project URL** (looks like `https://abcdefgh.supabase.co`)
   - **anon public** key (a long text starting with `eyJ…`), or the **publishable** key (`sb_publishable_…`) if that's what you see. Either works.

> These two values are safe to use in a website. The **service_role / secret** key is NOT. Never put that one anywhere.

### Step 2: Google Cloud (the map + restaurant search)

1. Go to **console.cloud.google.com** and sign in with a Google account.
2. Top bar → project picker → **New project** → name it `food-map` → **Create**, then select it.
3. Left menu → **Billing** → link a billing account (credit card). Google requires a card, but there is a **monthly free allowance** that two people won't come close to. The next steps set limits so you can't be charged by accident.
4. Turn on the three APIs. Search for each in the top search bar and click **Enable**:
   - **Maps JavaScript API**
   - **Places API (New)**
   - **Geocoding API**
5. Make the key: **APIs & Services** → **Credentials** → **Create credentials** → **API key**. Copy it, then click **Edit API key**:
   - **Application restrictions:** *Websites*. Add:
     - `https://YOUR-GITHUB-USERNAME.github.io/*`
     - `http://localhost:5173/*`
   - **API restrictions:** *Restrict key* → tick only **Maps JavaScript API**, **Places API (New)**, **Geocoding API**.
   - **Save**.
6. **Optional, recommended:** make your own Map ID (nicer map, and needed for dark mode to look its best). Go to **Google Maps Platform** → **Map Management** → **Create Map ID** → type *JavaScript*, *Vector* → copy the ID. If you skip this, the app uses Google's demo Map ID.
7. **Safety limits so you never pay:**
   - **Budget alert:** **Billing** → **Budgets & alerts** → **Create budget** → amount **$1** → it emails you if anything ever costs money.
   - **Daily caps:** **APIs & Services** → click **Places API (New)** → **Quotas & System Limits**. Find the *per day* request limits and set them to about **300**. Do the same for **Maps JavaScript API** (map loads per day ≈ **300**) and **Geocoding API** (≈ **100**). If a cap is ever reached, search just stops working until the next day; you won't be billed.

> **How the app keeps Google costs down:** autocomplete uses session tokens (typing + picking = one session), it asks only for the fields it needs, and once a place is saved it's read from your own database, never from Google again. Phone number and website come from Google's most expensive tier (around 1,000 free per month), and each newly added restaurant uses one of those.

### Step 3: GitHub (hosting)

The Supabase address/public key and the Google browser key are already built into the app (`src/lib/config.ts`), so no secrets are needed. (Secrets named `VITE_…` still override them if you ever add them.)

1. **Settings** → **Pages** → **Build and deployment** → **Source:** choose **GitHub Actions**.
2. Go to the **Actions** tab → click **Deploy to GitHub Pages** → **Run workflow** → **Run workflow**. Wait for the green ✓ (about 1–2 minutes).
3. Your app is now live at **`https://YOUR-GITHUB-USERNAME.github.io/YOUR-REPO-NAME/`**

From now on, every change pushed to `main` automatically updates the app. A second workflow, **Keep Supabase awake**, runs every 3 days so your free database never pauses.

### Billing safety (already set up on this project)

- **Daily limits** on every map service, set low enough that a full month at the maximum stays inside Google's free amount.
- **$1 budget with automatic shut-off:** a budget named *Food Map $1 cap* sends updates to a small Cloud Function (`billing-cap`). If spending this month ever reaches $1, it **turns off billing for the project**, which stops the map until you turn billing back on (Google Cloud → Billing → *Link a billing account*). Google's spending data can lag a few hours, so in the worst case it might go a little over $1 before shutting off. Google also emails you at 50%, 90% and 100%.

### Step 4: Install on both phones

**iPhone**
1. Open the link in **Safari** (it must be Safari, not Chrome or a link inside Instagram or Messages previews).
2. Tap the **☰** button (three lines, next to the address bar), then **Share**.
3. Scroll down → **Add to Home Screen** (tap **View More** if needed) → make sure **Open as Web App** is on → **Add**.
4. Open **Food Map** from your home screen and sign in there with your email and password. (The home-screen app has its own login, separate from Safari.)
5. When asked, **Allow** location so the map can show where you are.

**Android**
1. Open the link in **Chrome**.
2. Tap **Install** in the banner, or **⋮** (top right) → **Install app** / **Add to Home screen**.
3. Open **Food Map** from your home screen, sign in, and allow location.

### Step 5: Share the map with your partner

1. **You:** tap **Create account** (email + password) → tap the confirmation link Supabase emails you (it's fine if it opens in Safari) → sign in → tap **Start a new map**.
2. **You:** go to **Settings** → **Send invite link** and text it to your partner, or just tell them the 8-letter invite code.
3. **Your partner:** open the link (or the app), create *their own* account the same way, sign in, and enter the invite code → **Join**.

Now you're both on the same map. 🎉

---

## Everyday use

| To… | Do this |
|---|---|
| Add where you're eating right now | **+** → **Restaurants near me** → tap it |
| Add any restaurant | Type in the search bar, or tap a restaurant icon on the map |
| Add a food truck / unlisted place | Long-press the map (or **+** → **Drop a pin**) |
| Rate a place you've been to again | Open it → **Add visit** |
| Turn a "want to try" into a visit | Open it → **Add visit** |
| See your top 10 | **Rankings** tab → pick *By city*, *By cuisine*, etc. |
| Back up everything | **Settings** → **Export** |

---

## Working on the code (optional)

You need [Node.js](https://nodejs.org) 22+.

```bash
npm install
cp .env.example .env    # then fill in the four values
npm run dev             # opens http://localhost:5173
npm run build           # type-check + production build into dist/
```

**Project layout**

```
src/
  pages/        one file per screen (Map, Rankings, Stats, Settings, Detail, forms, Login)
  components/   reusable pieces (bottom sheet, markers, search, rating inputs, photo picker…)
  hooks/        app-wide state: login + shared data + live sync, settings, GPS, filters
  lib/          Supabase calls, Google Places helpers, formatting, image compression, export
  types/        TypeScript types for the data
supabase/migrations/   the database setup SQL (tables + security rules)
.github/workflows/     auto-deploy to GitHub Pages + keep Supabase awake
```

**How it's built:** React + TypeScript + Vite, `vite-plugin-pwa` (installable, works offline with the last-loaded data), Google Maps via `@vis.gl/react-google-maps` with marker clustering, and Supabase for login (email + password), Postgres with Row Level Security, photo storage and realtime sync. Photos are shrunk to max 1600px JPEG before upload to stay within Supabase's free 1 GB.

---

## Troubleshooting

- **"Almost there! Missing keys"**: a GitHub secret is missing or misspelled. Fix it, then re-run the deploy in the **Actions** tab.
- **Map is gray / "This page can't load Google Maps correctly"**: check the Google key's website restriction matches your GitHub Pages address exactly (`https://USERNAME.github.io/*`), and that billing is linked and all three APIs are enabled.
- **Search says "unavailable"**: **Places API (New)** isn't enabled, or today's quota cap was reached.
- **No confirmation email**: check spam. Supabase's free email sender allows only a few emails per hour, so wait a bit before trying again.
- **"Please confirm your email first"**: tap the link in the email from Supabase, then sign in again.
- **Forgot password**: tap **Forgot password?** on the sign-in screen. The reset link opens in Safari; set the new password there, then sign in to the home-screen app with it.
- **"Invite code not found"**: codes are 8 letters/numbers; check for typos (0 vs O).
- **Database paused** (Supabase emails you): open supabase.com → your project → **Restore**. The keep-awake workflow should prevent this.
- **App didn't update after a change**: close the app fully and reopen it; it updates itself in the background.
