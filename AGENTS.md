# AGENTS.md

## Project
Markdown Viewer is an offline-first desktop Markdown viewer. The UI is static HTML, CSS, and vanilla JavaScript in `src/`; Tauri v2 and Rust code live in `src-tauri/`. The parser is intentionally lightweight.

## Development
- Keep changes small and avoid adding frameworks or dependencies without need. There are currently no frontend npm dependencies or scripts; Rust dependencies are managed by Cargo.
- Run `cargo tauri dev` to develop and `cargo tauri build` to package. The Tauri project is already configured; do not run `tauri init` again.
- Frontend-only work belongs in `src/`. The Tauri entry point is `src-tauri/src/main.rs`; application logic is in `src-tauri/src/lib.rs`. Change `src-tauri/` when backend, permissions, configuration, icons, or packaging work requires it.
- Use `const`/`let` in new JavaScript. Keep CSS minimal, use the existing `md-viewer-*` naming style, and put shared custom properties in `:root`.

## Offline and Markdown behavior
- Do not load remote resources, use CDNs, or add telemetry, analytics, or crash reporting. Bundle any required library locally. User-activated external links are allowed; remote images must not be fetched.
- Preserve the parser's HTML escaping and URL checks. It currently handles headings, inline emphasis/code/links/images, fenced code blocks, lists, blockquotes, rules, and tables. Indented code blocks and syntax highlighting are not implemented.
- Keep `AGENTS.md` and feature descriptions aligned with behavior that is actually implemented.

## Cross-platform support
- Support macOS, Windows, and Linux. Prefer portable web APIs and Rust standard-library path handling; avoid OS-specific paths and shell assumptions.
- Keep unavoidable OS-specific Rust behavior behind `#[cfg(...)]` and gate platform-only dependencies in `Cargo.toml`.
- Tauri uses each platform's system webview, so check behavior and packaging on each target OS. Build artifacts and cross-compilation depend on the host toolchain.
- Development prerequisites vary by OS: macOS needs Xcode Command Line Tools; Windows needs the MSVC C++ Build Tools and WebView2; Linux needs Tauri's GTK/WebKitGTK and distro-specific packages. See [Tauri's prerequisites](https://v2.tauri.app/start/prerequisites/). A Rust toolchain and Tauri CLI are required; Node.js is not currently used by this project.

## Markdown scope
When extending the parser, favor common Markdown syntax and keep rendering safe. Add support only when it fits the small, dependency-free parser or a local dependency is justified.
