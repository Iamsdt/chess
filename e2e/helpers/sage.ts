import { expect, type Page } from '@playwright/test'

/**
 * Sage helpers shared by the coach and shell specs.
 *
 * Sage has no bundled model: it talks to whatever endpoint Settings names. A spec that needs a
 * live reply therefore points Sage at the local-server preset (Ollama: no key needed) and
 * answers that endpoint itself with `page.route`, so nothing leaves the browser and the reply is
 * deterministic.
 */

export const MOCK_REPLY = 'Knights love forks. Look for squares where one jump hits two pieces.'

function cors(): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'POST, GET, OPTIONS',
  }
}

function chunk(delta: Record<string, unknown>, finish: string | null = null): string {
  const body = {
    id: 'chatcmpl-e2e',
    object: 'chat.completion.chunk',
    created: 1,
    model: 'llama3.2',
    choices: [{ index: 0, delta, finish_reason: finish }],
  }
  return `data: ${JSON.stringify(body)}\n\n`
}

/** An OpenAI-style streamed completion carrying `text`. */
function sse(text: string): string {
  const words = text.split(' ')
  const parts = [chunk({ role: 'assistant', content: '' })]
  words.forEach((word, index) => {
    parts.push(chunk({ content: index === 0 ? word : ` ${word}` }))
  })
  parts.push(chunk({}, 'stop'))
  parts.push(
    `data: ${JSON.stringify({
      id: 'chatcmpl-e2e',
      object: 'chat.completion.chunk',
      created: 1,
      model: 'llama3.2',
      choices: [],
      usage: {
        prompt_tokens: 10,
        completion_tokens: words.length,
        total_tokens: 10 + words.length,
      },
    })}\n\n`,
  )
  parts.push('data: [DONE]\n\n')
  return parts.join('')
}

export interface MockEndpointOptions {
  /** Hold the answer back this long, so a test can press Stop mid-stream. */
  readonly delayMs?: number
  readonly reply?: string
}

/** Answers the Ollama preset's `/chat/completions` (and its CORS preflight) from the test. */
export async function mockSageEndpoint(
  page: Page,
  { delayMs = 0, reply = MOCK_REPLY }: MockEndpointOptions = {},
): Promise<void> {
  await page.route('http://localhost:11434/**', async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors() })
      return
    }
    if (!request.url().endsWith('/chat/completions')) {
      await route.fulfill({
        status: 200,
        headers: { ...cors(), 'content-type': 'application/json' },
        body: JSON.stringify({ object: 'list', data: [{ id: 'llama3.2', object: 'model' }] }),
      })
      return
    }
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
    await route
      .fulfill({
        status: 200,
        headers: { ...cors(), 'content-type': 'text/event-stream' },
        body: sse(reply),
      })
      .catch(() => undefined)
  })
}

/**
 * Connects Sage the way a person does: Settings → Sage model → pick the local-server preset.
 * Picking a preset fills its address and a default model, and Ollama needs no key.
 */
export async function connectSage(page: Page, options: MockEndpointOptions = {}): Promise<void> {
  await mockSageEndpoint(page, options)
  await page.goto('/settings#coach')
  await page.getByLabel('Provider').selectOption('ollama')
  await expect(page.getByText('Configured', { exact: true })).toBeVisible()
}

/** The docked or floating Sage column. */
export function sagePanel(page: Page) {
  return page.getByRole('complementary', { name: 'Chat with Sage' })
}

/**
 * Opens Sage if the shell starts it closed (narrow widths), and returns the coach region inside.
 * The panel body is code-split, so wait for the top-bar button before deciding.
 */
export async function openSage(page: Page) {
  const asker = page.getByRole('button', { name: 'Ask Sage' })
  await expect(asker).toBeVisible()
  if (!(await sagePanel(page).isVisible())) await asker.click()
  const region = sagePanel(page).getByRole('region', { name: 'Sage, your chess coach' })
  await expect(region).toBeVisible()
  return region
}
