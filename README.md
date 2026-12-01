<p align="center">
  <img src="assets/icon.svg" alt="" width="104">
</p>

<h1 align="center">wren app</h1>

<p align="center">
  Mail from your own <a href="https://github.com/vxnsin/wren">wren</a> server on Windows, macOS, Linux, Android and iOS.
</p>

<p align="center">
  <a href="https://github.com/vxnsin/wren-app/actions/workflows/build.yml"><img src="https://github.com/vxnsin/wren-app/actions/workflows/build.yml/badge.svg" alt="Build"></a>
  <a href="https://github.com/vxnsin/wren-app/releases/latest"><img src="https://img.shields.io/github/v/release/vxnsin/wren-app?color=ea580c&label=release" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/Tauri-2-f59e0b" alt="Tauri 2">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-fbbf24" alt="MIT"></a>
</p>

<p align="center">
  <a href="https://github.com/vxnsin/wren-app/releases/latest"><b>Download</b></a> ·
  <a href="#features">Features</a> ·
  <a href="#build-it-yourself">Build</a> ·
  <a href="https://github.com/vxnsin/wren">wren server</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/desktop-dark.webp">
    <img src="docs/desktop-light.webp" alt="The wren app on the desktop: mailboxes on the left, the inbox in the middle, an open message on the right" width="900">
  </picture>
</p>

<table align="center">
  <tr>
    <td align="center"><img src="docs/phone-start.webp" alt="First start: the wren and the server address" width="190"></td>
    <td align="center"><img src="docs/phone-inbox.webp" alt="Inbox on a phone" width="190"></td>
    <td align="center"><img src="docs/phone-swipe.webp" alt="Swiping a message to the left moves it to Trash" width="190"></td>
    <td align="center"><img src="docs/phone-reader.webp" alt="Reading a message on a phone" width="190"></td>
  </tr>
  <tr>
    <td align="center"><sub>First start</sub></td>
    <td align="center"><sub>Inbox</sub></td>
    <td align="center"><sub>Swipe to act</sub></td>
    <td align="center"><sub>Reader</sub></td>
  </tr>
</table>

## Download

| System | File on the [latest release](https://github.com/vxnsin/wren-app/releases/latest) |
| --- | --- |
| Windows | `.msi` or `-setup.exe` |
| macOS | `.dmg`, one for Apple silicon and one for Intel |
| Linux | `.AppImage`, `.deb` or `.rpm` |
| Android | `wren-android.apk` |
| iOS | build it yourself in Xcode, see below |

On first start, enter the address of your wren server and log in with your mail address. The app only uses your own login, so nobody else on the server, admins included, reads your mail through it.

## Features

| | |
| --- | --- |
| **Mail** | Inbox, Newsletters, Notifications, Starred, Sent, Spam, Trash and your own categories. New mail appears as soon as it arrives. |
| **Accounts** | Linked Gmail or iCloud accounts and mailboxes shared with you by an admin. |
| **Swipe** | Short and long swipe in both directions, each with its own action. Works by touch, on a trackpad and with the mouse. |
| **Select** | Select button, Ctrl/⌘-click, Shift-click or a long press. One Undo for every action. |
| **Reader** | HTML mail without scripts, remote images on request, pinch to zoom, previews for pictures, PDFs and text. |
| **Safety** | Warnings on zip bombs and files VirusTotal flags. Links in Spam ask before they open. |
| **Compose** | Recipient chips, drag and drop, paste, signature, six seconds to undo a send. |
| **Keyboard** | <kbd>Ctrl</kbd>/<kbd>⌘</kbd> <kbd>K</kbd> for search and commands, plus <kbd>C</kbd> <kbd>R</kbd> <kbd>F</kbd> <kbd>J</kbd> <kbd>K</kbd> <kbd>E</kbd> <kbd>#</kbd> <kbd>S</kbd> <kbd>U</kbd>. A Mac shows ⌘, Windows and Linux show Ctrl. |
| **Desktop** | Tray or menu bar icon, start with the system, notifications for new mail. |
| **Updates** | The app updates itself from GitHub releases. Admins see new wren server versions and can install them from the app. |

<details>
<summary><b>How updates work on each system</b></summary>

<br>

- Windows, macOS and Linux: the app checks on start and every six hours, installs the signed update and restarts, when you press Update or on its own if you turn that on.
- Android: the app downloads the new APK and Android asks you to confirm the install.
- iOS: an iPhone app cannot replace itself outside the App Store or TestFlight, so wren shows that a new version is out and opens the release page.

</details>

## Build it yourself

You need Node 22 and Rust with the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
npm ci
npm run tauri dev      # desktop window with live reload
npm run tauri build    # installers in src-tauri/target/release/bundle
```

<details>
<summary><b>Android and iOS</b></summary>

<br>

```sh
npm run tauri android init
npm run tauri android build -- --apk
npm run tauri ios init
npm run tauri ios build
```

</details>

<details>
<summary><b>Working on the interface in a browser</b></summary>

<br>

Vite forwards `/api` to a wren server, so enter the Vite address itself as the server:

```sh
WREN_DEV_SERVER=http://127.0.0.1:8025 npx vite
```

Add `?platform=macos` or `?platform=windows` to the URL to see that platform's texts and shortcuts.

</details>

<details>
<summary><b>Making a release</b></summary>

<br>

Set the same version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json` and push a tag such as `v0.2.0`. The release workflow builds every installer, signs the update files, writes `latest.json` and adds a signed `wren-android.apk`. It needs these entries under Settings, Secrets and variables, Actions:

| Name | Kind | Value |
| --- | --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | secret | private key from `npx tauri signer generate -w ~/.tauri/wren-app.key` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | secret | its password, empty if none |
| `TAURI_UPDATER_PUBKEY` | variable | content of `~/.tauri/wren-app.key.pub` |
| `ANDROID_KEYSTORE_BASE64` | secret | keystore from `keytool -genkey -v -keystore wren.jks -keyalg RSA -keysize 2048 -validity 10000 -alias wren`, as base64 |
| `ANDROID_KEYSTORE_PASSWORD` | secret | keystore password |
| `ANDROID_KEY_ALIAS` | secret | `wren` or your alias |
| `ANDROID_KEY_PASSWORD` | secret | key password |

Keep both keys safe. Installed apps only accept updates signed with the same keys.

</details>

<details>
<summary><b>Project layout</b></summary>

<br>

| Path | |
| --- | --- |
| `src/main.js` | start, session, splash |
| `src/startup.js` | first start animation, server address, login |
| `src/app.js` | sidebar, list, swipe, reader, command palette, keyboard, live updates |
| `src/compose.js` | compose window |
| `src/settings.js` | settings pages |
| `src/lib/core.js` | API client, settings, platform, native plugins |
| `src/lib/updates.js` | app updates from GitHub releases |
| `src/lib/dom.js` | DOM helpers, icons, the bird and its scenes |
| `src-tauri/` | Rust core: tray, close to tray, downloads, plugins |
| `assets/` | source SVGs for the app and tray icons |

</details>

## License

MIT
