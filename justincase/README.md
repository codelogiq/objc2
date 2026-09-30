# Just In Case

**A private, offline, encrypted binder of everything your people would need if something happened to you.**
One HTML file. Zero dependencies. No accounts, no servers, no network access (enforced by a CSP that forbids it).

> Open `dist/justincase.html` in any modern browser.

## The problem

When someone dies or is incapacitated, their family spends months hunting for accounts, documents,
subscriptions, and wishes, usually while grieving. The usual answers are bad: a shared note (insecure),
a lawyer's folder (incomplete, stale), a password-manager "emergency contact" (one person, one product),
or nothing.

The hard part isn't writing it down. It's **who can open it, and how it survives you.**

## What it does

| | |
|---|---|
| **Guided binder** | 10 sections (people, health, money, insurance, bills, digital life, legal docs, dependents & pets, wishes, letters) with quick-add prompts so you never face a blank page. |
| **Readiness score** | Weighted toward what actually causes family pain (contacts, accounts, digital access, documents), plus two "close the loop" actions. |
| **Key sharing** | Splits your passphrase with Shamir's Secret Sharing (GF(256)): any *k* of *n* trusted people can open it; fewer learn nothing. Includes printable cards and a **test-recovery** tool. |
| **Sealed copy** | Exports the *entire app + your encrypted data* as one `.html` file. It opens offline, with no install and no account, in any browser: put it on a USB stick or with your attorney. |
| **Print-ready binder** | "If you are reading this…" cover, who to call first, medical snapshot, contents, sections; wallet card. Secret fields are omitted from printouts unless you opt in. |
| **Auto-lock, dark mode, mobile layout, keyboard accessible** | |

## Security design

* AES-256-GCM. Key from passphrase via PBKDF2-HMAC-SHA-256, 600,000 iterations, random 16-byte salt; fresh 96-bit IV every save; KDF parameters bound as AAD.
* Passphrases are generated on-device (83 bits: five pronounceable `CVCVC` words) with unbiased rejection sampling.
* Shamir shares carry a CRC-16 so typos are caught before reconstruction; recovery is verified by AES-GCM authentication, not by trust.
* `Content-Security-Policy: default-src 'none'` means the page cannot make network requests, even if it were modified to try. The e2e test asserts zero requests.
* All user content is HTML-escaped (tested with an injection payload).

### Honest limitations

* **Not independently audited.** Uses only the browser's WebCrypto; ~250 lines of crypto/secret-sharing code you can read in `src/crypto.js`. Get it reviewed before promoting it as a security product.
* PBKDF2 is weaker against GPU attack than Argon2/scrypt (which WebCrypto lacks). The generated 83-bit passphrase compensates; user-chosen weak passphrases are warned against (≥40 estimated bits enforced), not prevented.
* Clearing browser site data deletes the local copy. That's why sealed copies/backups are part of the readiness score.
* Shamir shares protect the passphrase, not the binder from a compromised device while unlocked.
* A lost passphrase (and insufficient shares) is unrecoverable, by design.
* Not legal advice and not a will; it tells people where your will *is*.

## Develop

```bash
npm run build     # src/* -> dist/justincase.html (single file)
npm test          # 11 unit tests (crypto, Shamir, scoring) + full e2e in real Chromium
npm run demo      # re-record demo/justincase-demo.webm (needs Playwright + Chromium)
```

Layout: `src/crypto.js` (encryption, Shamir, passphrases) · `src/model.js` (sections, scoring) ·
`src/app.js` (UI) · `src/style.css` · `src/template.html` · `test/` · `demo/`.
The e2e test creates a binder, verifies ciphertext at rest, blocks XSS, exports a sealed copy, opens it in a
*fresh browser profile* with key shares, and asserts no network requests and no console errors.
