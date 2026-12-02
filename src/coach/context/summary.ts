import type { CoachThreadRow } from '@/data'

/**
 * S21b · The Summary layer, written without a model (coach-agent.md §6).
 *
 * Why no LLM: a summary the model writes costs a request the learner did not ask for and can
 * invent things. This one is only what the learner asked in older chats, newest first, so it
 * is cheap, true and easy to read back in "What Sage sees".
 */

const MAX_TOPICS = 6
const MAX_TOPIC_CHARS = 90

function topicOf(row: CoachThreadRow): string | undefined {
  const first = row.messages.find((m) => m.role === 'user')?.text.trim()
  if (first === undefined || first === '') return undefined
  const line = first.replace(/\s+/g, ' ')
  return line.length > MAX_TOPIC_CHARS ? `${line.slice(0, MAX_TOPIC_CHARS)}…` : line
}

/** `rows` newest first, as the repository lists them. Empty when there is nothing to say. */
export function digestThreads(rows: readonly CoachThreadRow[]): string {
  const topics: string[] = []
  for (const row of rows) {
    const topic = topicOf(row)
    if (topic === undefined || topics.includes(topic)) continue
    topics.push(topic)
    if (topics.length === MAX_TOPICS) break
  }
  return topics.length === 0 ? '' : `Earlier chats asked about: ${topics.join(' · ')}`
}
