<p align="center">
  <img src="store/marquee-1400x560.png" alt="kode.in: 2FA codes in one click" width="100%" />
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/lmeacibbbnmmicemfiacfkdhigjnnhgb"><img src="https://img.shields.io/badge/Get%20it%20for-Chrome-1a73e8?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Get it for Chrome" /></a>
  &nbsp;
  <a href="#install"><img src="https://img.shields.io/badge/Install-guide-27272a?style=for-the-badge&logo=readthedocs&logoColor=white" alt="Install guide" /></a>
  &nbsp;
  <a href="https://github.com/daengxmoonz/kode.in/issues/new"><img src="https://img.shields.io/badge/Report-a%20bug-27272a?style=for-the-badge&logo=github&logoColor=white" alt="Report a bug" /></a>
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/lmeacibbbnmmicemfiacfkdhigjnnhgb"><img src="https://img.shields.io/chrome-web-store/v/lmeacibbbnmmicemfiacfkdhigjnnhgb?style=flat-square&color=1a73e8&label=chrome%20web%20store" alt="Chrome Web Store version" /></a>
  <a href="https://chromewebstore.google.com/detail/lmeacibbbnmmicemfiacfkdhigjnnhgb"><img src="https://img.shields.io/chrome-web-store/users/lmeacibbbnmmicemfiacfkdhigjnnhgb?style=flat-square&color=1a73e8" alt="Chrome Web Store users" /></a>
  <a href="https://chromewebstore.google.com/detail/lmeacibbbnmmicemfiacfkdhigjnnhgb"><img src="https://img.shields.io/chrome-web-store/rating/lmeacibbbnmmicemfiacfkdhigjnnhgb?style=flat-square&color=1a73e8" alt="Chrome Web Store rating" /></a>
  <img src="https://img.shields.io/badge/Manifest-V3-1a73e8?style=flat-square" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/encryption-AES--256--GCM-34a853?style=flat-square" alt="AES-256-GCM encryption" />
  <img src="https://img.shields.io/badge/data%20collected-none-34a853?style=flat-square" alt="No data collected" />
  <img src="https://img.shields.io/badge/works%20on-Chrome%20%C2%B7%20Edge%20%C2%B7%20Brave-71717a?style=flat-square" alt="Works on Chrome, Edge and Brave" />
  <img src="https://img.shields.io/github/license/daengxmoonz/kode.in?style=flat-square&color=71717a" alt="MIT license" />
</p>

<p align="center">
  Your 2FA codes, <b>one click away</b> in Chrome.<br />
  Click <b>Scan</b> on a page with a QR code and the account is added. Press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd>, hit <kbd>Enter</kbd>, and the code is copied.<br />
  Encrypted on your device. Offline, no account, no cloud.
</p>

---

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="store/1-codes.png" alt="The popup showing 2FA codes, with the account for the current site on top" /><br /><sub><b>The code you need, on top.</b> Accounts for the site you're on come first. Big digits, a countdown ring, and the next code in the last seconds.</sub></td>
    <td width="50%"><img src="store/2-scan.png" alt="Selecting a QR code on a setup page" /><br /><sub><b>Scan from the screen.</b> One click finds the QR on the page. If it can't, drag a box around it.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="store/3-phishing.png" alt="Warning that the site does not match the account" /><br /><sub><b>Phishing warning.</b> Every account knows its website. Filling a Northwind code on <code>n0rthwind-login.xyz</code> stops and asks first.</sub></td>
    <td width="50%"><img src="store/4-icons.png" alt="Icon picker with brand logos" /><br /><sub><b>Logos for 268 services.</b> Recognised from the service name. Pick another one yourself, or upload your own picture.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="store/5-settings.png" alt="Settings page" /><br /><sub><b>Settings that stay out of the way.</b> Dark or light, auto-lock, clipboard clearing, Windows Hello, encrypted backups.</sub></td>
  </tr>
</table>

<sub>Northwind is a made-up site, and every account in the screenshots is fake.</sub>

## Features

| | |
| --- | --- |
| **Scan in one click** | The visible tab is checked for a QR code first. Only if none is found do you draw a box around it. You can also paste (<kbd>Ctrl</kbd>+<kbd>V</kbd>) or drop a QR image, or type the secret key. |
| **Fill or copy** | <kbd>Enter</kbd> copies the code, <kbd>Shift</kbd>+<kbd>Enter</kbd> types it into the page, including sites with one box per digit. |
| **Phishing warning** | Each account remembers its login site. Filling it anywhere else asks you first. |
| **Encrypted by default** | AES-256-GCM. The key comes from your master password (PBKDF2-SHA256, 600,000 iterations) and only lives in memory while unlocked. |
| **Windows Hello** | Unlock with your PIN, face or fingerprint (WebAuthn PRF). The master password still works. |
| **Auto-lock & clipboard clearing** | Locks after a few idle minutes and always when the browser closes. Copied codes are wiped from the clipboard after 30 seconds. |
| **Brute-force backoff** | After 5 wrong passwords, every attempt waits longer. |
| **Logos for 268 services** | Full-colour logos for 347 recognised services, bundled locally. No favicon is ever fetched. Pick another logo or upload your own picture. |
| **Every code type** | TOTP (SHA-1, SHA-256, SHA-512; 6–8 digits; any period), HOTP, Steam Guard and Battle.net. |
| **Import & export** | Imports Google Authenticator export QRs, Aegis (plain JSON), 2FAS and `otpauth://` links. Exports an encrypted backup file, or moves accounts to your phone as Google Authenticator transfer QRs (works with Google Authenticator, Aegis, 2FAS, Ente). |
| **Small touches** | Select several accounts to delete at once (long press or right click a card), pin and reorder accounts, blur account names while screen sharing, 30-day trash, dark and light themes, English and Indonesian. |

### Keyboard shortcuts

| Where | Keys |
| --- | --- |
| Anywhere | <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd> open kode.in |
| Popup | Just type to search · <kbd>Enter</kbd> copy the first code · <kbd>Shift</kbd>+<kbd>Enter</kbd> fill it into the page |
| Account list | <kbd>↑</kbd> <kbd>↓</kbd> move · <kbd>Enter</kbd> copy · <kbd>Shift</kbd>+<kbd>Enter</kbd> fill · <kbd>E</kbd> edit · <kbd>P</kbd> pin · <kbd>/</kbd> search · <kbd>Esc</kbd> close |
| Select mode | <kbd>Space</kbd> or <kbd>Enter</kbd> select · <kbd>Esc</kbd> leave select mode |

## Install

**From the Chrome Web Store (recommended):** open **[kode.in on the Chrome Web Store](https://chromewebstore.google.com/detail/lmeacibbbnmmicemfiacfkdhigjnnhgb)** and click **Add to Chrome**. Updates arrive automatically.

**Manual install (latest build from GitHub):**

1. Download **[kode.in.zip](https://github.com/daengxmoonz/kode.in/releases/latest/download/kode.in.zip)** from the [latest release](https://github.com/daengxmoonz/kode.in/releases/latest) and unzip it. (There's no build step, so a `git clone` of this repo works too.)
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the unzipped folder (the one with `manifest.json`).
4. Pin the blue ring icon and press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd>. Choose a master password and you're set.

Works the same in Edge (`edge://extensions`) and Brave (`brave://extensions`).

> [!IMPORTANT]
> The master password can't be recovered. Make an encrypted backup from **Settings › Backup & import** once your accounts are in.

**Moving from another app?** Export from Google Authenticator (Transfer accounts › Export) and hold the phone up to your webcam in **Settings › Backup & import › Scan from your phone**, or import an Aegis or 2FAS file from **Settings › Backup & import**.

## How it works

- **Scan:** `chrome.tabs.captureVisibleTab` takes one picture of the tab you clicked on. [jsQR](https://github.com/cozmo/jsQR) looks for a QR at several sizes. If none is found, a small overlay lets you draw a box, and only that box is decoded. The picture stays in memory and is thrown away.
- **Codes:** HOTP and TOTP (RFC 4226 / 6238) are computed with WebCrypto HMAC, including Steam's 5-character alphabet.
- **Vault:** a random data key encrypts your accounts with AES-256-GCM. That key is wrapped by your password (PBKDF2-SHA256, 600k iterations) and, if you turn it on, by Windows Hello (WebAuthn PRF + HKDF). While unlocked it sits in `chrome.storage.session`, which is kept in memory only.
- **Fill:** `chrome.scripting` runs one small function in the current tab that finds the one-time-code field (or a row of single-digit boxes) and types the code. The site's domain is checked against the account's first.
- **Logos:** generated into `src/lib/services.js` from open icon sets and bundled. Nothing is downloaded at run time.

## Permissions

| Permission | Why |
| --- | --- |
| `activeTab` | Scan or fill only the tab you clicked on, only when you click |
| `scripting` | Draw the scan box and type the code into the page |
| `storage` | Keep the encrypted accounts and your settings |
| `offscreen` | Clear the clipboard after you copy a code |
| `alarms` | Lock kode.in after the idle time you chose |

No host permissions, no network requests, no remote code. See the [privacy policy](PRIVACY.md).

## Development

No build step: the extension runs straight from `src/`.

```sh
npm test                        # unit tests (Node 20+): OTP vectors, vault, backups, services
node scripts/locales.mjs        # regenerate _locales from scripts/locales.mjs
node scripts/services.mjs <dir> # regenerate the service list and logos (see the script header)
node scripts/store-shots.mjs    # re-render the images in store/ with headless Chrome
npm run zip                     # dist/kode.in-<version>.zip for the Web Store
```

- `npm run serve`, then open http://localhost:5178/dev/test-page.html for fake accounts as QR codes and OTP forms that check the filled code.
- `dev/popup.html` and `dev/options.html` render the UI in a normal tab with a fake `chrome` API, handy for design work.
- `dev/demo-40-akun.txt` holds 40 fake accounts (all with logos). Import it from **Settings › Backup & import** to fill the popup.

`dev/`, `tests/`, `scripts/` and `store/` are not part of the package.

## Third-party code

- [jsQR](https://github.com/cozmo/jsQR) 1.4.0, Apache-2.0 (`vendor/jsqr.mjs`, loaded only when scanning)
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4, MIT (`vendor/qrcode.mjs`, loaded only when showing a QR)
- [Google Sans](https://fonts.google.com/specimen/Google+Sans), OFL-1.1 (`src/ui/fonts/`, the code digits and the kode.in wordmark on Windows and Linux)
- Brand logos, bundled in `src/lib/services.js`. Brand names and logos belong to their owners.
  - [gilbarbara/logos](https://github.com/gilbarbara/logos) via `@iconify-json/logos`, CC0-1.0 (full-colour logos)
  - [Devicon](https://github.com/devicons/devicon) via `@iconify-json/devicon`, MIT
  - [Web3 Icons](https://github.com/0xa3k5/web3icons) via `@iconify-json/token-branded`, MIT (crypto exchanges)
  - [Simple Icons](https://simpleicons.org) via `@iconify-json/simple-icons`, CC0-1.0 (single-colour marks and brand colours)

## License

[MIT](LICENSE) © daengxmoonz
