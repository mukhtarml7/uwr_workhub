// Sales & Marketing numbers, worked out from the lead log the same way the planner sheets do.
// Counting rules (from the operating guides): an enquiry counts in the month it came in;
// enrolled means fee paid (Paid or Active) and counts in its closed month; lost counts in its closed month.
import { addDaysIso, mondayOf, today, toIso } from './dates'
import { OPEN_LEAD } from './constants'

export const monthStart = (iso = today()) => iso.slice(0, 8) + '01'
export const nextMonth = (m) => { const d = new Date(m + 'T00:00:00'); d.setMonth(d.getMonth() + 1); return monthStart(toIso(d)) }
export const prevMonth = (m) => { const d = new Date(m + 'T00:00:00'); d.setDate(0); return monthStart(toIso(d)) }
export const monthLabel = (m) => new Date(m + 'T00:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

const inRange = (d, from, to) => !!d && d >= from && d < to
export const isEnrolled = (l) => l.status === 'Paid' || l.status === 'Active'
export const isOpen = (l) => OPEN_LEAD.includes(l.status)
export const aed = (n) => `AED ${Math.round(Number(n) || 0).toLocaleString()}`

/** Enquiries, enrolled, lost and the main reason lost for leads in [from, to), optionally one program. */
export function leadStats(leads, from, to, programId) {
  const mine = programId ? leads.filter((l) => l.programId === programId) : leads
  const enquiries = mine.filter((l) => inRange(l.enquiryDate, from, to))
  const enrolled = mine.filter((l) => isEnrolled(l) && inRange(l.closedDate, from, to))
  const lost = mine.filter((l) => l.status === 'Lost' && inRange(l.closedDate, from, to))
  const reasons = lost.reduce((acc, l) => ({ ...acc, [l.reasonLost || 'Not given']: (acc[l.reasonLost || 'Not given'] || 0) + 1 }), {})
  const mainReason = Object.entries(reasons).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
  const decided = enrolled.length + lost.length
  return {
    enquiries: enquiries.length, enrolled: enrolled.length, lost: lost.length, mainReason,
    conversion: decided ? enrolled.length / decided : null,
    collected: enrolled.reduce((n, l) => n + (Number(l.fee) || 0), 0),
    trials: mine.filter((l) => inRange(l.trialDate, from, to)).length,
  }
}

/** One row per program for a month: Sales target vs enrolled, and Marketing's enquiry target. */
export function targetRows(programs, targets, leads, month) {
  const to = nextMonth(month)
  return programs.filter((p) => p.active !== false).map((p) => {
    const t = targets.find((x) => x.month === month && x.programId === p.id)
    const s = leadStats(leads, month, to, p.id)
    const target = t?.enrolmentTarget ?? 0
    const rate = t?.conversionRate ?? 0.3
    const enquiryTarget = target ? Math.ceil(target / rate) : 0
    return { program: p, t, focus: !!t?.focus, target, rate, enquiryTarget, ...s,
      gap: Math.max(target - s.enrolled, 0), pct: target ? Math.round((s.enrolled / target) * 100) : null,
      enquiryGap: Math.max(enquiryTarget - s.enquiries, 0) }
  })
}

/** Leads needing a call today: follow-up due, or a new enquiry not contacted. */
export const followUpsDue = (leads, day = today()) => leads.filter((l) => isOpen(l) && l.nextFollowUp && l.nextFollowUp <= day)
/** New enquiries not contacted within 24 hours (the guide's first-contact rule). */
export const uncontacted = (leads, day = today()) => leads.filter((l) => l.status === 'New' && l.enquiryDate && l.enquiryDate < day)
/** Leads that waited more than 48 hours for first contact, for the weekly report. */
export const slowContact = (leads, from, to) => leads.filter((l) => inRange(l.enquiryDate, from, to) && (
  l.firstContactAt ? new Date(l.firstContactAt) - new Date(l.enquiryDate + 'T00:00:00') > 2 * 864e5 : addDaysIso(l.enquiryDate, 2) < today()))
/** Fees not paid yet: reminder day 1, call after 7 days, escalate to the owner after 14 days. */
export const unpaid = (leads) => leads.filter((l) => l.status === 'Enrolled - unpaid')
export const unpaidDays = (l) => (l.unpaidSince ? Math.round((new Date(today() + 'T00:00:00') - new Date(l.unpaidSince + 'T00:00:00')) / 864e5) : 0)

export const thisWeek = () => mondayOf(today())
export const weekRange = (ws) => [ws, addDaysIso(ws, 7)]
