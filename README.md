# Code3M Markdown Viewer

A simple, lightweight desktop application for viewing Markdown files with rich rendering support. Built as a standalone, offline-first application that works across macOS, Windows, and Linux.

## Features

- Render Markdown files with support for headings, bold/italic/strikethrough, code blocks, lists, blockquotes, tables, horizontal rules, links, and images
- Offline-by-default — no external network requests, fully self-contained
- Lightweight styling with CSS custom properties
- Clean, minimal UI with a header bar and content area

## Technology Stack

- **UI:** HTML5, CSS3 (with CSS custom properties for theming), vanilla JavaScript
- **Desktop wrapper:** Tauri v2 (Rust backend, system webview)
- **Build & Package:** Rust toolchain, Tauri CLI

This project was created as an experiment to explore the capabilities of 100% local and free AI agents and models running on a developer's laptop — no cloud APIs, no proprietary model providers.

## Prerequisites

### macOS

- [Xcode CLI tools](https://developer.apple.com/download/all/): `xcode-select --install`
- [Rust toolchain](https://rustup.rs/) (recommended via `rustup`): `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
- [Node.js](https://nodejs.org/) v18 or later

### Windows

- [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the **"Desktop development with C++"** workload
- Microsoft Edge [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/), required by Tauri to render the app. It is included with Windows 10 version 1803 and later, and Windows 11.
- [Rust toolchain](https://rustup.rs/) (recommended via `rustup`)
- [Node.js](https://nodejs.org/) v18 or later

If an MSI build fails with a `light.exe` error, make sure the optional **VBScript** Windows feature is enabled. See the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/) for details.

### Linux

Install the following system dependencies (package names may vary by distribution):

- `libsoup-3.0`
- `webkit2gtk-4.1`
- Other Tauri prerequisites — see [Tauri Linux prerequisites](https://v2.tauri.app/start/prerequisites/)

Also install:

- [Rust toolchain](https://rustup.rs/) (recommended via `rustup`)
- [Node.js](https://nodejs.org/) v18 or later

## Getting Started

1. **Install the Tauri CLI**

    ```bash
    cargo install tauri-cli --version "^2"
    ```

2. **Install Node.js dependencies**

    ```bash
    npm install
    ```

3. **Run the app**

    ```bash
    cargo tauri dev
    ```

   This launches the application with hot-reload support for the frontend.

## Build for Production

To create a distributable installer:

```bash
cargo tauri build
```

This produces platform-specific outputs: `dmg`/`app` on macOS, `appimage`/`deb`/`rpm` on Linux, and `msi`/`exe` on Windows.

## File Structure

```
├── src/                   # Frontend source (HTML, CSS, JS)
├── src-tauri/             # Tauri Rust backend + configuration
│   ├── src/               # Rust source (main.rs)
│   ├── tauri.conf.json    # Tauri configuration
│   ├── capabilities/      # Capability definitions
│   ├── Cargo.toml         # Rust dependencies
│   └── build.rs           # Build script
├── package.json           # Node.js dependencies
└── AGENTS.md              # Agent development guidelines
```

## Security & Privacy

- This app never loads external resources or CDNs.
- No telemetry, analytics, or crash reporting is collected.
- All libraries are stored locally; the app works fully offline.

## Disclaimer

This software is provided "as is", without warranty of any kind. Use it at your own risk. The authors are not responsible for any data loss, system damage, financial loss, or other consequences resulting from the use of this software.
