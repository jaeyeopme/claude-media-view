declare module 'claude-code' {
  interface PluginState {
    'media-view': {
      /** The numbers of the images pasted into the draft, for the band above the prompt. */
      pasted: number[]
      /** The transcript's pictures in the order first drawn: the newest stay pictures, the rest text lines. */
      order: string[]
    }
  }
}
