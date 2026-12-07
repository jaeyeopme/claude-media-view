# claude-media-view

The language of a Claude Code mod that shows images and PDFs in the conversation as pictures.

## Language

**Inline picture**:
A picture drawn under one row of the transcript: a sent message, a tool call or a reply. A PDF's first page is its **inline picture**.
_Avoid_: thumbnail, embed

**Text line**:
An **inline picture** old enough that only its file name remains in place of the pixels. Clicking it still opens the **big view**.
_Avoid_: alt text, placeholder

**Paste preview**:
The picture of an image pasted into the draft, drawn above the prompt until the message is sent.
_Avoid_: attachment, thumbnail

**Big view**:
The file opened large in a window of the system's own (macOS Quick Look) by clicking an **inline picture**, a **text line** or a **paste preview**.
_Avoid_: lightbox, viewer, popup
