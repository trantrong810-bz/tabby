# Changelog

## 0.82.0 — 2027-01-02

### Developer

- Send only changed rows for downloads and videos (`ListChange`), drop the 200-row limits, virtualise the tables
- Add `TransferTable` shared by the downloads dialog and the video list; `removeDownloads` and `removeVideos` take several ids
- Replace `playlist: boolean` with playlist entry ids in `VideoRequest`; fetch playlist thumbnails on demand
- Add `TransferFilters` and `transfer-filter.ts`; with a search or filter on, the clear button removes only the rows shown
- Bundle a sprite of site icons built by `scripts/site-icons.py`
- MCP: `playlist_from`, `playlist_videos`, `popular`; internal program names no longer appear in tool texts

### Commits

#### Features

- 3a514f6 feat(videos): pick playlist videos and turn download lists into tables
- f7e570c feat(ui): filter both download lists

## 0.81.0 — 2027-01-02

### Developer

- Add `video-cookies.ts` and migration 26 (`video_cookies`): per-site cookies sealed by the vault, with a per-site AI permission that resets when the cookies change
- Pass cookies to yt-dlp through a temporary cookies.txt that exists only during the run, and hide their values in its error text
- Split `video-look.ts` out of `videos.ts`; cache looks per cookie set; add `cookieExpired` and `cookieMissing` errors
- Add MCP tool `list_video_sites` (74 total) and `use_cookies` on `get_video_info` and `download_video`; explain robot checks in errors and server instructions
- Add `VideoCookieControl`, `VideoCookiesDialog` and `VideoSitesDialog`

### Commits

#### Features

- 81ee5c6 feat(videos): download sign-in videos with saved cookies and list sites

## 0.80.1 — 2027-01-02

### Developer

- Point open_blank_browser, navigate_tab and open_page to download_video in their descriptions, which agents reload after an update, unlike the server instructions
- Move the video line to the top of MCP_INSTRUCTIONS and test that it fits the first 2,048 characters
- Return the current instructions from get_app_info and put the version in the server instructions, so agents connected before an update can tell theirs are old

### Commits

#### Fixes

- 9d18568 fix(mcp): make agents use the video downloader and check the tabby version

## 0.80.0 — 2027-01-02

### Developer

- Add utilities panel (`utilities.tsx`, `UtilityMenu`, `UtilitiesScreen`) and a `utilities` screen kind
- Add video downloader on yt-dlp nightly: `videos.ts` queue, `video-kit.ts` (yt-dlp, Deno, ffmpeg with SHA-256 check), `video-run.ts` (process tree kill), migration 25 `videos`
- Add six MCP tools (73 total): `get_video_info`, `download_video`, `list_videos`, `wait_for_video`, `control_video`, `install_video_tools`
- Add `video` and `utility` kinds to the activity log, with `done` and `failed` actions
- Route yt-dlp through `video-guard.ts`, a local proxy that refuses private addresses on every hop
- Check every finished file with ffprobe, and move it into Downloads under its real name only then
- Split `DownloadsApi` out of `ipc-contract.ts`; downloads may set `canPause: false`
- Add `tai-video` end-to-end scenario with a fake yt-dlp and tool server

### Commits

#### Features

- b44b0b0 feat(ui): add a utilities panel with a video downloader

#### Fixes

- e8f27cd fix(main): explain when a site blocks the network address
- edc2ad1 fix(main): retry once when looking at a video link
- 4925851 fix(main): fix the problems found in the video downloader review
- e3037a3 fix(main): clear the old yt-dlp left by an update while it was running

## 0.79.0 — 2026-12-31

### Developer

- Extract column dragging from AccountsTable into hooks/useColumnWidths and use it in CookieTable and McpAuditLog
- Make the whole SortableTh cell clickable and add an optional resize handle
- Give the MCP audit log its own scroll area with a sticky header
- Add the tieu-de-cot e2e scenario

### Commits

#### Features

- 50a44bd feat(ui): resize and sort cookie and audit log columns from the header

#### Reverts

- c715217 revert: chore(release): 0.79.0

## 0.78.0 — 2026-12-31

### Developer

- Add QR code, reading mode, Google Lens and Ask Gemini to the page context menu (page-menu.ts, page-menu-setup.ts, page-reader.ts)
- Run Mozilla Readability in an isolated world and show the article in a script-free window that closes on lock
- Move find in page and the new page tool channels to src/shared/page-tools.ts; add the page:tool event, page:qrCopy and page:qrSave
- Bundle qrcode and @mozilla/readability

### Commits

#### Features

- d320d03 feat(tabs): add qr code, lens, reading mode and gemini to the page menu

## 0.77.1 — 2026-12-31

### Developer

- Use a separate AppUserModelID when running from source, so the `Electron.lnk` that Electron creates for notifications no longer gives the installed app the Electron taskbar icon

### Commits

#### Fixes

- 7edcb5c fix(build): give source runs their own Windows app id

## 0.77.0 — 2026-12-31

### Developer

- Add `page-menu.ts` (menu content, pure) and `page-menu-setup.ts` (native popup, save as MHTML through the download list, print, view-source window, detached DevTools)
- Watch pages and their popups through `TabManagerDeps.watchMenu`; Ctrl+S, Ctrl+P and Ctrl+U are hidden menu items so pages keep their own shortcuts
- Close the menu, DevTools and view-source windows when the app locks
- Add `scripts/e2e/menu-chuot-phai.mjs` (real mouse and keys, not in the CI suite because it needs xdotool)

### Commits

#### Features

- 8c2191a feat(tabs): add a right-click menu to web pages like Chrome

## 0.76.0 — 2026-12-31

### Developer

- NotificationsScreen: sortable columns through useTableSort and SortableTh; sorting covers every matching row before the 200-row page is cut and resets when the screen closes
- The whole header cell is clickable through CSS scoped to .notifications-table; no IPC, MCP or schema change

### Commits

#### Features

- 100e1f2 feat(ui): sort the notifications table by any column

## 0.75.18 — 2026-12-30

Release: urgent

### Developer

- Record the Windows test run of 0.75.17 and publish the refactor on its own, before 0.76.0

## 0.75.17 — 2026-12-30

### Developer

- PageFocus.focusPage re-takes the cursor when the page got it while hidden: Chromium dropped it once the page mirror stopped, which made the luu-tai-khoan-moi-tab e2e scenario fail now and then

### Commits

#### Fixes

- 82b1ce9 fix(tabs): keep the cursor in the page after saving an account

## 0.75.16 — 2026-12-30

### Developer

- Move the batch log from CLAUDE.md to docs/lich-su.md and add a module map, docs/so-do-module.md
- Protect account-import.ts, account-export.ts and metrics.ts in ds-task.mjs, with a test that every file marked Claude-only is on the list

## 0.75.15 — 2026-12-30

### Developer

- Split the MCP tools into one file per area (src/main/mcp/<area>-tools.ts); tools.ts only joins the lists and runs the tools, and manage-tools.ts is gone.
- Replace DATA_TOOLS and MANAGE_DATA_TOOLS with a changesData flag on each tool, and pin the tool list agents see with a snapshot test.
- Write the old database of a migration test in one transaction (it timed out on Windows CI), and print every failed check of an e2e scenario, not only its last lines.

### Commits

#### Refactors

- 0e65a13 refactor(mcp): one file of tools per area
- a5ceb75 refactor(mcp): flag data-changing tools on the tool itself

## 0.75.14 — 2026-12-30

### Developer

- Split tabs.ts: tab-security.ts and page-events.ts (locking and loading a page, Claude-only), browser-strips.ts (tab order, browser names, closed pages), page-stage.ts (which page is on screen, full screen), tab-pages.ts and tab-types.ts. TabManager keeps its public methods.

### Commits

#### Refactors

- a9d8a7c refactor(tabs): split the tab manager by concern

## 0.75.13 — 2026-12-30

### Developer

- Rebuild the open management screen when it is opened again with a selection
- Give the standalone bridge tests 30 seconds: they start a real .exe and came close to the 5 second default on CI

### Commits

#### Fixes

- 74ae376 fix: select the right rows when a management screen is opened again

## 0.75.12 — 2026-12-30

### Developer

- Split AccountsScreen and Sidebar into filters, toolbar, row and selection hooks; both are now under 600 lines
- Share PickerFrame/usePicker between the account and proxy pickers, PinExportDialog between the two export dialogs, and useNotice between the two management screens

### Commits

#### Refactors

- d9efa3e refactor: split the accounts screen and sidebar, share pickers and export dialogs

## 0.75.11 — 2026-12-30

### Developer

- Split App.tsx (1,046 to 317 lines) into BrowserView, BrowserToolbar, AppDialogs, AppSidebar and hooks for dialogs, shortcuts, notifications, browser actions and undoable trash

### Commits

#### Refactors

- 3ab8c7d refactor: split App.tsx into views, dialogs and hooks
- 506f779 refactor: keep the page focus request in App.tsx

## 0.75.10 — 2026-12-30

### Developer

- Replace the three "which screen is open" states of App.tsx with one `useScreens`
- Dialogs, panels and menus over the page declare it themselves with `useCoversPage`; App.tsx no longer keeps a list of them and the `onPopupChange` props are gone

### Commits

#### Refactors

- ec15b84 refactor: let dialogs declare that they cover the page

## 0.75.9 — 2026-12-30

### Developer

- Split the core of `src/main/index.ts` (1,398 to 470 lines) into one file per concern: window and overlays (`app-shell.ts`), lock and vault, sessions and cookies, blank browsers, proxies, tabs, tab sleep, downloads, account files and MCP, with tests; `index.ts` keeps only the wiring, start order and shutdown order

### Commits

#### Refactors

- 5bae690 refactor: split the core out of index.ts

## 0.75.8 — 2026-12-30

### Developer

- Look up one account or type with `repo.getAccount`, `getAccountByUid`, `getAccountType` instead of scanning the whole list (3.5 ms to 0.02 ms at 1,000 accounts)
- Split `cookies-controller.ts`, `muse-setup.ts`, `alerts-setup.ts` and `browser-lookup.ts` out of `src/main/index.ts`; move the `Repository` interface to `src/shared/repository-contract.ts`

### Commits

#### Refactors

- 77aa64b refactor: split cookies, Muse and alerts out of index.ts

## 0.75.7 — 2026-12-30

### Developer

- Split the leaves of `src/main/index.ts` into `app-window.ts`, `file-dialogs.ts`, `toasts.ts`, `tray-setup.ts`, `updates-setup.ts` and `e2e-env.ts`; events to the UI go through one `appWindow.send`

### Commits

#### Refactors

- cf0af30 refactor: move the leaves of index.ts into their own files
- 61859e9 refactor: keep the tray icon referenced

## 0.75.6 — 2026-12-30

### Developer

- Add `src/main/page-focus.ts`: pages loading in the background give the keyboard focus back to the viewed page or the app UI
- Add IPC `tabs:focusPage`, called by the renderer once the page is shown again (`usePageFocus`), instead of focusing from `tabs:saveAccount` while the page is still hidden
- Ignore `cancel` events of nested dialogs in `SettingsScreen`
- Run `luu-tai-khoan-moi-tab` in the e2e suite; wait for restored tabs before counting page loads

### Commits

#### Fixes

- 92361b3 fix: keep the keyboard focus where the user is typing
- 2f9d02e fix: also hold the focus for covered pages and a window left behind

#### Reverts

- a7e3074 revert: chore(release): 0.75.6

## 0.75.5 — 2026-12-30

### Developer

- Build `window.api` from the two tables in `src/shared/ipc-api.ts`, checked against `AppApi` by TypeScript, and test the preload with a fake `electron`
- `createMockApi` gives every function a default, so a new IPC function no longer needs a line there

### Commits

#### Refactors

- d2e19dd refactor: build the preload api from one channel table

## 0.75.4 — 2026-12-30

### Developer

- `registerIpc` takes one `IpcDeps` object instead of 26 positional arguments, and the 159 handlers moved unchanged into `src/main/ipc/`
- Test that every channel refuses foreign pages, and refuses calls while the app is locked unless it is listed in `IPC_WHEN_LOCKED`

### Commits

#### Refactors

- 21fbd5d refactor: split IPC handlers by area behind one guard

## 0.75.3 — 2026-12-30

### Developer

- Split `styles.css` into 32 files under `src/renderer/src/styles/`, loaded in the same order; the built CSS is unchanged
- Remove CSS classes that no component uses any more

### Commits

#### Refactors

- 026d060 refactor: split styles.css into one file per area
- 19a8f40 refactor: remove CSS classes nothing uses any more

## 0.75.2 — 2026-12-30

### Developer

- Add `npm run e2e`: runs 21 real-app scripts in parallel, each with its own X server and network namespace, and a CI job that runs it on every PR
- Repair eight e2e scripts that no longer matched the UI, and take screenshots only when `SHOTS` is set
- Add checks for file size (600 lines, existing larger files may only shrink), runtime import cycles, and both ends of every IPC channel

## 0.75.1 — 2026-12-30

### Developer

- Add the refactoring roadmap (`docs/plans/refactor.md`): measured hot spots, seven batches, e2e baseline
- Pause DeepSeek and hand tasks to cheaper Claude subagents (owner, 2026-12-30)

## 0.75.0 — 2026-12-30

### Developer

- MuseWatcher reads the limits of all accounts before any chat when several accounts are read at once (`phase` on a round); single, periodic and MCP reads still use one visit
- IPC `muse:read` takes only account ids and always reads both parts; `validateMusePart` removed
- New `Tooltip` component with an arrow replaces `ColumnTip`, used by `InfoTip`; `MenuEntry.info` adds an (i) to a menu entry
- New tokens `--tooltip-bg`, `--tooltip-text` in all three themes

### Commits

#### Features

- 2c51430 feat(ui): read all muse numbers with one entry, limits first

## 0.74.0 — 2026-12-29

### Developer

- Add native/tabby-mcp.cs, a standalone stdio bridge compiled with the csc.exe that ships with Windows in the electron-builder beforePack hook (scripts/build/bridge.mjs) and packed as resources/tabby-mcp.exe
- Copy it to <userData>/mcp/ on start (src/main/bridge-install.ts), outside the install folder, so the NSIS updater no longer kills it; a running copy is renamed and replaced
- Answer initialize, tools/list and ping while Tabby is closed and send notifications/tools/list_changed when it opens; hold unsent requests up to 45 seconds during an update
- Keep `Tabby.exe --mcp-stdio` for existing configurations

### Commits

#### Fixes

- ee65632 fix(mcp): keep the agent connection alive across app updates

## 0.73.0 — 2026-12-29

### Developer

- `moveToAccount` creates the tab of the saved account in the same strip position, or goes to the account when it is already open.
- `BlankBrowsers` keeps the changed person (`own`) and the syncing links of restored browsers; `settle` runs after the session is restored and only for browsers that were not brought back.
- Updating an open account copies cookies once, reloads its tabs and keeps the keyboard focus on the viewed page.
- MCP: `save_browser_account` accepts `update_account_id` for open accounts; `move` reopens the page in the same browser.

### Commits

#### Features

- b941bd6 feat(accounts): save a page in place and keep saving after a restart

## 0.72.0 — 2026-12-29

### Developer

- `openNewTab` creates an untyped blank browser (`BlankBrowser.typeId` null) in the slot of the viewed tab; Google search pages are never offered for saving.
- `TabManager.names`, `TabsSnapshot.browserNames` and the startup session keep user-given browser names.
- MCP: new tool `rename_browser`, `open_blank_browser` accepts `in_browser_of`, `list_tabs` returns `browser_name`.
- After Ctrl+T the address box keeps the keyboard focus even when the page fails to load.

### Commits

#### Features

- 62aaf91 feat(tabs): open Google in a new tab
- 3bd7885 feat(tabs): open new tabs without an account, and name browsers

## 0.71.0 — 2026-12-29

### Developer

- `TabManager` lets several `TabEntry` share a `slot`; tab order lives in `strips` and is published as `TabsSnapshot.pageOrder`
- New `openTabIn`, `showPage`, `closeInStrip`, `reopenInStrip`, `arrange`; `closed-pages.ts` keeps one list with the browser of each page; the startup session stores the tab order
- Sidebar rows come from `openBrowsers`; `SwitchAccountDialog` and its setting are removed
- MCP: `list_tabs` returns `browser_number`; `open_account_tab` accepts `in_browser_of`
- E2E: `scripts/e2e/nhieu-tai-khoan-mot-trinh-duyet.mjs`; shared `mainWindow` helper

### Commits

#### Features

- 03386ab feat(tabs): let one browser hold tabs of several accounts

## 0.70.0 — 2026-12-29

### Developer

- Add `src/main/startup.ts`: startup mode and accounts, session saved in `startup.session` (debounced, flushed on quit), restored on the first unlock
- `TabManager.restore` takes a slot and account ids; new `TabManager.prepare`; `TabLifecycle.openAlwaysOn(restored)` loads restored tabs one by one until the RAM cap
- `AppBehavior` gains `startupMode` and `startupAccounts`; new `StartupSetting`, `AccountPicker` gains `buttonText`
- MCP: `get_app_info` and `update_app_settings` gain `on_startup` and `startup_account_ids`; accounts hidden from AI are only counted
- E2E: `scripts/e2e/khi-khoi-dong.mjs`

### Commits

#### Features

- 55c4576 feat(tabs): reopen the last session or chosen accounts on startup

## 0.69.1 — 2026-12-29

### Developer

- Record what the 0.69.0 batch taught us about DeepSeek cost: smaller tasks, stop when the output limit is hit without code, check the balance first, avoid peak hours

## 0.69.0 — 2026-12-29

### Developer

- Add `TabState.pageSaves` (`PageSave`) and drop `BlankBrowser.saved`; `BlankBrowsers` now also tracks saved pages and a changed login in browsers of accounts
- Add `SaveAccount` (`check`, `save`), `save-sign-in.ts` and the pure `nextSaveStep`; IPC `checkSaveAccount` and `saveAccountFromPage(browserId, pageId, target, answers)`
- Add `TabManager.moveToAccount`, which reopens a page at the same address in the browser of its new account
- MCP `save_browser_account` works on any page; new inputs `even_if_signed_out`, `update_account_id`, `as_new`, `move`; `list_tabs` reports `saved_accounts` for every browser
- Add `TypeText`, `TypeName`, `Sentence` so a type name always has its icon
- `COOKIE_ONLY_SITES` is empty until sites are tested for real, so every move warns first

### Commits

#### Features

- fd1c82d feat(accounts): save an account from any tab of any browser
- 50ab511 feat(ui): show the type icon before every account type name

#### Fixes

- 8b85052 fix(ipc): give the page the focus back after saving an account

## 0.68.0 — 2026-12-27

### Developer

- Add a tray icon and `BackgroundMode` (`src/main/tray.ts`): closing the window hides it unless the app is really quitting or the setting is off
- Register the app at login with `--startup`, which keeps the window hidden
- Add the `update_app_settings` MCP tool and extend `get_app_info`

### Commits

#### Features

- 8dd0315 feat(app): hide to the system tray and start with windows

## 0.67.1 — 2026-12-27

Release: urgent

### Developer

- `TabArea` mirrors the active page through `getDisplayMedia` while a popup or dialog covers it; the page view is hidden once the first frame is drawn (300 ms fallback)
- New `src/main/page-mirror.ts` answers the display media request: main shell frame only, active page only, video only
- `.filter-panel` joins the popups that get card colours on the gradient; a style check guards the lists
- New e2e `scripts/e2e/trang-phia-sau.mjs`

### Commits

#### Fixes

- 30b1fb8 fix(ui): keep the page live behind popups and make the filter panel opaque

## 0.67.0 — 2026-12-26

### Developer

- Replace `build/icon.ico` (16–256 px) and `build/icon.png` (1024 px) with the new cat-tail icon; vector source in `docs/design/icon/icon.svg`

### Commits

#### Features

- c3a559e feat(build): replace the app icon with the curled cat tail

## 0.66.0 — 2026-12-26

### Developer

- Extend `pageShortcut` and `TabManager.runPageShortcut` with back, forward, home, reload, hard reload and tab 1–8/last; Electron's default Ctrl+R menu role no longer reloads the app shell
- MCP: `reload_tab` takes `ignore_cache`

### Commits

#### Features

- dcd92a4 feat(tabs): add back, forward, home, reload and tab number shortcuts

## 0.65.0 — 2026-12-26

### Developer

- feat(ui): videos today show count / total length (`muse_messages.seconds`), quota cell shows the used part, `ColumnTip`
- feat(mcp): `get_muse_usage` returns `video_seconds_today` and `videos_without_length`
- fix(main): `muse-reader` and `muse-parse` understand Muse pages in Vietnamese

### Commits

#### Features

- b021613 feat(ui): show the total length of today's muse videos and the used limits

#### Fixes

- d33a3f3 fix(main): read the limits of a muse page in vietnamese

## 0.64.0 — 2026-12-25

### Developer

- Add shared `ProxyDot` component and `PROXY_STATUS_KEYS`; use it in the accounts and proxies tables, filter chips, import duplicates, picker and select options
- `ui-patterns.test.ts` rejects hand-written `proxy-dot` spans outside `ProxyDot`
- Fix the Google sign-in override: enable the Page domain so `navigator.userAgentData` is really hidden, follow server redirects, and hold the sign-in request until the override applies (`admitSignIn`)
- Add `scripts/e2e/dang-nhap-google.mjs` with a fake google.com for every account type

### Commits

#### Features

- 54eeaa1 feat(proxy): show the status dot before every proxy name

#### Fixes

- cae0623 fix(partition): present as Firefox on every way into the Google sign-in page

## 0.63.1 — 2026-12-25

Release: urgent

### Developer

- Find side chat rows by role (`div role=button`), wait for the docked list to load, and treat a list without side chats as complete
- New read error `partial`: the main chat was read but some side chats were not; the count and its time are kept

### Commits

#### Fixes

- f2b9886 fix(metrics): read the side chat list of the real muse page

## 0.63.0 — 2026-12-25

### Developer

- Count videos and video requests of today from the Muse chats (`muse-chats.ts`, `muse_messages` and `muse_chat_reads`, migration 24) instead of Library and Activity; no message text is stored
- New read schedule in `MuseWatcher`: all accounts at start, chats of viewed and running accounts every 5 minutes, at most 3 hidden pages
- MCP: `refresh_muse_usage` takes `part`; `get_muse_usage` returns `video_requests_today`, `video_requests_with_video`, `chats_read_at`, `chats_read_error`; remove `report_muse_result` (65 tools)
- `MenuList` supports a one-level side submenu (`children`)

### Commits

#### Features

- 6372860 feat(ui): group the account menu and add a side submenu
- 6e71169 feat(metrics): count muse videos and requests from the chats
- 1cc2979 feat(ui): show a low muse week in yellow and a used-up one in red

## 0.62.2 — 2026-12-25

Release: urgent

### Developer

- Read the Activity panel of muse.ai in the hidden reader and count tasks in `muse_activity` (migration 23), merged with reported results without double counting
- Peek at open Muse pages every 30 s and read again when a new task or video shows up; retry failed reads after 2 minutes, three times
- `get_muse_usage` returns `tasks_done`, `tasks_failed`, `videos_read_failed`, `tasks_read_failed` instead of `reported_done`, `reported_failed`

### Commits

#### Fixes

- 4afbf61 fix(accounts): count every muse video and task and refresh sooner

## 0.62.1 — 2026-12-25

### Developer

- Wait for the shortcut listener before the Chrome shortcut tests press a key, so they no longer fail at random on CI

## 0.62.0 — 2026-12-25

### Developer

- Remove `SettingsFooter` and `SettingsDirty` with the unsaved-changes dialog; settings fields commit on blur or Enter and keep the stored value when invalid
- Settings dialog no longer closes on a backdrop click
- MCP: no tool changes, `get_tab_settings` and `update_tab_settings` use the same values and limits
- E2E `scripts/e2e/cai-dat-luu-ngay.mjs`

### Commits

#### Features

- 52766cf feat(ui): save settings as they change and drop the save buttons

#### Fixes

- b0edb1c fix(ui): keep settings open when clicking outside the dialog

## 0.61.0 — 2026-12-25

### Developer

- Migration 22: tables `alerts` and `sign_ins`, column `proxies.expires_on`
- `proxy-monitor.ts` rechecks proxies of open browsers and confirms a failure after one minute; a direct request to the same IP echo service tells a dead proxy from a lost connection
- `sign-ins.ts` watches sign-in cookies by name and expiry only (never values) and never opens sessions of closed accounts; `alerts.ts` joins the sources and batches Windows notifications
- MCP: new read-only tool `list_alerts` (66 tools), `expires_on` in `list_proxies`, `create_proxy` and `update_proxy`
- E2E `scripts/e2e/canh-bao.mjs`

### Commits

#### Features

- e3d4e3d feat(notifications): warn about dead proxies and signed-out accounts

#### Fixes

- 187e2f3 fix(ui): group the general check boxes under their own heading

## 0.60.0 — 2026-12-25

### Developer

- Migration 21: table `activity`, columns `accounts.created_at` and `accounts.edited_at`; `Account.updatedAt` now reads `edited_at`, `updated_at` is kept for sync
- `activity-recorder.ts` wraps the repository, proxy and cookie controllers and takes the actor from `AsyncLocalStorage` (IPC handlers run as user, MCP tools as ai, anything else is not recorded); `activity-log.ts` stores, merges and prunes
- New IPC channels for listing, marking and removing notifications, all validated; new components `NotificationPanel`, `NotificationsScreen`, `NotificationIcon`
- MCP: new read-only tool `list_activity` (65 tools), filtered to visible accounts, never returns secrets or usernames
- E2E `scripts/e2e/chuong-thong-bao.mjs`

### Commits

#### Features

- 640ad3a feat(notifications): add a bell that shows who changed what

## 0.59.0 — 2026-12-25

### Developer

- Add `PasswordInput` and `IconSelect` (customizable select) and use them in every password, account type and proxy field.
- Fill blank nicknames in `createRepository` from a fixed animal list; names are kept in `used_nicknames` (migration 20) and never reused.
- Add IPC to reveal a saved account or proxy password on demand, and to read and write draft cookie files.
- MCP: `create_account` and `update_account` describe the automatic nickname; passwords stay write-only.

### Commits

#### Features

- ec7efe2 feat(accounts): redesign account form and fill blank nicknames

## 0.58.0 — 2026-12-25

### Developer

- Add `pageShortcut`, `ClosedPages`, `PageFinder` and `TabManager.runPageShortcut` / `reopenPage`; IPC `tabs:pageShortcut`, `find:start`, `find:stop`, `find:result`
- Catch tab shortcuts with `before-input-event` in every page of the window, so Ctrl+W no longer reaches the default Electron menu; Ctrl+F is a hidden menu item so pages with their own search get it first
- Add the `FindBar` component and keep typed text in `AddressBar` when the loading page changes its address
- Add MCP tool `reopen_closed_page` (64 tools)
- Add `scripts/e2e/phim-tat-chrome.mjs`, which presses real keys with xdotool

### Commits

#### Features

- 81257d4 feat(tabs): add chrome shortcuts and find in page

## 0.57.0 — 2026-12-25

### Developer

- Add `ThemeController` (settings key `theme`, default `modern`), `theme:get`, `theme:set`, `theme:changed`; `theme:get` works while the app is locked
- Split the CSS tokens into one block per theme (`[data-theme]`), with checks for missing tokens and text contrast
- Hide the title bar (`titleBarOverlay`), round page views and draw the AI border as one frame under the page
- Add MCP tools `get_app_theme` and `set_app_theme` (63 tools)
- Add `scripts/e2e/theme.mjs` and a `THEME` option for the UI audit scripts

### Commits

#### Features

- 4ab117b feat(ui): add light, dark and modern themes

## 0.56.0 — 2026-12-25

### Developer

- Add muse reader (hidden off-screen window in the account partition), parser, store and watcher with a 30 minute refresh for open accounts
- Add migration 19 (`muse_quota`, `muse_videos`, `muse_tasks`) and IPC `muse:list`, `muse:read`, `muse:changed`
- Add MCP tools `get_muse_usage`, `refresh_muse_usage` and `report_muse_result` (61 tools)
- Support rows of different heights in the virtualised accounts table
- Raise the output limit of `scripts/ds-task.mjs` to 32000 tokens

### Commits

#### Features

- 1a77e83 feat(accounts): track usage, videos and tasks of muse accounts

#### Fixes

- 565e331 fix(main): read video names from the muse library viewer

## 0.55.0 — 2026-12-25

### Developer

- Add `AiActivity` (`src/main/mcp/activity.ts`): per-tab activity with 10 s linger, `guard` in `callTool` refuses and interrupts tools on stopped tabs; `list_tabs` returns `stopped_by_user`, `MCP_INSTRUCTIONS` explains the refusal
- Add `AiOverlay` (`src/main/ai-overlay.ts`): border views plus `#ai-pill` and `#ai-panel` pages above the web page and below the lock overlay, closed after 60 s idle
- Add `ai:*` IPC channels, `AiPanel`, `AiPill`, `AiMark`, AI colour tokens and `scripts/e2e/dau-hieu-ai.mjs` (checks real border pixels)

### Commits

#### Features

- 30ec7ec feat(mcp): track ai activity per tab and let the user stop it
- cc1a6e1 feat(ui): show which tabs the ai is using
- 42af5af feat(ui): use one robot icon for every ai state
- 1e7fcef feat(ui): use the ai orange for every ai mark

## 0.54.1 — 2026-12-25

Release: urgent

### Developer

- Stdio bridge treats a missing `mcp.enabled` as on, like `McpController`; only `'0'` means off

### Commits

#### Fixes

- 554167d fix(mcp): treat a never-set MCP switch as on in the stdio bridge

## 0.54.0 — 2026-12-24

### Developer

- Add the `mcp` account column (toggle via `setAccountMcp`, sortable, locked while the type is off) and insert it once into saved column sets (`addMcpColumnOnce`)
- Add `onSetMcp` to the accounts context menu and a shared `InfoTip` component
- Turn `McpScope` into a per-type table with an expandable AI notes row; drop the per-account list and the `accounts` prop of `McpScreen`
- Add `scripts/e2e/cot-mcp-shots.mjs`; MCP tools and scope filtering are unchanged

### Commits

#### Features

- a6c4024 feat(ui): switch what AI sees per account in the account manager

#### Fixes

- a02a793 fix(ui): name the MCP column "Cho AI sử dụng"

## 0.53.0 — 2026-12-24

### Developer

- Add 30 MCP tools (58 in total) in `src/main/mcp/manage-tools.ts`; shared visibility rules move to `src/main/mcp/scope.ts`
- MCP: account results no longer return `username`; every text result and error is scrubbed of usernames; search ignores them
- MCP: tab tools accept blank browsers (negative ids) and report failed loads as `load_error`
- Migration 18 turns on AI access and page control for every account type; new types start with both on

### Commits

#### Features

- 22e9dc3 feat(mcp): add a filter that hides usernames from results
- f58357b feat(mcp)!: let AI agents manage everything in the app

## 0.52.0 — 2026-12-24

### Developer

- Rename `Account.label` to `nickname` in types, IPC, column keys and i18n; the SQLite column stays `label`
- MCP: `create_account` and `update_account` take `nickname` instead of `label`, account results return `nickname`
- Saved column list, sort and widths with the old `label` key are read as `nickname`

### Commits

#### Features

- a45721c feat(accounts)!: rename the account label to nickname

## 0.51.1 — 2026-12-24

### Developer

- Require every code PR to review and update the MCP tools, their descriptions and tests in the same PR (CLAUDE.md, PR template, git and working rules)

## 0.51.0 — 2026-12-24

### Developer

- Add `BlankBrowser.proxyId` and IPC `tabs:setBlankProxy`; the proxy manager store now covers blank browsers (negative ids), including auth, failed-load page and deletion
- Cookie dialog channels accept browser ids, so blank browsers use the same dialog as accounts
- Add `ProxyPicker` to the toolbar; `ProxiesScreen` takes `initialSelectId` instead of `initialEditId`
- Remove row buttons from `Sidebar`; the viewed row is filled, selected rows are outlined
- Add e2e script `scripts/e2e/proxy-moi-trinh-duyet.mjs`; layout checks now flag squashed toolbar icons

### Commits

#### Features

- ad6c8b1 feat(proxy): choose a proxy and open cookies in every browser

## 0.50.0 — 2026-12-23

### Developer

- `FullScreen` (`src/main/full-screen.ts`) tracks the page in HTML full screen; `TabManager` gives its view the whole content area and makes it leave once it is no longer on screen
- `setupAccountSession` takes `canGoFullScreen`: tab pages that are not on screen are denied the `fullscreen` permission, popups keep it
- `TabHost` gains `fullArea` and `exitFullScreen`; the lock overlay and the full screen page follow `contentView` `bounds-changed` instead of the window `resize` event
- e2e `scripts/e2e/trang-toan-man-hinh.mjs` (needs a window manager on Linux)

### Commits

#### Features

- 1bc2ee0 feat(tabs): let web pages fill the whole screen

## 0.49.0 — 2026-12-23

### Developer

- Replace the per-type sidebar tree with a flat, slot-ordered list (`browserRows`) and `browserMenuItems`
- Add `AccountTypesDialog` (list, reorder, edit, delete with undo) opened from `AccountsScreen`
- `MenuList` entries accept `icon` and `key`; `AccountsTable` scrolls to `revealId`
- Remove sidebar type drag, collapse and add-type controls; update e2e and layout checks

### Commits

#### Features

- 7a3277f feat(sidebar): list private browsers directly, without account types

## 0.48.0 — 2026-12-23

### Developer

- `BlankBrowsers` (`src/main/blank-browsers.ts`): browsers with negative ids and their own `acc-<uid>` partition, persisted in the `blankBrowsers` setting
- `TabState.blank`, IPC `tabs:openBlank` and `tabs:saveAccount`; tab IPC takes negative browser ids through `validateBrowserId`
- `TabManager.show`, `restore`, `onOpened`, `onClosed`: a saved account goes to the tab it came from until it gets its own browser
- `cookieEditor.mirror` copies one site's cookies between partitions; only a SHA-256 of the identity cookie is stored
- `typeForUrl` in `src/shared/type-match.ts`; new `SaveAccount`, `SaveTypeDialog`, `UnsavedTabsDialog`
- `AccountsScreen` ignores Escape while any dialog is open
- e2e `scripts/e2e/trinh-duyet-trong.mjs`; older batch-specific e2e scripts that add accounts from the sidebar are not updated

### Commits

#### Features

- db0d4f4 feat(tabs): open empty browsers and save their tabs as accounts

#### Fixes

- c0d8b74 fix(accounts): keep the screen open when Escape closes a dialog

#### Reverts

- bb26959 revert: release 0.48.0 to add one more fix

## 0.47.0 — 2026-12-23

### Developer

- `TabState.slot`: smallest free number, assigned by `TabManager` on open and released on close
- `TabManager.switchAccount` and IPC `tabs:switchAccount`: replace a browser's tabs with another account's home page in its own partition
- `cookie-flush.ts` flushes a partition 3 s after its first cookie change; `cookies:countChanged` pushes the new count to the renderer
- Sidebar lists open browsers only; account drag and drop and the "Open" filter chip are gone (IPC `accounts:reorder` is now unused by the UI)
- New `AccountPicker`, `SwitchAccountDialog`, `browser-list.ts`, `switch-warning.ts`; e2e `scripts/e2e/trinh-duyet-rieng.mjs`
- Older batch-specific e2e scripts that open accounts from the sidebar are not updated

### Commits

#### Features

- 71c35c9 feat(ui): show open browsers in the sidebar and add an account picker

## 0.46.0 — 2026-12-23

### Developer

- Share one `CookieManagerDialog` between account cookies and import rows through the `CookieSource` interface; add `CookieTable`, `CookieToolbar`, `CookieFormDialog`, `CookieImportDialog`
- Replace `cookies:remove` and page/query based export with key based channels: remove many, undo remove, export selected cookies; add `saveAccountCookiesFile`
- Add import session channels to save, remove, undo, import and export the cookies of a row; main checks the row and its duplicates again after each change
- `useRowTable`: Ctrl with a move key moves the current row only; F2 opens the row when no cell is editable
- `MenuEntry` gains `separator` and `shortcut`; `Dialog` gains `onEscape`; `TableStatusBar` gains `hint` and `message`; `UndoBar` gains `hint` and `failedText`
- Add `scripts/e2e/hop-cookie.mjs`, which drives the three cookie dialogs in the real app

### Commits

#### Features

- c14fa7f feat(ui): move and select table rows with the keyboard only
- 2f8a819 feat(ui): rebuild the cookie dialogs around row selection

## 0.45.0 — 2026-12-23

### Developer

- Add `HasFilter` groups (cookies, username, notes) to `filterAccounts` and to the saved accounts view (`has`); old saved views load as empty groups
- Add `filterCookiesByText` in `src/shared/cookies.ts`, used by CookieDialog and by main on export
- `cookies:exportText` and `cookies:exportFile` take a fourth argument `query`, checked by `validateCookieQuery` (at most 4096 characters)
- AccountsScreen counts cookies again when the account list changes; its filter panel is 340 px wide, opens to the right and scrolls in low windows
- `layout-checks.mjs` reports when a floating panel makes the whole window scroll

### Commits

#### Features

- 8cdf2c1 feat(ipc): export only the cookies that match a search text
- b77bb69 feat(ui): search box in the cookie dialog
- 16baabd feat(ui): filter accounts by having cookies, username or notes

#### Fixes

- 0cd8c3d fix(ui): keep the accounts filter panel inside a small window

## 0.44.0 — 2026-12-23

### Developer

- Add `accounts:exportFile` IPC: main verifies the PIN, builds the CSV with `buildAccountExportCsv` (`src/shared/account-export.ts`, import layout) and writes it via a save dialog with mode 0600
- Add `src/main/account-export.ts`; cookies are the home-site cookies, filtered through `validateCookieRecord` so the file re-imports cleanly
- Add `AccountExportDialog`, the toolbar button and the table context-menu item (`onExport` in `accountMenuItems`)
- Round-trip tests: exported files parse back with `parseImportRows`

### Commits

#### Features

- 944df34 feat(ui): export accounts to a CSV that re-imports as is

## 0.43.0 — 2026-12-23

### Developer

- Add src/shared/account-import.ts (CSV/TSV parser, row checks, offline duplicate keys, sample CSV, error rows TSV, IPC input checks) and src/main/account-import.ts (in-memory import session holding passwords, dropped on close, lock or after 30 min)
- New IPC channels accountImport:previewText|previewFile|cookies|row|copyErrors|saveSample|discard; preview never carries passwords, cookie values only on request
- Migration 17: account_types.identity_cookie (c_user for Facebook); AccountType.identityCookie, accepted by type create/update
- AccountImportDialog, AccountImportCookiesDialog, identity cookie section in AccountTypeForm, recently imported filter and full CookieDialog from the accounts table (pages=[], onReloadTab)
- useRowTable gains doubleClick 'edit' and optional onOpen; the accounts table no longer opens on Enter or double click
- Import dialog search and filters (src/renderer/src/account-import-filter.ts): status, type, cookies, password, notes; view only, import and copy still use the whole file
- Status column badges and status filter chips share colours (import-status-*); type cells always show the type icon; FilterOption gains className
- "Copy rows with errors" goes through ClipboardGuard (cleared after 30 s); header row only dropped when it looks like a header
- Dialog generic button reset now skips .chip-remove and .chip-toggle (checked in scripts/checks/styles.test.ts)
- scripts/e2e/nhap-tai-khoan-shots.mjs: before/after screenshots of the import flow, importing for real through main

### Commits

#### Features

- 87e93c3 feat(ui): edit the cell on double click in the accounts table
- 506d352 feat(ui): stop Enter from going to an account in the accounts table
- 660bf2d feat(db): read account import files and store the identity cookie
- e3ca15f feat(ipc): add the account import channels with input checks
- 5de6076 feat(import): keep the account import session in main
- 29915da feat(import): wire the account importer into the app
- cf47b64 feat(ui): open the cookie dialog from the cookie count in the table
- 41d485a feat(ui): offer to reload the tab from the cookie dialog
- 20fbfbe feat(ui): add the props contract of the import cookie viewer
- 8c05a3f feat(ui): add the props contract of the account import dialog
- b113e40 feat(ui): show the cookies of an import row read-only
- 37fe8ea feat(ui): add the identity cookie field to the account type form
- 11feb3c feat(ui): add the row table of the account import dialog
- 3419a07 feat(ui): add the per-type summary of the account import dialog
- 8ee42a2 feat(ui): finish the account import dialog with search and filters

#### Fixes

- 034fe01 fix(ipc): clear copied import rows and keep rows without a header

## 0.42.1 — 2026-12-22

### Developer

- Change the welcome screen lead text in vi.json and en.json and update the App test

### Commits

#### Fixes

- d055672 fix(i18n): say the welcome screen opens unlimited accounts

## 0.42.0 — 2026-12-22

### Developer

- IntroScreen takes backgroundCount and replaces both empty states of the main area; drop intro.ts and the tabby.introSeen key
- Shrink the intro art below 700 px height; add a layout check for the intro and a background-only step to ui-audit-full.mjs

### Commits

#### Features

- 1325eae feat(ui): show the welcome screen whenever no account is viewed

## 0.41.0 — 2026-12-22

### Developer

- Add useRowTable, CellEditor, TableStatusBar and row-selection; drop the actions and checkbox columns and RowActionsMenu
- Make menus and the sidebar filter panel float with position: fixed and flip near the window edge (floating.ts)
- Let accountMenuItems act on a list of accounts, shared by the sidebar and the accounts table
- Show load-error-page.ts for failed main-frame loads that are not proxy errors
- Add SettingsDirtyContext and useFocusInvalid for settings and dialogs
- Keep PIN focus on the first empty box and restore it after a failed check
- Add ui-audit-states.mjs and new layout checks; add regression tests written by DeepSeek

### Commits

#### Features

- 5e494c9 feat(ui): right-click menus, in-cell editing and row selection in tables

## 0.40.1 — 2026-12-22

### Developer

- Require a `DeepSeek:` line on every commit with delegable code; block it in the commit-msg hook and in CI (`npm run deepseek:check`)
- Put the DeepSeek rule and the repo-not-memory rule at the top of CLAUDE.md; move the notes from Claude's project memory to docs/quy-tac-lam-viec.md
- ds-task.mjs works behind the cloud proxy, prints the commit line, and refuses every Claude-only file listed in CLAUDE.md

## 0.40.0 — 2026-12-22

### Developer

- New shared components: Field (label/input/hint/error), MenuList + RowActionsMenu (focus first item, arrow keys, Esc returns focus), EmptyState; account-menu.ts shared by Sidebar and AccountsTable; field-errors.ts collectFieldErrors() to report every invalid field when validators stop at the first
- CredentialBar is a single menu button; TOTP polled only while the menu is open; menu hides the page view via onPopupChange
- AddressBar context menu uses MenuList; Sidebar menus use MenuList; sidebar list scrolls in .sidebar-scroll (header outside the scroller)
- IPC app:setLanguage (vi/en only) so main renders proxyErrorPage in the UI language
- CSS: .form-fields replaces legacy .form in dialogs, .security-screen form scoped to :not(.dialog-form), proxy dialog subgrid, page-tab width, address-bar min-width 240px, narrower accounts table defaults
- Prevention: scripts/checks/ui-patterns.test.ts blocks legacy patterns (select without .input, hand-made role="menu", label-wrapped inputs in dialogs, sticky actions column, screen form CSS leaking into dialogs, hand-made ⋯); scripts/e2e/ui-audit-full.mjs + layout-checks.mjs tour every screen at 1280/900 vi/en and fail on layout problems
- Docs: docs/plans/sua-giao-dien-dot-3.md, docs/ra-soat-sua-giao-dien-dot-3.md, before/after shots in docs/screenshots/sua-giao-dien-dot-3/, tabby-ui skill and DESIGN.md updated, decision in docs/quyet-dinh.md

### Commits

#### Fixes

- 9802cd7 fix(ui): ui fixes batch 3 with shared components and layout checks

## 0.39.0 — 2026-12-22

### Developer

- AccountsTable: row actions moved into a ⋯ menu, alwaysOn rendered as inline checkbox, sticky .col-select/.col-id (--col-select-width), Thao tác no longer sticky (proxies table keeps it)
- ColumnPicker: FIXED_COLUMN 'id' + withFixedColumn() keep ID first and visible, also for old saved column sets
- FilterPanel onClearAll + chips-clear button (Sidebar, AccountsScreen); accounts chips moved to their own row
- Sidebar: sticky .sidebar-top, hide Open button on the viewed account, Esc on menus stops propagation (also AccountsTable)
- shared/account-name: accountShortName() for undo messages; App: background-only empty state (main.backgroundTitle)
- ProxiesScreen: Nhập/Xuất menu; .accounts-filter basis 160px max 280px
- CSS: body accent-color, summary.disclosure with ChevronRightIcon, empty trash/downloads height fit-content, legacy dialog select uses background-color so select.input arrow shows
- Docs: docs/ra-soat-ui-dot-2.md, before/after shots in docs/screenshots/ui-dot-2/, decisions in docs/quyet-dinh.md, tabby-ui skill patterns

### Commits

#### Fixes

- 12463c0 fix(ui): ui fixes batch 2 and accounts table changes

## 0.38.0 — 2026-12-21

### Developer

- Add SortableTh/useTableSort, UndoBar, SecurityPinDialog components; remove delete confirm dialogs in App/AccountsScreen/CookieDialog
- Sidebar: focusedId selection, open via dblclick/Enter/Open button/context menu
- Settings save via SettingsFooter forms (general language, security auto-lock, MCP enable+port)
- Add --color-overlay-lock token (DESIGN.md, tabby-ui skill); sticky .col-actions; metrics grid 4 columns

### Commits

#### Features

- e140b8e feat(ui): fix second ui audit findings

## 0.37.1 — 2026-12-21

### Developer

- McpSettings: move the token CodeBlock, show/hide and regenerate buttons into a collapsed `<details className="mcp-advanced">` with a hint (`mcp.advanced`, `mcp.tokenHint`); drop the token sentence from `mcp.webNote`

### Commits

#### Features

- 8f3a518 feat(mcp): collapse the access token under an advanced section

## 0.37.0 — 2026-12-21

### Developer

- McpController: `mcp.enabled` defaults to on when unset; an explicit '0' stays off.
- Migration 14: Muse type gets `mcp_enabled = 1`, `mcp_page_control = 1`; `migrate()` runs `ensureColumns` before migrations from 13 on (user_version drift from other branches).
- Renderer: `IntroScreen` + `src/renderer/src/assets/intro.svg`, shown when no tab is open during the first launch only (`takeFirstLaunch`, localStorage `tabby.introSeen`).
- FilterPanel: optional `icon` per option; account type filter chips and active type chips (Sidebar, AccountsScreen) show `TypeIcon` before the name.
- Icon color: `account_types.icon_bg` (migration 15), `setAccountTypeIconBg` IPC (`validateIconBg`, `#rrggbb` lower-cased), Teams/Fluent-style tile in `TypeIcon` (CSS vars `--tile-light-*`/`--tile-dark-*`, `.theme-sidebar` uses the dark pair), tones from `tileTones` in `icon-colors.ts` (contrast ≥ 4.5:1); custom color saves debounced 250 ms.
- Favicons: `fetchText` returns the final URL; when the home page redirects to another host, try the home host `/favicon.ico` first (Gmail); `pngFromIco` decodes PNG-in-ICO favicons directly. Migration 16 clears `auto_icon` once to refetch.

### Commits

#### Features

- 0322771 feat(main): turn on the MCP server and Muse AI access by default
- dd770d8 feat(ui): welcome screen on the first launch
- e207ab9 feat(ui): account type icon before the name in type chips
- 7e9ccc1 feat(ui): choose an icon background color for account types
- f95e88d feat(ui): darken light icon backgrounds so the stroke stays clear
- 68de7a2 feat(ui): teams-style icon tiles with a light tint and a dark stroke

#### Fixes

- 0c7d06b fix(main): use the home host favicon when the home page redirects away
- 03a5e3d fix(main): decode PNG favicons inside ICO files directly

## 0.36.0 — 2026-12-21

### Developer

- Migration 13 seeds Gmail, ChatGPT, Claude, Gemini and YouTube account types with home_url, color and sample ai_notes; skips a name already in use (case-insensitive), like migration 5.
- Tests: db migration 13 test; repository tests updated for 7 built-in types.
- Docs: decision row in docs/quyet-dinh.md, note in docs/huong-dan-ghi-chu-ai.md.

### Commits

#### Features

- f98cbbf feat(main): built-in Gmail, ChatGPT, Claude, Gemini and YouTube types

## 0.35.0 — 2026-12-21

### Developer

- Vault: data key wrapped either by Argon2id(PIN) (`mode: 'pin'`, old vaults without mode) or by Electron safeStorage/DPAPI (`mode: 'os'`); switching rewraps the DEK in one settings write, no re-encryption
- Security: `boot()` (fresh install → no-PIN vault when safeStorage is available; no-PIN vault → unlock with OS key or `osFailed`), `disablePin`, `enablePin`, `resetVault` (`clearAllSecrets`); lock/auto-lock/Windows lock are no-ops without a PIN; `verifyPin(null)` only without a PIN
- IPC: `vault:disablePin`, `vault:enablePin`, `vault:reset` (allowed while locked); `proxies:exportFile` accepts `null`; `VaultStatus.pinEnabled`, `canDisablePin`, state `osFailed`
- UI: use-PIN switch in Security settings, lock icon and Ctrl+K "Khóa app" hidden without a PIN, proxy export confirm-only, `VaultErrorScreen`
- E2e: `scripts/e2e/pin-tuy-chon.mjs`; PIN-based e2e set `TABBY_E2E_FORCE_PIN=1`; Linux e2e uses `TABBY_E2E_PLAIN_OS_KEY=1` + `--password-store=basic` (dev builds only)

### Commits

#### Features

- 7937f44 feat(vault): allow wrapping the data key with Windows instead of the PIN
- 478ba37 feat(main): optional PIN with the data key held by Windows
- 99400f3 feat(ui): use-PIN switch in Security settings

## 0.34.0 — 2026-12-21

### Developer

- Add migration 12: proxies table (unique protocol+host+port+username) and accounts.proxy_id (ON DELETE SET NULL)
- Add ProxyStore (vault-encrypted passwords, import preview/commit with 10-minute token), ProxyManager (session.setProxy fixed_servers without direct fallback, scoped proxy login, WebRTC disable_non_proxied_udp), proxy checker via net.request and proxy error data: page
- Add proxies IPC channels and proxies:changed event; accountsUpdateMany accepts proxyId and re-applies tabs
- Add ProxiesScreen, ProxyDialog, ProxyImportDialog, ProxyExportDialog, ProxyFilterSearch; Proxy column and filter group in AccountsScreen; proxy field in AccountForm and BulkEditDialog
- Add e2e scripts/e2e/proxy-dot-1.mjs (fake authenticated HTTP proxy, fail-closed check) and screenshots in docs/screenshots/proxy/

### Commits

#### Features

- 4fa86f9 feat(proxy): per-account proxy store, session rules and checks
- d18ad62 feat(ui): add proxy manager screen, proxy column and filter

## 0.33.0 — 2026-12-21

### Developer

- page-control: ElementQuery (text without case/accents, role, CSS selector), find, waitForElement (500 ms poll), waitForLoad, media src and link href in elements, withTimeout
- New MCP tools find_element, wait_for_element, run_actions (≤ 20 steps, stops at first failure); click/type/press/scroll return a small JPEG screenshot (screenshot: false to skip)
- Hidden-tab capture via capturePage(undefined, { stayHidden, stayAwake }) with a 5 s limit; screenshots are JPEG; TabHiddenError removed; TabManager.touch keeps AI-used tabs awake
- open_account_tab (background, wait, ai_notes) and navigate_tab wait for load; MCP server sends usage instructions (newMcpServer, MCP_INSTRUCTIONS)
- Migration 11 adds account_types.ai_notes (also in REQUIRED_COLUMNS); IPC accountTypes:setAiNotes; PR #54 must move muse_usage to migration 12
- Renderer: CodeBlock and Tabs components, McpSettings split into McpSettings/McpScope, McpScreen with 3 tabs; mcpSnippets now bridge-only for claudeCode (--scope user), claudeDesktop, codex, grok
- Plan docs/plans/ai-dieu-khien-dot-1.md, guide docs/huong-dan-ghi-chu-ai.md, screenshots docs/screenshots/mcp-tabs/

### Commits

#### Features

- 4518519 feat(mcp): find and wait for elements, capture hidden tabs
- 4f220b8 feat(mcp): store per-type notes for AI
- b25ae51 feat(mcp): screenshots after actions, find/wait elements, batch actions
- bbdb4ac feat(mcp): notes for AI in settings, usage instructions, user-scope command
- e0e99fe feat(ui): split MCP settings into tabs with copyable code blocks per agent

## 0.32.2 — 2026-12-21

Release: urgent

### Developer

- google-signin.ts (U2): Firefox User-Agent on accounts.google.com, drop Sec-CH-UA* headers, CDP setUserAgentOverride without metadata + script removing navigator.userAgentData, reset on leave even if the debugger is still held
- Popups that open straight on the sign-in page get the override and one reload

### Commits

#### Fixes

- 5070e3b fix(partition): present as Firefox on the Google sign-in page (U2)

## 0.32.1 — 2026-12-21

Release: urgent

### Developer

- Add `ensureColumns` in `src/main/db.ts`, run after `migrate` on every open: adds `account_types.mcp_page_control` when missing. The owner's DB was at user_version 10 from a local build of `feat/ql-tai-khoan-4` (its migration 10 = `muse_usage`), so main's migration 10 was skipped
- PR #54 must renumber its migration to 11 and use `CREATE TABLE IF NOT EXISTS` (noted in `docs/to-do.md`)

### Commits

#### Fixes

- 7164bda fix(db): add page control column when the migration number was taken

## 0.32.0 — 2026-12-21

### Developer

- Add page control over CDP per tab (`src/main/page-control.ts`): elements snapshot in isolated world 1002, trusted `Input.*` click/type/key/wheel, `DOM.setFileInputFiles` upload limited to the downloads dir via realpath
- Add `src/main/debugger-lease.ts` (ref-counted `webContents.debugger`); `google-signin.ts` now uses it
- MCP: 9 new tools (`get_page_elements`, `click_element`, `type_text`, `press_key`, `scroll_page`, `wait_for_text`, `upload_file`, `list_downloads`, `wait_for_download`); page tools need the new type switch
- DB migration 10: `account_types.mcp_page_control` (default 0); IPC `accountTypes:setPageControl`, `Repository.setAccountTypePageControl`
- e2e `scripts/e2e/muse-dot-1-page-control.mjs` (22 checks, hidden and zoomed tabs) and screenshots `docs/screenshots/muse-dot-1/`; guide `docs/huong-dan-muse-ai.md`; plan `docs/plans/muse-dot-1.md`
- Later: "AI is acting" marker on the tab, iframes, drag and drop (`docs/to-do.md`)

### Commits

#### Features

- 4682258 feat(mcp): let AI act on page in one tab through the debugger
- 201458d feat(ui): add page control switch to MCP settings
- 5516527 feat(db): add per-type page control switch

## 0.31.1 — 2026-12-21

Release: urgent

### Developer

- New src/main/google-signin.ts (Claude-only): on accounts.google.com, Sec-CH-UA / Sec-CH-UA-Full-Version-List rewritten to Google Chrome brands via session.webRequest.onBeforeSendHeaders, and navigator.userAgentData via CDP Emulation.setUserAgentOverride (attached on did-start-navigation to the sign-in page, detached when the main frame leaves it); also applied to popups. Documented as the only exception to the no-fingerprint-spoofing rule

### Commits

#### Fixes

- f364ed0 fix(partition): present as Google Chrome on the Google sign-in page so Google allows sign-in

## 0.31.0 — 2026-12-21

### Developer

- PageStrip: auxclick (button 1) closes non-home pages, mousedown button 1 prevented (no autoscroll); non-passive wheel listener maps vertical delta to scrollLeft unless Ctrl/Meta; active tab scrollIntoView
- Zoom: src/main/zoom.ts (Chrome steps, host key, ZoomStore in settings key `pageZoom`); TabManager handles `zoom-changed` (Ctrl+wheel) and applies the stored level on did-navigate and to open pages of the same host; Ctrl+=/−/0 caught in before-input-event of page views and the app window (stops Electron's default menu from zooming the app UI); IPC `tabs:zoom`; TabState.zoom; AddressBar zoom button

### Commits

#### Features

- cbd518e feat(ui): middle-click closes a page, mouse wheel scrolls the page strip sideways
- 6209bd9 feat(tabs): zoom pages with Ctrl + wheel and Ctrl + =/−/0, remembered per site

## 0.30.0 — 2026-12-21

### Developer

- filterCookiesBySites / siteOfPageUrl / validateCookieSites in shared/cookies.ts; cookies:exportText|exportFile take `sites: string[] | null` (null = all cookies, max 50 domains)

### Commits

#### Features

- 0345534 feat(ui): pick the cookies of one or more open pages from an overlay list

## 0.29.0 — 2026-12-21

### Developer

- shared/cookies.ts: CookieRecord validation, JSON / Netscape import parser (max 5000 cookies, 2 MB), Netscape export; cookieSiteOf/belongsToSite/toCookieJson/toCookieHeader moved here
- main/cookies.ts: createCookieEditor (list/save/remove/importRecords/exportText) on the account partition
- New IPC: cookies:list|save|remove|importText|importFile|exportText|exportFile, all inputs validated; MCP still has no cookie tool
- Column widths in localStorage `tabby.accountsColumnWidths.v1` (48–800 px)

### Commits

#### Features

- da65d9c feat(ui): short account id, type icons, sortable and resizable table headers
- 8523fca feat(ipc): view, edit, import and export account cookies from its tab

## 0.28.0 — 2026-12-21

### Developer

- New FilterPanel component: groups with a title and aria-pressed chips; used by Sidebar and AccountsScreen
- accountColumns:get/set no longer take a typeId; one settings key `accountColumns` (old `accountColumns.<id>` keys ignored)
- New column key `type`; columnAppliesTo(key, typeId) decides the "Không có" cell (all columns apply to all types for now)
- filterAccounts takes a set of type ids; RowContext gains typeNameFor and appliesTo
- accounts-view-state: work state in localStorage key `tabby.accountsView.v1`, selection in memory only

### Commits

#### Features

- 3cc1362 feat(accounts): add a type column and keep one shared column set for the table
- e2ea704 feat(accounts): filter by account type, remember the screen's work state, add a grouped chip filter panel
- 201291d feat(ui): grouped chip filters, one-table account manager that remembers its state, sidebar click leaves the manager

## 0.27.0 — 2026-12-20

### Developer

- resolveAddressInput turns non-address text into a Google search URL (IPC only; MCP keeps validateNavUrl)
- Per-account page_history table (migration 9, ON DELETE CASCADE, max 1000 rows per account) fed by did-navigate / title updates
- Google suggestions fetched through the account session (session.fetch), 2.5 s timeout, max 6
- New IPC: tabs:suggest, tabs:openPageInput, tabs:pasteAndGo (clipboard read in main); shortcut 'address' (Ctrl+L, F6, Alt+D)
- The web page is hidden while the suggestion list or the context menu is open, since the page view draws above the app UI

### Commits

#### Features

- fb7df9b feat(ui): search Google when address bar text is not an address
- 4f2bc98 feat(main): address bar history, Google suggestions, open in new page and paste and go
- 4cebf2b feat(ui): make the address bar work like Chrome (suggestions, padlock, Alt+Enter, paste and go)

## 0.26.0 — 2026-12-20

### Developer

- AddressBar form is noValidate so the browser no longer blocks scheme-less input in the type=url field
- Add tabs:openBackground IPC (TabManager.ensureRunning) and api.openTabInBackground; account manager rows get onTurnOn

### Commits

#### Fixes

- 7e8703f fix(ui): let page address bar accept scheme-less URLs; add turn on and go to in account manager

## 0.25.0 — 2026-12-20

### Developer

- Add settings footer slot below the scrollable settings content; sections portal their save button into it with SettingsFooter (button uses the form attribute)
- TabSettings save button moved to the footer; footer is hidden when the section puts nothing in it

### Commits

#### Features

- 7434314 feat(ui): pin the settings save button in a fixed footer

## 0.24.0 — 2026-12-20

### Developer

- Dialog renders a fixed header (title + close button), a scrollable body and a fixed footer; new props footer, onSubmit, noValidate, bodyClassName
- Move AccountForm, AccountTypeForm, BulkEditDialog, ConfirmDialog, UpdateDialog, WhatsNewDialog buttons into the Dialog footer
- Header/footer borders appear only while body content is hidden on that side

### Commits

#### Features

- 4219c85 feat(ui): split dialogs into fixed header, scrollable body and fixed footer

## 0.23.0 — 2026-12-20

### Developer

- `LockOverlay` (`src/main/lock-overlay.ts`): a transparent `WebContentsView` loading the renderer at `#lock`, added on top of the window on lock (above tab views, re-raised when a tab view is added while locked), follows window size, keeps focus while the window is focused; removed on unlock
- Renderer: `LockOverlayApp` renders the shared `LockScreen` over `.lock-dim`; `App` keeps the unlocked UI in the `pin` state and only shows the full lock screen for `setup`/`locked`
- Blur kept behind `BLUR_BEHIND_LOCK = false` (`src/shared/lock-options.ts`); `LockSnapshotStore` and `LockBackdrop` unchanged
- e2e `gd2-dot1-vault` and `gd2-dot2-pin` find the lock overlay page (`lockOverlayPage`, `overlayOnTop`, `waitUnlocked` in helpers); not run on Windows yet
- Written by Claude; the `## User` section was written by Claude, not ChatGPT

### Commits

#### Features

- 94c28e4 feat(main): show the PIN dialog over the running app when locked

## 0.22.0 — 2026-12-20

### Developer

- `src/main/cookies.ts`: `cookieSiteOf`, `belongsToSite`, `toCookieJson` (Cookie-Editor format), `toCookieHeader`, `createCookieReader` over the account partition; cookie values never reach the renderer
- IPC `accounts:cookieCounts` (typeId → `Record<accountId, count>`) and `accounts:copyCookies` (main writes the clipboard, no PIN and no auto-clear per the owner); new column key `cookies` (shown by default), `RowContext.cookiesFor`
- Written entirely by Claude at the owner's request (no DeepSeek); the `## User` section was written by Claude, not ChatGPT

### Commits

#### Features

- e603e51 feat(main): count and copy account cookies from the account manager
- 980e72d feat(ui): show cookie counts and copy cookies in the account manager

## 0.21.0 — 2026-12-20

### Developer

- `Repository.updateAccounts(ids, BulkAccountPatch)` in one transaction (skips deleted ids, `NotFoundError` with no change for an unknown `typeId`, moved accounts go to the end of the new type); IPC `accounts:updateMany` returns a count and calls `lifecycle.accountChanged` per account
- Table columns per type in `settings` key `accountColumns.<typeId>` (`src/main/account-columns.ts`, IPC `accountColumns:get/set`); unknown keys dropped, defaults in `src/shared/account-columns.ts`
- New renderer pieces: `accounts-table.ts` (filter, sort, range select), `AccountsTable` (virtualized, 36 px rows), `ColumnPicker`, `BulkEditDialog`, `AccountsScreen`, `ActivityBar` (`MAX_ICONS_PER_GROUP = 5`); sidebar footer keeps only the RAM line
- e2e `gd2-dot3-trash` and `gd2-dot6-downloads` click the feature column instead of the sidebar footer (not run on Windows yet)
- Written entirely by Claude at the owner's request (no DeepSeek); the `## User` section was written by Claude, not ChatGPT

### Commits

#### Features

- 524d94e feat(main): edit many accounts at once and remember table columns per type
- 3fcec9e feat(ui): add filtering, sorting and range selection for the accounts table
- d10371c feat(ui): add the virtualized accounts table
- 1c7f717 feat(ui): add the column picker and bulk edit dialog
- 5d02259 feat(ui): add the accounts management screen
- 191576b feat(ui): add the feature column on the left
- fa6d3d3 feat(ui): wire the account manager and feature column into the app

## 0.20.0 — 2026-12-19

### Developer

- Remove `TabBar` (sidebar "open tabs" list); `Sidebar` gets `tabStatusFor` and `onCloseTab`, in-memory status/type filters AND-combined with the text filter, chips and a filter menu (`menuitemcheckbox`)
- Account rows: running dot, hollow dot for sleeping/unloaded, pin for always-on; "Đóng tab" in the row menu when a tab is open
- e2e `gd1-dot3-isolation` and `gd1-dot5-metrics` now use sidebar rows instead of the removed tab list
- Written entirely by Claude at the owner's request (no DeepSeek); the `## User` section was written by Claude, not ChatGPT

### Commits

#### Features

- b726d89 feat(ui): replace the open tabs list with sidebar filters

## 0.19.0 — 2026-12-19

### Developer

- `TabState.pages` (home page first, `home: true`) and `activePageId`; `url/title/loading/canGoBack/canGoForward` of `TabState` mirror the active page, so MCP, RAM metrics and sleep/discard stay per account
- `setWindowOpenHandler`: `foreground-tab`/`background-tab` dispositions (target=_blank, unsized `window.open`) become pages in the same partition (background-tab does not switch); `new-window` (sized popups, OAuth) stays a child window; child popups opening new-tab links also add pages
- Max 10 pages per account; beyond that the link loads in the active page
- Sleep freezes all pages; discard closes all pages but keeps their URLs, the active page reloads on reopen and others load when activated
- New IPC `tabs:openHomePage`, `tabs:activatePage`, `tabs:closePage` (closing the home page is rejected)
- `PageStrip.tsx` body and the read-only home address in `AddressBar.tsx` written by DeepSeek (`deepseek-flash` via `scripts/ds-task.mjs`, 1 call); main, IPC, types, CSS, i18n, App wiring and tests by Claude
- New real-app check `scripts/e2e/ui-dot-4-pages.mjs` (22 checks); screenshots in `docs/screenshots/ui-dot-4/`
- The `## User` section of this release was written by Claude, not ChatGPT
- Review note: with 10 pages the last tab is clipped at the right edge of the strip

### Commits

#### Features

- 6768b29 feat(tabs): open new-tab links as pages of the same account
- 11afadd feat(ui): show pages of an account as tabs and lock the home page address

## 0.18.0 — 2026-12-19

### Developer

- Migration 8: `account_types.icon` (`lucide:<name>` or 64×64 PNG data URL) and `auto_icon`; `color` kept but no longer shown
- Main: favicon fetch from the home page via an in-memory session (public http(s) only, redirects re-checked, 512 KB image / 1 MB HTML, 8 s), plus `page-favicon-updated` from open tabs; images re-encoded to 64×64 PNG
- ICO favicons and uploads are decoded through a temporary file with `nativeImage.createFromPath`, because `createFromBuffer` cannot read ICO
- New IPC `accountTypes:setIcon` (validated by `validateTypeIcon`, no SVG) and `accountTypes:pickIcon` (native file dialog, PNG/JPG/ICO ≤ 512 KB)
- Lucide loaded lazily from the `lucide` devDependency and rendered as React elements (`lucide.tsx`), no raw SVG
- `TypeIcon.tsx`, `IconPicker.tsx` and `AccountTypeForm.tsx` bodies written by DeepSeek (`deepseek-flash` via `scripts/ds-task.mjs`); data, main, IPC, Lucide loader, CSS, wiring and tests by Claude
- Review note: Lucide result buttons in `IconPicker` stay clickable while an icon is saving

### Commits

#### Features

- 5e94cad feat(security): fetch account type favicons safely and accept custom icons
- 3faa4a5 feat(ui): plan UI batch 3 with Lucide loader, tests and icon wiring
- 4578141 feat(ui): show account type icons instead of colours
- d15aba7 feat(ui): pick a Lucide icon or upload one for an account type
- 5260277 feat(ui): edit account type icons in the type dialog

#### Fixes

- 2875d97 fix(security): decode ICO favicons through a temporary file

## 0.17.0 — 2026-12-19

### Developer

- `LockScreen`: in `locked` and `pin` modes the PIN unlocks via `PinInput.onComplete` with no submit button; PIN setup and 3-username unlock keep their buttons; inputs disabled while busy or waiting
- `LockScreen` takes an optional `backdrop`; new `LockBackdrop` draws the app-shell snapshot full-size and the visible page at its bounds, blurred, behind the dialog
- Main: `LockSnapshotStore` (`src/main/lock-snapshot.ts`) captures renderer and `TabManager.visiblePage()` at 1/4 size, JPEG 60, in memory only, max 300 ms before hiding the page; cleared on unlock; new IPC `vault:lockSnapshot` returns null when unlocked
- Updates section: buttons use `btn btn-primary`, spacing between rows, "Check for updates" disabled while downloading
- `LockScreen.tsx` and `LockBackdrop.tsx` bodies written by DeepSeek (`deepseek-flash` via `scripts/ds-task.mjs`); tests, main, IPC, CSS and wiring by Claude
- e2e `gd2-dot1-vault` (26/26) and `gd2-dot2-pin` (21/21) pass on Windows; screenshots in `docs/screenshots/ui-dot-2/`

### Commits

#### Features

- ad5cc91 feat(security): capture a small in-memory snapshot to blur behind the lock
- 3d2a932 feat(ui): plan UI batch 2 with tests, backdrop wiring and Updates fixes
- 176be44 feat(ui): unlock as soon as six digits are entered
- d39f0d0 feat(ui): blur a snapshot of the app behind the lock screen

## 0.16.0 — 2026-12-19

### Developer

- `accountDisplayName` prefixes the ID with `#`; download file names and the CSV `accountId` column keep the bare number
- New IPC `updates:check` (`checkForUpdates(): Promise<UpdateState>`) and `app:version` (`getAppVersion(): Promise<string>`), validated in `ipc.ts` and exposed in preload
- New `UpdateSettings` component as the sixth Settings section (`'updates'`), reusing the `update.*` strings plus new `updates.*` keys in vi/en
- `SettingsIcon` is now an 8-tooth gear; removed the CSS rule that hid `.status-dot` on hover/focus
- `UpdateSettings.tsx` body and the gear path written by DeepSeek (`deepseek-flash` via `scripts/ds-task.mjs`); tests, IPC and wiring by Claude
- Screenshots in `docs/screenshots/ui-dot-1/` (vi and en)

### Commits

#### Features

- 2bcc8b0 feat(ui): show account IDs with a leading # and add on-demand update check IPC
- bd6090a feat(ui): wire the Updates section and keep the status dot on hover
- e642a41 feat(ui): add an Updates section to Settings
- cc32ece feat(ui): use a gear for the settings icon

## 0.15.0 — 2026-12-19

### Developer

- Vault: the 6-digit PIN wraps the data key (Argon2id); add `canAttempt`, `recordFailure`, `resetFailures` so the 3-username path shares the persisted retry counter
- Security: drop `setPin`, `clearPin`, `unlockWithPin`, `pinSet`, `attemptsLeft`; `lock()` always keeps the key (state `pin`); `unlock()` verifies the PIN when temporarily locked; add `changePin`; delete legacy `pin.enc` on start
- IPC: remove `vault:setPin`, `vault:clearPin`, `vault:unlockPin`; rename `vault:changePassword` to `vault:changePin`; validation `validatePin`, `validatePinAttempt`, `isPin` replace the master-password helpers
- Renderer: shared `PinInput` (6 boxes, paste, backspace, arrows) used by `LockScreen` and the 3-step change flow in `SecurityScreen`; new i18n keys vi/en
- e2e `gd2-dot1-vault.mjs` (25/25) and `gd2-dot2-pin.mjs` (21/21) rewritten for the PIN-only flow; `helpers.mjs` gains `typePin`, `E2E_PIN`

### Commits

#### Features

- 22cfcff feat: make the 6-digit PIN the only app password

## 0.14.2 — 2026-12-19

### Developer

- Record the decision that the 6-digit PIN is the only app password (no separate master password) in `docs/quyet-dinh.md`, `docs/ke-hoach.md` section 5 and `CLAUDE.md`
- Specify one shared PIN dialog for entering, setting and changing the PIN: lock icon, title, "6 digits" hint, six digit boxes, one primary button, no cancel button
- Add a to-do item for the code change: merge master password and PIN, migrate the wrapped data key, build the shared PIN dialog

## 0.14.1 — 2026-12-19

### Developer

- `AuditLog.prune()` deletes `mcp_audit` rows older than 90 days; run at startup and daily (`AUDIT_PRUNE_INTERVAL_MS`); MCP screen shows the retention note
- Add `docs/huong-dan-thu-gd2.md` (owner test guide) and `docs/ra-soat-gd2.md` (phase 2 security review and remaining risks)

### Commits

#### Features

- 7b63068 feat(mcp): keep the MCP audit log for 90 days

## 0.14.0 — 2026-12-19

### Developer

- Add `src/main/downloads.ts` (DownloadManager): `will-download` per account session, save path `Downloads\Tabby\<accountId>_<sanitized name>` with ` (n)` suffix, dangerous-extension flag, progress publish throttled to 500 ms
- Migration 7: `downloads` table (keeps newest 200 rows, stores only the host of the download URL); downloads left running at quit become `interrupted`
- IPC `downloads:list|pause|resume|cancel|open|showInFolder|remove|clear` + event `downloads:changed`; `open` requires `confirmed` for executables (`ConfirmRequiredError`)
- Renderer: `DownloadsDialog`, `useDownloads`, `formatBytes`, sidebar footer button with active count, Ctrl+K command
- E2E `scripts/e2e/gd2-dot6-downloads.mjs` (`TABBY_E2E_DOWNLOADS_DIR` only when not packaged)
- Batch 6 scope reduced by owner to downloads only; notifications, unread counts and per-account permission prompts deferred (`docs/to-do.md`)

### Commits

#### Features

- a8bd315 feat(main): save downloads to the Tabby folder with a shared download list
- c3ba3c6 feat(ui): add downloads dialog and sidebar button

## 0.13.1 — 2026-12-19

### Developer

- Postpone phase 2 batch 5 (grid view) at the owner's request; record the decision and keep the unfinished main-process work as docs/plans/wip/gd2-dot5-grid-wip.patch (apply with git apply).

## 0.13.0 — 2026-12-19

### Developer

- Add TabState.status (active/running/sleeping/unloaded); TabManager gains sleep/wake/unload/reloadInBackground/openInBackground/ensureRunning/usage and keeps unloaded tabs in the list with their last URL/title.
- Sleep freezes the page via webContents.debugger Page.setWebLifecycleState (src/main/freeze.ts), muted, after HeapProfiler.collectGarbage; MCP reads wake sleeping tabs and throw TabUnloadedError on unloaded ones.
- New src/main/lifecycle.ts: pure planLifecycle (idle sleep/close, RAM cap with 90% target, always-on rotation queue, refill under 80%) run every 30 s by TabLifecycle; always-on accounts open staggered on unlock.
- Migration 6: accounts.always_on, sleep_after, close_after; Repository.setAccountLifecycle; settings keys tabs.sleepAfterMinutes/closeAfterMinutes/ramCapPercent/rotationMinutes.
- IPC tabs:lifecycleGet, tabs:lifecycleSet, accounts:setLifecycle with validateTabLifecycleSettings / validateAccountLifecyclePatch; MetricsSample gains ramCapKB and rotating.
- UI: Settings section "Tab và RAM" (TabSettings), lifecycle fields in AccountForm, TabBar status text and pin icon, MetricsPanel counts by state; sidebar green dot only for running tabs.
- E2E scripts/e2e/gd2-dot4-lifecycle.mjs (Playwright, TABBY_E2E_MINUTE_MS/TICK_MS/TOTAL_MB honoured only when unpackaged) and scripts/e2e/gd2-dot4-freeze.mjs (plain Electron, because Playwright forces pages visible so Chromium never freezes them).

### Commits

#### Features

- 1183cf5 feat(tabs): sleep, unload, RAM cap, always-on and rotation

## 0.12.0 — 2026-12-19

### Developer

- Repository: trash listing, bulk soft delete, restore (type comes back with the accounts deleted together), purge and empty trash returning uids, reorder accounts/types; shared `accountMatches` (id, label, username, notes, tags)
- IPC: new channels validated with `validateIdList`; purge channels wipe partition data via `createPartitionCleaner` and return only a count; startup sweep removes orphan `Partitions/acc-<uid>` folders
- Sidebar: flat windowed list (fixed 30 px rows), filter input, multi-select, HTML5 drag-and-drop and Alt+arrow reordering; selection bar in App
- TrashDialog modal; CommandPalette "select all results" item and Trash command; ConfirmDialog takes `confirmLabel`
- E2E `scripts/e2e/gd2-dot3-trash.mjs` (1000 accounts, scroll frame timing, purge removes partition folder)

### Commits

#### Features

- c16aa35 feat(db): trash, bulk delete/restore, purge, reorder and note/tag search
- a74681d feat(ui): trash dialog, multi-select, drag-and-drop and a windowed account list

## 0.11.6 — 2026-12-19

### Developer

- SettingsScreen is now a modal `<dialog class="settings-dialog">` (header with close button, Esc and backdrop click close); App drops the 'settings' view and hides the tab page while it is open
- Input borders use --color-border-strong (>= 3:1); add --sidebar-danger and --radius-xs tokens (DESIGN.md updated)
- i18n: settings.close, confirm.deleteType plural forms (_zero/_one/_other), curly quotes
- spellCheck/autoComplete off on username, 2FA, tags, URL and address inputs; overscroll-behavior contain on dialogs; text-wrap balance on headings
- Record decision "settings as modal" in docs/quyet-dinh.md; update tabby-ui skill and docs/screenshots/ui-audit (UI-5)

### Commits

#### Features

- 783a43d feat(ui): open settings as a modal dialog
- a90c05a feat(ui): polish contrast, copy and inputs after review (UI-5)

## 0.11.5 — 2026-12-19

### Developer

- Add SettingsScreen with left section nav; App view state 'tabs' | 'settings' replaces the temporary settings popover; palette commands open settings sections
- Restyle dialogs, forms, lock screen, Security, MCP and Metrics screens with Graphite tokens and shared classes; drop legacy CSS blocks
- i18n: settings.title, settings.general, settings.nav; remove sidebar.settings
- Screenshots in docs/screenshots/ui-4b/ (UI-4b)

### Commits

#### Features

- f9fa671 feat(ui): settings page, dialogs and lock screen in Graphite style (UI-4b)

## 0.11.4 — 2026-12-19

### Developer

- UI wave UI-4a: Sidebar (dark .theme-sidebar, tree with nav-row, hover actions, outside-click/Esc closes menus), TabBar now a vertical tablist in the sidebar, AddressBar + CredentialBar in one toolbar, sidebar footer (RAM via formatMemory, lock, settings popover with MCP/RAM/Security/language), empty state
- New CommandPalette (Ctrl+K): combobox + listbox, open tabs and commands when empty, debounced searchAccounts, accent-insensitive command filter, arrow keys/Enter/Esc
- Ctrl+K from inside a tab page: before-input-event in src/main/index.ts (isPaletteShortcut in src/main/shortcuts.ts) sends IPC_EVENTS.shortcut; AppApi.onShortcut in preload/ipc-contract
- Inline sidebar search removed (replaced by the palette); app.title is now "Tabby"; old sidebar/tab/address CSS removed
- Tests updated (App, Sidebar, TabBar) and added (CommandPalette, shortcuts, formatMemory); e2e scripts open Settings before MCP/RAM/Security; ui-audit adds the settings menu state; screenshots in docs/screenshots/ui-4a/

### Commits

#### Features

- 59c21c1 feat(ui): rebuild main screen with dark sidebar, vertical tabs and Ctrl+K

## 0.11.3 — 2026-12-19

### Developer

- UI wave UI-3: design system "Than chì". New tokens in `:root` of styles.css (content, accent, status, sidebar, overlay/shadow, type scale, sizes, focus, motion); every colour literal outside `:root` replaced by a token
- Shared component classes: .btn (+ primary/danger/ghost/icon/sm, aria-busy), .field/.input, .check, .menu-list/.menu-item, .table, .notice, .empty-state, .spinner, .kbd, .nav-row/.nav-heading, .palette (Ctrl+K); .theme-sidebar remaps tokens for dark areas
- Add scripts/checks/styles.test.ts (no colour literal outside :root, no undeclared token)
- Add DESIGN.md and component gallery docs/design/ui-3/gallery.html (+ gallery.png); tabby-ui skill sections 1-3 rewritten; CLAUDE.md, plan, to-do updated

### Commits

#### Features

- 74a2c88 feat(ui): add Graphite design system tokens and shared components

## 0.11.2 — 2026-12-19

### Developer

- UI wave UI-2: three static design directions (A Fluent light, B Graphite, C Paper and ink) in docs/design/ui-2/ (HTML mockups + screenshots + README) for the owner to choose
- Add PRODUCT.md (product facts for the design skills, Impeccable schema)
- Owner decision 2026-12-19: direction B "Graphite" with vertical tabs plus the Ctrl+K quick search from C, confirmed on combined mockups Chot-Main/Chot-CtrlK (quyet-dinh, plan, README, PRODUCT.md, to-do)

## 0.11.1 — 2026-12-19

### Developer

- UI wave UI-1 (audit): add scripts/e2e/ui-audit.mjs (Playwright + Xvfb, captures 15 states x vi/en x 1280x860/900x600 with the X screen so tab pages are included) and the before-redesign screenshots in docs/screenshots/ui-audit/
- Add docs/ra-soat-ui.md: findings by screen with severity and priorities for the redesign
- Owner decisions 2026-12-19: full redesign before phase 2 wave 3; plan rewritten as UI-1..UI-5 (docs/plans/ui-ux-ke-hoach.md, quyet-dinh, ke-hoach, to-do)
- .claude/skills/README.md: note Impeccable's call to impeccable.style and the hooks reminder

## 0.11.0 — 2026-12-19

### Developer

- release.yml: tag every version, but build and publish a GitHub Release only for a minor/major bump over the latest published Release, a patch whose CHANGELOG entry has `Release: urgent`, or a manual workflow_dispatch run
- Fragment front matter accepts `release: true|false`; `npm run release` writes `Release: urgent` into the CHANGELOG entry
- New `npm run release:should-publish` (scripts/release/lib/publish.ts) and `release:notes -- <v> --since <v>` merging notes of all versions since the last Release
- src/shared/release-notes.ts: `collectNotes` and shared `NO_USER_CHANGES`; WhatsNewStore merges notes since the last version shown
- Docs: release-conventions §1/§4/§5/§6, changes/README, quy-dinh-git, quyet-dinh, ke-hoach

## 0.10.2 — 2026-12-19

### Developer

- Add docs/plans/ui-ux-ke-hoach.md: plan to apply the owner's UI/UX guidelines (adaptation to desktop, quick audit, waves UI-1..UI-4, done criteria, open questions)
- Vendor four external UI skills into .claude/skills (frontend-design, ui-ux-pro-max, impeccable, web-design-guidelines); sources, pinned commits and licenses in .claude/skills/README.md
- Exclude vendored skills from Prettier and ESLint; keep *.cmd files CRLF via .gitattributes
- tabby-ui skill: add section on the supporting skills and precedence

## 0.10.1 — 2026-12-19

### Developer

- Add the project UI skill `.claude/skills/tabby-ui/SKILL.md` (Windows 11 style, tokens, component patterns, vi/en copy, accessibility, screenshot self-check) and link it from CLAUDE.md and docs/chien-luoc-ai.md (DeepSeek UI tasks read it).
- Declare design tokens (`--color-*`, `--space-*`, `--radius-*`, `--font-size-*`, `--focus-ring`) in `:root` of `styles.css`; values match the current colors, so nothing changes visually yet.
- `docs/to-do.md`: the three top-priority items are done.

## 0.10.0 — 2026-12-19

### Developer

- `validateMasterPassword` now requires exactly 6 ASCII digits (`MASTER_PASSWORD_DIGITS`, `isMasterPassword`); unlock attempts keep the old length-only check so existing vaults still open.
- Vault retry policy: `retryDelayAfter(n)` = 60 s after 5 consecutive failures, 300 s after every further 5; counter and deadline persisted in settings (`vault.failures`, `vault.blockedUntil`), deadline clamped to now + 5 min if the clock moves back.
- LockScreen/SecurityScreen new-password fields: `inputMode="numeric"`, `maxLength={6}`; i18n texts updated. E2E master password is now `246813`; vault e2e waits up to 75 s.
- No Windows/DPAPI binding and no recovery code (owner decision 2026-12-19).

### Commits

#### Features

- 6924094 feat(security): six-digit master password with persisted retry delays

## 0.9.0 — 2026-12-19

### Developer

- Migration 5 seeds account types Facebook (`https://www.facebook.com/`, `#1877F2`) and Muse (`https://muse.ai/`, `#7C3AED`) after existing types, skipping a non-deleted type with the same name (case-insensitive).
- Repository/db tests and the isolation e2e use the built-in Facebook type.
- Docs: decisions for built-in types and the 6-digit master password (retry delay 1 min after 5 wrong, then 5 min per 5 wrong, persisted); `docs/to-do.md` updated.

### Commits

#### Features

- 24cd3bd feat(db): ship built-in Facebook and Muse account types

## 0.8.3 — 2026-12-19

### Developer

- Add `docs/to-do.md` with the owner's top-priority items (6-digit numeric master password, a UI skill, built-in Facebook and Muse account types) and the pending queue; link it from CLAUDE.md.

## 0.8.2 — 2026-12-19

### Developer

- Main process bundles every runtime library (`build.externalizeDeps: false`); all packages moved to `devDependencies`, so the installer ships no `node_modules` (app.asar ~2.3 MB).
- `electronLanguages: [vi, en-US]` and `compression: maximum` in `electron-builder.yml`; targets stay full NSIS `.exe` + MSI x64 (owner rejected the nsis-web stub).
- CI package step also checks `Tabby-Setup-<version>.exe.blockmap`.

## 0.8.1 — 2026-12-19

### Developer

- Replace placeholder `build/icon.ico`/`icon.png` with the owner's swirl icon (transparent background, 16-256 px).

### Commits

#### Features

- 5e7e092 feat(build): use the owner's swirl icon for the app

## 0.8.0 — 2026-12-19

### Developer

- Rename AccManager/acc-manager to Tabby: productName, appId `vn.trantrong.tabby`, npm name, window title, MCP server name, bridge messages, docs; userData is now `%APPDATA%\Tabby` (no migration, app not released to anyone yet).
- electron-builder: x64 MSI target (`Tabby-<version>-x64.msi`, per-user), explicit NSIS artifactName, placeholder icon `build/icon.ico`, ASCII author/description (WiX code page 1252).
- release.yml: attach `tabby-<version>-source.zip` (git archive) and `CHECKSUMS.txt` (sha256 of all assets); notes explain Get-FileHash. CI now packages both installers on every PR.
- Updater: MSI installs (no `Uninstall Tabby.exe` next to the exe) get `available.manual`, and "download" opens the .msi URL instead of electron-updater.
- Fix flaky App.updates test (wait for the onUpdateState subscription).

### Commits

#### Features

- 93ae76e feat(build): rename the app to Tabby and add MSI, source zip and checksums to releases

#### Fixes

- 6e7dc65 fix(build): add an app icon and author so the MSI can be built
- f8a41e5 fix(build): keep MSI metadata in ASCII (WiX code page 1252)
- 4a6aaf9 fix(build): name the NSIS installer explicitly next to the MSI target

## 0.7.0 — 2026-12-18

### Developer

- DB migration 4: rebuild `accounts` with `INTEGER PRIMARY KEY AUTOINCREMENT` (IDs kept, `label` default '') so IDs are never reused after hard delete (needed for trash in batch 3).
- `label` optional in `NewAccount`, validation (`optionalLabel`), AccountForm and MCP `create_account`.
- `src/shared/account-name.ts` `accountDisplayName()` used in sidebar, tab bar, delete dialog, MCP settings, RAM CSV, MCP delete approval; MCP account results gain `name`.
- `searchAccounts` matches an exact account ID; e2e `gd1-dot3-isolation` close-tab selector updated.

### Commits

#### Features

- c90e78a feat(db): optional display name, accounts shown by never-reused ID

## 0.6.0 — 2026-12-18

### Developer

- Security: new `pin` state (DEK kept, `isUnlocked()` false so IPC gating and MCP `isLocked()` block); `lock()` uses it when a PIN is set, `hardLock()` drops the key; 5 combined PIN/username failures → hard lock.
- PIN stored as `pin.enc` (AES-256-GCM with the DEK, AAD `pin`), compared with `timingSafeEqual`; `pin.usernameUnlock` switch (default on), 3-name path needs ≥3 distinct saved usernames (trimmed, case-insensitive).
- `Vault.verify()` checks the master password without changing lock state, sharing the 5-tries/30 s throttle (`check()` refactor); setPin/clearPin require it.
- IPC `vault:unlockPin|unlockUsernames` (allowed while locked), `vault:setPin|clearPin|setUsernameUnlock`; `validatePin`, `validateUsernameAttempt`; `VaultStatus` adds `pinSet`, `usernameUnlock`, `usernameUnlockAvailable`, `attemptsLeft`.
- Renderer: LockScreen PIN/names/master modes, SecurityScreen PIN form and username toggle (bodies by DeepSeek flash, 2 calls, ~45k tokens); `vaultStatus()` test helper.
- e2e `scripts/e2e/gd2-dot2-pin.mjs` (19 checks); plan `docs/plans/gd2-dot-2.md`.

### Commits

#### Features

- c568717 feat(security): add temporary PIN lock with 3-username unlock

## 0.5.0 — 2026-12-18

### Developer

- Add `src/main/vault.ts`: Argon2id (hash-wasm, 64 MiB, 3 passes) wraps a random 32-byte data key; AES-256-GCM blobs `v1.<base64url>` with owner-bound AAD; 30 s delay from the 5th wrong try in a row
- Add `secrets.ts` (encrypted `password_enc`/`totp_enc` per account), `totp.ts` (RFC 6238), `clipboard.ts` (auto-clear after 30 s), `security.ts` (lock/unlock, idle auto-lock, lock on Windows lock-screen and suspend)
- DB migration 3: `accounts.notes`, `tags` (JSON), `password_enc`, `totp_enc`; `Account` gains `notes`, `tags`, `hasPassword`, `hasTotp`; SQLite `secure_delete` on
- IPC `vault:*`, `accounts:setSecrets|copy|totp`; every other channel throws `LockedError` while locked (`IPC_WHEN_LOCKED`); every MCP tool errors while locked (`ToolDeps.isLocked`)
- MCP token encrypted at rest (`mcp.tokenEnc`, migrated from the 0.4.x plaintext token); server starts after the first unlock; plaintext `mcp.token` for the stdio bridge only while running and unlocked
- Renderer: lock screen, credential bar, Security screen, account form fields (UI bodies by DeepSeek flash via `scripts/ds-task.mjs`)
- E2E `scripts/e2e/gd2-dot1-vault.mjs` (24 checks); older e2e pass the lock screen via `scripts/e2e/helpers.mjs` and run on Linux too

### Commits

#### Features

- c9c9b71 feat(security): add master password vault, encrypted secrets and app lock
- bbc4177 feat(security): finish master password UI, docs and e2e

## 0.4.1 — 2026-12-18

### Developer

- Hold the single-instance lock in the main app (`app.requestSingleInstanceLock`): a second launch on the same data directory quits at once and the existing window is restored and focused; the `--mcp-stdio` bridge does not take the lock
- Add scripts/e2e/gd1-dot9-single-instance.mjs (second instance exits, closing the main window also closes OAuth popups and quits)
- Add docs/huong-dan-thu-gd1.md (owner test guide with the phase 1 criteria status) and docs/ra-soat-gd1.md (final phase 1 review: fixes, checked areas, remaining risks)
- Link both from README.md and CLAUDE.md; update the project status

### Commits

#### Fixes

- b4e45bd fix(main): keep a single app instance per data directory

## 0.4.0 — 2026-12-18

### Developer

- Add the `--mcp-stdio` bridge (src/main/mcp/stdio-bridge.ts, stdio-main.ts): no window, Chromium session data in a temp dir, stdio JSON-RPC proxied to the running app's Streamable HTTP server on 127.0.0.1
- The bridge reads mcp.enabled, mcp.port and mcp.token read-only from data.db on each connect, follows a regenerated token, and never writes the token to stdout, stderr or logs
- Clear JSON-RPC errors (-32000) when there is no data yet, MCP is off, the app is not running, or the token is rejected; notifications get no reply
- On Windows the Electron main process sees stdin as ended, so the bridge reads fd 0 directly and exits when it closes; Electron's leading blank stdout line is skipped by MCP SDK clients
- McpStatus gains `bridge` ({ command, args }: the running exe, the app path in dev, --user-data-dir when set); the Claude Desktop snippet uses it instead of npx mcp-remote and no longer contains the token
- Add scripts/e2e/gd1-dot8-stdio.mjs (dev build or `--exe` packaged build): MCP off error, list and open a tab through the bridge, token regeneration, app closed error, no token in output

### Commits

#### Features

- 7276fd4 feat(mcp): add the --mcp-stdio bridge for Claude Desktop
- f6cf4e5 feat(ui): point the Claude Desktop snippet at the built-in bridge

## 0.3.0 — 2026-12-18

### Developer

- Add electron-updater: src/main/updates.ts UpdateController (no auto-download, download on consent, autoInstallOnAppQuit, quitAndInstall on "Khởi động lại ngay"); packaged app only, checks 10 s after start and every 6 hours; background check errors are logged, download errors shown with retry
- Add WhatsNewStore: shows the RELEASE_NOTES.md entry for app.getVersion() once per version (settings key whatsNew.lastShown); fresh installs only record the version, upgrades from pre-R3 versions show it
- New IPC channels updates:state/download/install, whatsNew:get/dismiss and event updates:changed; UpdateState and WhatsNew types; UpdatesApi in preload
- Move extractNotes to src/shared/release-notes.ts (shared by scripts/release and the app) with updateNotes (GitHub HTML/markdown to plain text), isNewerVersion, shouldShowWhatsNew
- Renderer: UpdateDialog, WhatsNewDialog, useUpdateState; notes render as text only; tabs are hidden while these dialogs are open; vi/en strings
- Repo made public so electron-updater can read GitHub Releases without a token
- Roadmap: installer, auto-publish and auto-update move from phase 4 into phase 1 (batches R1–R3); phase 4 keeps code signing

### Commits

#### Features

- d534fff feat(updates): check, download on consent and install updates with electron-updater
- afa0e72 feat(ui): add the update dialog and the What's New screen

#### Refactors

- d67ffbf refactor(release): share release notes parsing between scripts and app

## 0.2.0 — 2026-12-18

### Developer

- Add electron-builder 26 with electron-builder.yml: NSIS x64 per-user installer `Tabby-Setup-<version>.exe`, appId `vn.trantrong.tabby`, output in /release/, RELEASE_NOTES.md shipped as an extraResource for the R3 "Có gì mới" screen, GitHub publish config for electron-updater (app-update.yml)
- Add `npm run dist:win` to build the installer locally without publishing; renderer-only packages (react, i18next) are left out of app.asar because Vite already bundles them
- Add .github/workflows/release.yml on push to main: tag `v<version>` on the merge commit, build on windows-latest, publish the GitHub Release directly with `.exe`, `.blockmap` and `latest.yml`; body from `npm run release:notes`
- Release workflow is safe to re-run: it skips when the tag points at another commit or the release already has latest.yml, and otherwise rebuilds and overwrites assets without bumping the version
- Code signing uses the CSC_LINK and CSC_KEY_PASSWORD secrets when present; without them the build is unsigned and the run emits an "Unsigned build" warning
- Document post-merge publishing and build-failure handling in docs/conventions/release-conventions.md

## 0.1.0 — 2026-12-18

### Developer

- Add the fragment-based release process: `npm run release` (scripts/release/release.ts) bumps package.json and package-lock.json from origin/main by the highest fragment bump and prepends entries to CHANGELOG.md and RELEASE_NOTES.md; `--set-version` only for the first release
- Add `npm run release:check` (CI on every PR: version sync and X.Y.Z, higher than main, tag not taken, entries present, no pending fragments, release commit last) and `npm run release:notes -- <version>`
- Pure logic in scripts/release/lib with Vitest tests; git and file IO in scripts/release/git.ts; scripts run with tsx
- CI checks out the PR head with full history and runs release:check and release:notes on pull requests
- Merge PRs with a merge commit; conventions in docs/conventions/release-conventions.md and changes/README.md; ChatGPT now writes only the fragment "## User" section (docs/prompts/fragment-user-chatgpt.md)
- Convert the 0.0.1 headings of CHANGELOG.md and RELEASE_NOTES.md to "## 0.0.1 — 2026-12-18"
- Next: R2 adds electron-builder and .github/workflows/release.yml (tag, Windows build, GitHub Release); R3 adds the update dialog and the "Có gì mới" screen

## 0.0.1 — 2026-12-18

Phiên bản đánh số đầu tiên, gom mọi thay đổi từ đầu dự án đến hết đợt 6–7 của giai đoạn 1.

### Thêm

- Khởi tạo nền tảng Electron 45, electron-vite 6, React 19 và TypeScript 6 strict; tích hợp i18next/react-i18next với `vi.json`, `en.json` và lưu ngôn ngữ đã chọn (#4).
- Thêm SQLite thông qua `node:sqlite` (`DatabaseSync`); tạo các bảng loại tài khoản, tài khoản, settings và lớp `Repository` trong `src/main/db.ts`, `src/main/repository.ts` (#5).
- Định nghĩa hợp đồng IPC tập trung trong `src/shared/ipc-contract.ts`, kiểu dữ liệu trong `src/shared/types.ts` và kiểm tra đầu vào trong `src/shared/validation.ts` (#5).
- Thêm preload `contextBridge` cung cấp `window.api`; build preload dạng CJS (`index.cjs`) để tương thích sandbox (#5).
- Thêm thanh bên dạng cây theo loại, CRUD loại/tài khoản, tìm kiếm không dấu và xác nhận xóa loại (#5).
- Thêm quản lý tab bằng `WebContentsView`, `TabManager` (`src/main/tabs.ts`) và partition riêng `persist:acc-<uid>` trong `src/main/partitions.ts` (#8).
- Thêm thanh tab, thanh địa chỉ và các thao tác lùi, tiến, tải lại (#8).
- Thêm hỗ trợ popup/OAuth trong cùng partition bằng `createPopupWindowOptions`, `setWindowOpenHandler`; giới hạn URL ở giao thức HTTP/HTTPS (#8).
- Thêm màn Đo RAM (`src/main/metrics.ts`): lấy mẫu mỗi 5 giây theo tab, tổng ứng dụng và RAM trống; hỗ trợ mở 1–60 tab thử nghiệm (#9).
- Thêm xuất dữ liệu RAM sang CSV với BOM, CRLF và chống chèn công thức qua `csvCell` (#9).
- Thêm MCP server sử dụng Streamable HTTP (`@modelcontextprotocol/sdk`), chạy stateless trên `127.0.0.1:47821` và mặc định tắt; triển khai trong `src/main/mcp/server.ts`, `controller.ts` (#10).
- Thêm 16 MCP tool trong `src/main/mcp/tools.ts` cho CRUD loại/tài khoản, quản lý tab, đọc nội dung tab, chụp ảnh tab và lấy số liệu RAM (#10).
- Thêm giới hạn nội dung `get_tab_text` ở 20.000 ký tự và đánh dấu nội dung trang là không tin cậy; `get_tab_screenshot` chỉ hỗ trợ tab đang hiển thị (#10).
- Thêm phạm vi truy cập MCP theo loại và tài khoản thông qua cột `mcp_enabled`; tài khoản ngoài phạm vi trả về `NotFoundError` như tài khoản không tồn tại (#10).
- Thêm hàng đợi duyệt `ApprovalQueue` trong `src/main/mcp/approval.ts` cho thao tác xóa; tự động từ chối sau 60 giây (#10).
- Thêm nhật ký MCP chỉ ghi thêm với bảng `mcp_audit`; che khóa nhạy cảm và giá trị có dạng token trong `src/main/mcp/audit.ts` (#10).
- Thêm màn hình MCP cho AI gồm `McpScreen`, `McpSettings`, `McpAuditLog` và cấu hình Claude Code/Claude Desktop qua `mcp-snippets.ts`, sử dụng `npx mcp-remote` (#10).

### Sửa lỗi

- Đóng tab trước khi hủy cửa sổ chính để bảo toàn cookie khi thoát ứng dụng (#8).
- Từ chối chụp ảnh tab đang ẩn trên Windows để tránh ảnh rỗng hoặc treo; giữ nguyên kích thước tab ẩn (#10).

### Bảo mật

- Kiểm tra người gửi IPC bằng `isAppUrl` trong `registerIpc` (#5).
- Cấu hình cửa sổ chính với `contextIsolation`, `sandbox` và tắt `nodeIntegration`; giới hạn điều hướng ở file ứng dụng hoặc origin development hợp lệ (#5).
- Mặc định từ chối quyền trang; chỉ cấp `clipboard-sanitized-write`, `fullscreen` và `pointerLock`; loại bỏ chuỗi `Electron/x` khỏi user agent (#8).
- Bảo vệ MCP bằng token 32 byte, so sánh hằng thời gian, kiểm tra Host/Origin chống DNS rebinding và giới hạn request body ở 1 MB (#10).
- Khi tạo token MCP mới, vô hiệu hóa token cũ ngay lập tức; không cung cấp cookie, mật khẩu, UID hoặc partition qua MCP tool (#10).

### Hạ tầng

- Cấu hình ESLint 10 flat config, typescript-eslint `recommendedTypeChecked`, Prettier, Vitest 5 với project main/node và renderer/jsdom (#4).
- Tích hợp Husky, lint-staged và commitlint vào quy trình commit (#4).
- Thiết lập GitHub Actions trên `windows-latest` chạy lint, typecheck, test và build (#4).
- Tích hợp quét bí mật bằng gitleaks CLI qua Docker; cấu hình `.gitattributes` ép định dạng LF (#4).
- Thêm script `scripts/ds-task.mjs` gọi trực tiếp DeepSeek Flash, giới hạn mỗi tác vụ một lần gọi, đặt trần token và chặn sửa các file chỉ Claude được phép sửa (#7).
- Thêm các script E2E trên Windows: `gd1-dot3-isolation.mjs`, `gd1-dot5-metrics.mjs`, `gd1-dot6-mcp.mjs` (#8, #9, #10).
- Thêm tài liệu dự án về kế hoạch, quyết định kỹ thuật, chiến lược AI (Claude/DeepSeek), quy định Git và kế hoạch triển khai từng đợt (#2, #3, #6).
- Tách changelog thành `CHANGELOG.md` dành cho lập trình viên và `RELEASE_NOTES.md` dành cho người dùng (cả hai soạn bằng ChatGPT); đánh phiên bản sau mỗi lần merge (#11).
