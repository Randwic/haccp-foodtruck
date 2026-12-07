// « Semaine relue » (lot 10) : lecture du payload week_review (partagée par le bilan et le mode Contrôle).
import type { WeekReviewPayload } from '../../../../shared/payloads.ts'

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function asWeekReview(p: unknown): WeekReviewPayload | null {
  if (!isObj(p) || typeof p.week_start !== 'string' || typeof p.issues !== 'number') return null
  const out: WeekReviewPayload = { week_start: p.week_start, issues: p.issues }
  if (typeof p.comment === 'string' && p.comment) out.comment = p.comment
  return out
}
