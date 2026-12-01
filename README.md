<p align="center">
  <img src="assets/icon.svg" alt="wren" width="96">
</p>

<h1 align="center">wren for desktop and phone</h1>

<p align="center">
  The mail app for your own <a href="https://github.com/vxnsin/wren">wren</a> server. One codebase for Windows, macOS, Linux, Android and iOS.
</p>

---

The app is built with Tauri 2. A small Rust core runs the window, the tray icon, notifications and the HTTP client. The interface is plain JavaScript and CSS and looks like the wren web panel. It reaches your server only through the wren HTTP API and only with your own login, so nobody else on the server, admins included, can read your mail through it.

## What it does

### First start

The wren sits down, the wordmark wipes in, and a card asks for your server address, then for your address and password. Later starts play a one-second version. You can turn it off under Settings, Appearance, and it stays off when the system asks for reduced motion.

### Mail

Inbox, Newsletters, Notifications, Starred, Sent, Spam, Trash and your own categories each show their unread count. The app keeps `/api/mailbox/wait` open, so new mail appears as soon as the server has it. Mail fetched from a linked Gmail or iCloud account carries a "via" badge and can be filtered by account, and mailboxes an admin shares with you get their own entry with their own counts.

HTML mail opens in a sandbox without scripts. Remote images stay blocked until you allow them, `mailto:` links start a new message and other links open in your browser. Pinch, or Ctrl/⌘ plus scroll, zooms the message. Images, PDFs and text files open in a viewer with a Download button, and on the desktop a preview appears when you rest the pointer on one. Other attachments are saved to Downloads. A file that the server flags as a zip bomb or as malware on VirusTotal shows the warning, gets no preview and is only saved after you confirm. In Spam, every link first asks "Open this link?" and shows where it really goes.

Android's WebView cannot display PDFs, so there they are saved instead of previewed.

The compose window turns addresses into chips, takes attachments by drag and drop, paste or file picker, adds your HTML signature and can send from linked or shared accounts. It holds the message for six seconds so Undo can bring the window back.

### Swipe and select

You can set a short and a long swipe in each direction to Read, Star, Move, Trash, Spam or nothing. Swiping works with a finger, with two fingers on a trackpad or touchpad, and by dragging with the mouse, and one switch in the settings turns it off.

Right-click a message on the desktop, or press and hold it on a phone, for the same actions as in the web panel: reply, forward, read or unread, star, move, spam, block the sender, select and delete. The select button next to Reload, Ctrl- or ⌘-click and Shift-click start select mode. Its bar offers All or None, Read, Star, Spam, Move and Delete, and stays open until you press Cancel or Esc. Every one of these actions, single or bulk, shows one Undo for six seconds, and Ctrl+Z or ⌘Z undoes as well.

### Keyboard

Ctrl+K or ⌘K opens search and commands. C, R, F, J/K, E, #, S and U work in the list and the reader. On a Mac the app only shows ⌘ and trackpad gestures; on Windows and Linux it only shows Ctrl and touchpad gestures.

### Notifications and tray

While the app runs it notifies you about new mail in your Inbox, and if you like also about newsletters and shared mailboxes. On the desktop it can stay in the system tray or the macOS menu bar when you close the window, start with the system, and show the unread count in the tray tooltip.

### Updates

The app looks for a new release on GitHub when it starts and every six hours after that. On Windows, macOS and Linux it installs the signed update and restarts, either when you press Update or, with automatic updates on, as soon as the download is done. Android downloads the new APK and the system asks you to confirm the install. An iPhone app cannot replace itself outside the App Store or TestFlight, so on iOS wren tells you about the new version and opens its release page.

Admins also see when the wren server has a new version: a pill next to the search bar, one notification, and a Server card under Settings, Updates. There they can check now, read the release notes, start the update and choose whether the server checks every six hours or installs on its own. The server restarts in place and the app waits until it answers with the new version. Admins can also save the server's VirusTotal API key under Settings, Spam filter. Other accounts never see any of this.

## Building

You need Node 22 and a Rust toolchain set up for Tauri, see [the Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
npm ci
npm run tauri dev      # desktop window with live reload
npm run tauri build    # installers in src-tauri/target/release/bundle
```

For Android or iOS, generate the native project once and build from it:

```sh
npm run tauri android init
npm run tauri android build -- --apk
npm run tauri ios init
npm run tauri ios build
```

The GitHub Actions workflow in `.github/workflows/build.yml` builds the Windows, macOS and Linux installers and a debug APK on every push, and compiles the Rust core for iOS.

### Releases

Set the same version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, then push a tag such as `v0.2.0`. `.github/workflows/release.yml` builds every desktop installer, signs the update files, writes `latest.json` and attaches everything to a GitHub release, then adds a signed `wren-android.apk`.

It needs these settings in the repository (Settings, Secrets and variables, Actions):

| Name | Kind | Value |
| --- | --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | secret | the private key from `npx tauri signer generate -w ~/.tauri/wren-app.key` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | secret | its password, empty if you set none |
| `TAURI_UPDATER_PUBKEY` | variable | the content of `~/.tauri/wren-app.key.pub` |
| `ANDROID_KEYSTORE_BASE64` | secret | a keystore from `keytool -genkey -v -keystore wren.jks -keyalg RSA -keysize 2048 -validity 10000 -alias wren`, as base64 |
| `ANDROID_KEYSTORE_PASSWORD` | secret | the keystore password |
| `ANDROID_KEY_ALIAS` | secret | `wren`, or the alias you chose |
| `ANDROID_KEY_PASSWORD` | secret | the key password |

Keep both keys somewhere safe. Installed apps only accept updates signed with the same keys, so losing one means everyone has to reinstall by hand.

### In a plain browser

The interface also runs in a browser, which is handy for quick changes. Vite forwards `/api` to a wren server, so enter the Vite address itself as the server:

```sh
WREN_DEV_SERVER=http://127.0.0.1:8025 npx vite
```

Add `?platform=macos` or `?platform=windows` to the URL to see the texts and shortcuts of that platform.

## Layout

| Path | |
| --- | --- |
| `src/main.js` | start, session, splash |
| `src/startup.js` | first start animation, server address, login |
| `src/app.js` | sidebar, list, swipe, reader, command palette, keyboard, live updates |
| `src/compose.js` | the compose window |
| `src/settings.js` | settings pages |
| `src/lib/core.js` | API client, settings, platform and the native plugins |
| `src/lib/updates.js` | app updates from GitHub releases |
| `src/lib/dom.js` | DOM helpers, icons, the bird and its scenes |
| `src-tauri/` | Rust core: tray, close to tray, downloads, plugins |
| `assets/` | source SVGs for the app and tray icons (`npx tauri icon assets/icon.svg`) |

## License

MIT
