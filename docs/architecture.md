# Povesteca — system architecture

How the whole app fits together: one Node process serves both the web app and its JSON API,
the data lives in JSON files, and every AI task is delegated to a provider that can be swapped
from the admin panel.

![Povesteca system diagram](povesteca-system.drawio.png)

The editable source of the diagram is `povesteca-system.drawio` (draw.io, open it in
[app.diagrams.net](https://app.diagrams.net) or in the draw.io editor).

## 1. The shape of the system

- **One process, two responsibilities.** The same Node server ships the compiled SPA and answers
  the `/api/*` routes. There is no separate frontend host, no API gateway and no database
  server: the "database" is a directory of JSON files next to the release.
- **The same build runs in two places.** The public deployment is a static site on Vercel with a
  small serverless ratings endpoint (`api/ratings.js`). The self-hosted instance runs the same
  bundle from a versioned release directory on an Android phone under Termux, on port 8080,
  started by a Termux:Boot script.
- **Every AI capability is pluggable.** Text, image, speech-to-text and text-to-video go through
  the provider chosen in the admin panel; the routing code is shared by all of them.

## 2. Layers

### Clients — `src/`

The client is a Preact single-page app. No router library; `src/main.jsx` decides what to render.

| File | Role |
|---|---|
| `main.jsx` | app shell, theme handling, entry point |
| `pages.jsx` | home and library: shelves, collections, sources, people, search |
| `player.jsx` | playback of archived audio, HLS streams and YouTube, with saved positions |
| `comic.jsx` | comic reader, generation progress, style and tone pickers |
| `video.jsx` | story video dialog: style picker, cost estimate and confirmation, generation progress, clips, delete |
| `quiz.jsx` | the ten-question quiz and its reward image |
| `admin.jsx` | admin panel: AI providers, model pickers, provider tests, app settings |
| `transcript.jsx`, `prompts.jsx`, `changelog.jsx` | transcript view, prompt previews, release notes |
| `data.js` | reads the catalog and derives what a page needs |
| `store.js` | client state: favourites, history, playback positions, shared library |
| `i18n.js` | every interface string, in Romanian and English |
| `activity-availability.js` | decides when the activity buttons (questions, comics, video) unlock for a story |
| `video-styles.js` | the ten fixed video styles |
| `video-models.js` | video provider list, model rules, clip planning and cost estimate, shared with the server |
| `video-errors.js` | messages for the errors of a video generation |

### App server — `scripts/`

| File | Role |
|---|---|
| `povesteca-server.mjs` | HTTP server: static files from `POVESTECA_ROOT` plus every `/api` route; admin sessions; rate limiting; pending-job maps for transcription, comics, quizzes and videos |
| `admin-auth.mjs` | admin password hashing, verification and session tokens |
| `ai-settings.mjs` | validates and persists the provider settings, including the video provider, model and total seconds; per-provider model-id rules. The per-instance ComfyUI sampler and scheduler settings also apply to both passes of the FLUX workflow: base generation and refinement of the upscaled latent. |
| `ai-model-catalog.mjs` | fetches and caches the model list of each provider, including the text-to-video models |
| `ai-text-provider.mjs` | text completions over HTTP providers |
| `cli-ai-provider.mjs` | text and image requests that go through local CLI providers |
| `cli-image-artifact.mjs` | turns CLI output into image artifacts |
| `comfyui-image.mjs` | queues a local ComfyUI workflow, polls for completion, and downloads the finished image |
| `story-transcription.mjs` | speech-to-text for a recording: fetches the audio, calls the ASR provider |
| `youtube-captions.mjs` | transcript for recordings that only exist on YouTube |
| `story-comic.mjs` | comic generation: scene script from the text model, panels from the image model, artwork, retries and recovery |
| `story-quiz.mjs` | the ten-question quiz, prompt and rules |
| `story-video.mjs` | story video generation: scene script from the text model, clips with sound asked from the video provider wherever its API allows it, retries, progress stages and timings |
| `comic-image-store.mjs` | stores generated artwork as files named after the sha256 of their bytes, and serves them under `/api/comic-images/` |
| `story-video-store.mjs` | stores generated clips as files named after the sha256 of their bytes, and removes the files no video refers to any more |

### HTTP API

All routes are defined in `scripts/povesteca-server.mjs`. Mutating routes require a same-origin
`Origin` header and a JSON content type.

| Route | Method | Purpose |
|---|---|---|
| `/api/health` | GET | liveness plus the running version |
| `/api/app-settings` | GET | public settings (comic pages, panels per page, activities before listening) |
| `/api/transcribe` | POST | transcript of a recording; uses YouTube captions when the recording has no audio file, otherwise the ASR provider; the result is cached |
| `/api/comics` | GET, POST | list comics, read one comic, start a generation, cancel one, delete images |
| `/api/videos` | GET, POST | list story videos, read one video, start a generation, cancel one, resume, regenerate, delete |
| `/api/videos/estimate` | GET | clip plan and estimated cost for the chosen video settings |
| `/api/quiz` | GET, POST | read the cached quiz of a version, generate a new one |
| `/api/quiz-reward-image` | POST | illustration for the quiz reward |
| `/api/comic-images/<file>` | GET | generated artwork |
| `/api/story-videos/<file>` | GET | generated video clips, with HTTP Range support |
| `/api/shared` | GET, POST | shared library: favourites, history, positions, comic style likes |
| `/api/cast/devices` | GET | scan for cast targets |
| `/api/cast/status` | GET | state of the cast target |
| `/api/cast/control` | POST | play, pause, volume |
| `/api/cast` | POST | cast a recording to a target |
| `/api/admin/session` | GET | whether the admin session is valid |
| `/api/admin/login`, `/api/admin/logout` | POST | admin sign-in and sign-out |
| `/api/admin/ai-settings` | GET, POST | read and write the provider settings |
| `/api/admin/ai-models` | GET | cached model catalog, including the text-to-video models and their providers |
| `/api/admin/test-text`, `/api/admin/test-image` | POST | probe a provider before saving it |

### Data on the instance

Read-only catalog, shipped with the release:

- `POVESTECA_CATALOG` → `catalog/versions.json` (recordings and their links)
- `POVESTECA_STORIES` → `catalog/stories.json`
- `catalog/sources.json`, `catalog/collections.json`, `catalog/wiki.json`, `catalog/wiki-manual.json`

Writable state, all JSON files under `POVESTECA_DATA_DIR`:

| File | Content |
|---|---|
| `ratings.json` | ratings, votes, last vote, salt |
| `ai-settings.json` | chosen providers, models and generation settings |
| `admin-auth.json` | admin password hash |
| `cast-sessions.json` | remembered cast targets |
| `shared-library.json` | favourites, history, positions, comic style likes |
| `comics.json` | generated comics, per story and per style, with pages and panels, text and image model IDs, their saved display names and billing classes, and timing marks (`startedAt`, `textFinishedAt`, `finishedAt`, accumulated `durationMs`) |
| `videos.json` | generated story videos, per story and per style, with clips, status, stage timings and diagnostic |
| `quizzes.json` | generated quizzes |
| `transcripts.json` | cached transcripts |
| `comic-images/` | the artwork files themselves |
| `story-videos/` | the video clip files themselves |

Provider credentials are **not** in the repository. They come from environment variables
(`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `EDEN_AI`, `POLLINATIONS_AI`,
`MINIMAX_API_KEY`, `PUTER_AUTH_TOKEN`, `PUTER_JS`, and the NVIDIA and DeepSeek keys).

### External providers

| Role | Candidates |
|---|---|
| Text | NVIDIA, Cloudflare Workers AI, EdenAI, MiniMax, DeepSeek, Pollinations, and the local CLI providers Codex CLI and Antigravity CLI |
| Image | Cloudflare, EdenAI, Pollinations, MiniMax, Puter, the CLI providers, and local ComfyUI (no API key or per-image charge) |
| Speech-to-text | Whisper on Cloudflare, EdenAI, MiniMax ASR |
| Text-to-video | Pollinations, MiniMax, EdenAI, Cloudflare Workers AI; the CLI providers Codex CLI and Antigravity CLI have no text-to-video models |
| Media | YouTube (captions and playback) |
| Cast | the `catt` Chromecast CLI, which discovers and controls the speakers |

### Build and delivery

1. `npm run check` validates the catalog, the changelog versions and the test scripts.
2. `npm run build` runs the checks and produces the bundle in `dist/`.
3. The release is committed and pushed to `main`, and a release tarball is copied to the device.
4. The Termux:Boot script starts the versioned release directory and points `POVESTECA_ROOT`,
   the catalog paths and the data directory at it, so the previous release stays available for
   rollback.

## 3. Main flows

**Transcription → comic.** `/api/transcribe` returns the transcript of a recording (cached in
`transcripts.json`). `/api/comics` with `storyId`, `versionId`, `styleId` and `toneId`
starts a generation: the text model writes the scene script, the image model draws each panel,
the artwork is stored as a file, and the comic is written to `comics.json` with a status that
the client polls. A generation can be cancelled while it runs.

**Transcription → video.** `/api/videos/estimate` returns the clip plan and the estimated cost for
the video settings chosen in the admin panel. `/api/videos` with `storyId`, `versionId`, `styleId`
and `confirmed: true` starts a generation: the text model writes one scene per clip, the video
provider renders each clip with sound, asked for wherever its API allows it, the clips are stored
as files, and the video is written to `videos.json` with a status and stage timings that the client
polls. A generation can be
cancelled and resumed, a finished video can be regenerated, and a saved video can be deleted.
The video button sits next to the comics button on the story and recording pages; it unlocks once
the story has been listened to, when the early-activities setting is on, or when the story already
has a saved video.

**Quiz.** `/api/quiz` returns the cached quiz of a version, or generates ten questions with the
text model and stores them in `quizzes.json`.

**Cast.** The server shells out to `catt`: `/api/cast/devices` scans for speakers,
`/api/cast/status` reads the state, `/api/cast/control` drives playback, and `/api/cast`
sends a recording to a target.

## 4. Configuration reference

| Variable | Meaning |
|---|---|
| `POVESTECA_ROOT` | directory with the built app (default `~/povesteca/dist`) |
| `POVESTECA_CATALOG` | path to `versions.json` |
| `POVESTECA_STORIES` | path to `stories.json` |
| `POVESTECA_DATA_DIR` | directory with the writable JSON files and the artwork |
| `POVESTECA_PORT` | listening port (default `8080`) |
| `COMFYUI_URL` | ComfyUI API base URL on the server (default `http://127.0.0.1:8188`); the fallback model uses `DreamShaperXL_Turbo_dpmppSdeKarras_half_pruned_6.safetensors` |
| `HOME`, `PREFIX` | Termux home and prefix, used to find the `catt` binary |

## 5. Keeping this document accurate

When you add, remove or move an endpoint, a server module, a data file or a provider role,
update this file and `povesteca-system.drawio` in the same change, so the next agent reads the
current system and not an old picture of it.
