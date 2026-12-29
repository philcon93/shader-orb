import { afterAll, expect, it, vi } from 'vitest'

vi.stubGlobal('window', {
  matchMedia: (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)',
  }),
})

afterAll(() => {
  vi.unstubAllGlobals()
})

it('reads prefers-reduced-motion before other modules load', async () => {
  const shared = await import('./shared')
  expect(shared.reducedMotion).toBe(true)
})
