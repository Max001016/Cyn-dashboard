# Cyn dashboard

A static dashboard. **GitHub Pages serves `main` directly: merging a pull request publishes it.**
No build step, server, npm installation or real AI key is needed to run the dashboard.

## Run locally

Run `python3 -m http.server 8000`, then open http://localhost:8000/.
Use HTTP (localhost) or HTTPS for the offline service worker. Opening `index.html`
as a `file://` URL does not install offline support.

## Check changes

```sh
npm run lint
npm test
pip install playwright==1.57.0
python -m playwright install --with-deps chromium
npm run test:browser
```

The browser suite uses fake saved data and a stand-in for Gemini. It checks the same
chat messages, all seven modes at phone width, old string watchlists, damaged saved
data, reset cancellation, backup round-trips, conversation history, photo bytes,
API failure, and a real offline reload. A real Gemini reply, real mobile hardware,
microphone permission and audible speech are not covered by these automated tests.
There is no TypeScript project; lint checks JavaScript syntax and entrypoint assets.

## Files

- `index.html`: page markup and existing control hooks.
- `styles.css`: the original themes and layout, with phone/focus safeguards.
- `js/data.js`: jarvis_* storage, validation, recoverable damaged data, backups/reset.
- `js/commands.js`: ordered local commands, lists, book progress, memory and math.
- `js/brain.js`: PR #1's offline memory parser and search functions.
- `js/catalog.js`: mode metadata, original offline capability index and search.
- `js/ai.js`: bounded chat history, API calls, single-request photos, offline fallback.
- `js/device-ai.js`: optional language model that runs on the device; downloads, loads and asks it.
- `vendor/wllama/`: the engine for it (wllama 4.1.0, MIT, unmodified). Keep both files at the same version.
- `js/timer.js`: deadline-based rest timer.
- `js/app.js`: lists, mode controls, voice controls and rendering.
- `js/mascot.js`: original Cyn sprite movement and interaction.
- `js/boot.js`: UI startup and offline installation.
- `sw.js`: caches the application shell and original images for offline opening.

Scripts are classic scripts in the order shown in index.html: there is no bundler.
Existing inline button hooks still work. If copying files manually, copy **all**
of index.html, styles.css, js/, vendor/ and sw.js, not index.html alone. Keep the original
image files and sprites/ folder. Prefer merging the reviewed PR so nothing is missed.

## Data and privacy

All old `jarvis_*` names remain. Legacy watchlist strings become `{title,stage}`
objects; current exports and partial older exports still import. Import validates
every included list before replacement and asks first. Cancel leaves it unchanged.
Unreadable saved data is kept in a corresponding `jarvis_*_recovery` entry and a
visible warning explains it. Reset asks first and clears remembered facts too;
API key and theme are retained. Export before resetting if you need a backup.

The optional Gemini key stays in this browser, never in exports or the repository.
As with the old dashboard, localStorage is not a secure vault: anyone with access
to this browser profile can read it. With a key set, the latest 40 chat messages and any photo attached to the current
request are sent to Google's Gemini API. Saved lists, training logs and remembered
facts are not separately included in requests.
The configured model remains `gemini-helium`.

Photos (JPEG/PNG/WebP/HEIC/HEIF, up to 10 MB) go to Gemini for the current request
only. The caption/filename remains in chat; image bytes are not saved in localStorage
or exported. Without a key or after a failed request, the dashboard explicitly says
it cannot analyze the image; reattach it to retry. Do not attach private images
unless you want to send them to Google.

Explicit list/timer/memory/math commands always run locally, even with a key.
Successful AI replies can also add entries through the original ADD_WATCHLIST,
ADD_TASK and ADD_MATERIAL tags. Tags are hidden, values trimmed, and actual additions
shown in chat. These tags only add; they never delete or replace saved entries.
The action instruction stays separate from the offline fallback. Timer durations support seconds/minutes/hours up to one
day and use an elapsed deadline after backgrounding. Browsers may suspend tabs or
block sound; this is not a background alarm or safety-critical timer.

Offline use requires one successful online visit. When changing cached image
files under the same names, bump the cache VERSION in sw.js.

## On-device AI

Base mode has an optional download from Hugging Face: LFM2 700M (Smart, 446 MB) or
LFM2.5 350M (Light, 219 MB). After that, chat runs on the device with no key and
nothing sent anywhere. Commands, math, timers, the clock and exact memory matches are
still answered without it. With a Gemini key set, Gemini goes first and the on-device
AI takes over when that fails. It is a small model: it gets facts wrong, and it cannot
see photos or change lists.

If the browser closes the page mid-answer, the AI stays off at the next visit until
Try Again is pressed. Safari and the Home Screen app keep separate storage, so download
it in the one you use. The browser may clear it if storage runs low or the page goes unused.

`python tests/device_ai_real.py webkit smart` downloads the real model and chats with
the server off. The models use the LFM Open License v1.0, which limits commercial use
by companies over $10M revenue.
