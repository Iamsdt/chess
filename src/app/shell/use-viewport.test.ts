import { describe, expect, it } from 'vitest'

import { resolveViewport } from './use-viewport'

describe('resolveViewport', () => {
  it('drops the sidebar for the tab bar at 1023px and below, phones included', () => {
    expect(resolveViewport(390).isMobile).toBe(true)
    expect(resolveViewport(1023).isMobile).toBe(true)
    expect(resolveViewport(1024).isMobile).toBe(false)
  })

  it('keeps the sidebar in the layout from 1024px up, whatever the screen', () => {
    expect(resolveViewport(1024).isMobile).toBe(false)
    expect(resolveViewport(1440).isMobile).toBe(false)
  })

  it('overlays the chat panel below 1280px and docks it from 1280px', () => {
    expect(resolveViewport(1279).isOverlayChat).toBe(true)
    expect(resolveViewport(1280).isOverlayChat).toBe(false)
  })
})
