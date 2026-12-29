# Mingleo

Mingleo is an adults-only community for paid one-to-one conversations. Seekers pay for chats and do not earn from them. Companions pay for a six-month membership and earn for completed chats.

Creators can also sell view-once media to adults in Kenya. Escort profiles are a separate option; people can choose creator, escort, or both.

## Run locally

Requirements: Node.js 20.9 or newer and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Accounts, payment records, membership state, and messages are stored in `data/mingleo.db`.

## IntaSend payments

Set `INTASEND_PUBLISHABLE_KEY` and `INTASEND_SECRET_KEY` from the IntaSend dashboard. Keep `INTASEND_TEST_MODE=true` while testing; set it to `false` for production. Set `APP_URL` to the public HTTPS origin before testing callbacks.

- Seekers pay USD 5 for each new conversation and do not receive chat earnings.
- Companions pay KES 299 for six months of membership.
- After both people mark a conversation complete, the companion receives a USD 2 ledger earning; the remaining USD 3 is retained by Mingleo before payment-processing and operating costs.
- Payment status is checked server-to-server with IntaSend before membership or a conversation is activated. Configure IntaSend to send payment and payout events to `/api/payments/webhook`.

Use the hosted IntaSend checkout. Mingleo does not collect card numbers.

## Payouts

Eligible companions and creators connect a Kenyan M-Pesa number. The number and account-holder name are encrypted in the database with `PAYOUT_ENCRYPTION_KEY`; generate a long, unique secret and keep it outside source control. Configure `PAYOUT_CRON_SECRET` and invoke `/api/admin/payouts/weekly` from a trusted scheduler with an admin-approved exchange rate:

```json
{ "rates": { "KES": 130 } }
```

The rate above is an example only. Send the JSON body with `Authorization: Bearer <PAYOUT_CRON_SECRET>`. A payout batch is created only when available earnings total at least KES 1,500. Earnings remain unpaid until IntaSend confirms the transfer.

## Creator content

Creators in Kenya can upload JPEG, PNG, WebP, MP4, or WebM files up to 25 MB. Media is encrypted with `PRIVATE_DATA_ENCRYPTION_KEY` before it is stored outside the public directory; the key also protects private escort contact details. Buyers receive one authenticated view after a successful IntaSend payment. A one-time view cannot prevent screenshots or screen recording. Keep the database and `private-media` directory on the same persistent, protected volume and back them up securely.

## Escort identity verification

Escort profiles use Smile ID SmartSelfie Compare to match the encrypted profile portrait against a live selfie and liveness frames. Mingleo encrypts the stored portrait and shows it only to signed-in adults in Kenya after verification. Live camera frames are sent to Smile ID for the check and are not persisted by Mingleo. Users must explicitly consent and review `SMILE_ID_PRIVACY_NOTICE_URL`.

Configure `SMILE_ID_PARTNER_ID`, `SMILE_ID_API_KEY`, `SMILE_ID_ENV`, an HTTPS `APP_URL`, and a public HTTPS privacy notice URL. Configure the Smile ID partner account for SmartSelfie Compare and allow the callback at `/api/verification/smile/webhook`. Production deployments refuse to run verification in sandbox mode. Smile ID sandbox must only receive test data; use production credentials only after enabling production access with Smile ID.

The listing becomes discoverable only after a signed Smile ID callback reports a clear result and the server confirms the result through Smile ID's status API. Non-clear results do not publish the profile. Escort signup costs KES 500; revealing private contact details costs KES 300.

## Trust and safety integrations

Before accepting live payments, publish the operating entity, privacy/refund terms, and support process. Add email verification, password reset, rate limiting, and moderation/reporting before public launch. Mingleo is adults-only; conversation companions are not counsellors or emergency responders.

Before accepting live payments, publish the operating entity, privacy/refund terms, and support process. Add email verification, password reset, rate limiting, and moderation/reporting before public launch. Mingleo is adults-only; conversation companions are not counsellors or emergency responders.

## Deployment notes

This starter uses SQLite for a single persistent Node.js instance. `DATABASE_PATH` can point to a mounted persistent volume. Do not deploy with an ephemeral filesystem or multiple app instances; move the database to a managed production database and add backups before launch.

## Checks

```bash
npm run lint
npm run build
```
