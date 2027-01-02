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
- `js/filing.js`: works out which book or show he means, which list or stage it goes in, and which page.
  It also cleans up titles that older versions saved with the whole request in them.
- `js/brain.js`: PR #1's offline memory parser and search functions.
- `js/hud.js`: the line drawing behind each mode, drawn in code in the theme's colour, with Absolute Solver
  marks in the background of every mode. `BACKGROUND_STYLE` in `js/catalog.js` switches back to the image files.
- `js/solver.js`: the Solver, its ring of keys and the instruments around it. Its size is `--solver-w` and `--solver-h` in styles.css.
- `js/catalog.js`: mode metadata, original offline capability index and search.
- `js/ai.js`: bounded chat history, API calls, single-request photos, offline fallback.
- `js/device-ai.js`: optional language model that runs on the device; downloads, loads and asks it.
- `vendor/wllama/`: the engine for it (wllama 4.1.0, MIT, unmodified). Keep both files at the same version.
- `js/devices.js`: the iPhone, iPad and Computer tabs. Each tab's layout is in styles.css and its AI choices are in js/device-ai.js.
- `js/timer.js`: deadline-based rest timer, its alarm, and keeping the screen on while it runs (up to an hour).
- `js/app.js`: lists, mode controls, her speaking voice and rendering.
- `js/voice.js`: the microphone button: one tap turns it on and it stays on, resting while Cyn thinks or speaks,
  until it is tapped off. It also decides when to send, and what the line below says.
- `js/cyn-hearing.js`: Cyn's hearing: records, notices pauses, and has the words written down on the device.
  `js/hearing-worker.js` does the writing (Whisper base.en), `js/hearing.js` is its sound maths and the tidying of
  repeats and "two"/"too", `js/mic-tap.js` hands over the sound. Without the download the browser's own recognition is used.
- `js/cyn-voice.js`: Cyn's own voice: playing it, and falling back to the device's voice.
  `js/download-box.js` is the download button that her voice and her hearing share.
  `js/voice-worker.js` makes the sound, `js/say.js` turns text into sounds, `js/robot-voice.js` is the robot effect
  (its settings are in one line at the top). `vendor/voice/` holds the engine, word list and credits.
- `js/mascot.js`: original Cyn sprite movement and interaction.
  She climbs upright, falls, lands once, and now and then stops for her cup or a lie-down.
  Tap her for the cup, double-tap for the lie-down, drag to move her.
- `js/boot.js`: UI startup and offline installation.
- `sw.js`: caches the application shell and original images for offline opening, and adds the two headers
  that let the on-device AI use several processor cores (GitHub Pages cannot send them).

Scripts are classic scripts in the order shown in index.html: there is no bundler.
Existing inline button hooks still work. If copying files manually, copy **all**
of index.html, styles.css, js/, vendor/ and sw.js, not index.html alone. Keep the original
image files and sprites/ folder. Prefer merging the reviewed PR so nothing is missed.

## Looking things up online

Say "look up Ghost of Yotei", "google the capital of Australia", or "look it up" after
a question. Cyn answers with the opening of the matching Wikipedia page, a link to it,
and a button that searches Google. "Give me the link to the Nike website" opens the
official address listed on Wikidata, and "find the returns page on the Nike website"
adds a Google search limited to that site. No API key is used (`js/lookup.js`).

Only the words of that request (or, for "look it up", your last question) are sent, to
Wikipedia and Wikidata. Google receives them only if you tap its button. She cannot read
Google results herself, so detailed questions may need that button.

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
Successful AI replies can also change the saved lists through tags: ADD_WATCHLIST and
MOVE_WATCHLIST put a show in To Watch, Going to Watch or Have Watched; ADD_BOOK and
BOOK_PAGE add a book or update its page and total; ADD_TASK and ADD_MATERIAL add an
entry. Tags are hidden, titles and numbers are cleaned, and the actual saved result is
shown in chat. A tag with an unclear stage does not guess: an existing show stays where
it is. Tags never delete saved entries. The on-device AI uses the same tags.
The action instruction stays separate from the offline fallback. Timer durations support seconds/minutes/hours up to one
day and use an elapsed deadline after backgrounding. Browsers may suspend tabs or
block sound; this is not a background alarm or safety-critical timer.

Offline use requires one successful online visit. When changing cached image
files under the same names, bump the cache VERSION in sw.js.

## On-device AI

Base mode has an optional download from Hugging Face: LFM2 700M (Smart, 446 MB) or
LFM2.5 350M (Light, 219 MB). After that, chat runs on the device with no key and
nothing sent anywhere. Commands, math, timers, the clock and exact memory matches are
still answered without it. When enabled, on-device text chat takes priority over a
saved Gemini key. A failed local-model answer is never silently sent to Google.
While it is off or downloading, a saved Gemini key handles open chat; photos always
need that key. It is a small model: it gets facts wrong, and it cannot see photos.
When a request may change a saved list, it gets the saved show and book titles and the
tag rules, all on the device, so it can add or move shows and update book pages.
Ordinary chat does not get those rules or titles.

If the browser closes the page mid-answer, the AI stays off at the next visit until
Try Again is pressed. Safari and the Home Screen app keep separate storage, so download
it in the one you use. The browser may clear it if storage runs low or the page goes unused.

`python tests/device_ai_real.py webkit smart` downloads the real model and chats with
the server off. The models use the LFM Open License v1.0, which limits commercial use
by companies over $10M revenue.


Light is the default for its smaller download/memory footprint; Smart is optional.
The displayed model sizes exclude the separately disclosed 17 MB engine. Inference
uses single-threaded CPU/WASM, not WebGPU, even on iOS versions with WebGPU support.
Turn Off / Stop Reply unloads the worker without deleting the download. Delete also
cleans partially downloaded models. Neither changes saved chats, lists or facts.

Cyn's original action sentences and flat, polite, childlike/uncanny manner apply to
built-in replies, the Gemini instruction, and the local model instruction. Numbers,
titles and saved-item confirmations are never rewritten for style. Browser speech
uses the selected installed system voice with adjusted pitch/rate (1.1 / 0.83);
there are no actor recordings, no voice cloning and no promise of an identical voice.
Historical conversations and the `jarvis_*` storage/export keys stay compatible.

Models are downloaded directly from their pinned Liquid AI Hugging Face revisions.
The included [LFM Open License v1.0](vendor/LFM-LICENSE.txt), sections 2 and 5,
allows Max's personal, non-commercial dashboard use. Commercial use by a legal entity
at/over the $10M annual revenue threshold needs a separate licence; do not assume this
is an unrestricted open-source model licence. wllama is MIT-licensed; its licence is
in vendor/wllama/LICENSE.

Target: iPhone 14, reported iOS 27.2.1. No real iPhone was available. Desktop Chromium
and Playwright WebKit cannot establish phone memory safety, battery drain, speed,
microphone behavior or audible voice quality. Safari can evict downloads or kill tabs.


### Cloud-history privacy boundary

Only turns explicitly sent to/answered by Gemini are included in future Gemini
requests (`cloud: true`). Built-in commands/confirmations, saved facts/list readouts,
on-device conversation, offline fallback replies and untagged historical chats are
excluded. Gemini can follow up on prior Gemini turns (including photo captions and
answers, but never stored image bytes). It cannot follow up on built-in or local-model
answers it did not see. A failed cloud request may retain its already-sent user
message as context, never its local fallback answer. Adjacent remaining roles are
merged into valid Gemini turns. Tags persist through reload and backup import/export;
legacy transcripts remain visible locally but are not silently shared.

Cloud replies retain their original model text separately from local action-tag
confirmations: actual saved-list outcomes are displayed locally, not sent back in
cloud context.


Manual model checks are runtime/interaction proof, not an accuracy benchmark.
Both small models can hallucinate factual claims and confuse names in long context.
Use deterministic list/memory/math commands for exact saved information; verify
open-ended factual answers independently.
