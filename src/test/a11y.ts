import axe from 'axe-core'
import { expect } from 'vitest'

export async function expectNoA11yViolations(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      // jsdom does not render full CSS layout/colors for pixel contrast calculation
      'color-contrast': { enabled: false },
    },
  })
  const formatted = results.violations.map(
    violation =>
      `${violation.id} (${violation.impact ?? 'unknown'}): ${violation.help} -> ${violation.nodes
        .map(node => node.html)
        .join(' | ')}`,
  )
  expect(formatted, `Accessibility violations found:\n${formatted.join('\n')}`).toEqual([])
}
