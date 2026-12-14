<div align="center">

# Spotifit

**Desktop music player with word-synced lyrics, reactive visuals and local file support.**

Built with Electron, React 19 and Vite.

<img src="./.github/assets/home.png" alt="Spotifit home screen" width="100%" />

</div>

---

## About

Spotifit is a Windows, macOS and Linux desktop player. It plays music from YouTube Music, from SoundCloud links and from audio files on your device. It shows lyrics synced word by word, draws animated backgrounds, and can show the current track in Discord.

Accounts, library, playlists, lyrics and listening history use the Spotifit API. You can point the app at another API with `VITE_API_URL`.

---

## Install Spotifit

The easiest way to install the app is the download page: **<https://valtapp.github.io/nartya-updates/>**. For Android, use <https://valtapp.github.io/spotifit-download/>.

Open the page, find the **Spotifit** section, then choose your platform. The page detects Windows automatically and shows the direct download button.

### Windows

1. Go to <https://valtapp.github.io/nartya-updates/> and click **Windows x64 (EXE)** in the Spotifit section.
   Direct file: `Spotifit-Setup-2.3.0.exe` (about 152 MB).
2. Run the file you downloaded.
3. If Windows shows **"Windows protected your PC"**, click **More info**, then **Run anyway**. The app has no paid signing certificate, so Windows warns on every new build.
4. Follow the installer. It creates a Start menu shortcut and opens the app at the end.
5. Sign in, or create an account, in the app window.

Spotifit updates itself on Windows. It checks for a new version a few seconds after launch and in **Settings → Updates**. You do not need to download the installer again.

To uninstall: Windows Settings → Apps → Installed apps → Spotifit → Uninstall. Your settings and cache stay in `%APPDATA%\Spotifit`. Delete that folder only if you want a full reset.

### Android

The Android app has its own download page: **<https://valtapp.github.io/spotifit-download/>**

1. Open <https://valtapp.github.io/spotifit-download/> on your phone.
2. Tap **Télécharger l'APK**. The button always serves the newest build.
   Direct file: [Spotifit Android 2.4.3](https://github.com/valtapp/spotifit-download/releases/download/android-2.4.3/spotifit-android.apk) (about 6.6 MB).
3. Open the file from the notification or from the Files app.
4. If Android asks, allow **"Install unknown apps"** for the app that opens the file (Chrome or Files).
5. Tap **Install**, then open Spotifit.

The page also shows the version, the size and the sha256 of the file, so you can check the download.

The Android app installs its own updates. It reads [spotifit-release.json](https://valtapp.github.io/spotifit-download/spotifit-release.json) at launch, and downloads the new APK when a newer version exists. An older APK (2.2.0 or older) cannot update itself: install the newest APK by hand once.

### macOS and Linux

macOS and Linux packages are built from this repository (see [Build from source](#build-from-source)). The download page only lists Windows and Android files.

- **macOS**: open the `.dmg`, drag Spotifit to Applications, then right-click the app → **Open** the first time. The build is unsigned, so Gatekeeper blocks a normal double-click. If macOS says the app is damaged, run once in Terminal:
  ```bash
  xattr -dr com.apple.quarantine /Applications/Spotifit.app
  ```
- **Linux**: for the AppImage, run `chmod +x Spotifit-*.AppImage` then start it. For the Debian package, run `sudo apt install ./spotifit_*_amd64.deb`.

### Auto-updates

- Windows updates itself. The update check runs at launch and from **Settings → Updates**. Windows files come from the GitHub releases of [`valtapp/nartya-updates`](https://github.com/valtapp/nartya-updates/releases) and from <https://valtapp.github.io/nartya-updates/>.
- Android updates itself from <https://valtapp.github.io/spotifit-download/> and from the releases of [`valtapp/spotifit-download`](https://github.com/valtapp/spotifit-download/releases).
- A new version installs over the old one. Settings, likes and playlists are kept.

---

## Requirements

To **use** the installer: Windows 10/11, macOS or Linux, 64-bit. No extra tools.

To **build** the app:

- Node.js **22 or newer**
- pnpm **10 or newer** (the lockfile is `pnpm-lock.yaml`)
- Windows 10/11, macOS or Linux

Linux builds also need the usual Electron dependencies. Windows builds need no extra tools.

---

## Build from source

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

Installers land in `release/`. Do not commit that folder. `release/`, `dist/`, `dist-electron/` and `node_modules/` are git-ignored. Package files follow `package.json` → `build`: `Spotifit-Setup-<version>.exe`, `Spotifit-<version>.AppImage`, `spotifit_<version>_<arch>.deb`.

---

## Environment variables

Copy `.env.example` to `.env.local`. Values are read at build time by Vite.

| Variable | Use |
| --- | --- |
| `VITE_API_URL` | Base URL of the Spotifit API. Default `http://localhost:1337` in development, `https://api.tryliner.fun` in production |
| `VITE_COVERS_PROXY_URL` | Cover image proxy |
| `VITE_SHARE_BASE_URL` | Base URL for share links |
| `LINER_DEV_SIGNING_SECRET` | Development request-signing secret. Never commit a real secret |
| `LINER_CHANNEL` | `production`, `staging` or `beta` |
| `VITE_BETA_MODE` | `true` forces beta mode |
| `LINER_SIMULATE` | Fake network faults: `liner-down`, `liner-timeout`, `youtube-blocked`, `youtube-timeout`, `youtube-refused` |
| `LINER_SIMULATE_COUNTRY` | Country code reported by the network probe |

Some variable names keep a letter prefix from an earlier version of the app. They are read by the code and must not be renamed. Packaged builds ignore `LINER_SIMULATE`. Node `fetch` calls in the main process are not affected by it.

---

## Architecture

The renderer follows [Feature-Sliced Design](https://feature-sliced.design). Imports point down only: `app` → `widgets` → `features` → `entities` → `shared`. `pnpm layers:check` fails on a violation.

```
Spotifit/
├── electron/                  # Main process
│   ├── main.ts                # App startup, windows, IPC, deep links
│   ├── preload.ts             # contextBridge API for the renderer
│   ├── auth-session-*.ts      # Encrypted account session
│   ├── local-tracks/          # Imported files and the custom local-audio protocol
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

## Features

- **Playback**: queue, shuffle, repeat, equalizer, pitch and speed control, output device picker.
- **Lyrics**: word-level and line-level synced lyrics, offset control, fullscreen view, several providers.
- **Library**: liked tracks, saved albums, artists and playlists, listening history, playlists you create.
- **Playlist import** from Spotify, Apple Music, Deezer, SoundCloud and YouTube. Matching runs on your device.
- **YouTube account sign-in** with a TV device code. Your YouTube library is read-only in the app.
- **Local files**: add your own audio files, tags and covers; they never leave the device.
- **Discord Rich Presence**, floating overlay player, media keys, tray controls, deep links (`spotifit://`).
- **Appearance**: themes, custom colors, 11 languages, reduced-motion support.
- **Updates**: built-in updater. Windows downloads come from `valtapp/nartya-updates`, Android downloads from `valtapp/spotifit-download`.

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

---

## License

Read [LICENSE](./LICENSE) before you use, copy or share the code. The code is source-available and non-commercial. Commercial use, a competing app or your own installer are not allowed.

---

## Credits

- [`@braccato/core`](https://github.com/better-lyrics/braccato) and `@braccato/parsers`: synced lyrics formats
- [Kawarp](https://github.com/better-lyrics/kawarp): reactive background shaders
- [YouTube.js](https://github.com/LuanRT/YouTube.js): YouTube Music access
