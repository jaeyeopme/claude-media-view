# claude-media-view

A Claude Code mod, `media-view`, that draws images and PDF pages in the conversation and opens them big on click. Public repo `jaeyeopme/claude-media-view`, MIT, UI strings and README in English. Terms: GLOSSARY.md.

## Working here
- Load the `plugin-authoring` skill before writing or changing mod code; its `types/claude-code.d.ts` and `reference.md` are the API source of truth.
- Check every change with `claude plugin validate .` and `claude plugin test .`. Pure helpers and their tests live in `hooks/media.ts`.
- Reference terminal is Ghostty. Test a working copy with `claude --plugin-dir .`, with `inline-images`, `image-view` and `quick-peek` disabled (they draw the same rows).
- The agent cannot click: hand the user the exact Ghostty steps for anything that needs a pointer, and wait for what they saw.
- The agent can check drawing itself in a Rex tab: `CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1 claude --plugin-dir . --model haiku`, then `rex capture`, where a picture shows as rows of placeholder cells (U+10EEEE).

## Design (as built, 2026-12-08)
- Reference experience: oh-my-pi (`omp`) terminal build, where pictures show big and at once with no setup. No slash command, no settings.
- Inline pictures under sent messages (pasted images), tool calls (a Read of an image or PDF, image bytes in any tool result) and replies that name an existing image or PDF path (at most 4, then "+N more").
- Paste preview above the prompt: the draft is polled every 200 ms for `[Image #n]` (pasting raises no event), drawn from `<tmp>/<project>/<session>/images/<n>.png` (undocumented path; sent messages use the same files). A pasted image whose file is gone (resume after a restart) is read back from `$.session.messages({as: "api"})`.
- Size: at most 100 columns by 20 rows and 60% of the viewport height, never enlarged; cells are taken as 8 by 18 px (Ghostty measures 14:32).
- Budget: the 8 newest transcript pictures stay pictures; older ones become a text line that still opens. The order is `$.state` `order`, the order first drawn (after a resume: the order the rows redraw in).
- Click opens the big view: macOS Quick Look (`qlmanage -p`), brought to the front with `osascript` because it opens behind the terminal. The user chose this over a whole-window lightbox pane.
- The click is a transparent pointer `Client` (`hooks/tap.tsx`) over the picture, answered in `ui.message` against an allow-list of drawn files. The user rejected a `Button` card: it draws a bar at the picture's left.
- Conversion is `sips` (PDF first page too; page count from `pdfinfo` when installed), cached in `$TMPDIR/media-view`, swept after 7 days. Without `sips` (Linux) a PNG is drawn as it is: untested.
- A terminal without kitty graphics shows each `Image`'s alt text, `[name]`.

## Engine facts learned by running
- Under Code Mode a Read's `output.file.base64` is a bracketed note (bytes moved to the REPL result), so a Read draws from `input.file_path`. The REPL and Poll results repeat those bytes, so those two tools are skipped or every picture draws twice.
- A `ToolResult` row carries no input: the `ToolUse` hook records each Read's input by `tool_use_id`.
- A folded `ToolGroup` draws its calls' pictures itself. In the ctrl+o transcript each call is a `ToolUse` row followed by its own `ToolResult` row, which draws them. A group unfolded where it is (`--verbose`) is not handled.
- `$.state` cannot be written while `ui.render` runs ("drawing is pure"): defer with `$.clock.after(0, ...)`. Reading an atom in a render hook subscribes the row.
- A redraw aborts the `$.process.run` commands of the draw it replaces ("aborted"): let that draw fail, keep only finished pictures, and never share an in-flight promise between draws (it lost the PDF and its page count).
- `docs/paste-preview.gif` is a real Ghostty capture (`screencapture -l` frames of `claude --plugin-dir . --setting-sources project` run under a pty proxy that injects ctrl+v and the typed text, banner painted out); the agent cannot post clicks, so its last frame overlays a capture of the Quick Look window opened with the same `qlmanage -p`.
- A render answer is cached per input, so a row is drawn once: retry inside the hook (Claude Code rewrites a paste's file as the prompt is sent).
- Clicks reach a mod only in the fullscreen TUI. `Image` takes PNG or raw pixels only and no press handler.
- A types contract holds only `declare module 'claude-code' { interface PluginState {...} }`; a helper that takes `$` must be a top-level function declaration.
- `backgroundColor: "transparent"` on a full pane does not show the transcript behind, and a pane opened from a pointer `Client` message docks at the right (not a "press"): both ruled out an in-terminal lightbox.

## Not verified
- Linux; a tool result with real image bytes outside Code Mode (MCP screenshot); the resume fallback in a really resumed session.

## Prior art (structure only; copy no code)
- STiXzoOR/claude-inline-images, gdyan2022/claude-code-image-view, joshhu/claudebigimage; omp (can1357/oh-my-pi) for the size caps and the 8-picture budget.
