# LabTrack v2 (test project)

This is your LabTrack site, split into small files. It looks and works like v36, but it
opens faster and is ready for offline mode. **It starts EMPTY and does not touch your live
"labtrack" data.** Instructors keep using the old site while you test.

## What changed
- Code is split by feature (`src/js/`), styles by area (`src/css/`).
- Excel, ZIP and QR tools load only when needed (the first screen opens faster).
- The two big Excel templates load only when you export.
- Installable app + offline copy of the app screens (service worker).
- Search typing fix and faster focus mode (from v36) are included.

## Step 1. Make a TEST Firebase project (once)
1. Firebase console > Add project (for example `labtrack-test`).
2. Build > Authentication > Sign-in method > enable **Email/Password**.
3. Build > Firestore Database > Create database.
4. Project settings > Your apps > add a **Web app** > copy `firebaseConfig`.
5. Done for you: `src/config.js` already holds the test project config (labtrack-v36-test).
6. In the app: Settings > "Firebase security rules" shows the rules. Copy them into
   Firestore > Rules > Publish. The first account you create becomes admin.

## Step 2. Put it on GitHub (phone, Termux)
```
pkg install unzip git
unzip labtrack-v2.zip -d labtrack-v2 && cd labtrack-v2
git init -b main && git add . && git commit -m "LabTrack v2"
git remote add origin https://github.com/YOUR_USER/labtrack-v2.git
git push -u origin main
```
Create the empty repo `labtrack-v2` on GitHub first. Then in the repo:
Settings > Pages > Source: **GitHub Actions**. Wait for the green check in the Actions tab.
Your site: `https://YOUR_USER.github.io/labtrack-v2/`

Every later `git push` rebuilds and publishes by itself. Nothing to install: the build uses
only Node, which GitHub provides.

## Step 3. Test (invite 1 instructor)
- Type "Ahmed" fast in Attendance search and Grades search (Android Chrome and iPhone Safari).
- Open Focus mode and tap through 20 students.
- Add the site to the Home Screen. Open it, then turn on airplane mode: the screens should still open.
- Try two phones editing the same lab.

## Files
- `src/js/NN-name.js` feature files, joined in number order by `build.mjs`.
- `src/config.js` your Firebase config. `src/sw.js` offline helper.
- `node tools/check.mjs` builds and checks the code (optional on a computer).
- `node build.mjs` builds the live app (the new grading screens are on since 27 Dec 2026).
- `node build.mjs --preview` builds the same app into `dist/preview`, so the old preview link
  still opens. `?demo=1` on any build runs sample data with no database; `?demo=default` runs a
  course set up the old way, to check that its marks still come out the same.
- Going back to the app as it was before 27 Dec 2026: `git revert <the switch-over commit>`.

## Good to know
- Your old site and this one share the same GitHub address, so this app saves its config under
  a different name. It will not pick up the old site's Firebase setting.
- The backup JSON from the old site cannot be re-imported yet. For testing, add a few labs with
  the Excel import. A restore tool is a good next step.
- Offline data for students (Phase 2) still uses the existing "store on this device" switch in Settings.
