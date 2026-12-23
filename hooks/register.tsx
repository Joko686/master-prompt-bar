import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Reading, Rewrite } from '../types'

const reading = atom({ plugin: 'master-prompt-bar', key: 'reading' } as const, null)
const rewrite = atom(
  { plugin: 'master-prompt-bar', key: 'rewrite' } as const,
  { isBusy: false, note: null } as Rewrite,
)

const REFRESH_MS = 15_000
const NOTE_MS = 8_000

const SYSTEM = `You turn a developer's rough draft into the prompt they wish they had written for Claude Code, an agentic coding assistant working inside their project.

Make it stronger and more ambitious:
- Keep the author's intent and every concrete detail (files, commands, names, constraints, numbers).
- State the goal and why it matters, then what "done" looks like.
- Ask for the complete, high-quality version rather than the minimum: handle edge cases, keep the code clean, and verify the result (run it, test it) before reporting back.
- Where the draft is vague, turn it into clear expectations instead of inventing facts about the project.
- Stay direct and readable. No filler, no flattery, no role-play preamble. Use a short list only when the task has several parts.
- Write in the same language as the draft, in the author's voice (first person, addressed to Claude).

Reply with the rewritten prompt only: no introduction, no explanation, no quotes or code fences around it.`

/** Reads Claude Code's own figures; no model call. */
async function measure($: EngineInterface): Promise<Reading> {
  const usage = await $.session.usage()
  const limit = (kind: string) =>
    usage.rateLimits.find(r => r.kind === kind)?.percentUsed ?? null
  const cache = usage.promptCache
  let cacheMinutesLeft: number | null = null
  if (cache?.isWarm && cache.expiresAt !== undefined) {
    const left = cache.expiresAt - (await $.clock.now())
    if (left > 0) cacheMinutesLeft = Math.ceil(left / 60_000)
  }
  return {
    context: usage.context.percent ?? null,
    fiveHour: limit('five_hour'),
    sevenDay: limit('seven_day'),
    cacheMinutesLeft,
    hasCache: cache !== undefined,
  }
}

function isSame(a: Reading | null, b: Reading): boolean {
  return (
    a !== null &&
    a.context === b.context &&
    a.fiveHour === b.fiveHour &&
    a.sevenDay === b.sevenDay &&
    a.cacheMinutesLeft === b.cacheMinutesLeft &&
    a.hasCache === b.hasCache
  )
}

async function refresh($: EngineInterface): Promise<void> {
  const next = await measure($)
  await update($, reading, prev => (isSame(prev, next) ? prev : next))
}

/** Strips a wrapper the model may add despite being asked not to. */
function clean(text: string): string {
  let t = text.trim()
  const fence = /^```[a-zA-Z]*\n([\s\S]*?)\n```$/.exec(t)
  if (fence?.[1] !== undefined) t = fence[1].trim()
  if (t.length > 1 && t.startsWith('"') && t.endsWith('"')) t = t.slice(1, -1).trim()
  return t
}

async function recentContext($: EngineInterface): Promise<string> {
  try {
    const rows = await $.session.messages()
    return rows
      .filter(r => r.text && r.text.trim())
      .slice(-6)
      .map(r => `${r.role}: ${r.text.trim().slice(0, 1500)}`)
      .join('\n\n')
  } catch {
    return ''
  }
}

function setNote($: EngineInterface, note: string): void {
  void update($, rewrite, () => ({ isBusy: false, note }))
  $.clock.after(NOTE_MS, () => {
    void update($, rewrite, r => (r.note === note && !r.isBusy ? { ...r, note: null } : r))
  })
}

/**
 * A press of Master prompt: mark the button busy and start the rewrite on a
 * timer, outside the press, whose hook has a 10-second budget that a model
 * call can outlast.
 */
async function pressMasterPrompt($: EngineInterface): Promise<void> {
  if ((await read($, rewrite)).isBusy) return
  await update($, rewrite, () => ({ isBusy: true, note: null }))
  $.clock.after(0, () => void masterPrompt($))
}

/** The one place the mod calls the model, after a press of Master prompt. */
async function masterPrompt($: EngineInterface): Promise<void> {
  const { text: draft } = await $.prompt.read()
  if (!draft.trim()) {
    setNote($, 'Type a draft in the prompt box first.')
    return
  }

  try {
    const context = await recentContext($)
    const model = await $.session.model()
    const prompt =
      (context
        ? `Recent conversation, for context only (do not answer it):\n<conversation>\n${context}\n</conversation>\n\n`
        : '') + `The draft to rewrite:\n<draft>\n${draft}\n</draft>`

    const result = await $.model.complete({
      model,
      system: SYSTEM,
      prompt,
      maxTokens: 4096,
      effort: 'medium',
      timeoutMs: 120_000,
    })

    if (!result.isAnswered) {
      setNote($, `Master prompt failed (${result.reason}). Your draft is unchanged.`)
      return
    }
    const better = clean(result.text)
    if (!better) {
      setNote($, 'The model returned nothing. Your draft is unchanged.')
      return
    }

    // Never overwrite edits the person made while the rewrite ran.
    const { text: now } = await $.prompt.read()
    if (now !== draft) {
      setNote($, 'You edited the draft meanwhile, so it was left as is.')
      return
    }

    const filled = await $.prompt.fill({ text: better, mode: 'replace' })
    if (!filled.isFilled) {
      setNote($, 'The prompt box could not take the rewrite (a dialog may be open).')
      return
    }
    await update($, rewrite, () => ({ isBusy: false, note: null }))
  } catch (err) {
    setNote($, `Master prompt failed: ${String((err as Error)?.message ?? err).slice(0, 120)}`)
  }
}

// ---------- drawing ----------

type Tone = 'success' | 'warning' | 'error' | 'subtle'

function tone(pct: number | null): Tone {
  if (pct === null) return 'subtle'
  if (pct >= 85) return 'error'
  if (pct >= 60) return 'warning'
  return 'success'
}

const SVG_COLOR: Record<Tone, string> = {
  success: '#3fb950',
  warning: '#d29922',
  error: '#f85149',
  subtle: '#8b949e',
}

/** A ring drawn with partial-circle glyphs, for the terminal. */
function glyph(pct: number | null): string {
  if (pct === null) return '○'
  if (pct < 12.5) return '○'
  if (pct < 37.5) return '◔'
  if (pct < 62.5) return '◑'
  if (pct < 87.5) return '◕'
  return '●'
}

/** A ring as SVG, for the desktop app. */
function ringSvg(pct: number | null): string {
  const r = 8
  const c = 2 * Math.PI * r
  const p = pct === null ? 0 : Math.min(100, Math.max(0, pct))
  const dash = ((p / 100) * c).toFixed(2)
  const color = SVG_COLOR[tone(pct)]
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22">` +
    `<circle cx="11" cy="11" r="${r}" fill="none" stroke="#8b949e" stroke-opacity="0.3" stroke-width="3"/>` +
    `<circle cx="11" cy="11" r="${r}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" ` +
    `stroke-dasharray="${dash} ${c.toFixed(2)}" transform="rotate(-90 11 11)"/>` +
    `</svg>`
  )
}

function pctText(pct: number | null): string {
  return pct === null ? '–' : `${Math.round(pct)}%`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    // A reload mid-rewrite loses that call: never leave the button stuck.
    await update($, rewrite, r => (r.isBusy ? { isBusy: false, note: null } : r))
    await refresh($)
    $.clock.every(REFRESH_MS, () => void refresh($))
    return result
  })

  on('session.measure', async ($, e, next) => {
    await refresh($)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const r = await read($, reading)
    const rw = await read($, rewrite)
    const { Box, Text, Button } = $.ui.resolve(e)
    // The desktop and mobile apps draw real SVG rings; the terminal draws glyphs.
    const Svg =
      e.surface === 'desktop' || e.surface === 'mobile' ? $.ui.resolve(e).Svg : undefined

    const ring = (key: string, label: string, pct: number | null, alt: string) =>
      Svg ? (
        <Box key={key} flexDirection="row" alignItems="center" gap={1}>
          <Svg source={ringSvg(pct)} alt={`${alt}: ${pctText(pct)}`} width={22} height={22} />
          <Text dimColor>{label}</Text>
          <Text tabular>{pctText(pct)}</Text>
        </Box>
      ) : (
        <Box key={key} flexDirection="row">
          <Text color={tone(pct)}>{glyph(pct)} </Text>
          <Text dimColor>{label} </Text>
          <Text>{pctText(pct)}</Text>
        </Box>
      )

    const left = r?.cacheMinutesLeft ?? null
    const cache =
      left !== null ? (
        <Box key="cache" flexDirection="row">
          <Text color="success">● </Text>
          <Text>cache warm </Text>
          <Text dimColor>{left}m left</Text>
        </Box>
      ) : (
        <Box key="cache" flexDirection="row">
          <Text dimColor>○ cache {r?.hasCache ? 'cold' : '–'}</Text>
        </Box>
      )

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" alignItems="center" gap={2} flexWrap="wrap">
          {ring('ctx', 'context', r?.context ?? null, 'Context window used')}
          {ring('5h', '5h', r?.fiveHour ?? null, '5-hour limit used')}
          {ring('7d', '7d', r?.sevenDay ?? null, '7-day limit used')}
          {cache}
          <Button
            key="master"
            label={rw.isBusy ? 'Rewriting…' : 'Master prompt'}
            hotkey="m"
            variant="primary"
            onPress={() => pressMasterPrompt($)}
          />
        </Box>
        {rw.note ? <Text dimColor>{rw.note}</Text> : null}
      </Box>
    )
  })
}
