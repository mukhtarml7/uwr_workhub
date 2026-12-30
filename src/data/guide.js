// Finds what WorkHub can already do for someone's words. The list itself is in guideList.js.
import { GUIDES } from './guideList'
import { areaOf, levelOf, maySee, mayWork } from './areas'
import { canSee, leadsTrainers, navItemFor } from './nav'

const has = (text, group) => group.split('|').some((w) => new RegExp(`(^|[^a-z])${w}`).test(text))
/** Up to three things WorkHub already does that fit the words. What stands in the title counts for more. */
export const findGuides = (title, detail = '') => {
  const t = title.toLowerCase(), all = `${t} ${detail.toLowerCase()}`
  if (t.trim().length < 4) return []
  return GUIDES.map((g) => ({ g, n: g.words.every((w) => has(all, w)) ? g.words.filter((w) => has(t, w)).length / g.words.length : 0 }))
    .filter((x) => x.n >= 0.5).sort((a, b) => b.n - a.n || b.g.words.length - a.g.words.length).slice(0, 3).map((x) => x.g)
}

/** Whether someone can follow the steps with the access they have. */
export const canFollow = (g, m) => {
  if (!canSee(navItemFor(g.to.split('?')[0]), m)) return false
  if (g.leads && !leadsTrainers(m)) return false
  if (!g.area) return true
  const l = levelOf(m, g.area)
  return g.need === 'work' ? mayWork(l) : g.need === 'view' ? maySee(l) : l !== 'none'
}
/** The steps as text for the answer to a request. */
export const guideText = (g, m) => `WorkHub already does this: ${g.title}.\n${g.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}${canFollow(g, m) || !g.area ? '' : `\nYou need access to ${areaOf(g.area).label} for this. Ask for it with New request, Access to a page.`}`
