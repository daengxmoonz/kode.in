# kode.in Authenticator – 2FA Codes in One Click

A lightweight, encrypted 2FA authenticator for Chrome. One click to scan the QR on screen.

- **Scan in one click.** The screen is checked for a QR first; only if none is found do you draw a box around it. You can also paste or drop a QR image.
- **Encrypted by default.** AES-256-GCM with a key derived from your master password (PBKDF2-SHA256, 600k iterations). Unlocked keys live only in memory and are gone when the browser closes.
- **Phishing warning.** Each account knows its website. Filling a Google code on `g00gle-login.xyz` asks you first.
- **Minimal permissions.** `activeTab`, `scripting`, `storage`, `offscreen`, `alarms`. No access to your sites until you click.
- **Fast to use.** The popup opens straight into search: type, press Enter, and the code is copied. Shift+Enter fills it into the page. Accounts for the site you are on appear first.
- **Imports** from Google Authenticator (export QR), Aegis (plain JSON), 2FAS and `otpauth://` links. **Exports** to an encrypted backup file or a QR per account.
- TOTP (SHA-1/256/512, 6–8 digits, any period), HOTP, Steam Guard and Battle.net.
- **347 services recognised, 268 with a logo** (124 in full colour), matched from the account's service name; no favicon is ever fetched. Any account can also get another logo picked by hand or a picture of your own.
- Auto-lock, clipboard clearing, brute-force backoff, blurred account names, 30-day trash, Windows Hello unlock, Indonesian and English.

## Install (development)

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick this folder.
3. Pin kode.in and press `Alt+Shift+K`.

## Development

No build step: the extension runs straight from `src/`.

```sh
npm test                    # unit tests (Node 20+)
node scripts/locales.mjs    # regenerate _locales from scripts/locales.mjs
npm run zip                 # dist/kode.in-<version>.zip for the Web Store
```

`npm run serve` then open http://localhost:5178/dev/test-page.html for a test page with fake accounts as QR codes (one per step) and OTP forms that check the filled code.

`dev/demo-40-akun.txt` holds 40 fake accounts (all with logos); import it from Settings › Backup & import to fill the popup. Regenerate with `node scripts/demo-accounts.mjs`.

`dev/popup.html` and `dev/options.html` render the UI in a normal tab with a fake `chrome` API, which is handy for design work. They are not part of the package.

## Third-party code

- [jsQR](https://github.com/cozmo/jsQR) 1.4.0, Apache-2.0 (`vendor/jsqr.mjs`, loaded only when scanning)
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4, MIT (`vendor/qrcode.mjs`, loaded only when showing a QR)
- [Google Sans](https://fonts.google.com/specimen/Google+Sans), OFL-1.1 (`src/ui/fonts/`, the code digits and the kode.in wordmark on Windows/Linux)
- Brand logos, bundled locally in `src/lib/services.js` (regenerate with `node scripts/services.mjs <folder>`, see the script header). Brand names and logos belong to their owners.
  - [gilbarbara/logos](https://github.com/gilbarbara/logos) via `@iconify-json/logos`, CC0-1.0 (full-colour logos)
  - [Devicon](https://github.com/devicons/devicon) via `@iconify-json/devicon`, MIT
  - [Token Icons](https://github.com/0xa3k5/web3icons) via `@iconify-json/token-branded`, MIT (crypto exchanges)
  - [Simple Icons](https://simpleicons.org) via `@iconify-json/simple-icons`, CC0-1.0 (single-colour marks and brand colours)

## License

MIT
