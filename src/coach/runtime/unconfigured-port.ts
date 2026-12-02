import type { CoachDelta, CoachPort } from '../port'

/**
 * The port the panel uses while no model is connected (ui-reset-plan, Step 3b).
 *
 * Why a port and not a disabled composer: the learner can still type and tap "Try asking", and
 * gets one plain, true answer about what is missing and where to fix it. Nothing is invented
 * and nothing leaves the browser.
 */
export const NOT_CONFIGURED_REPLY =
  'No model is connected yet. Add an API key, a model and a base URL in **Settings → Sage model**. A local server such as Ollama works too.'

export function createUnconfiguredCoach(): CoachPort {
  return {
    send: () => reply(),
  }
}

// Async so the panel sees the same streaming shape a real provider gives it.
// eslint-disable-next-line @typescript-eslint/require-await
async function* reply(): AsyncGenerator<CoachDelta> {
  yield { kind: 'text', text: NOT_CONFIGURED_REPLY }
}
