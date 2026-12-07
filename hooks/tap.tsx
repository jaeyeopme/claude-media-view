import type { ClientModule } from 'claude-code'

type Props = { open: string; columns: number; rows: number }

/** Draws nothing: a transparent region over a picture that reports a click on it. */
const Tap: ClientModule<Props, true> = (props, surface) => {
  if (surface.state === undefined) {
    let from: { x: number; y: number } | undefined
    surface.onPointer(e => {
      if (e.type === 'down' && e.button === 'left') from = { x: e.x, y: e.y }
      if (e.type !== 'up' || from === undefined) return
      const moved = Math.abs(e.x - from.x) + Math.abs(e.y - from.y)
      from = undefined
      // A drag is a text selection, not a click.
      if (moved <= 1) surface.post({ open: props.open })
    })
    surface.setState(true)
  }
  const { Box } = surface.elements
  return Box({ width: props.columns, height: props.rows })
}

export default Tap
