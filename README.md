# Gagan Auto Centre – Workshop billing app

Installable web app (PWA) for **Gagan Auto Centre**: vehicle case registration, parts given to mechanics, final bill with labour, payments with manager → admin approval, WhatsApp messages, Google Sheets storage and nightly Google Drive JSON backup.

**Live app:** https://amanmydesign-ux.github.io/gagan-auto-app/

Built with the same stack Lovable uses (React + Vite + TypeScript + Tailwind CSS), so it can be opened and edited in Lovable via GitHub.

## Users

| ID | Role | Can do |
|---|---|---|
| Malkit | Admin | Everything: generate bill, receive payments, approve manager entries, close cases completely, settings |
| Ekmeet | Admin | Same as Malkit |
| Manager | Manager | Register cases, add items, generate final bill (with admin PIN), enter payments (go to admin for approval) |

First-time PIN for everyone is **1234**; the app asks each user to set their own 4-digit PIN on first login.
Forgot PIN → a new PIN is emailed to the Google account that owns the data Sheet.

## Case flow

1. **Register vehicle** → case no. `GA-0001` (owner, WhatsApp no., vehicle, vehicle no., assigned mechanic, photo from camera or gallery, advance in Cash / UPI / Other).
2. **Add item in case** (big orange button everywhere) → pick the open vehicle → part, qty, rate, mechanic code.
3. **Final bill & close case** → add mechanic labour lines (bill shows only the mechanic **code**), discount → **admin PIN** → advance is adjusted automatically → bill sent on WhatsApp → case moves to **Pending payment**.
4. **Pending payment** has two lists: *Partial / advance paid* and *No payment received*, each with search, sorting (bill, due, name, date), per-case bill / WhatsApp, and bulk WhatsApp to selected or all.
5. **Payments**: admin entries count immediately; manager entries go to **Approvals**, where an admin approves one, selected, or all. Each approved payment sends the customer a WhatsApp with amount paid, total bill and pending amount.
6. When the full amount is received, the case closes by itself, leaves Pending payment and stays in **All cases**. Admins can also close with the PIN, recording the remaining amount.

Other lists: **Receive payment** (any open or billed case), **Advance / partial received** (from the dashboard: vehicles still in repair that have paid something), and **Mechanic payments** (admins): labour from billed cases per mechanic, Gagan Auto share in % or ₹, net payable, day-wise totals, and settle one / selected / all cases with the admin PIN. Everyone is logged out every 2 hours.
7. **All cases** shows every case with full details and CSV export.

## Data

- Works on one device right away (saved in the browser).
- For all devices to share data, connect the Google Sheet backend: see [apps-script/README.md](apps-script/README.md).
- Nightly 12 AM JSON backup into `<folder from Settings>/Year/Month/Date` in Google Drive.

## Develop

```bash
npm install
npm run dev      # http://localhost:5173/gagan-auto-app/
npm run build
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.
