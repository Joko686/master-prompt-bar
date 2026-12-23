import { expect, mock, test } from 'claude-code/testing'
import type { On, SessionUsage } from 'claude-code'

const NOW = 1_700_000_000_000

const BAND = {
  plugin: 'master-prompt-bar',
  component: 'AbovePrompt',
  requestId: 'band',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 120,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

const WARM: SessionUsage = {
  startedAt: NOW - 60_000,
  context: { tokens: 84_000, window: 200_000, percent: 42 },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 61.5 },
    { kind: 'seven_day', percentUsed: 90 },
  ],
  promptCache: { isWarm: true, expiresAt: NOW + 47 * 60_000 + 30_000, ttl: '1h' },
}

type World = { draft: string; modelCalls: string[]; usage: SessionUsage; modelDelayMs?: number }

/** Stands in for Claude Code beneath the mod. */
function engine(on: On, world: World) {
  const clock = mock.clock(on, { now: NOW })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: world.usage }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.messages', () => ({ value: [] }))
  on('prompt.read', () => ({ value: { text: world.draft, cursor: world.draft.length } }))
  on('prompt.fill', (_, e) => {
    world.draft = e.text
    return { isFilled: true, text: e.text, cursor: e.text.length }
  })
  on('model.complete', async (_, e) => {
    world.modelCalls.push(e.prompt)
    if (world.modelDelayMs) await clock.sleep(world.modelDelayMs)
    return {
      value: {
        isAnswered: true as const,
        text: '```\nBetter, more ambitious prompt.\n```',
        usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
    }
  })
  return clock
}

const SURFACES = ['terminal', 'desktop'] as const

test('the bar shows context, 5h, 7d and a warm cache, on terminal and desktop', async ($, on) => {
  const world: World = { draft: '', modelCalls: [], usage: WARM }
  engine(on, world)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: '42%' }))?.text).toBe('42%')
    expect((await ui.find({ type: 'Text', text: '62%' }))?.text).toBe('62%')
    expect((await ui.find({ type: 'Text', text: '90%' }))?.text).toBe('90%')
    expect(await ui.find({ type: 'Text', text: /cache warm/ })).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /left/ }))?.text).toBe('48m left')
    expect(await ui.find({ key: 'master' })).toBeDefined()
    await ui.unmount()
  }
  // Showing the bar never calls the model.
  expect(world.modelCalls.length).toBe(0)
})

test('the countdown moves on its own and turns cold, with no model call', async ($, on) => {
  const world: World = { draft: '', modelCalls: [], usage: WARM }
  const clock = engine(on, world)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await clock.advance(10 * 60_000)
  expect((await ui.find({ type: 'Text', text: /left/ }))?.text).toBe('38m left')

  world.usage = { ...WARM, promptCache: { isWarm: false, ttl: '1h' } }
  await clock.advance(60 * 60_000)
  expect(await ui.find({ type: 'Text', text: /cache cold/ })).toBeDefined()
  expect(world.modelCalls.length).toBe(0)
  await ui.unmount()
})

test('figures Claude Code has not reported yet show as a dash', async ($, on) => {
  const world: World = {
    draft: '',
    modelCalls: [],
    usage: { startedAt: NOW, context: { window: 200_000 }, rateLimits: [] },
  }
  engine(on, world)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: '–' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /cache –/ })).toBeDefined()
    await ui.unmount()
  }
})

test('Master prompt rewrites the draft in the box, on terminal and desktop', async ($, on) => {
  const world: World = { draft: '', modelCalls: [], usage: WARM }
  const clock = engine(on, world)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  for (const surface of SURFACES) {
    world.draft = 'fix the login bug'
    const ui = await $.ui.mount({ ...BAND, surface })
    await ui.press({ key: 'master' })
    await clock.settle()
    // The fence the model added is stripped; the box holds the rewrite, unsent.
    expect(world.draft).toBe('Better, more ambitious prompt.')
    expect(world.modelCalls.at(-1)).toContain('fix the login bug')
    expect((await ui.find({ key: 'master' }))?.props.label).toBe('Master prompt')
    await ui.unmount()
  }
  expect(world.modelCalls.length).toBe(2)
})

test('an empty draft makes no model call and says why', async ($, on) => {
  const world: World = { draft: '   ', modelCalls: [], usage: WARM }
  const clock = engine(on, world)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'master' })
  await clock.settle()
  expect(world.modelCalls.length).toBe(0)
  expect(await ui.find({ type: 'Text', text: /Type a draft/ })).toBeDefined()
  await ui.unmount()
})

test('a slow model reply does not hold the press, and still lands in the box', async ($, on) => {
  const world: World = { draft: 'add dark mode', modelCalls: [], usage: WARM, modelDelayMs: 30_000 }
  const clock = engine(on, world)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'master' })
  await clock.settle()
  // The press is done at once; the rewrite runs on while the button says so.
  expect((await ui.find({ key: 'master' }))?.props.label).toBe('Rewriting…')
  expect(world.draft).toBe('add dark mode')

  await clock.advance(30_000)
  expect(world.draft).toBe('Better, more ambitious prompt.')
  expect((await ui.find({ key: 'master' }))?.props.label).toBe('Master prompt')
  await ui.unmount()
})
