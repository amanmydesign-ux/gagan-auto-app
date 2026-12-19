# Google Sheets + Drive + WhatsApp setup (one time, ~5 minutes)

The app keeps all data in a Google Sheet in the Google account you use here.
That same account receives **PIN reset emails**, and gets the **nightly 12 AM JSON backup** in Google Drive.

## 1. Create the Sheet and the script

1. Open <https://sheets.new> while signed in to the shop's Google account. Name it **Gagan Auto Data**.
2. In the Sheet: **Extensions → Apps Script**.
3. Delete what is in `Code.gs` and paste the full contents of [`Code.gs`](./Code.gs).
4. Click the ⚙️ **Project Settings** (left bar) → tick **Show "appsscript.json" manifest file**. Go back to **Editor**, open `appsscript.json` and replace it with [`appsscript.json`](./appsscript.json).
5. Click 💾 Save.

## 2. Run setup once

1. At the top, choose the function **`setup`** and click **Run**.
2. Google asks for permission: **Review permissions → choose the account → Advanced → Go to project (unsafe) → Allow**.
   (It says "unsafe" only because this is your own private script, not a published app.)
3. Setup creates the tabs (Cases, Items, Payments, Mechanics, Users, Settings), the 3 users with first-time PIN **1234**, 10 mechanic codes (M01–M10), and the **nightly backup at 12 AM (India time)**.

## 3. Deploy as a Web app

1. **Deploy → New deployment** → gear icon → **Web app**.
2. *Execute as*: **Me**. *Who has access*: **Anyone**.
3. **Deploy**, then copy the **Web app URL** (ends with `/exec`).

## 4. Connect the app

On each phone / tablet / computer: log in → **Settings → Google Sheets & Drive** → paste the URL → **Connect**.
Anything already saved on that device is uploaded to the Sheet the first time.

> When you change `Code.gs` later: **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. The URL stays the same.

## 5. Backup folder

**Settings → Backup** holds the Drive folder path (default `Gagan Auto/Backups`). Every night the script saves
`Gagan Auto/Backups/2026/12-December/2026-12-19/gagan-auto-backup-2026-12-19_0000.json`.
Admins can also press **Back up to Drive now**. Vehicle photos are saved in `Gagan Auto/Photos` (viewable by link, so they show in the app).

## 6. WhatsApp automatic messages (Meta WhatsApp Cloud API)

Without this, the app opens WhatsApp with the message typed in and you press Send.
For fully automatic messages:

1. Create a Meta Business account and an app at <https://developers.facebook.com> → **Add product → WhatsApp**.
2. Add and verify the shop's WhatsApp business phone number. Note its **Phone number ID**.
3. Create a **System user** in Business Settings, give it the WhatsApp app, and generate a **permanent access token** with `whatsapp_business_messaging` and `whatsapp_business_management`.
4. In **WhatsApp Manager → Message templates**, create these 3 templates (category *Utility*, language *English*). Meta must approve them, usually within minutes. They are needed because WhatsApp only allows free text to customers who messaged you in the last 24 hours.

| Template name | Header | Body (variables in this exact order) |
|---|---|---|
| `final_bill` | **Document** | `Namaste {{1}} ji, Case No {{2}}: your vehicle {{3}} is repaired and ready. Total bill: {{4}}. Advance/Paid: {{5}}. Balance due: {{6}}. Thank you for choosing Gagan Auto Centre.` |
| `payment_received` | none | `Namaste {{1}} ji, we have received {{2}} for Case No {{3}}. Total bill: {{4}}. Total paid: {{5}}. Pending: {{6}}. - Gagan Auto Centre` |
| `payment_reminder` | none | `Namaste {{1}} ji, reminder from Gagan Auto Centre for Case No {{2}} ({{3}}). Total bill: {{4}}. Pending: {{5}}. Kindly clear it at the earliest. Thank you.` |

5. In the app as admin: **Settings → WhatsApp** → paste the token, Phone number ID, template names (`final_bill`, `payment_received`, `payment_reminder`) and language code (`en`) → **Save** → send a **Test** message.

The token is stored only in the Apps Script's private Script Properties; it never reaches the phones.
Every message sent or failed is listed in the **WhatsApp Log** tab of the Sheet.

### When messages go out automatically
- **Final bill generated** (case closed) → bill message with the PDF bill.
- **Payment received by an admin**, or **manager's payment approved by an admin** → payment details: amount, case, total bill, total paid, pending.
- **Pending payment lists** → per case, selected cases, or all cases with one button.
