# Privacy policy – kode.in

_Last updated: 1 December 2026_

kode.in is a two-factor authentication (2FA) code generator for Chrome. It is built so that your secrets never leave your device.

## What kode.in stores

- **Your accounts** (service name, account name, secret key and code settings), encrypted with AES-256-GCM. The encryption key is derived from your master password (PBKDF2-SHA256, 600,000 iterations) and is never stored in plain form.
- **Preferences** such as the auto-lock time and clipboard timer. These contain no secrets.

Everything is kept in Chrome's local extension storage on your computer. Nothing is synced to Google or any other cloud.

## What kode.in sends

Nothing. kode.in has no server, no analytics, no crash reporting and no advertising. It makes no network requests.

## Page access

kode.in uses the `activeTab` permission, so it can only touch the tab you are on **after you click it**:

- **Scan** takes a screenshot of the visible tab to find a QR code. The screenshot is processed in memory and discarded.
- **Fill** types the current code into the code field of that page.

It does not read, store or transmit the content of the pages you visit.

## Backups

Backups are files you download yourself, encrypted with a password you choose. kode.in does not upload them anywhere.

## Contact

Questions: open an issue at https://github.com/daengxmoonz/kode.in/issues.
