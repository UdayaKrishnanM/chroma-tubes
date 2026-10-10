# Publishing Chroma Tubes on Google Play, step by step

You don't need Android Studio. GitHub builds the app for you, for free.
Expected cost: **$25** (Google Play account, one-time). Everything else is free.
Expected time: about **1 day of setup**, then **14+ days of closed testing** (Google's rule for new personal accounts), then review.

---

## Step 1: Put in your details (5 minutes)

1. Open `src/js/config.js` and change:
   - `supportEmail` to your email
   - `privacyPolicyUrl` to `https://udayakrishnanm.github.io/chroma-tubes/privacy.html`
2. Open `docs/privacy.html` and replace `your-email@example.com` (2 places) with your email.
3. Optional: to use a different app id than `com.chromatubes.puzzle`, change it **now** (it can never change after publishing) in `capacitor.config.json`, `src/js/config.js`, `android/app/build.gradle` (`namespace` and `applicationId`), and `android/app/src/main/res/values/strings.xml`, and move `MainActivity.java` to the matching folder.

## Step 2: Put the project on GitHub (10 minutes)

1. Create a free account at github.com, then create a new repository named `chroma-tubes`.
2. Upload this whole folder to it (GitHub Desktop is the easiest way). The `.gitignore` already excludes junk and secrets.
3. **Privacy policy hosting:** in the repo, go to Settings → Pages → Source: *Deploy from a branch*, Branch `main`, folder `/docs`. After a minute your policy is live at the URL from Step 1.

## Step 3: Get a test APK and try it on your phone (15 minutes)

1. In the repo, open the **Actions** tab. The "Build Android app" workflow runs on every push (or click *Run workflow*).
2. It runs all the automated tests first, then builds. When it's green, open the run and download **chroma-tubes-debug-apk**.
3. Copy the `.apk` to your Android phone and open it (allow "install unknown apps" when asked).
4. Play a few levels. Ads show as Google **test ads**, which is expected.

## Step 4: Create your signing key (10 minutes, do it once, keep it forever)

Google Play needs every upload signed with *your* key. You need Java installed (it comes with Android Studio, or get it from adoptium.net).

```bash
keytool -genkeypair -v -keystore chroma-upload.keystore -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000
```

It asks for a password and your name. **Back up the `.keystore` file and password somewhere safe** (for example a password manager plus a USB drive). Never put it in the repo.

Then add 4 secrets in GitHub → repo Settings → Secrets and variables → Actions → *New repository secret*:

| Secret name | Value |
|---|---|
| `KEYSTORE_BASE64` | the keystore as text: run `base64 -w0 chroma-upload.keystore` (macOS: `base64 -i chroma-upload.keystore`) and paste the output |
| `KEYSTORE_PASSWORD` | your keystore password |
| `KEY_ALIAS` | `upload` |
| `KEY_PASSWORD` | your key password (same as above if you pressed Enter) |

Run the workflow again. You now also get **chroma-tubes-release-aab**, the file you upload to Google Play.

Play App Signing is on by default, so Google keeps the final key. If you ever lose this upload key, Google support can reset it.

## Step 5: AdMob, to earn money from ads (20 minutes + approval wait)

1. Sign up at admob.google.com using the same Google account as Play Console.
2. *Apps → Add app → Android → "Is the app listed on a supported app store?" → No* (for now). Name it Chroma Tubes.
3. Create 2 ad units: **Interstitial** and **Rewarded**.
4. Put the ids in:
   - `src/js/config.js`: the `REAL_IDS` interstitial and rewarded ids, then set `USE_TEST_ADS = false`
   - `android/app/src/main/res/values/strings.xml`: `admob_app_id` (the **App ID**, which contains a `~`)
5. Set up the privacy message: AdMob → Privacy & messaging → GDPR → create a message for your app (needed for EU/UK users; the game already shows it automatically).
6. **Never tap your own real ads.** Use test ads while testing, or add your phone as a test device in AdMob.

> Tip: keep `USE_TEST_ADS = true` for the closed test, and switch to real ids for the production release.

## Step 6: Google Play Console ($25)

1. Sign up at play.google.com/console and pay the **$25 one-time** fee. Complete identity verification.
2. **Create app**: name *Chroma Tubes*, default language English, **Game**, **Free**.
3. Fill in **App content** (left menu → Policy → App content):
   - **Privacy policy**: your GitHub Pages URL
   - **Ads**: *Yes, my app contains ads*
   - **App access**: *All functionality available without special access*
   - **Content rating**: answer the questionnaire (no violence, no gambling, no user chat, no data sharing beyond ads). Expect *Everyone / PEGI 3*.
   - **Target audience**: choose **13+** age groups (13–15, 16–17, 18+). Choosing under-13 brings extra Families-policy requirements for ads.
   - **Advertising ID**: *Yes*, used for *Advertising or marketing*.
   - **Data safety** (based on what the AdMob SDK collects):
     - Does your app collect or share user data? **Yes**
     - Data types: **Device or other IDs**, **Approximate location**, **App interactions**, **Crash logs**, **Diagnostics**
     - For each one: collected (not shared, since sharing with a service provider doesn't count), **not** required to be optional, purposes **Advertising or marketing**, **Analytics**, **Fraud prevention, security, and compliance**
     - Encrypted in transit: **Yes**
     - Way to request deletion: **No** (no accounts; progress stays on the device)
   - **Government app / Financial features / Health**: No
4. **Store listing**: copy the text from `store/listing.md` and upload the images from `store/`.

## Step 7: Closed testing, 12 testers for 14 days (new personal accounts only)

1. Testing → **Closed testing** → Create track → add testers by email (make a Google Group, or a list). Recruit **15+ people** so you stay above 12 if someone drops out.
2. Create a release and upload the `.aab` from Step 4. Send testers the opt-in link. They must accept **and install** the app.
3. Keep the test running for **14 days in a row**. Ask testers to actually play it, since Google checks engagement.
4. Then go to Dashboard → **Apply for production access** and answer the questions about your test.

(Organization accounts skip this step but need a registered business and a D-U-N-S number.)

## Step 8: Production release

1. Testing → Production → Create release → upload the `.aab` (the same one, or a new build with real ad ids).
2. Countries: all, or start with India.
3. Send for review. It usually takes a few days.

## Releasing updates later

1. Edit the game, then bump the version in **two** places:
   - `android/app/build.gradle`: `versionCode` +1 (2, 3, 4…) and `versionName` ("1.0.1")
   - `src/js/config.js`: `version`
2. Push to GitHub, download the new `.aab`, upload it as a new release.

## Adding more levels later

`node scripts/generate-levels.js` regenerates `src/js/levels.data.js`. Change the counts at the top of that script. Every generated level is proven solvable by the solver, and the unit tests re-check them all.
