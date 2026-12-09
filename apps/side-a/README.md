# Side A

A DFE music-and-trivia experience for the records of 1964–1984. It runs independently of the existing birthday tool and other themes. The interface pairs an official music player with original multiple-choice trivia, source notes, favorites, and personal memories.

## Run locally

Node 22 or later is required. There are no package dependencies and no build service or API key is needed for music playback.

```sh
cd apps/side-a
npm run dev
```

Open `http://127.0.0.1:4317`. Development mode binds only to localhost. Production refuses to run without an invitation key.

```sh
npm test
npm run build
```

The build validates every catalog item and checks JavaScript syntax. It does not copy or download recordings.

## Production on Render

Create a **Node web service**, not a static site: the server enforces invitation access before serving the app, its catalog, or personalized configuration.

| Setting | Value |
| --- | --- |
| Branch | `feat/side-a-music` |
| Build command | `node apps/side-a/build.mjs` |
| Start command | `node apps/side-a/server.mjs` |
| Region | Virginia |
| Compute plan | Free |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `22` |
| `SIDE_A_INVITE_KEY` | A generated random 32-byte base64url secret, stored only in service environment |
| `SIDE_A_DEDICATION` | Gift dedication, defaults to `For Mom` |
| `SIDE_A_MESSAGE` | Short welcome message |
| Health endpoint | `/healthz` |

The app reads `PORT` and binds `0.0.0.0` in production. It does not send keepalive traffic. Free Render services can sleep when idle; the next visit may need a moment to wake them up.

The invitation is `https://<host>/#invite=<generated-value>`. Its fragment is not sent in the initial HTTP request. The invitation script removes it from the address, submits it to the same-origin unlock endpoint, and obtains a signed, 30-day, HttpOnly, Secure, SameSite cookie. All app assets and `/api/config` require that cookie. Only the generic invitation screen, invitation script, robots policy and health endpoint are public.

Anyone holding the full invitation can open the collection. This is a bearer invitation, not individual identity verification. Rotate `SIDE_A_INVITE_KEY` and redeploy to invalidate both old invitations and existing sessions. Do not put the invitation, personal notes, or the secret into Git, analytics, request logs, or the public DFE directory. This repository holds generic application source and the curated music catalog; runtime gift text is supplied by environment variables.

## Music and trivia

Recordings remain in official YouTube players or at the linked official listening source. Each embed is loaded only after a click, uses the visible player and controls, and includes a direct fallback link for blocked embedding, browser restrictions, or regional availability. No audio is extracted or hosted by this app. YouTube may show its own ads or sign-in requirements.

The browser supplies an origin-only cross-site Referer using `strict-origin-when-cross-origin`; omitting Referer can produce YouTube error 153. Privacy-enhanced embeds use `youtube-nocookie.com`. New tracks destroy the preceding player so two records cannot play over one another.

Questions should not ask for information already visible in the player title. Release year remains hidden during unanswered trivia. Source links and year context appear with the answer explanation. `catalog.json` normally uses the first release of the selected recording, which can precede a single's release; `yearNote` records these distinctions and identifies any use of the hit-single year instead.

Catalog schema:

```text
id, title, artist, year, era, genre,
question, options[4], answerIndex, explanation, memoryPrompt,
sources[{label,url}], youtubeId|null, listenUrl, yearNote?
```

## Memories and preferences

Favorites, notes, preferences, and the current round are saved in this browser's localStorage. They are not uploaded or synchronized between devices. The interface includes JSON backup export/import. Import merges favorites and keeps the newer note for each track. A backup should be saved before clearing browser data or changing devices. Storage failures are reported visibly; playing can continue without persistence.

## Module boundaries

- `server.mjs`, `invite.html`, `invite.mjs`: access gate and personalized configuration.
- `public/catalog.json`: track curation and source-backed trivia.
- `public/trivia.mjs`: shuffle, round state, answer accounting.
- `public/player.mjs`: official music playback and fallbacks.
- `public/storage.mjs`: local persistence and backup validation.
- `public/app.mjs`, `index.html`, `style.css`: responsive experience.
- `test/`: meaningful access, scoring, restore, and backup checks.

## Platform references

- [YouTube embedded player parameters](https://developers.google.com/youtube/player_parameters)
- [YouTube embedding and Referer requirements](https://support.google.com/youtube/answer/171780)
- [Render web services](https://render.com/docs/web-services)
- [Render free-service behavior](https://render.com/docs/free)

## Accessibility

Native form controls and large targets support touch and keyboard use. The interface respects reduced-motion preferences, keeps browser zoom enabled, and has no countdown or time penalty. Listening is initiated by the user; it does not start automatically on page load.
