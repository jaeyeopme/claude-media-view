# media-view

A Claude Code mod that draws images and PDF pages in the conversation and opens them big on click.

<img src="docs/paste-preview.gif" width="600" alt="A pasted image previewed above the prompt, drawn under the sent message, then opened in Quick Look">

## What it does

- **Paste preview**: an image pasted into the prompt shows above it before you send.
- **Inline pictures**: pictures appear under a sent message, under a tool call that read an image or PDF, and under a reply that names an image or PDF path.
- **PDF**: the first page is drawn, labelled `page 1 of N`.
- **Click to open**: clicking a picture opens the file in macOS Quick Look, in front of the terminal, with zoom and every PDF page.
- **Budget**: each picture is at most 100 columns by 20 rows, and the 8 newest stay pictures. Older ones become a `[file name]` line that still opens on click.

Formats: PNG, JPEG, GIF (first frame), WebP, PDF.

## Install

At the prompt of a Claude Code session in a terminal:

```
/plugin install media-view --marketplace jaeyeopme/claude-media-view
```

Answer `y` to add the marketplace, then pick a scope.

## Requirements

- A terminal with the kitty graphics protocol. Built and checked in Ghostty; elsewhere a picture falls back to its `[file name]`.
- macOS. Conversion uses `sips` and the big view uses Quick Look, both part of the system. `pdfinfo` (from poppler) is optional and adds the PDF page count.
- Clicks reach a mod only in the fullscreen TUI (`/tui fullscreen`).

## Limits

- Linux is untested: PNG files are drawn as they are, other formats are skipped, and a click runs `xdg-open`.
- A path with a space in it is not picked up from a reply.
- A reply draws at most 4 pictures, then `+N more`.
- The paste preview reads Claude Code's paste cache, whose location is undocumented and may move.
- Other mods that draw pictures on the same rows (inline-images, image-view, quick-peek) will draw theirs too: disable them.

## Development

```
claude --plugin-dir .       # run a working copy
claude plugin validate .
claude plugin test .
```

## License

MIT
