# Store walk-in tracker

A free, one-page web app for retail stores. It works on phones, tablets and desktops.

- **Floor**: staff tap their own tile each time they start attending a customer. Each walk-in is then marked *Sold* (with bill number and amount), *No sale* (with a reason) or *Service only* (left out of conversion).
- **Bills & matching**: paste the day's bills from the billing system (bill no, amount, staff name or code, time). Each bill is matched to a walk-in by bill number. The page flags bills with no walk-in tap, sales whose bill isn't in the billing system, and staff mismatches.
- **Staff conversion**: walk-ins, sales, conversion %, average bill, lost-sale reasons and walk-ins by hour, for each staff member and store. Copies as CSV for Excel.
- **Store logins**: each store signs in with its own PIN and sees only its own data. The admin PIN sees all stores and opens Setup. PINs are checked by the Google Sheet script, not in the page.

Data is saved in a **Google Sheet you own**, through a free Google Apps Script. No paid services are used.

## One-time setup (about 10 minutes)

1. **Create the sheet.** Go to [sheets.new](https://sheets.new) and name it something like *Walk-in tracker data*.
2. **Add the script.** In the sheet, open **Extensions → Apps Script**. Delete what's there, paste the whole of [`apps-script/Code.gs`](apps-script/Code.gs), and click **Save**.
3. **Set the time zone.** In Apps Script, open **Project Settings** (gear icon) and set the time zone to your stores' zone (for example *(GMT+05:30) India Standard Time*).
4. **Deploy it.** Click **Deploy → New deployment**. Choose the type **Web app** and set:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**

   Click **Deploy**, then allow the permissions Google asks for. The script only touches this one sheet. Google may warn that the app isn't verified: click **Advanced → Go to (project name)**, because it's your own script.
5. **Copy the Web app URL.** It looks like `https://script.google.com/macros/s/…/exec`.
6. **Connect the tracker.** Either:
   - put the URL in `index.html` at `<meta name="wit-api" content="">` and commit, so every device connects automatically (recommended), or
   - open the tracker, go to **Setup → Connect your Google Sheet**, and paste it there. This connects that one device only.
7. **Set up stores, staff and PINs.** Open **Setup** in the tracker:
   - add your stores and staff, with each person's code from the billing system
   - give each store a PIN and set an admin PIN
   - click **Save**

   From then on, each device asks for a store login.

## Day-to-day use

- On each store's device, sign in once with that store's PIN. It stays signed in.
- Staff tap their tile when they start with a customer, then mark the outcome.
- At day end, paste the bills from the billing system into **Bills & matching** and fix anything flagged.
- Managers sign in with the admin PIN to see **Staff conversion** across all stores.

## Notes

- **Offline:** if the internet drops, taps are kept on the device and sent automatically when it's back. The status pill shows how many are waiting.
- **Your data:** the *Walkins* and *Bills* tabs can be read, filtered and downloaded like any sheet. The *Logins* tab is hidden and holds the PINs, so don't share the sheet with staff.
- **Changing the script:** after editing `Code.gs`, use **Deploy → Manage deployments → Edit → New version**, so the URL stays the same.
- **Free limits:** Google's free Apps Script quotas are far above what a few stores need. After a year or more of heavy use the sheet gets slow. Copy old rows to an archive sheet once a year to keep it quick.
