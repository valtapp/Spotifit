<div align="center">

# Spotifit

**Desktop music player with word-synced lyrics, reactive visuals and local file support.**

Built with Electron, React 19 and Vite.

<img src="./.github/assets/home.png" alt="Spotifit home screen" width="100%" />

</div>

---

## About

Spotifit is a Windows, macOS and Linux desktop player. It plays music from YouTube Music, from SoundCloud links and from audio files on your device. It shows lyrics synced word by word, draws animated backgrounds, and can show the current track in Discord.

The code comes from the [Liner](https://github.com/tryliner/desktop) project. The app still talks to the Liner API (`api.tryliner.fun`) for accounts, library, playlists, lyrics and history. Work continues in this repository (`valtapp/Spotifit`).

> [!IMPORTANT]
> This is **source-available** code, not open source. Read [LICENSE](./LICENSE) before you copy, publish or ship it. The license allows personal, non-commercial use and contributions upstream. It does not allow a competing app or your own installer.

---

## Features

- **Playback**: queue, shuffle, repeat, crossfade-free gapless play, equalizer, pitch and speed control, output device picker.
- **Lyrics**: word-level and line-level synced lyrics, offset control, fullscreen view, several providers.
- **Library**: liked tracks, saved albums, artists and playlists, listening history, playlists you create.
- **Playlist import** from Spotify, Apple Music, Deezer, SoundCloud and YouTube. Matching runs on your device.
- **YouTube account sign-in** with a TV device code. Your YouTube library is read-only in the app.
- **Local files**: add your own audio files, tags and covers; they never leave the device.
- **Discord Rich Presence**, floating overlay player, media keys, tray controls, deep links (`spotifit://`, `liner://`).
- **Appearance**: themes, custom colors, 11 languages, reduced-motion support.
- **Updates**: GitHub releases from `valtapp/nartya-updates`.

<div align="center">
  <table>
    <tr>
      <td align="center" width="50%">
        <img src="./.github/assets/album-v2.png" alt="Album page" />
        <br/><sub><b>Album</b></sub>
      </td>
      <td align="center" width="50%">
        <img src="./.github/assets/lyrics-v2.png" alt="Fullscreen lyrics" />
        <br/><sub><b>Fullscreen lyrics</b></sub>
      </td>
    </tr>
  </table>
</div>

---

## Requirements

- Node.js **22 or newer**
- pnpm **10 or newer** (the lockfile is `pnpm-lock.yaml`)
- Windows 10/11, macOS or Linux

Linux builds also need the usual Electron dependencies. Windows builds need no extra tools.

---

## Setup

```bash
git clone https://github.com/valtapp/Spotifit.git
cd Spotifit
pnpm install
cp .env.example .env.local   # optional, for a local API
pnpm dev
```

`pnpm dev` starts Vite and opens the Electron window with hot reload.

---

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Electron app with Vite hot reload |
| `pnpm dev:staging` | Same, with the staging API |
| `pnpm test` | Run the Vitest suite once |
| `pnpm test:watch` | Run Vitest in watch mode |
| `pnpm lint` | oxlint, warnings are errors |
| `pnpm format` | Prettier, writes changes |
| `pnpm format:check` | Prettier, checks only |
| `pnpm build` | Typecheck (`tsc -b`) and build the renderer |
| `pnpm check` | Everything CI runs: lint, format, API contract, layers, build, tests |
| `pnpm electron:build:win` | Windows NSIS installer |
| `pnpm electron:build:linux` | AppImage and .deb |
| `pnpm electron:build:mac` | dmg and zip, x64 and arm64 |

Installers land in `release/`. Do not commit that folder. `release/`, `dist/`, `dist-electron/` and `node_modules/` are git-ignored.

---

## Environment variables

Copy `.env.example` to `.env.local`. Values are read at build time by Vite.

| Variable | Use |
| --- | --- |
| `VITE_API_URL` | Base URL of the Liner API. Default `http://localhost:1337` in development, `https://api.tryliner.fun` in production |
| `VITE_COVERS_PROXY_URL` | Cover image proxy |
| `VITE_SHARE_BASE_URL` | Base URL for share links |
| `LINER_DEV_SIGNING_SECRET` | Development request-signing secret. Never commit a real secret |
| `LINER_CHANNEL` | `production`, `staging` or `beta` |
| `VITE_BETA_MODE` | `true` forces beta mode |
| `LINER_SIMULATE` | Fake network faults: `liner-down`, `liner-timeout`, `youtube-blocked`, `youtube-timeout`, `youtube-refused` |
| `LINER_SIMULATE_COUNTRY` | Country code reported by the network probe |

Packaged builds ignore `LINER_SIMULATE`. Node `fetch` calls in the main process are not affected by it.

---

## Architecture

The renderer follows [Feature-Sliced Design](https://feature-sliced.design). Imports point down only: `app` → `widgets` → `features` → `entities` → `shared`. `pnpm layers:check` fails on a violation.

```
Spotifit/
├── electron/                  # Main process
│   ├── main.ts                # App startup, windows, IPC, deep links
│   ├── preload.ts             # contextBridge API for the renderer
│   ├── auth-session-*.ts      # Encrypted account session
│   ├── local-tracks/          # Imported files and the liner-local:// protocol
│   ├── youtube/               # YouTube playback helpers
│   ├── overlay*.ts            # Floating overlay window
│   ├── discord.ts             # Discord Rich Presence
│   ├── updater-ipc.ts         # Auto-update
│   ├── crypto.ts, signer.ts   # Request signer (WebAssembly)
│   ├── netprobe/, netsim/     # Connectivity checks, fault simulation
│   └── compositor/            # Linux window compositor detection
├── src/
│   ├── app/                   # Shell, routes, providers, global styles
│   ├── pages/                 # Home, library, playlist, artist, login, local tracks, ...
│   ├── widgets/               # Sidebar, header
│   ├── features/              # player, lyrics, library, search, settings, overlay, ...
│   ├── entities/              # track, playlist, artist, user, cover, badge
│   ├── shared/                # API client, storage, contracts, UI kit, utilities
│   ├── languages/             # i18n engine and 11 locale files
│   └── main.tsx               # Vite entry point
├── packages/
│   ├── ytmusic/               # YouTube Music catalog client (InnerTube)
│   └── soundcloud/            # SoundCloud API client
├── android-mobile/            # Android shell (Gradle, Kotlin)
├── scripts/                   # Contract, layer and build-asset checks
├── build/                     # App icons used by electron-builder
└── docs/                      # Storage, privacy, translations, FAQ
```

Data flow in short: the React renderer calls the API and YouTube Music directly. The main process handles sessions, local files, updates, the overlay, Discord and network probes. The preload script exposes typed IPC channels to the renderer.

---

## Tests and checks

```bash
pnpm test              # all tests
pnpm test src/languages # one folder
pnpm check             # what CI runs on a pull request
```

`pnpm contract:check` compares the API contract with the API repository. It needs `LINER_API_DIR` or a local checkout of the API. Use `pnpm contract:sync` after an API change.

---

## Docs

- [Storage](./docs/STORAGE.md): where data lives on disk and what "Clear cache" removes
- [Privacy](./docs/PRIVACY.md): what the app sends off the device
- [Translations](./docs/I18N.md): add strings, plurals and languages
- [FAQ](./docs/FAQ.md): common problems
- [Contributing](./CONTRIBUTING.md): how to send a change
- [AGENTS.md](./AGENTS.md): instructions for AI coding agents

---

## Contributing

Small, focused changes are welcome. Read [CONTRIBUTING.md](./CONTRIBUTING.md) first. Report security problems through [SECURITY.md](./SECURITY.md), not in a public issue.

The original project and API are maintained at [tryliner/desktop](https://github.com/tryliner/desktop).

---

## License

Source available under the **Liner Source-Available & Non-Commercial Contribution License**. See [LICENSE](./LICENSE). Commercial use, publishing a competing app or shipping your own installer is not allowed.

---

## Credits

- [`@braccato/core`](https://github.com/better-lyrics/braccato) and `@braccato/parsers`: synced lyrics formats
- [Kawarp](https://github.com/better-lyrics/kawarp): reactive background shaders
- [YouTube.js](https://github.com/LuanRT/YouTube.js): YouTube Music access
