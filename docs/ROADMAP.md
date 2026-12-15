# Roadmap

Linkwell's tagline gives it three promises, and this roadmap is built around them:

1. **Save links**: saving is fast and links never get lost.
2. **Keep them alive**: Linkwell notices when a link breaks.
3. **Actually come back to them**: Linkwell brings old links back to you.

Each milestone is small enough to finish and ship on its own. The **"You'll learn"** line says which new skill the milestone teaches.

---

## 📌 Next time (updated 2026-12-15)

**Where we are:** the live site is up, weekly encrypted backups run green, and v2.5.1 Staying up for free is done (pull request #33): tests and local dev have their own free Neon project, **Linkwell tests**. Linkwell is MIT licensed. **Now: v2.6 A private vault**, decided as an **opt-in** switch. Every step is written on the branch `private-vault`: setting it up, the unlock screen (kept open on the device until **Lock**), everyday use, import, export and the share page, changing the password, and turning it off again. Left: someone who knows security looks it over, then merge. **Before merging:** `npm run backup`, then migration `0019` on production.

**Left from v2.5.1:**
- [ ] Together: the restore fire drill (unlock the newest weekly backup, restore it into an empty Neon branch)
- [ ] Optional, recommended: renew the secrets that were pasted into a chat on 2026-12-15 (live database password, Google client secret, `BETTER_AUTH_SECRET`, `CRON_SECRET`); how is in `MAINTENANCE.md` → "Secrets"

**Lesson from v2.1–v2.3:** pull request #16 was merged before production had migrations `0014`–`0016`, so the signed-in page broke until they were run. Always back up and migrate production **before** merging code that needs new columns.

**Still open from 2026-10-21:** v2.0 "Runs on its own" is mostly done (checks, Dependabot, `main` protected, health check, uptime monitor, backups). Pick up here:

**You (with Claude walking you through it):**
- [ ] Neon's restore window: Neon → production project → **Settings** → "Instant restore" / "History retention". Tell Claude the number, for `MAINTENANCE.md`
- [ ] Copy `backups/linkwell-production-2026-10-21.json` somewhere off this computer (external drive or your own cloud storage)
- [ ] Two-factor sign-in on GitHub, Vercel, Neon and Google (say "walk me through 2FA")
- [ ] Decide the contact email for privacy questions (`SITE.contactEmail` in `lib/site.ts`): the last item of v1.8
- [ ] Optional: the restore fire drill (restore the backup into an empty Neon branch, check the numbers, delete the branch)

**Claude:**
- [x] Finish `MAINTENANCE.md`: updating Next.js and packages safely, running migrations, what to do when the uptime monitor emails you, restarting `npm run dev` after `npm install`
- [x] Error tracking: not now (see v2.0)
- [x] The two big upgrades: tried both. Our code passes them, but Next.js's lint setup doesn't support them yet (typescript-eslint refuses TypeScript 7; its import, jsx-a11y and react plugins don't list ESLint 10). Dependabot now skips both majors until it does; how to retry is in `MAINTENANCE.md`

**For the portfolio** (so a reviewer can actually see what Linkwell is):
- [x] A **demo** at `/demo` ("Try the demo" on the landing page): the real app with sample links, no account; every change stays in the browser. Publishing Google sign-in is still worth doing (below), so reviewers can also sign in
- [x] Docs tidied: a short README (56 lines), `ARCHITECTURE.md` rewritten to match the code today (system diagram, layers, request flows, data, security, testing, conventions), the decision log in `docs/DECISIONS.md`, setup in `MAINTENANCE.md` and `docs/SAVE_FROM_ANYWHERE.md`
- [x] A portfolio-first README: the promise, live site, demo and case study links, a light/dark screenshot, the three promises and six highlights first; the long version-by-version paragraph is gone (the roadmap tells that story)
- [x] A one-page case study (`docs/CASE_STUDY.md`): the problem, what was built, key decisions, what was hard, how AI help was used, what was learned, and an interview study guide (questions, and the file that answers each). Read it, and make it sound like you
- [ ] Optional: a 30–60 second screen recording (save a link, Rediscover, a broken link with its archived copy)

**Smaller open questions:**
- [ ] Add the `/privacy` and `/terms` addresses in Google Cloud's OAuth consent screen (needed before sign-in leaves "testing" mode)
- [ ] Turn on GitHub's private vulnerability reporting (Settings → Code security)
- [ ] Keep the "Sign in with Google" button text, or change it?

**Shipping a change now that `main` is protected:** `git switch -c name` → commit → `git push -u origin name` → open the pull request from the link Git prints → wait for ✅ → **Merge** → **Delete branch** → `git switch main && git pull`.

---

## ✅ v0.1: Foundation (done)

- [x] Add and delete links
- [x] Split UI into `LinkForm` and `LinkCard` components
- [x] Shared `Link` type in `types/`
- [x] README, architecture doc, roadmap
- [x] Automated tests with Vitest (`npm run check`)

## ✅ v0.2: Links survive a refresh (done)

Links used to disappear when you reloaded the page. Now they're saved in the browser's `localStorage`.

- [x] Create `lib/links.ts` with `createLink(url)`
- [x] Use `crypto.randomUUID()` for IDs instead of `Date.now()`, so two quick saves can't share an ID
- [x] Store `createdAt` as an ISO string and format it only when displaying it
- [x] Add `loadLinks()` and `saveLinks(links)` to `lib/links.ts`, using `localStorage` (with tests)
- [x] Load saved links when the page opens (`useEffect`), save on add/delete (with tests)

**You'll learn:** `useEffect`, browser storage, and keeping data access in `lib/`.

## ✅ v0.3: Better links (done)

- [x] Optional title for each link (fall back to the domain name)
- [x] Stop the same URL from being saved twice
- [x] Edit a link's title
- [x] Show the site's favicon next to each link
- [x] Friendlier dates ("3 days ago")
- [x] Replace leftover Create Next App settings: the browser tab title in `app/layout.tsx`, and the unused Geist font (or switch `globals.css` to use it)

**You'll learn:** form validation, editing state, and small pure functions in `lib/`.

## ✅ v0.4: Organize and find (done)

- [x] Add tags to links
- [x] Filter the list by tag
- [x] Search by URL or title
- [x] Sort by newest, oldest or title
- [x] Click the selected tag again to clear the filter

**You'll learn:** derived state (computing the visible list from state plus filters, without storing it twice).

## ✅ v0.5: A real backend (done)

Moves data from the browser to a server, so links follow you across devices.

- [x] Pick a database and record the decision in `docs/ARCHITECTURE.md` (Postgres on Neon, with Drizzle)
- [x] Read links in a Server Component, so `page.tsx` no longer needs `"use client"`
- [x] Add, edit and delete links with Server Actions
- [x] Move storage to the database (`lib/data.ts`), keeping `lib/links.ts` for pure helpers
- [x] Import links saved in `localStorage` before v0.5 into the database (a banner offers it once)
- [x] Remove the leftover `localStorage` writing code (`saveLinks` → `clearSavedLinks`)

**You'll learn:** Server vs. Client Components, Server Actions, databases and migrations, hydration, and faking modules in tests (`vi.mock`).

## ✅ v0.6: Keep them alive 🩺 (done)

- [x] Fetch each link's page title automatically when it's saved without one
- [x] Check whether saved links still work (dead-link detection, with a "Check links" button)
- [x] Show a "broken" badge on dead links
- [x] Offer an archived copy (from the Wayback Machine) for dead links

**You'll learn:** server-side fetching, timeouts, error handling, schema changes, and faking the network in tests.

Scheduled (automatic) link checks moved to v1.0: they need the app to be deployed, so something can wake it up every day.

## ✅ v0.7: Actually come back to them 🔁 (done)

- [x] "Read later" vs. "done" status for each link (Mark read / Mark unread)
- [x] A "rediscover" section that brings back old unread links (unread, saved more than a week ago, not broken, oldest first, at most 3)

**You'll learn:** derived state from dates, deterministic choices that render the same on server and browser, and product thinking around habits.

The weekly email digest is now optional (see Later / ideas): Rediscover already brings old links back whenever you open the app.

## ✅ v0.8: Folders 📁 (done)

Each link lives in one folder ("where it belongs"); tags stay for "what it's about".

- [x] A `folders` table, and a `folder_id` column on links that points to it (a foreign key)
- [x] Create, rename and delete folders (deleting a folder keeps its links, just without a folder: `ON DELETE SET NULL`)
- [x] Move a link into a folder (and out again)
- [x] Show one folder at a time, working together with the tag filter, search and sort

**You'll learn:** relationships between tables and foreign keys.

Folder names must be unique (ignoring case). We didn't need a SQL join after all: the page loads links and folders as two separate lists and matches them in the browser by `folderId`.

## ✅ v1.0: Ready for other people (done)

- [x] User accounts: Sign in with Google, see who is signed in, sign out (Better Auth)
- [x] Each user sees only their own links and folders (a `user_id` column on both)
- [x] Every Server Action checks who is asking before reading or changing data
- [x] Stop the link checker from fetching private/internal addresses (SSRF protection) before going public
- [x] Deploy to the web: live on Vercel at https://linkwell-dypu.vercel.app
- [x] Check links automatically on a schedule: Vercel Cron checks every link once a day, and the button still works
- [x] End-to-end tests in a real browser with Playwright (`npm run e2e`), against their own Neon branch

**You'll learn:** authentication, deployment, and testing.

## ✅ v1.1: A new look ✨ (done)

Redesign after launch: it's mostly styling, so the data, Server Actions and tests barely change (tests find elements by role and name, not by CSS class).

- [x] Bento grid layout: a dashboard of tiles (Save a link, Overview, Rediscover, Folders) above a grid of link cards, one column on phones and up to three on desktop
- [x] Glass cards, Apple-style: a plain light-grey background (the gradient was tried and dropped), quiet glass tiles and cards, and a floating "liquid glass" header bar that the links scroll under
- [x] Check text contrast on glass cards: a Playwright test measures every text against the real pixels behind it (WCAG AA)
- [x] Dark mode: follows the system setting, using colour tokens (`text-ink`, `bg-surface`, ...) defined once in `globals.css`; the contrast test checks both modes

**You'll learn:** CSS Grid, responsive design, visual design, and accessible colour contrast.

## ✅ v1.2: Your profile 👤 (done)

The first step toward public profiles: Linkwell knows who you are, and you choose how you're called.

- [x] Show your Google profile picture in the header (or your first letter when there's none)
- [x] An `/account` page with your picture, name, email and when you joined: the app's first second page
- [x] Choose a username (like `@borhan`): lowercase letters, numbers and `_`, unique across Linkwell, some names reserved
- [x] Export your links as a bookmarks file that Chrome and Safari can import
- [x] Delete your account (type "delete" to confirm); your links and folders go with it

**You'll learn:** routing and a second page, adding a column to Better Auth's `user` table, unique constraints, and validation shared by the browser and the server.

## ✅ v1.3: Fixes and safety 🧰 (done)

Small things to tidy up before other people sign up.

- [x] Saving a link no longer clears what you started typing while the previous link was still saving
- [x] Local development uses its own Neon branch (`dev`), so trying things out can never touch real data

**You'll learn:** race conditions in forms, and separate environments (development, test, production).

## ✅ v1.4: Easier saving 📲 (done)

Saving should take one tap, wherever you find a link. Every way of saving opens the same page, `/share?url=...&title=...`, which shows a small save card.

- [x] A `/share` page that every saving tool opens: it finds the link (in `url`, or inside `text`), asks you to sign in first if needed (and brings you back), and saves only after you click **Save link**
- [x] Bookmarklet: a "Save to Linkwell" button on the account page that you drag to your bookmarks bar
- [x] Browser extension (Chrome, Edge, Brave, Arc): a toolbar button next to the ⭐, or Alt+Shift+S, in `extension/`. Installed with "Load unpacked" for now; not on the Chrome Web Store yet
- [x] iPhone: a "Save to Linkwell" Shortcut in the Share menu (built in the Shortcuts app, no code), and "Add to Home Screen" to use Linkwell like an app
- [x] Installable app (PWA, `app/manifest.ts`): on Android, the installed app appears in the Share menu (`share_target`)
- [x] A **Paste** button next to the link box (the easiest way on an iPhone: copy a link anywhere, open Linkwell, tap Paste). Only shown where the browser can read the clipboard
- [x] Import bookmarks from Chrome, Safari, Firefox or Raindrop (the same bookmarks file format as the export in v1.2): browser folders become Linkwell folders, tags come along, links you already have are skipped, and you see a preview ("Found 248 links in 12 folders") before anything is saved

**You'll learn:** web app manifests and share targets, bookmarklets, browser extensions (Manifest V3), redirecting back after sign-in, the Clipboard API and `useSyncExternalStore`, reading files in the browser (`DOMParser`), sending big imports in batches, and one-state-at-a-time screens with a union type.

Later, once real people use Linkwell:
- Share the iPhone Shortcut as an iCloud link on the account page, so nobody has to build it
- Publish the extension on the Chrome Web Store (a one-time $5 fee and a review), and maybe Safari (needs Xcode and an Apple developer account)

## ✅ v1.5: Better notes and tags 📝 (done)

- [x] Notes on a link: "why I saved this", shown on the card and found by search
- [x] Edit or remove the tags of a saved link (one Edit form for title, tags and note)

**You'll learn:** a new column end to end (schema, migration, action, UI, tests), and editing lists.

## ✅ v1.6: Our own style 🎨 (done)

Give Linkwell a personality of its own, while the app itself stays calm and minimal: hand-drawn touches in a few chosen places, not everywhere. Use our own (or properly licensed) drawings, never someone else's characters.

**Folders**
- [x] Each folder gets a colour from a small palette (Apple's 8 system colours, with dark-mode shades), shown as a dot on its pill. New folders take the next colour; pick another under the folder bar
- [x] A hand-drawn icon instead of the dot: 12 to choose from (book, coffee, plane, code, music, heart, star, briefcase, home, cart, camera, leaf), drawn in the folder's colour
- [x] Folders look like notebook tabs in the Folders tile: a strip of the folder colour on top, standing on a line, and the open tab joins the page with its settings

**Bookmarks**
- [x] A hand-drawn checkmark for read links, in green in the Read label
- [x] A doodle "snapped chain" on broken links, in the red Broken badge
- [x] Notes (from v1.5) shown as a small paper sticky note on the card: paper colour, a slight tilt and a strip of tape

**Illustrated moments** (minimal character line art, black and white for now). Every drawing stars the same **Linkwell character, drawn after Linkwell's creator**: curly black hair, square black glasses, a moustache, stubble and a black T-shirt
- [x] No links yet: holding up an open, empty box, with a bookmark floating down
- [x] No search results: a magnifying glass making one eye huge, and question marks
- [x] Rediscover: "Remember these?", peering through a spyglass at a bookmark among the stars
- [x] Sign-in screen: waving hello
- [x] Account deleted (v1.2): waving goodbye while a paper plane flies off

**Illustration style guide** (so every drawing looks like it belongs to the same app):
- Our own drawings, written as SVG in `components/illustrations/` (one component per drawing) and `components/FolderIcon.tsx`. The character's parts (`Head`, `Tee`, `Legs`, `Limb`, `Hand`, `Shoe`) and shared bits (`Shaded`, `Shadow`, `Bubble`, `Sparkle`, `Bookmark`, `Heart`, `ChainLink`, the `Drawing` frame) live in `components/illustrations/Character.tsx`, so every scene shows the same person
- **Since v1.9: loose pen doodles, like sketches in a notebook.** Full-body people doing something, with stick arms and legs, round mitten hands, little black shoes and a soft grey shadow under the feet. Speech bubbles for what they say or think ("Hi!", "?", a tick)
- Thin ink lines in `currentColor` (`text-ink`, about 1.7 units on a 160×120 drawing), round ends and joins, with a little hand wobble: the `Drawing` frame runs every line through an SVG filter (`feTurbulence` + `feDisplacementMap`), so straight lines look drawn by hand
- **Black, white and grey marker only**: ink lines, `fill-surface` (the paper) where shapes overlap, and two marker greys (`fill-marker`, `fill-marker-strong` for the dark T-shirt). `Shaded` puts the grey slightly off the outline, like a quick marker stroke. All swap in dark mode, where it looks like chalk on a blackboard. Small UI doodles (folder icons, the snapped chain) may use the colour of what they sit on
- Decoration only: `aria-hidden="true"`, and the words around it still say everything. Hidden on phones when it would squeeze the text

**You'll learn:** working with SVG, a small illustration style guide (line weight, palette), adding columns for folder colour and icon, and keeping drawings readable in light and dark mode.


## ✅ v1.7: Safety before strangers 🔒 (done)

Before the landing page invites strangers in, lock the doors. Already done: every Server Action checks who is asking, the link checker refuses private addresses (SSRF), the daily check needs a secret, and deleting an account needs a recent sign-in.

**Check what's sent to the server** (gaps found in the code)
- [x] `saveLink` accepts any address and any length: now only `http`/`https` links (no `javascript:`, `data:` or `file:`), with limits on the URL (2048), title (500) and tags (20, of 50 characters each), a real UUID as id, and only the fields a new link may have (`cleanNewLink`)
- [x] `importLinks` (the old localStorage import) uses the same checks, saves in one INSERT, and refuses more than 1000 links at once
- [x] Folder names get a 100-character limit when created or renamed (`cleanFolderName`); the Edit form's title is limited too, and odd input (numbers, objects) can't crash an action

**Limits, so one person can't overload Linkwell**
- [x] Rate limits on the expensive actions (`lib/limits.ts`): saving a link 30 a minute, "Check links" 5 an hour, bookmark import 100 batches an hour, the old import 5 an hour. Counted in a `rate_limits` table in Postgres (in-memory counters don't work on serverless); the daily cron job deletes old counts
- [x] At most 10,000 links and 200 folders per account. Imports stop at the limit (the rest count as skipped); past the folder limit, imported links come in without a folder

**Browser protection**
- [x] Security headers: a Content-Security-Policy with a fresh nonce for every page (`proxy.ts`, `lib/csp.ts`), so only Linkwell's own scripts run; plus, on every response (`next.config.ts`): no showing Linkwell inside other sites, no guessing file types, a strict referrer policy, HTTPS only, and no camera, microphone or location

**Housekeeping**
- [x] Fix what `npm audit` reports: `vite` updated, `drizzle-kit`'s old `esbuild` replaced with an `overrides` entry. Left: `braces` (through ESLint), which has no fix yet and only reads our own lint patterns
- [x] A `SECURITY.md` (report problems privately through GitHub), and a security checklist in ARCHITECTURE.md to go through for every new feature

**You'll learn:** validating input on the server, rate limiting, security headers and CSP, and keeping dependencies safe.

## 🔜 v1.8: The landing page 🏠 (in progress)

Signed-out visitors see only a small sign-in card today. Give them a real welcome.

- [x] A landing page (`components/Landing.tsx`): the promise in one line, three cards for the three promises (save, keep alive, come back), each with a drawing of the Linkwell character, and a clear **Sign in with Google** button
- [x] Real screenshots of the app on the landing page: the computer view with the phone in front of it (just the phone on small screens), in light or dark to match the visitor. `npm run screenshots` retakes them with made-up sample links (`e2e/screenshots.spec.ts`)
- [x] "Save from anywhere" for newcomers: any browser (bookmarklet), your phone, copy and paste, importing old bookmarks. The extension is left out until it's published
- [x] No other companies' or products' names in what users see: neutral words like "your browser", "your phone" and "other bookmark apps"
- [x] A short FAQ: Is it free? Who can see my links? Can I take them with me? How is it different from other bookmark apps? Is it safe? (`<details>`, no JavaScript)
- [x] Privacy policy and terms pages (`/privacy`, `/terms`) in plain language, linked from the landing page, the account page and next to the sign-in button. Google needs them before sign-in can leave "testing" mode for everyone
- [ ] A contact email for privacy questions (`SITE.contactEmail` in `lib/site.ts`)
- [x] Sharing previews: page titles ("Privacy · Linkwell"), a description, and a 1200×630 preview picture (`app/opengraph-image.png`: the icon, the promise and the Linkwell character waving) for when someone shares the link in a chat
- [x] A new drawing for "Keep them alive": the character as a doctor, listening to Linkwell's chain link with a stethoscope (`LinkDoctor`)

**You'll learn:** marketing pages vs. app pages, metadata and Open Graph images, and writing for people who don't know Linkwell yet.

## ✅ v1.9: A better layout 🗂️ (done)

As the list of links grows, the dashboard tiles get in the way: you scroll past them every time, and folders, tags and counts live in different places. Give Linkwell the layout of a real app, while keeping what's Linkwell's own (Rediscover, coming back to links) front and centre.

```
┌───────────────────────────────────────────────────────────────────────┐
│ Linkwell        [ Paste a link…                     ] [Save]  👤 @you │
├──────────────┬────────────────────────────────────────┬───────────────┤
│ All links  48│ 🔭 Remember these? (Rediscover)        │ Details       │
│ Unread     12│ [Search…]   Sort ▾    [▦ Cards][≡ List] │ Title         │
│ Broken      2│ ┌──────┐ ┌──────┐ ┌──────┐             │ example.com   │
│              │ │ card │ │ card │ │ card │             │ Note …        │
│ FOLDERS      │ └──────┘ └──────┘ └──────┘             │ #tags         │
│ 📖 Reading  9│   … or one compact row per link        │ Folder ▾      │
│ ☕ Recipes  4│                                        │ Saved, checked│
│ + New folder │                                        │ [Edit][Delete]│
│ TAGS         │                                        │               │
│ #react #news │                                        │               │
└──────────────┴────────────────────────────────────────┴───────────────┘
```

**Step 1: the top bar**
- [x] The save box moves into the top bar, always there, next to the account menu. Title and tags fold out in a second row once a link is typed, so the bar stays slim; on phones the save box gets its own row inside the bar

**Step 2: the sidebar**
- [x] Smart lists with counts: All links, Unread, Broken (replacing the Overview tile; the numbers become filters), with Check links under them
- [x] Folders with their colours and icons, their link counts, and "+ New folder" (replacing the notebook tabs). The chosen folder's name heads the list, with its icon, colour, rename and delete under it
- [x] Tags, as filters (most used first, with counts); a tag combines with a smart list or a folder

**Step 3: views**
- [x] A choice of Cards (today's grid) or List (one compact row per link: title, badges, site, date, tags and actions), remembered per device in `localStorage`
- [x] Search, sort and the view switch together in one toolbar above the list (search gets its own row on phones)

**Step 4: the details panel**
- [x] **Details** on any card or row opens everything about the link beside the list (full address, note, saved, read and last-checked dates, folder, tags, archive link) with Mark read, Edit and Delete. A third column on wide screens, a full-screen sheet on smaller ones; Close or Esc closes it, and focus moves into it when it opens

**Step 5: drawings, Rediscover, phones and polish**

Drawings first:
- [x] A logo mark: Linkwell's chain link in ink line art before the name, in the top bar and on the privacy and terms pages (`LogoMark`)
- [x] Each empty list gets its own drawing: nothing unread, the character with a cup of tea next to a big tick (`CaughtUp`); no broken links, a thumbs-up next to a healthy chain link (`AllWell`); an empty folder, the character holding a folder open as a moth flutters out (`EmptyFolder`). Search with no results keeps the magnifying glass
- [x] A shared `ChainLink` part in `Character.tsx` (the app icon's loops), used by the doctor, the thumbs-up scene and the logo
- [x] **Every drawing redrawn as loose pen doodles** (after a page of notebook sketches): full-body, stick arms and legs, grey marker shading, a shadow under the feet, speech bubbles. Waving with "Hi!" / "Bye!", holding an empty box, a magnifying glass and "?", a telescope on a tripod for Rediscover, a doctor's coat, sitting at a café table with tea, a thumbs-up, an empty folder
- [x] The logo mark on the landing page's top bar too
- [x] The sharing preview picture (`app/opengraph-image.png`, `twitter-image.png`) redrawn: the doodle character waving "Hi!" next to the promise
- [x] A Rediscover drawing that fits a slim banner: the character from the shoulders up with a spyglass (`Spyglass`)

Then the layout:
- [x] Rediscover as a slim banner above the list: still front and centre, but lighter. One forgotten link at a time (from up to ten), with "Show another" (a round arrow button on phones)
- [x] Phones: the sidebar becomes a drawer behind a **Lists** button next to the list's heading (it slides over a dimmed page; Close, Esc, a tap outside or picking something closes it), and the details panel a full-screen sheet
- [x] Calmer cards: title, then one quiet line with the site name (not the full address), when it was saved and its folder (a dot and the name); the note and tags under it. Mark read and Details up front; Edit and Delete appear while a mouse is over the card (on touch screens they're in the details panel), and the folder menu moved to the details panel
- [x] Read links fade a little (their icon goes grey); the card's actions are one quiet button style
- [x] The sidebar shows the 5 most used tags (plus the chosen one), with "Show all 10 tags" / "Show fewer"; the list's heading says how many links it's showing ("6 links")
- [x] The selected list, folder, tag and view live in the address (`/?list=unread`, `/?folder=…&tag=react&view=list`), so Back, a refresh and bookmarks keep them. Search stays out of it. An address with a folder that's gone falls back to all links
- [x] The contrast and browser tests cover the new layout in light and dark mode: the details panel, List view, and the phone drawer; browser tests for the drawer and for Back and refresh

**Extra: folders like playlists, a phone-first layout, and a richer look** (2026-10-22)
- [x] **Add links** to a folder like a playlist: a button in the folder's heading and in an empty folder opens a picker (search, tick boxes, "Add 3 links"); everything moves in one database update (`moveLinksToFolder`)
- [x] **Select mode**: tick links anywhere, then **Move to…** a folder or **Mark read** them all at once (`markLinksRead`)
- [x] Tapping a card's empty space opens its details; the title still opens the website
- [x] Phones: a **bottom bar** (All, Unread, a big **+**, Lists); **+** opens the save box in a sheet; the top bar keeps only the logo and account
- [x] Sheets that slide up from the bottom with a handle to swipe them down (`Sheet`, `useSwipeToClose`); the details panel is one on phones and tablets
- [x] **Preview pictures**: a page's sharing picture (og:image, or a video's thumbnail) across the top of its card and in its details. Read while saving (after the answer when a title was typed), and filled in for older links by the daily job, 50 a day. New column `links.image` (migration `0013`)
- [x] Gentle motion (cards rise in and lift on hover, sheets slide), off for people who turn animations off; a letter tile when a site's icon can't load; Rediscover titles wrap onto two lines on phones; the demo got cover pictures of its own

**Extra: editing a folder only when you want to**
- [x] Opening a folder shows just a pencil next to its name; it opens one **Edit folder** panel (name, colour, icon, Delete), closed with Done or Esc. Focus moves into the panel and back to the pencil

**Extra: save straight into a folder, like a browser bookmark**
- [x] The save page (where the bookmarklet, the extension and phone sharing land) has a **Folder** menu: No folder, your folders, and **New folder…**, which opens a name box right there, creates the folder and picks it. It remembers the last folder on this device, like a browser's bookmark dialog
- [x] The top bar's save box has the same menu next to Title and Tags; it starts on the folder you're looking at
- [x] The server only saves into one of your own folders (anything else saves with no folder)

**You'll learn:** layouts with CSS Grid, responsive navigation, keeping state in the URL (`useSearchParams`), and keyboard-friendly focus handling.

## 🔜 v2.0: Runs on its own 🌱 (in progress)

Linkwell should keep running, safe and up to date, even when nobody works on it for a year, and be easy to pick up again.

**Locked accounts** (the most important step: most small projects are broken into through a stolen password, not clever code)
- [ ] Two-factor sign-in on GitHub, Vercel, Neon and Google Cloud
- [x] Protect the `main` branch on GitHub (ruleset "Protect main"): changes go through a pull request whose checks passed; no force-pushes or deleting `main`

**Automatic checks**
- [x] GitHub Actions (`.github/workflows/ci.yml`): `npm run check` and the browser tests on every push to `main` and every pull request, against the test database only (the `E2E_DATABASE_URL` secret), with a fresh random sign-in secret per run. `npm run check` now runs `next typegen` first, so a fresh copy has the route types
- [x] Dependabot (`.github/dependabot.yml`): weekly pull requests for package updates (small ones grouped into one), monthly for the workflow's actions; the checks test each one before you merge. Security alerts and fixes are switched on in GitHub's settings
- [x] A health check (`/api/health`): 200 `{"status":"ok"}` when the app reaches the database, 503 `{"status":"down"}` when it can't, never cached
- [x] A free uptime monitor (UptimeRobot, "Linkwell") that opens `/api/health` every 5 minutes and emails you when the site is down
- [x] Error tracking: decided **not now** (2026-10-21). A service like Sentry would send error details, which can include visitors' data, to another company, and the privacy page would have to say so. Vercel's Logs plus the uptime monitor cover it; `MAINTENANCE.md` says where to look

**Data that survives**
- [x] Backups: `npm run backup` saves users, accounts (no tokens), folders and links to a private file in `backups/` (ignored by Git); `npm run restore` puts one back, only into an empty database, all or nothing. How to use Neon's restore window is in `MAINTENANCE.md`
- [x] Keep secrets only in Vercel and `.env.local`, and write down which ones exist (never their values): the table in `MAINTENANCE.md`, with where each comes from and how to renew it

**Coming back later**
- [x] A `MAINTENANCE.md`: where everything lives, every secret's name and how to renew it, backups and restoring, shipping a change through a pull request, running it locally, updating packages and big upgrades, migrations, what to do when the monitor emails you, and the regular jobs

**You'll learn:** CI/CD, dependency management, monitoring, backups, and writing for your future self.

## 🗺️ What's next, in order (planned 2026-10-26)

| Milestone | Why this order |
| --- | --- |
| v2.1 Trash and Undo 🗑️ | Small, and makes every later change safe to try: nothing is lost by one wrong tap |
| v2.2 Folders inside folders 📁 | The big folder change, with Undo already there |
| v2.3 A real Home screen 🏡 | Its folder tiles and tabs build on the folder tree |
| ✅ v2.4 Drag and drop ✋ | Moving links and folders by hand, once there's a tree to drag into |
| ✅ v2.5 Ready for 10,000 links ⚡ | Speed for big collections, measured before and after |
| v2.5.1 Staying up for free 🛟 | Added 2026-11-19 after the free database allowance ran out and took the live site down. Comes first: nothing else matters if nobody can sign in |
| v2.6 A private vault 🔐 | Links only you can read, not even the developer. Last, because it changes what the server can do for you (see its trade-offs), and it's easiest once everything else is settled |

## ✅ v2.1: Trash and Undo 🗑️ (done 2026-11-03)

Today a deleted link or folder is gone for good, and a wrong tap in Select mode can move 50 links at once. Make every change easy to take back.

```
┌─────────────────────────────────────────────┐
│ 3 links moved to Reading            [Undo] │  ← a small message for a few seconds
└─────────────────────────────────────────────┘
SIDEBAR: … Broken 2 · Trash 4
TRASH:   "Deleted things stay here for 30 days"   [Empty trash]
         ┌ link ┐ Deleted 3 days ago · 27 days left   [Restore] [Delete forever]
```

Choices made while finishing the plan (2026-11-03):
- **What goes in the Trash:** links and folders. Deleting a folder does **not** put its links in the Trash: they move to "not in a folder", and Restore puts them back. Deleting a link inside a folder leaves the folder alone
- **How Restore knows where things were:** a link that leaves a deleted folder remembers it in `came_from_folder_id`. Restore moves back only the links that still have it, so a link you moved somewhere else in the meantime stays where you put it. Moving a link by hand clears it
- **Restoring when something has changed:** a link whose folder is in the Trash, or gone, comes back with no folder. A folder whose name is now taken comes back as "Reading (2)". Restore is refused at the 10,000-link or 200-folder limit, with the usual message
- **How long Undo stays:** 6 seconds, one message at a time; a new action replaces the old message, and its Undo goes with it
- **What Undo puts back:** exactly what was there before, per link (each link's old folder, each link's old read date), not a guess

**Step 1: the database**
- [x] A `deleted_at` column on `links` and `folders` (`null` = not deleted), and `came_from_folder_id` on `links` (points to `folders`, `on delete set null`). Migration `0014`
- [x] Migration `0014` run on dev and test (2026-11-03)
- [x] Migration `0014` on production (2026-11-03)
- [x] `getLinks` and `getFolders` (`lib/data.ts`) return only things that aren't deleted, so every list, count, search and Rediscover in the browser skips the Trash without more changes; a new `getTrash` returns the rest
- [x] The daily job (`app/api/cron/check-links/route.ts`) doesn't check deleted links or look for their pictures
- [x] The 10,000-link and 200-folder limits (`lib/limits.ts`) don't count the Trash
- [x] Every update in `lib/data.ts` only touches things that aren't deleted; saving or moving into a deleted folder saves with no folder, like any folder that isn't yours

**Step 2: the Trash**
- [x] **Trash** in the sidebar (and so in the phone's Lists drawer) with its count, at `/?list=trash`; each item says when it was deleted and how many days it has left (`components/TrashView.tsx`)
- [x] **Restore** and **Delete forever** on each item; **Empty trash** asks first. (Select mode in the Trash was left out: Empty trash covers clearing many at once)
- [x] An empty Trash shows a small drawing (`EmptyTrash`: the character lifting the lid of an empty bin): "Nothing in the Trash"
- [x] The daily job deletes anything that has been in the Trash for more than 30 days, and says how many in its answer (`trashEmptied`)
- [x] Saving a link that's in the Trash (from the app, or the save page that the bookmarklet, phones and the extension open) says "This link is in your Trash" with **Restore it** instead of making a copy; importing skips it like any other duplicate

**Step 3: Undo**
- [x] A small message with **Undo** (`components/UndoToast.tsx`) after deleting (a link, a folder, or many links in Select mode, which now has **Delete**), moving, and marking read or unread. Gone after 6 seconds, or when you do the next thing
- [x] Undo after a delete is the same as Restore; after a move or read change it sends back each link's old value (`setReadDates` for read dates). The server only accepts your own links and folders, and read dates that aren't in the future
- [x] Delete no longer asks "Are you sure?" for links or folders: Undo and the Trash make that safe. Empty trash, Delete forever and deleting your account still ask
- [x] Screen readers hear the message (`role="status"`); it waits while a mouse is over it or it has focus; on phones it sits above the bottom bar

**Step 4: the rest**
- [x] The export (`/api/export`) leaves the Trash out; backup and restore (`scripts/backup-lib.mjs`) keep it, with the new columns in the column list
- [x] Deleting your account still deletes everything at once, Trash included (the database's `on delete cascade` does it, as before)
- [x] The demo (`lib/demo.ts`) gets the Trash and Undo too, in memory
- [x] The privacy page says deleted links stay in the Trash for 30 days before they're gone for good
- [x] Unit tests: deleted things are hidden (the daily check, imports, saving), restore and its name clashes and limits, the 30-day clean-up, Undo for each action, the message's timer
- [x] A browser test for delete → Undo → Trash → Restore (`e2e/linkwell.spec.ts`)

**You'll learn:** soft deletes (`deleted_at` instead of `DELETE`), undo patterns, toast messages that work for everyone, and scheduled clean-up jobs.

## ✅ v2.2: Folders inside folders 📁 (done 2026-11-03)

One level of folders isn't enough once you have many links: "Work" wants "Clients" and "Ideas" inside it. Folders can now hold other folders, as deep as you like.

```
SIDEBAR                      MAIN (opened "Work")
FOLDERS                      Folders › Work                  ✏️  [+ Add links]
▾ 💼 Work           23       ┌──────────┐ ┌──────────┐
    ▸ 📖 Clients     8       │ 📖       │ │ ☕       │   ← its subfolders, as tiles
    ▸ ☕ Ideas       4       │ Clients 8│ │ Ideas  4 │
▸ 🏠 Home            9       └──────────┘ └──────────┘
+ New folder                 11 links in Work
                             ┌──────┐ ┌──────┐ ┌──────┐   ← its own links
```

Decided (2026-10-26): **no depth limit**, and deleting a folder **moves its subfolders and links up one level**, so nothing is lost.

Choices made while finishing the plan (2026-11-03):
- **Where a link lives:** in one folder only. Opening Work shows Work's own links; **Also show the links in these folders** (a tick box under the tiles) adds the ones in its subfolders. The sidebar count always includes subfolders
- **Order:** folders keep the order they were made in, within each level (your own order came with dragging in v2.4)
- **Restore after a delete:** the same idea as v2.1. Subfolders that moved up remember the deleted folder in `came_from_folder_id` on `folders`, and Restore moves back only the ones still where the delete left them. If the deleted folder's own parent is gone, it comes back at the top level
- **Name clashes when moving up:** a subfolder moving up next to a folder with the same name becomes "Ideas (2)"
- **The loop check:** done by the database: `WITH RECURSIVE` follows `parent_id` up from the new parent in one query (`getFolderAncestors`). The browser only hides the impossible choices from the menu

**Step 1: the database**
- [x] A `parent_id` column on `folders` that points to another folder (a foreign key to its own table, `on delete set null`); `null` = a top-level folder. Also `came_from_folder_id` (see above). Migration `0015`; every folder today becomes top level, so nothing changes for anyone at first
- [x] Migration `0015` run on dev and test (2026-11-03)
- [x] Migration `0015` on production (2026-11-03)
- [x] Folder names are unique (ignoring case) **within the same parent**, so "Ideas" can live under both Work and Home. `createFolder`, `renameFolder` and `moveFolder` all check it
- [x] The server checks that the parent is one of your own folders (and not in the Trash), and that a folder never goes inside itself or one of its own subfolders (a loop). The 200-folder limit still counts every folder
- [x] The `Folder` type (`types/link.ts`) gets `parentId`; small tree helpers in `lib/folders.ts` (`childFolders`, `folderPath`, `folderAndInside`, `flattenTree`, `countWithInside`), with tests

**Step 2: seeing the tree**
- [x] The sidebar's folders become a tree with ▸/▾ arrows; which folders are open is remembered per device (`useOpenFolders`, `localStorage`). Opening a folder also opens its parents. Deep levels stop indenting after 4 steps so the sidebar fits on phones
- [x] The keyboard works the tree: ↑/↓ move, → opens (or goes in), ← closes (or goes to the parent). Folder buttons stay buttons, with `aria-expanded` so screen readers hear whether a folder is open (see `docs/DECISIONS.md`)
- [x] A folder path above the heading (Work › Clients), each part clickable; on phones the middle collapses (Work › … › Clients)
- [x] An open folder shows its subfolders as tiles first, then its own links; the address stays `/?folder=<id>`
- [x] A folder's count includes the links in its subfolders
- [x] The phone's Lists drawer shows the same tree

**Step 3: making and moving**
- [x] **New folder inside** in the Edit folder panel
- [x] **Move folder to** (another folder, or Top level) in the Edit folder panel: the folder itself and everything under it aren't offered, and the server does the loop check. Shows the **Undo** message from v2.1
- [x] Deleting a folder with subfolders asks first ("Its 3 folders and 11 links move up into Work"), then moves everything up one level in one database batch. The folder goes to the Trash, and Restore (or Undo) moves its subfolders and links back into it
- [x] Deleting a folder with no subfolders works as in v2.1: no question, just Undo

**Step 4: every folder menu shows the tree**
- [x] Indented folders in the save page's and top bar's Folder menu (`FolderPicker`), Details and Select mode's **Move to…**. (**New folder…** in those menus still makes a top-level folder; folders inside are made from the Edit folder panel)
- [x] The browser extension opens the save page, so it gets the indented menu too
- [x] The last folder you saved into is still remembered, even if it's deep in the tree

**Step 5: import, export, backup and demo**
- [x] Importing bookmarks keeps the browser's nested folders: each bookmark carries its folder path (`folderPath: ["Work", "Clients"]`), and the import finds or creates each level. Older pages that send one `folder` still work. A path is at most 10 levels and each name is cleaned like any folder name
- [x] The export writes nested folders (`<DL>` inside `<DL>`), so importing it into a browser, or back into Linkwell, gives the same tree
- [x] Backup and restore carry `parent_id` and `came_from_folder_id`; a restore puts every folder in first, then links them up, so the order in the file doesn't matter
- [x] The demo (`lib/demo.ts`) does all of the above in memory, with "Design" inside "Reading" so the tree shows
- [x] Unit tests: loops refused, names unique per parent, delete moves things up (and renames clashes) and Restore moves them back, nested import and export round-trip, the tree with the keyboard
- [x] A browser test for making a folder inside another and deleting it (`e2e/linkwell.spec.ts`). The contrast test doesn't cover the tiles and the Trash yet

**You'll learn:** a foreign key to its own table, trees and recursion (building the tree in the browser from the flat list we already load), preventing loops, and `WITH RECURSIVE` in SQL.

## ✅ v2.3: A real Home screen 🏡 (done 2026-11-03)

The first screen is one long list today, so nothing feels organised. A **Home** view becomes the first screen, with short sections that each show a few things and a **See all**. On phones, a new floating tab bar to move around.

**Step 1: Home**

```
Good evening
🔭 Remember this? ……………………………………… [Show another]
UNREAD (12)                                   See all →
[card] [card] [card] [card]          ← sideways scroll on phones
YOUR FOLDERS                                  See all →
┌────────┐ ┌────────┐ ┌────────┐     ← like playlists: a collage of
│▦▦ Work │ │▦▦ Home │ │▦▦ Reads│       4 preview pictures, colour, icon, count
└────────┘ └────────┘ └────────┘
RECENTLY SAVED                                See all →
[row] [row] [row]
⚠️ 2 broken links · 📥 9 links not in a folder → Sort them
```

- [x] Home as the first screen (`/`, `components/HomeView.tsx`), at the top of the sidebar; All links one click away (`/?list=all`). Choosing a tag from Home shows every link with that tag
- [x] Rediscover (now only on Home), Unread (8, sideways on phones) and Recently saved (5) as short sections, each with **See all**; empty ones hide themselves
- [x] **Your folders**: top-level folders as tiles with a collage of up to 4 preview pictures (from the folders inside too), or their icon on their colour, and the count
- [x] **Pin to Home** in the Edit folder panel (top-level folders) shows it first: a `pinned_at` column, migration `0016`
- [x] **Not in a folder**: a gentle nudge whose **Sort them** opens those links (`/?list=unsorted`) in Select mode, ready for Move to…; and a nudge for broken links
- [x] A greeting by the time of day on your own clock (the server says "Welcome back"), and the empty-box drawing when there's nothing yet

**Step 2: the phone tab bar**

```
        ┌───────────────────────────────────────────┐
        │  ( 🏠 )    📁      ⊕      📖      👤      │  ← frosted glass, floating
        └───────────────────────────────────────────┘     above the page
           ╰─ the pill glides to the tab you tap
```

- [x] New tabs: **Home · Folders · + · Unread · You** (Folders opens the sidebar, folder tree, lists and tags, as a full screen; You opens the account page, or signing in on the demo)
- [x] A **floating, frosted-glass bar**: rounded, lifted off the bottom edge with a soft shadow, the page blurred behind it (`backdrop-filter`), and a solid fallback where blur isn't supported. Readable in light and dark mode, and it keeps clear of the iPhone's home line (`env(safe-area-inset-bottom)`)
- [x] A **sliding highlight**: a soft pill behind the active tab glides to the next one when you tap it
- [x] Icons react: a small bounce on tap, and the outline drawing turns filled while the tab is active
- [x] The bar slides away while you scroll down to read and comes back when you scroll up a little
- [x] The screen slides sideways when you tap a tab (the View Transitions API). No swiping between tabs: it fights the iPhone's own swipe-back gesture and is easy to trigger while scrolling
- [x] All the motion is off for people who turn animations off (`prefers-reduced-motion`)
- [x] Unit tests for Home, pinning, Sort them and the bar (hiding on scroll, You)

**Polish after a first look (2026-11-03)**
- [x] Home: the date, the greeting and a one-line summary ("7 unread · 4 saved this week") with the broken and unsorted nudges right under it; Unread is one row on wide screens; Recently saved and Your folders side by side; sites without a picture get their icon on a colour of their own instead of a grey box
- [x] Sidebar: every list has an icon like the folders; counts of 0 are hidden; Check links is a quiet row; the Trash sits apart at the bottom; a folder's ▸ arrow hangs in the margin, so all icons line up
- [x] Select mode: with nothing ticked, only the hint, **Select all** and Done (no greyed-out buttons squeezed together); the actions appear once something is ticked
- [x] Phones: the top bar is just the logo and your picture (Sign out moved to the account page); a smaller greeting; smaller Unread cards so the next one peeks in; folders as a compact row before Recently saved
- [x] The landing page imports its screenshots, so Next.js gives each version its own address and new pictures show at once (same-named files were served from an old cached copy); `npm run screenshots` gives the sample links the demo's pictures and the folders their icons, so the pictures look like real use
- [x] Dark mode: the active tab's label is ink, not blue (blue on the blue pill measured 4.43:1, under the 4.5:1 needed)

**Phone navigation (2026-11-03, branch `phone-navigation`, not merged yet)**
- [x] The tab bar never disappears: the Folders tab opens a **Folders screen** (`/?list=folders`) with only your folders, instead of a full-screen overlay that hid the bar; the account page has the bar too (its tabs are links back into the app, and its + opens the save box through `/?save=1`)
- [x] An open folder on a phone starts its path with **Folders ›**, the way back
- [x] Phones have no sidebar any more: Home's **More** part has All links, Broken, Not in a folder, the Trash and your tags
- [x] **Press and slide along the tab bar**, like Instagram: the pill follows your finger (a little bigger), the tab under it lights up, a tiny buzz on each new tab where phones support it, and letting go opens it (the + opens the save box; sliding up off the bar cancels). Pointer events, so it works with a finger, a pen or a mouse
- [x] While developing, Next.js's "N" badge sits top-left (`devIndicators` in `next.config.ts`): bottom-left, it covered the Home tab and caught taps
- [x] Migration `0016` on dev and test; the contrast and browser tests cover Home, the bar and the Folders screen
- [x] Migration `0016` on production (2026-11-03)

**You'll learn:** designing from what the user needs first, sideways scrolling sections, combining several views of the same data on one screen, frosted glass with `backdrop-filter`, animating with CSS transforms, and page transitions.

## ✅ v2.4: Drag and drop ✋ (done 2026-11-11, pull request #22)

With a folder tree, people want to pick things up and put them where they belong, and to choose the order of their folders instead of A to Z.

```
SIDEBAR                     ┌ card fades ┐
FOLDERS                     │ ▒▒▒▒▒▒▒▒▒▒ │
──────────────── ← before   └────────────┘
  📖 Reading     2      ┌───────────────────────┐
  ☕ Recipes     2      │ Moving 4 links        │  ← the ghost follows the pointer
┃ 💼 Work        3 ┃ ←  └───────────────────────┘     (above the finger on phones)
+ New folder   My order ▾
```

Choices made while building it (2026-11-11):
- **Our own dragging, on pointer events** (`components/DragAndDrop.tsx`), not the browser's drag and drop (it doesn't work with fingers) and not a library
- **A mouse** picks up after moving 6 pixels with the button down; **a finger** after a 0.4 s press and hold (a finger that moves sooner is scrolling). A card can be picked up anywhere, its title too (a click on the title still opens the page); only its buttons and tags keep their own job
- **Where a folder lands:** in the middle of a folder's row, inside it; near its top or bottom edge, before or after it (a blue line shows which). Folder tiles take drops too, and can be picked up
- **Phones have no sidebar**, so picking up links brings up **Drop on a folder** at the bottom of the screen, within thumb's reach
- **Nothing that isn't allowed lights up:** a folder inside itself, or a drop that wouldn't change anything

**Step 1: dragging links**
- [x] Drag a card or row onto a folder in the sidebar or a folder tile; the folder lights up while you're over it. Home's Unread cards and Recently saved rows can be dragged too, and Home's folder tiles take drops
- [x] Links ticked in Select mode move together ("Moving 4 links"), and Select mode ends, as with Move to…
- [x] Every drop shows the **Undo** message from v2.1 (the same `moveMany` as Move to…)
- [x] The click a drag ends with is ignored, so letting go doesn't open the link's details

**Step 2: dragging folders**
- [x] Drag a folder onto another folder to put it inside, or between folders to change the order; the loop check from v2.2 still applies (in the browser, and in `moveFolder` on the server)
- [x] A `position` column on `folders` keeps your own order (migration `0017`, which numbers everyone's folders in the order they were made, so nothing moves). One helper, `placeFolder` (`lib/folders.ts`), works out a move for the browser, the server and Undo
- [x] "My order" or "A to Z" under the sidebar's folders (and on the phone's Folders screen), remembered per device (`useFolderOrder`). In A to Z, folders can still be dropped inside each other, but not between
- [x] New and restored folders go last; a deleted folder's folders take its place in the order
- [x] Backups carry `position`; restoring an older backup gives its folders 0, so they keep the order they were made in

**Step 3: phones, keyboards and screen readers**
- [x] On phones: press and hold to pick something up, with a small buzz where phones support it (`navigator.vibrate`); the page scrolls when you drag near the top or bottom edge (on computers too)
- [x] Nothing needs dragging: **Move to…** stays for links and folders, and the Edit folder panel gets **Move up** and **Move down**
- [x] The keyboard drags too: on a folder in the sidebar, **Alt+↑/↓** moves it up or down, **Alt+→** puts it inside the folder above, **Alt+←** takes it out one level (Option on a Mac). **Esc** puts back whatever's picked up
- [x] Screen readers hear what's happening ("Picked up Reading", "Over Work", "Dropped into Work", "Reading put back"), and the Undo message after it
- [x] Unit tests: `placeFolder` and friends, `moveFolder` with a place, dragging with a mouse and a finger, Select mode, loops refused, Esc, the keyboard, A to Z, Move up / Move down, restoring an old backup
- [x] Browser tests for dragging with a mouse, a finger (real touch events) and the keyboard (`e2e/drag.spec.ts`)

**You'll learn:** pointer events (one code path for mouse, finger and pen), drag and drop that works for everyone, and saving a hand-made order in the database.

## ✅ v2.5: Ready for 10,000 links ⚡ (done 2026-11-18)

Before this, the page loaded **every** link and folder into the browser and counted, searched and drew them all there. That's fast for 50 links and slow for 5,000, and accounts can hold 10,000.

```
BEFORE                                   AFTER
server ──── all 10,000 links ───► page   server ── counts + Home's few links ──► page
            (4.6 MB)                     (the summary)                (179 kB)
page draws 10,000 cards                  ── 50 links ──► page draws 50 cards
                                         scroll near the end ──► 50 more (/api/links)
                                         search ──► the database looks, 50 come back
```

**Step 1: measure first**
- [x] A script that fills a test account with 10,000 made-up links in 200 folders (`npm run measure`, `e2e/scale.spec.ts`). It only ever uses the test database, and deletes the account afterwards
- [x] Write down how long the first screen, search and opening a folder take, on a computer and a phone (a phone-sized screen with the processor slowed down 4×)

**Step 2: the database does the heavy work**
- [x] Indexes for what we ask most (migration `0018`): a user's links by date, by folder, and in the Trash; a user's folders. Before this, `links` and `folders` had **no** indexes: every question read every user's rows
- [x] Counts for the sidebar and Home (`COUNT … FILTER`, `GROUP BY`), tags (`unnest`), and each folder's newest pictures (`row_number() OVER`), in one trip to the database (`getLinkSummary`)
- [x] Rediscover, Unread and Recently saved are picked on the server
- [x] Saving a link no longer loads every link to look for a copy: only the addresses (`getLinkUrls`), and a `count(*)` for the limit
- [x] Checked with `EXPLAIN ANALYZE` (printed by `npm run measure`): pages use the new index

**Step 3: links a page at a time**
- [x] The list loads 50 links, and the next 50 as you scroll near the end (keyset pagination: "after this date and id", which stays fast deep into the list). A **Show more links** button does the same for keyboards and screen readers
- [x] Select mode's **Select all** means all of the list ("Select all 2,340"), not just the ones loaded so far. Bulk actions go to the server in batches of 500
- [x] Home's folder tiles, counts and tags come from the summary

**Step 4: search on the server**
- [x] Search runs in the database and also looks inside notes and tags (`ILIKE` on title, address, note and tags; every word must be found). `%` and `_` are just characters
- [x] It waits until you stop typing for a moment (250 ms), and shows the newest answer only (an older question is cancelled)

**Step 5: check the numbers again**
- [x] The same measurements as Step 1, below
- [x] The demo keeps working in memory (and the unit tests too): the same rules, in `lib/linkQuery.ts`

**The numbers** (10,000 links in 200 folders, measured from this laptop against the test database):

| | Computer before | Computer after | Phone before | Phone after |
|---|---|---|---|---|
| Home: page size | 4.6 MB | **179 kB** | 4.6 MB | **179 kB** |
| Home: until it can be used | 1.6 s | **1.0 s** | 7.0 s | **1.7 s** |
| All links: page size | 30.6 MB | **298 kB** | 30.6 MB | **298 kB** |
| All links: until it can be used | 15.5 s | **1.0 s** | 53.0 s | **1.7 s** |
| All links: things drawn on the page | 264,000 | **1,900** | 264,000 | **1,900** |
| Search: the slowest key press | 1.0 s | **0.04 s** | 3.4 s | **0.04 s** |
| Search: answer after the last key | 0.04 s | 0.6–0.9 s | 0.08 s | 1.2 s |
| Opening the biggest folder | 0.3 s | 0.6–1.1 s | 3.8 s | **1.8 s** |

What the numbers say:
- Everything people **wait for** got much faster, most of all on phones (53 s → 1.7 s for All links).
- Two things got slower on a computer: the answer to a search and opening a folder. Before, the browser already had every link, so they cost nothing to fetch, but the page was frozen while you typed. Now each one is a trip to the database: about 0.2–0.5 s from this laptop to Neon, and much less from Vercel, which is close to it. The database part itself takes under 10 ms (see `EXPLAIN`).
- `EXPLAIN ANALYZE` on 10,000 links: a page of links takes 0.1 ms using `links_user_created_idx`, deep into the list too. Counts (2 ms) and search (6.5 ms) read the user's whole collection, which is the right choice when you need most of the rows anyway.

Choices made while building it (2026-11-18):
- **Two modes, one set of rules.** Signed in, the page gets a summary and pages from `/api/links`. The demo and tests still have every link in memory. Both follow `lib/linkQuery.ts` (`matchesQuery`, `compareLinks`, `summarize`), and a browser test checks the SQL gives the same answers
- **Reading uses plain `GET` requests (`/api/links`), not Server Actions:** an old search can be cancelled, and several questions can be asked at once (Server Actions run one at a time)
- **Changes still show at once:** the page changes its own copy first, then asks the server for the new counts. Questions wait for the changes still being saved, so the answer includes them
- **No special search index yet:** 6.5 ms for 10,000 links is fast enough; a trigram index can come when it isn't

**You'll learn:** measuring before optimising, database indexes, `EXPLAIN` in SQL, pagination, infinite scrolling, and full-text search.

## ✅ v2.5.1: Staying up for free 🛟 (done 2026-12-15, pull request #33)

**What happened:** on 2026-11-19 the live site went down (`/api/health` said `"down"`, nobody could sign in) and every browser test failed at "create the test user". The code was fine: Neon refused every query with *"Your account or project has exceeded the quota"* (HTTP 402). Linkwell is on Neon's free plan, and it ran out of its monthly allowance.

**Why:**
- **The uptime monitor never let the database sleep.** UptimeRobot opens `/api/health` every 5 minutes, and that check asks the database a question. Neon puts a database to sleep after 5 minutes of no questions, so it was awake 24 hours a day. That alone is more than the free plan's compute hours.
- **The live site, dev and the tests share one allowance.** Heavy testing (the 10,000-link `npm run measure` runs on 2026-11-18) used up the same hours the live site needs.
- **Backups are by hand.** The newest one is from 2026-10-21, so the live database couldn't have been moved without losing a month of links.

**The rule for this milestone: it all stays free.** No paid plans.

**Right now (you):**
- [x] Neon console → **Usage**: which limit ran out (compute hours or data transfer), for one project or the whole account, and the date it resets (waited: the allowance reset and the site came back on 2026-12-02)
- [x] Either wait for the reset (nothing lost), or, if only one project ran out, move the live site to a new free project from the 2026-10-21 backup (steps in `MAINTENANCE.md` → "Restore one"; links saved after 2026-10-21 are copied over once the old project answers again)
- [x] Browser tests paused on GitHub (`if: false` on the `e2e` job in `.github/workflows/ci.yml`, 2026-11-19), so the failures stop and pull requests can still be merged. Turned back on 2026-12-15
- [x] The moment the database answers again: `npm run backup` (2026-12-02), then **remove the `if: false` line** from `.github/workflows/ci.yml` (2026-12-15, now against the Linkwell tests project)

**1. Let the database sleep:**
- [x] You: UptimeRobot → the database monitor → interval from **5 minutes to 60 minutes** (free, no code). Done 2026-11-30, and the two monitors renamed **Linkwell – database** (`/api/health`, hourly) and **Linkwell – website** (the home page, every 5 minutes, doesn't touch the database)
- [x] ~~Claude: `/api/health` checks the database at most once an hour and reuses that answer in between, so the monitor can't keep it awake even at 5 minutes. The app itself is still checked every time~~ Skipped on purpose (2026-11-30): with the monitor hourly it adds little, and a serverless function's memory doesn't last between checks

**2. More databases (one free Neon project each):**
- [x] You: create a second free Neon project, **Linkwell tests**, for the browser tests, GitHub's runs and `npm run dev`. The live site keeps its project to itself
- [x] You: run the migrations on it (`npx drizzle-kit migrate`), then put its connection string in `.env.local` (`E2E_DATABASE_URL` and the dev `DATABASE_URL`) and in GitHub's `E2E_DATABASE_URL` secret. Never paste it into the chat
- [x] Claude: update `MAINTENANCE.md` ("Where everything lives", "Secrets", migrations, setup) (2026-12-15: 19 migrations, 7 tables on Linkwell tests)

**3. Automatic backups:**
- [x] Claude: a weekly GitHub job (`.github/workflows/backup.yml`, Mondays 05:00 UTC, plus a **Run workflow** button) that runs the backup and keeps the file for 90 days. **The repo is public**, so `npm run backup -- --lock` locks the file with a password (scrypt + AES-256-GCM, `scripts/lock-lib.mjs`) and the readable file never exists on GitHub. Its log leaves out the row counts, since GitHub's logs are public too (2026-11-30)
- [x] Claude: `npm run unlock-backup` turns a locked backup back into the normal file that `npm run restore` reads; it asks for the password without showing it, and `restore` refuses a locked file with a pointer to it (2026-11-30)
- [x] You: add two GitHub secrets under **Settings → Secrets and variables → Actions**: `BACKUP_PASSWORD` (`openssl rand -base64 32`, kept in your password manager; without it, the backups can't be opened) and `PROD_DATABASE_URL` (the same as Vercel's `DATABASE_URL`)
- [x] You: after merging, once Neon answers again: Actions → **Weekly backup** → **Run workflow**, and check it's green (green on 2026-12-07 and 2026-12-14)
- [ ] Together: the restore fire drill, unlocking the newest weekly backup and restoring it into an empty Neon branch

**4. Spending less of the free allowance:**
- [x] Claude: a warning on `npm run measure` (in `MAINTENANCE.md` and when it starts): 10,000 links use a big piece of the month's allowance, so run it only on the tests project, and only with a reason
- [x] Claude: `MAINTENANCE.md` → "When the uptime monitor emails you" gets this outage: how to spot the 402, and what to do (2026-11-30, along with both monitors)

**Later, only if it happens again:** a spare free database at a second company, filled from the weekly backup, so the live site can switch to it in Vercel. It needs a code change (today's database connection only works with Neon), so it isn't worth it unless 1–3 aren't enough.

**You'll learn:** how serverless databases charge (compute hours, sleeping, data transfer), why a health check can cost money, keeping test and live data apart, and automated, encrypted backups.

## 🔜 v2.6: A private vault 🔐 (in progress, started 2026-12-15)

Today your links are private from other users (every query checks who you are), but they're stored as plain text: whoever can open the database (the developer, Neon, or someone who steals a backup) could read them. A vault changes that. Links are locked in your browser before they're sent, and only your **vault password** unlocks them. The server only ever stores scrambled data, like Bitwarden or 1Password. This is called **end-to-end encryption**, or a **zero-knowledge** design.

```
YOUR BROWSER                                   LINKWELL'S SERVER
vault password ──► key (never leaves) ──┐
link "https://…", title, note, tags ────┴► 🔒 locked text ──► stored as it is
                                                              (can't read it)
```

**How it works**
- Sign-in stays with Google (who you are), plus a **vault password** (what unlocks your links). Linkwell has no password of its own today, so the vault needs one. It never leaves the browser
- The browser turns the vault password into a key (a slow key-derivation function such as PBKDF2 or Argon2id, with a salt per user), and locks each link with AES-GCM through the browser's own Web Crypto API. No home-made crypto
- What's locked: the address, title, note, tags, the picture's address and folder names. What stays readable, because the app needs it: ids, dates, read/unread, which folder a link is in, and the counts
- Unlocking once per visit; the key stays in memory only, so closing the tab locks it again. An optional "remember on this device" can come later

**The honest trade-offs (decide before building)**
- **Forget the vault password = links gone.** Nobody can reset it, not even the developer; that's the whole point. So: a **recovery key** to print or save when the vault is set up, and a clear warning
- **The server can't read your links any more**, so everything it does with them has to move to the browser or become optional:
  - fetching titles and preview pictures when you save
  - the daily broken-link check and the archived copy
  - server search (v2.5 Step 4), and server-side counts by folder name
  - the export, Rediscover and the weekly email idea
  - Probably: the browser fetches titles itself where it can, the daily check becomes a "Check my links" button while the vault is unlocked, and search stays in the browser
- **Social features (the long-term vision) need sharing keys**: a shared folder would get its own key, given to the people who may read it. That's much harder, so sharing stays out of the vault at first (public folders would be unlocked on purpose)
- **"Hack-proof" isn't a real promise.** It protects against a stolen database or backup, and against anyone reading the database, the developer included. It can't protect against a hacked computer, a weak vault password, or a changed version of the app's own code (the browser runs whatever code the site sends). Bitwarden's web vault has the same limit. Write this plainly on the privacy page

**Steps** (decided 2026-12-15: **opt-in**, a "Private vault" switch on the account page)
- [x] Decide: everyone gets a vault, or it's an opt-in "Private vault" switch → **opt-in**. Accounts without it keep every server feature
- [x] A design note in `docs/DECISIONS.md`: the vault key, PBKDF2 (600,000 rounds), the recovery key, values tied to their link and field
- [x] **1. The locking code:** `lib/vault.ts` (set up, open with the password or the recovery key, change the password, lock and unlock text), with 22 tests in `__tests__/vault.test.ts`. No screens yet
- [x] **2. Where it's stored:** migration `0019`: a `vaults` table (one row per user: the `VaultRecord`), and a `locked` flag on links and folders. Locked links keep `tags` as one locked value (the whole list). Server actions `getMyVault`, `setUpVault` (never replaces a vault) and `saveVaultPassword` (only if the recovery copy matches), rate limited; backups include vaults. **Migration `0019` must run on production before this merges** (every list now reads the `locked` column)
- [x] **3. Set up the vault:** account page → **Private vault** → choose a password (twice, plus "nobody can reset this") → the recovery key, shown once with Copy and Download, before anything is saved → every link and folder (Trash too) locked in the browser, 100 at a time, with a progress bar; a closed tab is finished later with **Finish locking**. `components/PrivateVault.tsx`, actions `getRowsToLock` / `saveLockedRows`; tests in `__tests__/privateVault.test.tsx` and `e2e/vault.spec.ts` (which reads the database to prove nothing readable is left). **Until steps 4 and 5, a vault user's lists show scrambled text: don't merge before then**
- [x] **4. Unlock screen** after signing in (`components/VaultGate.tsx`): the vault password, or **Forgot it? Use your recovery key**. The key stays in memory only (`components/VaultProvider.tsx`, in the root layout): moving between pages keeps it; a reload, closing the tab, **Lock** in the top bar, signing out, or 15 minutes without touching the page locks it again. Tests in `__tests__/vaultGate.test.tsx` and `e2e/vault.spec.ts`. Since then: **Keep it open on this device** (below)
- [x] **5a. Everyday use on locked data:** with the vault open, the page gets every link (locked), opens them in the browser and works like the demo (`components/VaultApp.tsx`): lists, search, sort, tags, Home, folders, the Trash, Undo. Saving, editing and folder names are locked first (`lib/vaultActions.ts`, actions `saveLockedLink`, `saveLockedLinks`, `saveLockedDetails`, `createLockedFolder`, `renameLockedFolder`); folder names are checked in the browser. The usual saving actions refuse for vault users, and the daily job and Check links skip locked links. Tests: `__tests__/vaultActions.test.ts`, `e2e/vault.spec.ts`
- [x] **5b. The other ways in and out:** for a vault user, the **share page** (bookmarklet, extension, phone) opens the vault, locks the link in the browser, and spots a link saved twice or in the Trash (`components/VaultShare.tsx`); **Import bookmarks** locks each link before sending it (`importIntoVault` in `lib/vaultTasks.ts`); **Export** makes the bookmarks file in the browser (`components/VaultExport.tsx`). On the account page there's one unlock box, under Private vault
- [x] **6. Server features off for vault users:** the daily broken-link check, preview pictures and **Check links** skip locked links (done with 5a). A "Check my links" that runs in the browser can come later
- [x] **7. Change the password, and recover with the recovery key:** account page → **Change vault password…**, with the current password or the recovery key; the recovery key stays the same
- [x] **Keep it open on this device** (ticked by default on the unlock screen): the key is kept in the browser's storage as a key that can be used but not read out (`lib/vaultStore.ts`), so a restart doesn't lock the vault; **Lock** or **Sign out** forgets it. Unticked, it's the old way: until a reload, or 15 minutes idle
- [x] **Turn off private vault…** on the account page: every link and folder is opened in the browser and saved readable again, 100 at a time (a closed tab carries on later), then the vault is deleted, and the server features come back
- [x] Backups stay locked too, so a stolen backup file is useless (they hold only what the database holds, `vaults` included)
- [x] The privacy page and `SECURITY.md` explain exactly what the server can and can't see
- [x] Browser tests (`e2e/vault.spec.ts`, 9 tests, each reading the database): the server never receives a readable address, a wrong password fails safely, the recovery key works, a changed password opens the vault and the old one doesn't, keep-open and Lock, the share page, import and export, turning it off
- [ ] Ask someone who knows security to look it over before calling it done

**You'll learn:** encryption in the browser (Web Crypto, AES-GCM), deriving keys from passwords, the "zero-knowledge" idea, threat models (what you protect against, and what you can't), and how to say it honestly to the people who trust you with their data.

---

## 🔭 Long-term vision: Linkwell goes social

Not a milestone yet: a direction for after v1.1. Linkwell stays a **private** tool first; sharing is always something you choose, never the default. Builds on folders (v0.8) and accounts (v1.0).

1. **Share a folder publicly:** one public link to a folder, readable by anyone, nothing else social yet (the natural first step)
2. **Collaborative folders:** share a folder with a friend who can add links too
3. **Public profiles:** a page like `/@username` with your name, photo and the folders you chose to make public (folders become boards, like on Pinterest)
4. **Follow people and a feed:** follow someone, and see the newest public links from people you follow
5. **Likes and "save to my Linkwell":** like a link, or copy someone's link into one of your own folders
6. **Discover page:** popular public folders and links
7. **Safety:** report and remove spam or harmful links, block users. Needed before strangers can see each other's content

**You'll learn:** dynamic routes (`app/[username]/page.tsx`), permissions (who may see what), many-to-many tables (`follows`), feeds and pagination, unique constraints (no double likes), and the product side of running a community.

---

## Later / ideas

Not planned yet, but worth remembering:

**Growing Linkwell, in this order:**

1. **A product page** (now planned as v1.8): what Linkwell does and why, screenshots, help/FAQ and downloads. Writing it means answering "why Linkwell and not Raindrop?" in one sentence
2. **Real users and their feedback:** find 10 to 20 people who keep using Linkwell every week, and learn what they miss
3. **A better layout** (now planned as v1.9): a sidebar with your folders, a choice of views (cards, a compact list, or big previews), and a details panel beside the list. Take the navigation ideas, but keep what's Linkwell's own (Rediscover, coming back to links) front and centre
4. **Later, not now: a paid version (Linkwell Pro).** Only once people clearly use Linkwell and want more. A free plan with the basics, and Pro for features that cost money to run (AI summaries, archive copies, more storage), with a pricing page and payments (for example Stripe). Until then, build costly features with an on/off switch and a limit, so they're ready to become Pro

**Privacy, after v2.6** (talked through 2026-12-15; the goal: someone who can open the database can't tell **who** uses Linkwell, or **what** they saved):

- **Anonymous accounts.** Today the `user` table keeps each person's name, email and Google picture, `account` keeps Google's sign-in tokens readable, and `session` keeps the IP address and browser of each sign-in. Instead:
  - Don't save the name, email or picture: `mapProfileToUser` in `lib/auth.ts` turns them into `"Linkwell user"`, `g-<Google's account number>@hidden.invalid` and no picture. Checked in the sign-in library's code (`better-auth/dist/oauth2/link-account.mjs`): a returning person is found by Google's account number first, so a made-up email is safe
  - `account.encryptOAuthTokens: true` (or drop the tokens: Linkwell never uses them after sign-in), `advanced.ipAddress.disableIpTracking: true`, and a session hook that leaves out the browser
  - A one-time migration that wipes the name, email, picture, tokens, IP addresses and browsers already stored (it also wipes yours)
  - The app shows `@username` or "Linkwell user" instead of a name and photo; the account page stops showing the email
  - What's still visible: Google's account number (only Google can match it to a person), dates, counts, read/unread. Google itself always knows who signs in, and the server sees the email for a moment at each sign-in without keeping it. You can no longer email your users
- **A vault for everyone (decide).** With the opt-in vault (v2.6), people who don't turn it on still have readable links. To keep **everyone's** links unreadable, the vault becomes part of signing up: titles, pictures, the daily check and search all move to the browser, and anyone who loses both their password and recovery key loses their links

**Save documents, not just links** (idea 2026-12-15): keep files such as PDFs, notes and documents next to links, in the same folders, with titles, tags, Trash and search. Things to work out first:
- Where the files live: Neon's free plan is far too small for files, so they need file storage (Vercel's or another free tier), with a size limit per file and per account
- Notes typed straight into Linkwell (no file) could come first: they fit in the database like a link's note does
- With the vault, files are locked in the browser before upload like everything else (big files in pieces)
- Previews (the first page of a PDF, a picture) and search inside files are harder; maybe later
- Export and backups have to include files too

**Other ideas:**

- AI summary and tag suggestions: when a link is saved, a short summary (two sentences) appears on its card, and Linkwell suggests tags and a folder you can accept or change. Could use Claude through the Anthropic API; it costs a little per link, so it may need a limit or an on/off switch. Builds on the page fetching that already reads titles
- Keyboard shortcuts
- A welcome screen (a launch screen), like the big chat and photo apps show while they open: the Linkwell logo mark in the middle of a plain page, and maybe the character waving in the doodle style, for a moment as the app starts. Two parts:
  - When Linkwell is opened from the Home Screen: phones show a launch screen built from `app/manifest.ts` (`background_color`, `name`, the icons). Some phones need their own start-up images (`apple-touch-startup-image` links, one per screen size)
  - Inside the app: a short fade-in of the logo the first time the links page loads, skipped for people who turn off animations (`prefers-reduced-motion`), and never slowing down people who open it many times a day
- Docker: only if Linkwell ever moves off Vercel and Neon to a server we run ourselves. Not needed while Vercel runs the app and Neon runs the database
- Fetch each page's description (and maybe a preview image) when it's saved
- Optional: a weekly email digest of forgotten links (needs the deployed app, accounts, a schedule and an email service)
- **Left over from v2.5** (big collections):
  - The sidebar's **Check links** button checks every link in one request, all at once. With thousands of links it would run out of time: check the ones checked longest ago, a few hundred per click, a few at a time
  - The Trash still loads everything in it. Fine while a Trash holds tens of things; page it like the lists if it ever holds thousands
  - Opening a folder waits for a trip to the database. Asking for its first page when the pointer moves over it (prefetching) would make it feel instant

## How to use this roadmap

- Work on **one milestone at a time**, top to bottom.
- Tick boxes (`- [x]`) as you finish items and commit the change.
- Ideas go into **Later / ideas** first. Move them into a milestone only once you decide to build them.
