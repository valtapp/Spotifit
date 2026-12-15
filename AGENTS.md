# AGENTS.md: instructions for AI coding agents

This file is the map of the repository. Read it before you explore the code. It tells you what the project is, where the code lives, how to check your work and which rules not to break.

Repository: `valtapp/Spotifit`. Branches: work on `main` only when asked; `feat/*`, `fix/*` and `docs/*` otherwise.

---

## 1. What the project is

Spotifit is a desktop music player for Windows, macOS and Linux. It is built with **Electron 44**, **React 19**, **Vite 8**, **TypeScript 5**, **Tailwind CSS 4** and **pnpm workspaces**. Tests use **Vitest**. Lint uses **oxlint**, format uses **Prettier**.

The product name is **Spotifit** in the UI, installer and repository. Some internal identifiers keep a historical prefix for compatibility: package `@liner/client`, the `liner://` deep link, `LINER_*` env vars, `liner_db_v1` IndexedDB, the `liner-local://` protocol, `@liner/ytmusic` and `@liner/soundcloud`. Stored user data, deep links, the API and the signer depend on them. **Do not mass-rename these.** Rename only when the task asks for it.

The backend is the Spotifit API (`api.tryliner.fun`, overridable with `VITE_API_URL`). Playback and the music catalog come from YouTube Music directly from the device. SoundCloud links are resolved locally. App updates are published to `valtapp/nartya-updates`, and the public download page is <https://valtapp.github.io/nartya-updates/>.

License: source-available, non-commercial. Read `LICENSE` before you copy code to another project. Do not move this code into a public product.

---

## 2. Commands

Run commands from the repository root. Node 22+ and pnpm 10+ are required. Run `pnpm install` once after a clone.

| Need | Command |
| --- | --- |
| Run the app | `pnpm dev` |
| Run the app against staging | `pnpm dev:staging` |
| All tests | `pnpm test` |
| One test file | `pnpm exec vitest run <path>` |
| Watch tests | `pnpm test:watch` |
| Typecheck and build | `pnpm build` |
| Lint | `pnpm lint` |
| Format check / write | `pnpm format:check` / `pnpm format` |
| Architecture check | `pnpm layers:check` |
| API contract check | `pnpm contract:check` |
| Full gate (what CI runs) | `pnpm check` |
| Windows installer | `pnpm electron:build:win` |
| Linux packages | `pnpm electron:build:linux` |
| macOS packages | `pnpm electron:build:mac` |

Minimum check for a code change: `pnpm build`, plus `pnpm test <changed area>`, plus `pnpm lint` when you touched many files. Do not run packaging unless the change is in the installer or the packaged window.

`pnpm contract:check` needs the API contract. Set `LINER_API_DIR` to a checkout of the API repository, or skip it and say you skipped it.

---

## 3. Where the code lives

Read only the folders the task needs. This table usually removes the need to search.

| Area | Path | Notes |
| --- | --- | --- |
| Electron main process | `electron/` | `main.ts` starts the app, creates windows, registers IPC |
| Preload bridge | `electron/preload.ts` | Exposes the IPC API to the renderer through `contextBridge` |
| IPC modules | `electron/*-ipc.ts` | One file per domain: auth, downloads, cache, updater, signer, network |
| Local audio files | `electron/local-tracks/` | Library index, copies of files, `liner-local://` protocol |
| YouTube helpers | `electron/youtube/`, `packages/ytmusic/` | Playback fallback, catalog, InnerTube client |
| Network fault simulation | `electron/netsim/` | `LINER_SIMULATE` values, development only |
| Connectivity probe | `electron/netprobe/`, `src/features/connectivity/` | Diagnostics shown to the user |
| App shell and routes | `src/app/` | Providers, route table (`routes.tsx`), error boundaries, global CSS |
| Pages | `src/pages/` | One folder per screen: home, library, playlist, artist, login, local tracks, ... |
| Widgets | `src/widgets/` | Sidebar, header |
| Features | `src/features/` | 23 domains. Player, lyrics, settings, auth, library, search, collection, overlay, discord, updater, ... |
| Entities | `src/entities/` | track, playlist, artist, user, cover, badge |
| Shared code | `src/shared/` | `api/`, `storage/`, `contracts/`, `ui/`, `lib/`, `hooks/`, `media/`, `utils/`, `realtime/`, `youtube/` |
| Translations | `src/languages/` | Engine in `translator.ts`, files in `locales/<code>.json` |
| Workspace packages | `packages/soundcloud/`, `packages/ytmusic/` | Imported as `@liner/soundcloud`, `@liner/ytmusic` |
| Android shell | `android-mobile/` | Gradle and Kotlin wrapper. Not part of the Electron build |
| Checks | `scripts/` | `check-layers.mjs`, `check-api-contract.mjs`, `verify-build-assets.mjs` |
| Docs | `docs/` | Storage, privacy, i18n, FAQ. Update them with the code |

Player internals: `src/features/player/engine/` holds audio output, equalizer, pitch shifter, downloads, media session and the Kawarp background engine. Player state is in `src/features/player/store/`.

Lyrics internals: `src/features/lyrics/engine/` parses lyrics and loads them; `store/` holds state; `ui/` and `canvas/` draw them. Word-level timing format is described in `src/features/lyrics/WORD_LEVEL_LYRICS_REFERENCE.md`.

API client: `src/shared/api/api.ts`, `call.ts`, `endpoints/`, `baseUrl.ts`. The request signer is `electron/crypto.ts` with a compiled Wasm blob in `electron/signer.ts`. You normally do not need to rebuild the signer.

Storage: IndexedDB `liner_db_v1` via `src/shared/storage/linerDb.ts`. Settings use zustand `persist` keys such as `liner_player_session_v2`. Details in `docs/STORAGE.md`.

---

## 4. Architecture rules

1. **Feature-Sliced Design is enforced.** Imports only point down: `app` → `pages` → `widgets` → `features` → `entities` → `shared`. A lower layer never imports from a higher one. Run `pnpm layers:check` after moving files. `scripts/layers-baseline.json` lists known exceptions; do not add to it without a reason.
2. **Renderer and main process are separate.** The renderer never imports `electron/`. It calls `window.<bridge>` APIs declared in `electron/preload.ts` and typed in `src/electron.d.ts`. A new IPC channel needs: a handler in the main process, a guarded `ipcMain.handle`, a preload entry, and the type. Follow an existing `*-ipc.ts` file.
3. **No `nodeIntegration`.** Keep context isolation on. Never expose raw `ipcRenderer`.
4. **The alias `@/` points to `src/`.** Use it instead of long relative paths.
5. **Do not invent a pattern for one call site.** Match the surrounding file: same hooks, stores, fetch helpers, error format and naming.

---

## 5. Code conventions

- **TypeScript strict.** No `any` unless the file already uses it next to your code. No unused variables: `pnpm lint` fails on warnings.
- **Formatting** is Prettier's job. Run `pnpm format` instead of aligning code by hand.
- **State**: zustand stores. Keep one store per domain. Do not add global state for a value one component needs.
- **Server state**: TanStack Query, through the helpers in `src/shared/api/`.
- **UI kit**: reuse `src/shared/ui/` before you write a new button, dialog, select or tooltip.
- **Styling**: Tailwind CSS 4 utility classes plus the CSS variables in `src/app/globals.css`. Respect the existing theme tokens; do not hard-code colors that break themes.
- **Icons**: `@solar-icons/react`, `@mingcute/react`, `unplugin-icons`. Use the set already used in the file.
- **Animations**: `framer-motion` for layout and presence, with `prefers-reduced-motion` respected.
- **Errors**: user-facing messages go through translation keys; internal errors use the helpers in `electron/errors.ts` or `src/shared/api/apiError.ts`.
- **No comments in code.** The repository rule in `.coderabbit.yaml` rejects every `//`, `/* */` and JSDoc comment in `*.ts` and `*.tsx` files. Name things clearly instead. Markdown docs are the place to explain.
- **Keep files under 150 lines.** Split components, hooks or utilities when a file grows past that. `.coderabbit.yaml` flags longer files.
- **No `any`, no `as unknown as`.** Every React component has typed props.
- **Logs**: use `electron/logger.ts` in the main process. Do not leave `console.log` in shipped code.

---

## 6. Translations

- English is the source and the fallback. File: `src/languages/locales/en.json`.
- Add a key to `en.json` first. Then add it to other locales you can write correctly. Never put machine-translated text in a pull request unread.
- Use nested sections that match the screen: `library`, `player`, `settings.youtube`, and so on. Use `common` only for words reused on many screens.
- Keep `{placeholders}` exactly as in English.
- Plurals use `_one`, `_other`, and for ru/uk/pl also `_few`, `_many`. Full table in `docs/I18N.md`.
- In components: `const { t } = useTranslation()` then `t("section.key")`. Outside React: `createTranslatorSync(getStoredLocale())`.
- `t("key") || "Text"` never works: a missing key renders the key itself. Add the key instead.

---

## 7. Data, privacy and network

- Any change to what the app sends off the device must update `docs/PRIVACY.md` in the same change.
- Any new stored data must follow `docs/STORAGE.md`: downloads go to IndexedDB or CacheStorage inside a "Clear cache" category; settings go to a versioned zustand key; secrets go to the main process with Electron `safeStorage`.
- Local audio files never leave the device. Do not add code that sends their path, name or tags anywhere except Discord Rich Presence, which the user can turn off.
- No telemetry, analytics or crash reporting. Do not add any without an explicit request.
- Never log tokens, cookies, session files or full API URLs that contain them.

---

## 8. Tests

- Tests live next to the code as `*.test.ts` or `*.test.tsx`. Vitest with jsdom.
- Change a function that has a test: update the test. Add logic to a store, parser, cache or main-process helper: add a test next to the existing ones in that folder.
- Pure copy or layout changes do not need a test.
- Run the smallest set: `pnpm exec vitest run src/features/<area>`.

---

## 9. Common tasks

**Add a setting**
1. Add the field and default to the matching zustand store in `src/features/settings/` or the owning feature.
2. Add the control to the tab under `src/features/settings/ui/tabs/`.
3. Add strings to `en.json` (and other locales if you can).
4. If the setting changes data on disk or network traffic, update `docs/STORAGE.md` or `docs/PRIVACY.md`.

**Add an IPC call**
1. Add the channel name and handler in a main-process `*-ipc.ts` file, guarded like the others.
2. Register it from `electron/main.ts`.
3. Expose it in `electron/preload.ts`.
4. Add the type in `src/electron.d.ts`.
5. Call it from the renderer and handle failure.

**Add a screen**
1. Create `src/pages/<name>/` with `index.ts` and a `ui/` folder.
2. Add the route in `src/app/routes.tsx` and the link in `src/widgets/sidebar/` if it belongs there.
3. Keep data fetching in a feature slice, not in the page.

**Touch playback or lyrics**
Read `src/features/player/README`-style comments in the engine files first, then run the matching tests. These areas have timing and platform edge cases; do not refactor them as a side task.

---

## 10. Repository hygiene

- Do not commit `node_modules/`, `dist/`, `dist-electron/`, `release/`, `build/vid/`, logs, `.env` files or secrets. `build/icon*` and `build/icons/` **are** committed: `scripts/verify-build-assets.mjs` checks them.
- Only `.env.example` and `.env.staging` are tracked. Keep example values fake.
- Keep diffs small and scoped. One change does one thing.
- Do not bump dependencies or reformat files you were not asked to change.
- Commit subjects name the area and the result, for example `fix(electron): keep display awake while music plays`. Write the message in English.
- Do not push to `main`, open a pull request or change release settings unless the user asks.
- Do not edit `LICENSE` or the copyright headers.

---

## 11. Known traps

- `renderer.log` and `*.tsbuildinfo` are build leftovers. Never commit them.
- The overlay window has its own HTML entry (`OverlayApp.tsx`). Changes there do not show in the main window.
- Deep links use both `spotifit://` and `liner://`; keep both working.
- `api.tryliner.fun` stays the production API until the team changes it. Do not point the app at a new API without an explicit request.
- macOS builds are unsigned. Users must clear quarantine; that is expected, not a bug.
- Build output names come from `package.json` → `build`: `Spotifit-Setup-<version>.exe`, `Spotifit-<version>.AppImage`, `spotifit_<version>_<arch>.deb`.
- Do not run `pnpm signer:build`: it points to a script outside this repository.

---

## 12. Before you finish

1. `pnpm build` passes.
2. The tests for the touched area pass.
3. `pnpm lint` passes if you touched many files.
4. `pnpm layers:check` passes if you moved or added imports between layers.
5. Docs updated when data flow, storage, strings or commands changed.
6. The final message says what you changed, what you ran, and what you could not check.

---

## 13. Cadre commun

Rules shared by every app of the owner: Nartya, Spotifit, CapCat and DiscoCord.

1. **Accounts.** One Supabase project serves the four apps: reference `fjhkgsmxvecnxoocdnbk`, region `eu-west-1`. The connection goes through Supabase Auth.
2. **Google sign-in.** The Google provider is enabled in that project. The app calls `signInWithOAuth({ provider: 'google' })`. Google credentials never go in the code, in a repository or in a message.
3. **User data.** Profiles, favorites, lists, progress and settings live in Supabase, protected by the access rules, one row per user through `auth.uid()`. Nothing goes in a public repository.
4. **Return address.** Each app declares its own return address in Supabase, under Authentication then URL Configuration. The single Google address is `https://fjhkgsmxvecnxoocdnbk.supabase.co/auth/v1/callback`.
5. **Downloads.** One site serves every app: <https://valtapp.github.io/nartya-updates/>. The version files sit at the root of `valtapp/nartya-updates`: `android-release.json`, `spotifit-release.json`, `capcat-release.json`, `discocord-release.json`. Each publication updates the right file with the version, the URL, the exact size in bytes, the sha256, the date and the notes.

Spotifit return addresses:

| Shell | Page the app loads | Return address to declare |
| --- | --- | --- |
| Android | `https://appassets.androidplatform.net/assets/www/index.html` | `https://appassets.androidplatform.net/**` |
| Desktop | a local `file://` page (`loadFile` of `dist/index.html`) | a temporary local server `http://127.0.0.1:<port>/callback` (Supabase accepts a loopback IP on any port, RFC 8252); the `spotifit://auth-callback` deep link stays as the fallback |

Spotifit reads its version from `https://valtapp.github.io/nartya-updates/spotifit-release.json` on both shells: the Android bridge first, the desktop main process through its manifest reader. The Android bridge keeps the older `spotifit-download` page as a fallback only. Do not hardcode another address.
