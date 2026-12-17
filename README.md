# Store walk-in tracker

A free, one-page web app for retail stores. It works on phones, tablets and desktops.

**Team link: https://manirathnamt-source.github.io/walkins** (forwards to the live tracker; no Google sign-in; the store or admin PIN protects the data).

- **Floor**: staff tap their own tile each time they start attending a customer. Each walk-in is then marked *Sold* (with bill number and amount), *No sale* (with a reason) or *Service only* (left out of conversion).
- **Bills & matching**: paste the day's bills from the billing system (bill no, amount, staff name or code, time). Each bill is matched to a walk-in by bill number. The page flags bills with no walk-in tap, sales whose bill isn't in the billing system, and staff mismatches.
- **Staff conversion**: walk-ins, sales, conversion %, average bill, lost-sale reasons and walk-ins by hour, for each staff member. With the admin login, a store-wise table for all stores, filtered by cluster manager. Copies as CSV for Excel.
- **Store logins**: each store signs in with its own PIN and sees only its own data. The admin PIN sees all stores and opens Setup. PINs are checked by the Google Sheet script, not in the page.
- **Staff page**: each store adds its own staff (name and billing code) and switches people inactive when they leave. Staff are never deleted, so past walk-ins keep their names.
- **Only the admin removes walk-ins**: store logins have no delete or undo, and the script refuses a removal from a store PIN.
- **Times**: every walk-in records the tap time and the time its outcome was marked, plus the minutes in between. The report shows average minutes per staff member.

Data is saved in a **Google Sheet you own**, and the page is served by a free Google Apps Script in your company Google account. No paid services are used.

## One-time setup (about 10 minutes)

The tracker runs as a Google Apps Script web app inside your company Google account. Only people signed in with a company Google account can open it, and each store then signs in with its own PIN.

1. **Create the script.** Either open a Google Sheet and choose **Extensions → Apps Script**, or create a new project at [script.google.com](https://script.google.com). A standalone script creates its own *Walk-in tracker data* sheet the first time it runs, and Setup links to it.
2. **Add the code.** Replace everything in `Code.gs` with [`apps-script/Code.gs`](apps-script/Code.gs) from this repo.
3. **Add the page.** In Apps Script, click **+** next to *Files*, then **HTML**, and name it exactly **Index**. Replace its contents with the whole of [`index.html`](index.html). Click **Save**.
4. **Set the time zone.** Open **Project Settings** (gear icon) and set the time zone to your stores' zone (for example *(GMT+05:30) India Standard Time*).
5. **Deploy.** Click **Deploy → New deployment** (or **Manage deployments → Edit** if you already deployed). Choose **Web app** and set:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone** (no Google sign-in; the PINs protect the data), or **Anyone within your organization** to also require a company Google sign-in. The setting lives in `apps-script/appsscript.json`

   Choose **New version**, click **Deploy**, and allow the permissions.
6. **Open the web app URL** (ending in `/exec`). That is the tracker. Bookmark it, or add it to the home screen, on each store's phone or tablet.
7. **Connect your data sheet (optional).** In **Setup → Data sheet**, paste the link of the Google Sheet to save into. Without one, the script creates its own sheet.
8. **Set up stores, staff and PINs.** Open **Setup** in the tracker:
   - add your stores, or paste a whole list under **Add many stores from a list** (store name, city, sub-zone, cluster manager)
   - add staff, with each person's code from the billing system
   - give each store a PIN and set an admin PIN
   - click **Save**

   From then on, each device asks for a store login.

## Updating after a change

**Automatic:** every push to `main` that changes `index.html`, `apps-script/` or the deploy script runs the *Deploy to Apps Script* GitHub Action, which pushes the code and moves the live deployment to a new version. It uses the repository secrets `CLASPRC_JSON`, `WIT_SCRIPT_ID`, `WIT_DEPLOYMENT_ID` and `WIT_SHEET_ID`. You can also run it by hand from the Actions tab. If it fails with an authorization error, run `clasp login` again and update `CLASPRC_JSON` with the new `~/.clasprc.json`.

**By hand:** deploy from this repo with [clasp](https://github.com/google/clasp):

1. Once: `npm install -g @google/clasp`, then `clasp login`, and turn on the Apps Script API at [script.google.com/home/usersettings](https://script.google.com/home/usersettings).
2. Once: create `deploy.local.json` (it is not committed) with your ids:
   ```json
   { "SCRIPT_ID": "…", "DEPLOYMENT_ID": "…", "SHEET_ID": "…" }
   ```
   SCRIPT_ID is in Apps Script under Project Settings. DEPLOYMENT_ID is the part of the web app URL between `/s/` and `/exec`. SHEET_ID is the part of the data sheet's URL after `/d/`.
3. Every time: `node scripts/deploy.js`. It pushes `apps-script/Code.gs`, `index.html` (as Index) and the manifest, makes a new version and moves the live deployment to it. The URL stays the same.

The GitHub Pages address (manirathnamt-source.github.io/walkins) is a short link: it forwards to the live tracker.

## Sales data

Paste the billing system's **Bill-wise Sales Summary** report into the **Sales data** tab of the data sheet, all 23 columns as they come, from cell A2 (Ctrl+Shift+V pastes values only). Add each new report below the last one; pasting the same rows twice counts them once.

The script groups the item rows into bills by Outlet Name and Bill Number, takes Net Bill Amount once per bill, adds up Total Sold Qty, and credits the bill to the Salesperson code. Bills with a blank Salesperson (online sales) and bills with a net amount of zero or less (returns) are left out, as is the TOTAL row. The Customer column is never read. Every Salesperson code must match a staff member's billing code on the Staff page.

The script indexes the tab and reuses it for 5 minutes; Admin can press **Refresh sales data** on the Dashboard to read it straight away.

## Day-to-day use

- On each store's device, sign in once with that store's PIN. It stays signed in.
- Staff tap their tile when they start with a customer, then mark the outcome.
- At day end, paste the bills from the billing system into **Bills & matching** and fix anything flagged.
- Managers sign in with the admin PIN to see **Staff conversion** across all stores.

## Notes

- **Offline:** if the internet drops, taps are kept on the device and sent automatically when it's back. The status pill shows how many are waiting.
- **Your data:** the *Walkins* and *Bills* tabs can be read, filtered and downloaded like any sheet. The *Logins* tab is hidden and holds the PINs, so don't share the sheet with staff.
- **Free limits:** Google's free Apps Script quotas are far above what a few stores need. After a year or more of heavy use the sheet gets slow. Copy old rows to an archive sheet once a year to keep it quick.
