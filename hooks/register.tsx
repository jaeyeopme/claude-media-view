import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, Register, RenderViewport } from 'claude-code'

import { cells, digest, fileName, imageNumbers, ofCall, mediaPaths, pastedBytes, pngSize } from './media'
import type { Item, Source } from './media'

type Pic = { id: string; png: string; open: string; width: number; height: number; label?: string }

const MAX_COLUMNS = 100
const MAX_ROWS = 20
const MAX_PER_REPLY = 4
// The newest pictures of the transcript stay pictures; older ones become a text line.
const MAX_PICTURES = 8
// Pasting an image raises no prompt event, so the draft is polled.
const POLL_MS = 200

const pasted = atom({ plugin: 'media-view', key: 'pasted' } as const, [] as number[])
// shortcut: after a resume the order is the order the rows redraw in, upgrade if old pictures win over new
const order = atom({ plugin: 'media-view', key: 'order' } as const, [] as string[])

const pictures = new Map<string, Pic>()
// The files a drawn picture opens: a click may ask for one of these and nothing else.
const openable = new Set<string>()
let cache: Promise<string> | undefined
let pastes: { session: string; dir: string } | undefined
let history: Promise<Map<number, string>> | undefined
// The pastes this process saw in the draft: only their files are worth waiting for.
const seen = new Set<number>()
let shown = ''
// What each Read was asked for, by call: a ToolResult row carries no input.
const inputs = new Map<string, unknown>()
let isWatching = false

/** A command's stdout when it ran and exited 0. */
async function run($: EngineInterface, argv: string[]) {
  const ran = await $.process.run(argv).catch((err: unknown) => {
    // A redraw aborts the commands of the draw it replaces: that draw fails here, so no half answer is kept.
    if (String(err).includes('aborted')) throw err
    return undefined
  })
  return ran?.exitCode === 0 ? ran.stdout : undefined
}

function cacheDir($: EngineInterface) {
  cache ??= (async () => {
    const dir = `${((await $.env.get('TMPDIR')) ?? '/tmp').replace(/\/+$/, '')}/media-view`
    await run($, ['mkdir', '-p', dir])
    return dir
  })().catch((err: unknown) => {
    cache = undefined
    throw err
  })
  return cache
}

async function convert($: EngineInterface, id: string, { source, label }: Item): Promise<Pic | undefined> {
  const base = `${await cacheDir($)}/${id}`
  const input = 'data' in source ? `${base}.src` : source.path
  if ('data' in source) await $.fs.write(input, { base64: source.data })
  const size = (await run($, ['sips', '-g', 'pixelWidth', '-g', 'pixelHeight', input])) ?? ''
  const width = Number(/pixelWidth: ([\d.]+)/.exec(size)?.[1])
  const height = Number(/pixelHeight: ([\d.]+)/.exec(size)?.[1])
  if (!(width > 0 && height > 0)) {
    // No sips (Linux): a PNG is drawn as it is, sized from its header.
    const head = await $.fs.read(input, { as: 'bytes', length: 24 }).catch(() => undefined)
    const own = head === undefined ? undefined : pngSize(head.base64)
    return own === undefined ? undefined : { id, png: input, open: input, ...own, label }
  }
  const isPdf = /\.pdf$/i.test(input)
  // sips -Z enlarges too: wanted for a PDF page, which comes at 72 dpi, never for a small image.
  const fit = isPdf ? ['-Z', '1600'] : Math.max(width, height) > 2000 ? ['-Z', '2000'] : []
  const png = `${base}.png`
  if (!(await $.fs.exists(png))) {
    // Converted beside its final name, then moved: an aborted conversion leaves no half-written picture.
    const part = `${base}.${Date.now()}.part.png`
    await run($, ['sips', '-s', 'format', 'png', ...fit, input, '--out', part])
    await run($, ['mv', part, png])
  }
  if (!(await $.fs.exists(png))) return undefined
  const pages = isPdf ? /Pages:\s+(\d+)/.exec((await run($, ['pdfinfo', input])) ?? '')?.[1] : undefined
  const page = isPdf ? (pages === undefined ? ' · PDF' : ` · page 1 of ${pages}`) : ''
  return { id, png, open: 'data' in source ? png : input, width, height, label: label === undefined ? undefined : label + page }
}

/** The picture of one item, converted once for its content; undefined when there is none to draw. */
async function picture($: EngineInterface, item: Item) {
  let id: string
  if ('data' in item.source) id = digest(item.source.data)
  else {
    const stat = await $.fs.stat(item.source.path).catch(() => undefined)
    if (stat?.kind !== 'file') return undefined
    id = digest(`${item.source.path}\n${stat.size}\n${stat.mtimeMs}`)
  }
  // Only a finished picture is kept: a file still being written, or a draw cut short, is tried again by the next draw.
  const pic = pictures.get(id) ?? (await convert($, id, item).catch(() => undefined))
  if (pic !== undefined) pictures.set(id, pic)
  return pic === undefined ? undefined : { ...pic, label: item.label === undefined ? undefined : pic.label }
}

async function gather($: EngineInterface, items: Item[]) {
  const pics: Pic[] = []
  for (const item of items) {
    const pic = await picture($, item)
    if (pic !== undefined && !pics.some(one => one.id === pic.id)) pics.push(pic)
  }
  return pics
}

/** Opens a file big: macOS Quick Look, a window over the terminal with zoom and PDF pages. */
function look($: EngineInterface, path: string) {
  // qlmanage opens its window behind the terminal: bring it to the front once it is up.
  void (async () => {
    for (const ms of [150, 250, 400, 800]) {
      await $.clock.sleep(ms)
      await run($, ['osascript', '-e', 'tell application "qlmanage" to activate']).catch(() => undefined)
    }
  })()
  void (async () => {
    try {
      for await (const _ of $.process.spawn({ argv: ['qlmanage', '-p', path] })) void _
    } catch {
      await run($, ['xdg-open', path]).catch(() => undefined)
    }
  })()
}

function cards(ui: Elements['terminal'], pics: Pic[], maxColumns: number, maxRows: number, recent?: string[]) {
  const { Box, Client, Image, Text } = ui
  return pics.map(pic => {
    const { columns, rows } = cells(pic, maxColumns, maxRows)
    openable.add(pic.open)
    if (recent !== undefined && !recent.includes(pic.id)) {
      const line = `[${pic.label ?? 'image'}]`
      return (
        <Box key={`card-${pic.id}`} width={line.length} height={1}>
          <Text dimColor>{line}</Text>
          <Box position="absolute" top={0} left={0}>
            <Client key={`tap-${pic.id}`} module="./tap.tsx" width={line.length} height={1} props={{ open: pic.open, columns: line.length, rows: 1 }} />
          </Box>
        </Box>
      )
    }
    return (
      <Box key={`card-${pic.id}`} flexDirection="column">
        <Box width={columns} height={rows}>
          <Image key={`pic-${pic.id}`} source={{ file: pic.png, format: 'png' }} columns={columns} rows={rows} alt={`[${pic.label ?? 'image'}]`} />
          {/* A Button card would take the click too, but it draws a bar at the picture's left. */}
          <Box position="absolute" top={0} left={0}>
            <Client key={`tap-${pic.id}`} module="./tap.tsx" width={columns} height={rows} props={{ open: pic.open, columns, rows }} />
          </Box>
        </Box>
        {pic.label !== undefined && <Text dimColor>{pic.label}</Text>}
      </Box>
    )
  })
}

/** The inline pictures of one transcript row, as the rows drawn under it. */
async function inline($: EngineInterface, ui: Elements['terminal'], viewport: RenderViewport | undefined, pics: Pic[]) {
  // Reading the order subscribes the row: a newer picture elsewhere redraws it as a text line.
  let drawn = await read($, order)
  const fresh = pics.map(pic => pic.id).filter(id => !drawn.includes(id))
  if (fresh.length > 0) {
    drawn = [...drawn, ...fresh]
    // Drawing is pure, so the write waits for the draw to end; it then redraws the rows that read the order.
    $.clock.after(0, () => void update($, order, now => [...now, ...fresh.filter(id => !now.includes(id))].slice(-200)))
  }
  const maxColumns = Math.min(MAX_COLUMNS, (viewport?.columns ?? 80) - 8)
  const maxRows = Math.min(MAX_ROWS, Math.floor((viewport?.rows ?? 40) * 0.6))
  return cards(ui, pics, maxColumns, maxRows, drawn.slice(-MAX_PICTURES))
}

/** Where Claude Code keeps this session's pasted images: <tmp>/<project>/<session>/images/<n>.png (undocumented). */
async function pasteDir($: EngineInterface) {
  const session = await $.session.id()
  if (pastes?.session === session) return pastes.dir
  const root = (await $.env.get('CLAUDE_CODE_TMPDIR')) ?? `/tmp/claude-${((await run($, ['id', '-u']).catch(() => undefined)) ?? '').trim()}`
  for (const entry of await $.fs.list(root).catch(() => [])) {
    const dir = `${root}/${entry.name}/${session}/images`
    if (await $.fs.exists(dir)) {
      pastes = { session, dir }
      return dir
    }
  }
  return undefined
}

async function pastedItems($: EngineInterface, numbers: number[], isLabelled: boolean): Promise<Item[]> {
  if (numbers.length === 0) return []
  const dir = await pasteDir($)
  return numbers.map(n => ({ source: { path: `${dir}/${n}.png` }, ...(isLabelled ? { label: `#${n}` } : {}) }))
}

async function watch($: EngineInterface) {
  if (isWatching) return
  isWatching = true
  try {
    const numbers = imageNumbers((await $.prompt.read()).text)
    for (const n of numbers) seen.add(n)
    const key = numbers.join(',')
    if (key === shown) return
    // A paste's file lands a moment after its tag: look again on the next tick.
    for (const item of await pastedItems($, numbers, false)) {
      if (!(await $.fs.exists((item.source as { path: string }).path))) return
    }
    shown = key
    await update($, pasted, () => numbers)
  } finally {
    isWatching = false
  }
}

export const register: Register = on => {
  on('session.start', ($, e, next) => {
    if (e.surface === 'terminal') $.clock.every(POLL_MS, () => void watch($))
    void cacheDir($).then(dir => run($, ['find', dir, '-type', 'f', '-mtime', '+7', '-delete'])).catch(() => undefined)
    return next(e)
  })

  on('ui.message', ($, e, next) => {
    const path = (e.data as { open?: unknown } | undefined)?.open
    if (typeof path === 'string' && openable.has(path)) look($, path)
    return next(e)
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const row = await next(e)
    if (e.surface !== 'terminal') return row
    const numbers = imageNumbers(e.props.text)
    let pics = await gather($, await pastedItems($, numbers, false))
    // Claude Code rewrites a paste's file as the prompt is sent, and this row is drawn once: wait for it.
    for (let tries = 0; tries < 4 && pics.length < numbers.length && numbers.some(n => seen.has(n)); tries++) {
      await $.clock.sleep(400)
      pics = await gather($, await pastedItems($, numbers, false))
    }
    // The files are gone (a resume after a restart): the conversation still holds the bytes.
    if (pics.length < numbers.length) {
      history ??= $.session.messages({ as: 'api' }).then(pastedBytes, () => new Map<number, string>())
      const kept = await history
      const dir = await pasteDir($)
      const items = numbers.map(n => kept.get(n)).map((data, i) => (data === undefined ? { source: { path: `${dir}/${numbers[i]}.png` } } : { source: { data } }))
      pics = await gather($, items)
    }
    if (pics.length === 0) return row
    const ui = $.ui.resolve(e)
    return (
      <ui.Box flexDirection="column">
        {row}
        {await inline($, ui, e.viewport, pics)}
      </ui.Box>
    )
  })

  on('ui.render', { component: 'ToolUse' }, ($, e, next) => {
    if (e.props.tool === 'Read') inputs.set(e.props.tool_use_id, e.props.input)
    return next(e)
  })

  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    const row = await next(e)
    if (e.surface !== 'terminal' || e.props.isErrored) return row
    const pics = await gather($, ofCall(e.props.tool, inputs.get(e.props.tool_use_id), e.props.output))
    if (pics.length === 0) return row
    const ui = $.ui.resolve(e)
    return (
      <ui.Box flexDirection="column">
        {row}
        {await inline($, ui, e.viewport, pics)}
      </ui.Box>
    )
  })

  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    const row = await next(e)
    // shortcut: a group unfolded where it is (--verbose) draws its results inline with no ToolResult, so no pictures; upgrade if someone uses it
    if (e.surface !== 'terminal' || e.props.isExpanded) return row
    const pics = await gather($, e.props.calls.flatMap(call => (call.isErrored ? [] : ofCall(call.tool, call.input, call.output))))
    if (pics.length === 0) return row
    const ui = $.ui.resolve(e)
    return (
      <ui.Box flexDirection="column">
        {row}
        {await inline($, ui, e.viewport, pics)}
      </ui.Box>
    )
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const row = await next(e)
    if (e.surface !== 'terminal') return row
    const paths = mediaPaths(e.props.text, await $.session.cwd(), (await $.env.get('HOME')) ?? '')
    const pics = await gather($, paths.map(path => ({ source: { path }, label: fileName(path) })))
    if (pics.length === 0) return row
    const ui = $.ui.resolve(e)
    return (
      <ui.Box flexDirection="column">
        {row}
        <ui.Box flexDirection="column" paddingLeft={2}>
          {await inline($, ui, e.viewport, pics.slice(0, MAX_PER_REPLY))}
          {pics.length > MAX_PER_REPLY && <ui.Text dimColor>+{pics.length - MAX_PER_REPLY} more</ui.Text>}
        </ui.Box>
      </ui.Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const below = await next(e)
    if (e.surface !== 'terminal' || e.props.hasSurvey) return below
    const pics = await gather($, await pastedItems($, await read($, pasted), true))
    if (pics.length === 0) return below
    const ui = $.ui.resolve(e)
    const columns = Math.min(MAX_COLUMNS, Math.floor(e.props.bodyColumns / pics.length) - 2)
    return (
      <ui.Box flexDirection="column">
        <ui.Box flexDirection="row" columnGap={1}>
          {cards(ui, pics, columns, Math.min(MAX_ROWS, e.props.maxRows - 2))}
        </ui.Box>
        {below}
      </ui.Box>
    )
  })
}
