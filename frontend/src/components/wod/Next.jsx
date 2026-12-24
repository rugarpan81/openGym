// What the last cycle says about the next one, in words (lib/wod/next.ts).
import { t } from '../../lib/i18n.js'
import { fmtNum } from '../../lib/format.ts'

export const whyText = x => {
  if (x.k === 'weeks') return t('You stopped in week {0} of {1}. A cycle of {2} weeks is easier to finish.', x.ran, x.of, x.to)
  if (x.k === 'same') return t('You did {0} of {1} sessions. The same days and minutes suit you.', x.n, x.of)
  if (x.k === 'minutes') return x.because === 'missed' ? t('You did {0} of {1} sessions. With {2} minutes each they are easier to fit in.', x.n, x.of, x.to)
    : t('{0} of the {1} sessions you rated were hard. With {2} minutes each you recover better.', x.n, x.of, x.to)
  return x.because === 'missed' ? t('You did {0} of {1} sessions, about {2} a week. {3} days a week suit you better.', x.n, x.of, fmtNum(x.perWeek), x.to)
    : x.because === 'hard' ? t('{0} of the {1} sessions you rated were hard. With {2} days a week you recover better.', x.n, x.of, x.to)
    : t('You did {0} of {1} sessions and most were easy. You can go up to {2} days a week.', x.n, x.of, x.to)
}
