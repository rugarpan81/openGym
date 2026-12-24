import { it, expect } from 'vitest'
import wod from '../../locales-wod/es.js'
import es from '../../locales/es.js'

// openGym's own pack wins over this one (lib/i18n.js), so a short word it already uses for something
// else ("Right": the side, "Hard": the sets) would show up here with that meaning.
it('no string of ours is one openGym already translates as something else', () => {
  const theirs = es as Record<string, unknown>
  const clash = Object.entries(wod as Record<string, unknown>).filter(([k, v]) => typeof v === 'string' && k in theirs && theirs[k] !== v)
  expect(clash).toEqual([])
})
