# claude-media-view

The language of a Claude Code mod that shows images and PDFs in the conversation as pictures.

## Language

**Inline picture**:
A picture drawn under one row of the transcript: a sent message, a tool result or a reply. A PDF's first page is its **inline picture**.
_Avoid_: thumbnail, embed, preview

**Text line**:
An **inline picture** old enough that only its file name and number remain in place of the pixels. Clicking it still opens the **lightbox**.
_Avoid_: alt text, placeholder

**Lightbox**:
The whole-window view opened by clicking an **inline picture**, where the picture is zoomed, panned and stepped to the previous or next one.
_Avoid_: viewer, popup, zoom window
