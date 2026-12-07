/** A picture to draw: bytes a tool returned, or a file on disk. */
export type Source = { data: string } | { path: string }
export type Item = { source: Source; label?: string }
export type Size = { width: number; height: number }

const name = (path: string) => path.slice(path.lastIndexOf('/') + 1)

/** The numbers of the `[Image #n]` tags in a draft or a sent message, once each. */
export const imageNumbers = (text: string) => [...new Set([...text.matchAll(/\[Image #(\d+)\]/g)].map(match => Number(match[1])))]

// shortcut: a path with a space in it is not found, upgrade when a reply names one
const PATHS = /[^\s`'"()<>[\]*|:,]+\.(?:png|jpe?g|gif|webp|pdf)\b/gi

/** The image and PDF paths a reply names, absolute, once each, at most 20. */
export const mediaPaths = (text: string, cwd: string, home: string) =>
  [...new Set(text.match(PATHS) ?? [])]
    .slice(0, 20)
    .map(path => (path.startsWith('/') ? path : path.startsWith('~/') ? home + path.slice(1) : `${cwd}/${path}`))

/** Every picture in a tool's result: image bytes beside their MIME type, and a PDF by its path. */
export const found = (value: unknown, depth = 0): Item[] => {
  if (typeof value !== 'object' || value === null || depth > 5) return []
  if (Array.isArray(value)) return value.flatMap(one => found(one, depth + 1))
  const record = value as Record<string, unknown>
  const isImage = [record.mediaType, record.media_type, record.mimeType, record.type].some(kind => typeof kind === 'string' && kind.startsWith('image/'))
  const data = typeof record.base64 === 'string' ? record.base64 : record.data
  // Code Mode leaves a bracketed note where it moved the bytes away.
  if (isImage && typeof data === 'string') return data.startsWith('[') ? [] : [{ source: { data } }]
  if (typeof record.filePath === 'string' && /\.pdf$/i.test(record.filePath)) return [{ source: { path: record.filePath }, label: name(record.filePath) }]
  return Object.values(record).flatMap(one => found(one, depth + 1))
}

/** The pictures of one tool call: the file a Read names (its bytes may have been moved away), else what the result holds. */
export const ofCall = (tool: string, input: unknown, output: unknown): Item[] => {
  // A Code Mode script's result (REPL, or the Poll that delivers it) repeats the bytes of the Reads it made, and each Read is a call of its own.
  if (tool === 'REPL' || tool === 'Poll') return []
  const path = tool === 'Read' ? (input as { file_path?: unknown } | undefined)?.file_path : undefined
  if (output !== undefined && typeof path === 'string' && path.startsWith('/') && /\.(png|jpe?g|gif|webp|pdf)$/i.test(path)) return [{ source: { path }, label: name(path) }]
  return found(output)
}

/** The cells a picture takes: its natural size at about 8 by 18 pixels a cell (Ghostty's cell is 1 to 2.3), shrunk to the box, never enlarged. */
export const cells = (size: Size, maxColumns: number, maxRows: number) => {
  const scale = Math.min(1, (maxColumns * 8) / size.width, (maxRows * 18) / size.height)
  const clamp = (n: number) => Math.max(1, Math.min(255, Math.round(n)))
  return { columns: clamp((size.width * scale) / 8), rows: clamp((size.height * scale) / 18) }
}

/** A short name for content: 32-bit FNV-1a and the length. */
export const digest = (text: string) => {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return `${(hash >>> 0).toString(36)}-${text.length.toString(36)}`
}

/** The pixel size in a PNG's first 24 bytes; undefined for anything else. */
export const pngSize = (base64: string): Size | undefined => {
  const bytes = atob(base64)
  if (bytes.length < 24 || !bytes.startsWith('\x89PNG')) return undefined
  const at = (i: number) => (bytes.charCodeAt(i) << 24) | (bytes.charCodeAt(i + 1) << 16) | (bytes.charCodeAt(i + 2) << 8) | bytes.charCodeAt(i + 3)
  return { width: at(16), height: at(20) }
}

/**
 * The pasted images a conversation still holds, by number: in each user
 * message the `[Image #n]` tags and the image blocks pair up in order.
 */
export const pastedBytes = (messages: readonly { role: string; content: readonly unknown[] }[]) => {
  const kept = new Map<number, string>()
  for (const message of messages) {
    if (message.role !== 'user') continue
    const blocks = message.content.map(raw => (raw ?? {}) as { type?: unknown; text?: unknown; source?: { data?: unknown } })
    const numbers = imageNumbers(blocks.map(block => (block.type === 'text' && typeof block.text === 'string' ? block.text : '')).join('\n'))
    const images = blocks.flatMap(block => (block.type === 'image' && typeof block.source?.data === 'string' ? [block.source.data] : []))
    numbers.forEach((n, i) => {
      const data = images[i]
      if (data !== undefined) kept.set(n, data)
    })
  }
  return kept
}

export const fileName = name
