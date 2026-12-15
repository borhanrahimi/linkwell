# Security

Linkwell keeps people's saved links and their Google sign-in, so security problems matter. Thank you for helping keep it safe.

## Reporting a problem

**Please don't open a public issue for a security problem.** Report it privately instead:

1. Go to this repository's **Security** tab on GitHub.
2. Click **Report a vulnerability**.
3. Describe what you found, how to reproduce it, and what someone could do with it.

You'll get an answer as soon as possible. Once it's fixed, you're welcome to be credited.

## What's in scope

- The live site: https://linkwell-dypu.vercel.app
- The code in this repository, including the browser extension in `extension/`

Especially welcome: seeing or changing another person's links, folders or account; reading a private vault without its password or recovery key, or getting the browser to send readable text for an account with a vault; getting the server to fetch private addresses; running scripts in someone else's browser; getting around the rate limits or account limits.

**Out of scope:** denial-of-service by sheer traffic, reports from automated scanners without a working example, and problems in Google, Vercel or Neon themselves (report those to them).

## How Linkwell protects its users

- Sign-in is only through Google (Better Auth); Linkwell never sees a password.
- Every Server Action checks who is signed in, and only reads or changes that person's own rows.
- Everything sent to the server is checked again there: only `http`/`https` links, and length limits on every field.
- Expensive actions are rate limited, and each account has a maximum number of links and folders.
- Deleted links and folders stay in the person's own Trash for 30 days, then they're deleted for good by the daily job. Deleting the account deletes everything at once, Trash included.
- The link checker refuses private and internal addresses (SSRF protection).
- A Content-Security-Policy with a fresh nonce for every page, and security headers on every response.
- **The private vault** (optional, on the account page) locks each link's address, title, tags, note and picture, and each folder's name, in the browser before it's sent: AES-256-GCM with a random vault key, which is itself wrapped by a key from the vault password (PBKDF2-SHA256, 600,000 rounds) and by a random recovery key. Only Web Crypto is used, no other library. The server stores scrambled text and the wrapped keys, never the password or the recovery key, so nobody with access to the database can read the links. The server checks the locked values' shape and refuses readable text for an account with a vault. Not locked: dates, folder placement, read status, folder colors and icons, and the number of links. "Keep it open on this device" keeps the vault key in the browser's storage as a key that can be used but not read out, until Lock or Sign out. It protects against a leaked database; it can't protect against someone who controls the browser or the code the site sends.
- Secrets live only in Vercel and in a local `.env.local` that's never committed.

The details, and the checklist every new feature goes through, are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#7-security).
