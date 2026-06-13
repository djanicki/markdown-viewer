# AGENTS.md

## Project Overview
Markdown Viewer is a simple, lightweight desktop application for viewing Markdown files. Built with HTML, CSS, and JavaScript.

## Core Principles
- **Simplicity first** — Keep the codebase minimal, readable, and maintainable. Avoid unnecessary libraries or abstractions.
- **Offline by default** — The app must work fully offline in all scenarios.

## Technology Stack
- **UI:** HTML, CSS, vanilla JavaScript (no frameworks)

## File Structure Conventions
```
├── src/              # Frontend source files (HTML, CSS, JS)
├── AGENTS.md         # This file
```

## Coding Guidelines

### JavaScript
- Prefer `const` and `let`; avoid `var`
- Use arrow functions for callbacks and short functions
- Keep files small and focused; extract logic into separate modules as needed

### CSS
- Use CSS custom properties for theming (light/dark mode support encouraged)
- Follow a simple, scoped naming convention (e.g., `md-viewer-header`, `md-viewer-content`)
- Keep styles minimal — no resets or heavy frameworks
- Support smooth rendering of common Markdown elements: headers, lists, code blocks, tables, blockquotes

### HTML
- Semantic HTML5 structure
- Single-page layout with a header bar and content area

## Security & Privacy Constraints
- **NEVER** load external resources.
- **NEVER** use CDN links (e.g., `https://cdn.jsdelivr.net/...`). All libraries must be installed locally.
- **NEVER** collect telemetry, analytics, or crash reports.
- If fetching a library for the project, download it and save it locally under `src/lib/` - never fetch at runtime.

## Markdown Feature Scope
Support common Markdown syntax:
- Headings (h1–h6)
- Bold, italic, strikethrough
- Code blocks (fenced and indented) with syntax highlighting disabled for now
- Unordered and ordered lists
- Blockquotes, horizontal rules
- Links and images (render locally; do not prefetch remote images)
- Tables (if the parser supports it)

## Testing
- Tests are not required for this project. Focus on clean, simple code that works correctly across macOS, Windows, and Linux.
- Manually verify the app loads a variety of Markdown files and renders them correctly.

## Agent Instructions
- When creating new features, follow the file structure conventions above.
- Always use locally-installed dependencies — never reference external URLs in code.
- Prefer simplicity: one-file-one-purpose modules.
- When adding CSS, define reusable custom properties at the top of the stylesheet.
