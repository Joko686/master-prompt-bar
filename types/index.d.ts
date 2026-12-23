/** Claude Code's own figures, as the bar last read them. */
export type Reading = {
  /** Context window fill, 0-100; null before the first response. */
  context: number | null
  /** 5-hour usage limit used, 0-100; null off a subscription or before a reading. */
  fiveHour: number | null
  /** 7-day usage limit used, 0-100; null off a subscription or before a reading. */
  sevenDay: number | null
  /** Whole minutes until the prompt cache expires; null when it is cold. */
  cacheMinutesLeft: number | null
  /** False until the first response reported a cache at all. */
  hasCache: boolean
}

/** The Master prompt button's state. */
export type Rewrite = {
  isBusy: boolean
  /** A short note shown after a rewrite failed or was skipped. */
  note: string | null
}

declare module 'claude-code' {
  interface PluginState {
    'master-prompt-bar': { reading: Reading | null; rewrite: Rewrite }
  }
}
