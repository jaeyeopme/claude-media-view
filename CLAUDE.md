# claude-media-view

A Claude Code mod, `media-view`, that draws images and PDF pages in the conversation and opens them big on click. Public repo `jaeyeopme/claude-media-view`, MIT, UI strings and README in English. Terms: GLOSSARY.md.

## Working here
- Load the `plugin-authoring` skill before writing or changing mod code; its `types/claude-code.d.ts` and `reference.md` are the API source of truth.
- Check every change with `claude plugin validate .`.
- Reference terminal is Ghostty: design and verify there. Other kitty-graphics terminals are best effort (Rex draws pixels only with `CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1`).
- The agent cannot click: hand the user the exact Ghostty steps for anything that needs a pointer, and wait for what they saw.
- First build step: prove in Ghostty that a click on a picture reaches the mod, and that the lightbox can cover the whole window. If the click does not arrive, stop and re-open the lightbox decision with the user.

## Design (decided 2026-12-07)
- Reference experience: oh-my-pi (`omp`, can1357/oh-my-pi) terminal build, where pictures show big and at once with no setup.
- Written from scratch, structured for public distribution: `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `hooks/hooks.json`, `hooks/register.tsx`.
- Inline pictures appear under sent messages, tool results (Read, screenshots, MCP) and replies that name an image path.
- Size: at most 100 columns by 20 rows each. The 8 most recent stay pictures; older ones become a text line (file name + number) that still opens the lightbox.
- Paths in replies: existing local files only, at most 4 per message, the rest as "+N more".
- Formats: PNG, JPEG, WebP, GIF (first frame, still), PDF.
- PDF: first page inline with a "1/N" label; other pages inside the lightbox. Without `pdftoppm`: one install hint line.
- Lightbox: opened by clicking the picture itself, the only way in (the user rejected a slash command). It covers the whole window with the picture fitted, then zoom, pan, previous/next picture (PDF: page), open in external app, close. Outside fullscreen TUI there is no lightbox; the README says so.
- Platforms: macOS fully (`sips` converts to PNG); Linux draws PNG only. A terminal without kitty graphics gets the file name and one "not supported" line.
- Left out of the first release: paste preview above the prompt, SVG, HEIC, video, GIF playback, URL fetching, user settings, hover preview, rotate/copy/save, a Raster fallback, Windows.

## API facts (docs and existing mods, 2026-12-07; verify by running)
- Clicks reach a mod only in the fullscreen TUI (`/tui fullscreen`, fixed per session). `Image` takes no press handler: put a transparent `Client` with `surface.onPointer` over it.
- `Image` accepts PNG or raw pixels only (bytes: 2 MiB per tree; file: up to 4096 px a side), so every other format is converted first.
- `$.ui.open({placement: "full"})` takes the whole window and the keys.
- Pixel support has no API: read `TERM_PROGRAM`, `TERM`, `KITTY_WINDOW_ID`, `CLAUDE_CODE_FORCE_TERMINAL_IMAGES`.
- Paste preview, if ever built: no paste event, so poll `$.prompt.read()` for `[Image #N]`; the paste cache path is undocumented.

## Prior art (structure only; copy no code)
- STiXzoOR/claude-inline-images: transcript pictures, lightbox pane, pointer `Client` (`tap.tsx`, `pad.tsx`). Only its caption is clickable and its lightbox opens small: the two things this mod fixes.
- gdyan2022/claude-code-image-view: path extraction from replies, `sips` conversion.
- joshhu/claudebigimage: paste detection by polling.
- Local: `~/Workspace/claude-code-mods/mods/md-preview`, `mods/reels` (`Image` + `$.ui.blit`).
