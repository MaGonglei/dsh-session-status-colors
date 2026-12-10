/**
 * Host half of the session-status-colors bundle.
 *
 * It registers one session projection unit, `localSessionHealth`, whose fold
 * answers the one question the Client cannot answer on its own: how the
 * Session's latest turn ended, and whether a provider retry wait is in flight.
 * The unit declares a wire view and stays in the Session summary key set, so
 * the value rides the ordinary Session list rows (live rows through the
 * registry snapshot, cold rows through the persisted projection cache) and the
 * Client never has to bind or activate a Session to read it.
 *
 * The fold is pure and synchronous and its state is plain JSON, as the
 * projection unit contract requires.
 */

/** The projection registry is this plugin's whole purpose. */
export const inject = ['sessionProjections']

/** Projection key. Prefixed so it cannot collide with a shipped unit. */
const KEY = 'localSessionHealth'

/**
 * Turn-end reasons this plugin reports as a fault. Everything else
 * (`completed`, `aborted`, `interrupted`, `forked`) leaves no fault behind:
 * a turn the user stopped, a hook cancelled, or a repair closed is not a
 * failure the user has to act on.
 */
const FAULT_OUTCOMES = new Set(['error', 'blocked', 'max-tokens'])

/** Fold state; also the wire value, so one schema serves both boundaries. */
const INITIAL = Object.freeze({ outcome: null, retrying: false })

/**
 * Validate one `{ outcome, retrying }` value.
 * @param {unknown} value - candidate state or wire payload.
 * @returns {{ outcome: string | null, retrying: boolean }} the value itself.
 */
function parseHealth(value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError(`${KEY}: expected an object`)
  }
  const { outcome, retrying } = /** @type {Record<string, unknown>} */ (value)
  if (outcome !== null && typeof outcome !== 'string') {
    throw new TypeError(`${KEY}: outcome must be a string or null`)
  }
  if (typeof retrying !== 'boolean') {
    throw new TypeError(`${KEY}: retrying must be a boolean`)
  }
  return /** @type {{ outcome: string | null, retrying: boolean }} */ (value)
}

/**
 * One committed event's effect on the health state.
 * @param {{ outcome: string | null, retrying: boolean }} state - state before the event.
 * @param {{ type: string, data?: unknown }} event - the committed session event.
 * @returns {{ outcome: string | null, retrying: boolean }} the next state, or
 * the same reference when the event does not concern this unit.
 */
function applyHealth(state, event) {
  switch (event.type) {
    case 'turn/start': {
      // A new turn supersedes whatever the previous one ended with.
      if (state.outcome === null && state.retrying === false) return state
      return { outcome: null, retrying: false }
    }
    case 'turn/end': {
      const reason = /** @type {{ reason?: { kind?: unknown } } | undefined } */ (event.data)?.reason
      const kind = typeof reason?.kind === 'string' ? reason.kind : ''
      const outcome = FAULT_OUTCOMES.has(kind) ? kind : null
      if (state.outcome === outcome && state.retrying === false) return state
      return { outcome, retrying: false }
    }
    case 'llm/retry': {
      if (state.retrying) return state
      return { outcome: state.outcome, retrying: true }
    }
    case 'llm/retry-started': {
      if (!state.retrying) return state
      return { outcome: state.outcome, retrying: false }
    }
    default:
      return state
  }
}

/**
 * Register the health projection on this plugin's fiber, so unloading the
 * plugin removes the key.
 * @param {import('@deepseek-ai/cordis').Context} ctx - registrant context.
 * @returns {Promise<void>} when the registration is ready.
 */
export async function apply(ctx) {
  await ctx.sessionProjections.register({
    key: KEY,
    stateVersion: 1,
    stateSchema: { parse: parseHealth },
    init: () => ({ ...INITIAL }),
    apply: applyHealth,
    wire: {
      viewSchema: { parse: parseHealth },
      view: state => state,
    },
  })
}
