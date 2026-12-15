# Store walk-in tracker

A one-page web app for retail stores:

- **Floor**: staff tap their own tile each time they start attending a customer, then mark the walk-in *Sold* (with bill number and amount), *No sale* (with a reason) or *Service only* (left out of conversion).
- **Bills & matching**: paste the day's bills from the billing system (bill no, amount, staff name/code, time). Each bill is matched to a walk-in by bill number. The page flags bills with no walk-in tap, sales whose bill isn't in POS, and staff mismatches.
- **Staff conversion**: walk-ins, sales, conversion %, average bill, lost-sale reasons and walk-ins by hour, per staff and per store.
- **Setup**: stores, staff (with POS codes), no-sale reasons, and store-wise PIN logins plus an admin PIN.

Works on phones, tablets and desktops. Open `index.html` or the GitHub Pages link.

> Storage: when hosted on GitHub Pages, data is currently kept in each browser (device only). Shared storage across devices is planned with Firebase.
