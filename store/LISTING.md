# Chrome Web Store listing — copy and paste

Everything the Chrome Web Store Developer Dashboard asks for, in the order the forms ask for it.
The images in this folder are rendered by `node scripts/store-shots.mjs`.

## Package

- Upload: `dist/kode.in-<version>.zip` (made by `npm run zip`, or the `kode.in.zip` from the latest GitHub release)

## Store listing tab

**Name** (from the manifest): `kode.in Authenticator – 2FA Codes in One Click`

**Summary** (max 132 chars, from the manifest):
```
Lightweight, encrypted 2FA codes. One click to scan a QR on screen. Offline, no account, no cloud.
```

**Description:**
```
Your 2FA codes, one click away in Chrome.

Click Scan on a page that shows a 2FA QR code and the account is added. Press Alt+Shift+K, hit Enter, and the code is copied. Shift+Enter types it straight into the page.

WHAT YOU GET
• Scan from the screen: the visible tab is checked for a QR code. If it can't find one, drag a box around it. Pasting or dropping a QR image works too.
• The right code on top: accounts for the site you are on come first. Big digits, a countdown ring and the next code in the last seconds.
• Phishing warning: every account knows its website. Filling a code on a look-alike domain stops and asks you first.
• Logos for 268 services, bundled in the extension (no favicons fetched). Pick another logo or upload your own picture.
• Every code type: TOTP (SHA-1, SHA-256, SHA-512, 6–8 digits, any period), HOTP, Steam Guard and Battle.net.
• Import from Google Authenticator (export QR), Aegis, 2FAS and otpauth:// links. Scan a phone's export QR with your webcam. Export an encrypted backup file, or move accounts to your phone as transfer QRs.
• Select several accounts to delete at once, pin and reorder accounts, blur account names while screen sharing, 30-day trash, dark and light themes, English and Indonesian.

SECURE BY DESIGN
• Encrypted with AES-256-GCM. The key comes from your master password (PBKDF2-SHA256, 600,000 iterations).
• Unlock with Windows Hello (PIN, face or fingerprint) if you like.
• Auto-lock after inactivity and whenever the browser closes. Copied codes are cleared from the clipboard.
• After 5 wrong passwords, every attempt waits longer.

PRIVATE
No account. No server. No analytics. The extension makes no network requests and only touches a tab when you click it.

KEYBOARD SHORTCUTS
Alt+Shift+K open · type to search · Enter copy · Shift+Enter fill · ↑ ↓ move · E edit · P pin · Esc close

Open source (MIT): https://github.com/daengxmoonz/kode.in
```

**Category:** Tools (or Productivity → Tools)

**Language:** English

**Graphic assets** (all in this `store/` folder):

| Field | File |
| --- | --- |
| Store icon (128×128) | `../icons/kodein-128.png` |
| Screenshots (1280×800, up to 5) | `1-codes.png`, `2-scan.png`, `3-phishing.png`, `4-icons.png`, `5-settings.png` |
| Small promo tile (440×280) | `promo-440x280.png` |
| Marquee promo tile (1400×560) | `marquee-1400x560.png` |

**Homepage URL:** `https://github.com/daengxmoonz/kode.in`
**Support URL:** `https://github.com/daengxmoonz/kode.in/issues`

## Privacy practices tab

**Single purpose:**
```
Generate two-factor authentication (TOTP/HOTP) codes for the user's accounts, add accounts by scanning a QR code on the current page, and copy or fill the code on request.
```

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| activeTab | When the user clicks Scan or Fill, kode.in captures the visible tab once (chrome.tabs.captureVisibleTab) to find a 2FA QR code, or types the code into that tab. Nothing happens on any tab the user did not click on. |
| scripting | Injects a small overlay into the clicked tab so the user can drag a box around a QR code, and a small function that types the 2FA code into the page's one-time-code field. |
| storage | Stores the encrypted accounts and the user's settings locally. The unlock key is kept in session storage (memory only) while unlocked. |
| offscreen | Used only to clear the clipboard a set time after the user copies a code, because a service worker cannot access the clipboard. |
| alarms | Locks the vault after the idle time the user chose. |

**Remote code:** No, I am not using remote code.

**Data usage:** check nothing (the extension does not collect any of the listed data types). Then tick all three certifications:
- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:**
```
https://hahah.id/projects/kode-in/privacy/
```

## Distribution tab

- Payments: Free of charge
- Visibility: Public (or Unlisted while testing)
- Regions: All regions
