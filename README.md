# Zero Q

A personal browser extension that brings your wardrobe to every shopping site. Runs on Chrome, Edge, Brave, Opera, Arc, Firefox and Safari.

It answers one question on any store: should I buy this? It checks the piece against your colours, your budget and the clothes you already own, shows its reasons, and helps you end on one thing worth buying.

## Features

- **Should I buy this?** On any product page, or on any clothing photo you right-click (or press `Alt+Shift+X` and click), Zero Q answers Buy it, Sleep on it or Skip it, with a score from 0 to 100 and the reasons: your colours, your budget, what you own, what buyers say.
- **Photos of you.** Drop in solo and group photos together. Zero Q learns your face from a photo or two of just you, lights up the whole of you in each group photo so you can see it has the right person, and cuts the photo down to you. This runs in your browser with models that ship inside the extension: nothing about your face is saved or sent anywhere.
- **What it understood.** After reading your photos, Zero Q shows what it took from them: what you usually wear, your colours, what you go for and skip, and what suits you. The same view lives in Me.
- **Wardrobe from your photos.** The clothes you are wearing in your photos are cut out and added to your wardrobe, and your head-to-toe photos sit at the top of it. "I bought this" on a product page adds a piece too, and you can add photos of anything else.
- **Wear it with what you own.** Every answer shows the pieces you own that go with the item, and warns when you already own something nearly the same.
- **Find it for me.** The one place Zero Q suggests things to buy. Say what you want in a line, or set a piece, a colour and a price, or ask for nothing and be surprised. It looks through the stores you visit and ends on one pick. Searched also names the one piece to buy out of everything you looked at.
- **Try-on (optional).** With Gemini (default) or FASHN: see the item on your photo, with a drag to compare. Colour and silhouette only, never fit.
- **Memory.** Every rating, pick, try-on, purchase and score answer is saved in a local log, forever unless you clear it. A taste memory built from it goes into every AI request. See [MEMORY.md](MEMORY.md).
- **Is this score right?** Tap too low, about right or too high under any score, and say why. It teaches the memory.
- **Your data.** Everything starts in this browser. In Settings you can keep readable files in a folder you choose, or sync to your own Google Drive, encrypted with a passphrase.

How the parts fit together, and which of them run by themselves, is in [docs/engines.md](docs/engines.md).

## How it shows up

| Setting | On product pages |
| --- | --- |
| Button (default) | A small floating button with what Zero Q found. Click to open the side panel. Hide per page or per site. |
| Badge only | Nothing on the page. The toolbar icon shows a number for matches, `!` for a duplicate. |
| Shortcut only | Zero Q checks a page only when you open it. |

`Alt+Shift+Z` or the toolbar icon opens the side panel on any page. `Alt+Shift+X` starts point-and-rate. Change the shortcut at `chrome://extensions/shortcuts`.

Chrome does not let extensions open the side panel without a click or a key press, so "auto" means the button appears on its own, not the panel.

## Install

```bash
npm install
npm run build:all     # or build, build:firefox, build:safari
```

| Browser | Build | Install | Panel |
| --- | --- | --- | --- |
| Chrome, Edge, Brave, Opera, Arc | `apps/extension/dist` | Extensions page, Developer mode, **Load unpacked** | Side panel (Chrome, Edge, Brave); a tab on Opera and Arc |
| Firefox 128+ | `apps/extension/dist-firefox` | `about:debugging`, This Firefox, **Load Temporary Add-on**, pick `manifest.json` (stays until restart). To keep it, sign it as unlisted on addons.mozilla.org, or use Firefox Developer Edition with `xpinstall.signatures.required` off | Sidebar |
| Safari 17+ (Mac) | `apps/extension/dist-safari` | `xcrun safari-web-extension-converter apps/extension/dist-safari --app-name "Zero Q"`, run the app from Xcode, then enable it in Safari, Settings, Extensions (allow unsigned extensions in the Develop menu) | A tab next to the shop |

Chrome stays in `dist/` on purpose: an unpacked extension's ID comes from its folder, and your data lives under that ID.

On Firefox, give Zero Q access to all sites when asked (or in the add-on's Permissions tab); without it, product pages are not read. Safari asks per site the first time.

For development, `npm run dev` rebuilds the Chrome build on save; click the reload icon on the extension card after changes to the background or content script.

## Keys and providers

All keys are optional and live only in this browser's extension storage. Each is sent only to its own provider. Pick providers in Settings.

| Job | Default | Alternative |
| --- | --- | --- |
| Profile, ratings, tagging, outfits | Gemini `gemini-3.8-flash` | Claude `claude-sonnet-5-5` |
| Try-on | Gemini `gemini-3.1-flash-image` (same key) | FASHN `tryon-v1.6` |

- Gemini: aistudio.google.com/apikey. Turn on billing; on the free tier Google may use inputs for training, and image editing is paid only.
- Claude: console.anthropic.com.
- FASHN: app.fashn.ai.

Model IDs are editable in Settings because providers rename them. See [TESTING.md](TESTING.md) for a step-by-step test.

## Data

Everything is stored in IndexedDB in your browser profile: wardrobe, photos, profile, the event log and the taste memory. Nothing leaves the browser except what you send to your AI and try-on providers, and, if you turn it on, encrypted files in your own Google Drive.

**Where it is on disk.** Settings, Where your data lives shows the exact path for your browser and OS, for example:

| OS | Chrome's database | Suggested Zero Q folder |
| --- | --- | --- |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data\Default\IndexedDB\chrome-extension_<id>_0.indexeddb.leveldb` | `C:\Users\<you>\Documents\Zero Q` |
| macOS | `~/Library/Application Support/Google/Chrome/Default/IndexedDB/…` | `/Users/<you>/Documents/Zero Q` |
| Linux | `~/.config/google-chrome/Default/IndexedDB/…` | `/home/<you>/Documents/Zero Q` |

The browser database is not readable by hand; the folder is. Its layout: `profile.json`, `wardrobe.json`, `rated.json`, `memory.json`, `settings.json` (no keys), `history/YYYY-MM.jsonl` (every event), `photos/wardrobe`, `photos/outfits`, `photos/rated`, `photos/me.jpg`. Chrome may ask again for folder access after a restart; Zero Q shows an Allow button when it does.

**Drive sync** needs a free OAuth client ID from Google Cloud (Settings shows the steps and the exact redirect URL to add). Use the same client ID and passphrase in each browser, and add each browser's redirect URL to the client. Safari cannot sign in to Google from an extension, so sync is off there; use **Back up everything** and **Restore** to move data in or out.

**Back up everything** saves one JSON file with your wardrobe, profile, photos and full history.

## Layout

```
packages/core       detection, face and body reasoning, matching, the score formula, briefs, memory (unit tested)
apps/extension
  src/content.ts        runs on pages: detects products, shows the pill
  src/pick.ts           point-and-rate, and the score tag on a photo
  src/background.ts     badge, panel, per-tab state, memory and sync alarms
  src/vision-worker.ts  faces, people and body points, on your device
  src/lib/              storage, event log, sync, settings, AI clients, the find and style engines
  src/ui/               React UI shared by the side panel and the full page
  build.mjs             one source, three builds: Chrome family, Firefox, Safari
e2e/                browser tests: the built extension in Chromium, with a made-up store and a stand-in AI
docs/engines.md     what each engine does and what starts it
```

```bash
npm test             # unit tests for packages/core
npm run typecheck
npm run test:browser # builds, then runs the browser tests in light and dark
```

The browser tests need Chromium for Playwright (`npx playwright install chromium`). They fetch sample photos of people from the Human library on first run and keep them out of the repo.
