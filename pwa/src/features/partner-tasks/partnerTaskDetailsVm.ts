import type { PartnerReviewFlow, PartnerTaskAttempt, PartnerTaskDetails, PartnerTaskPhoto } from './partnerTaskTypes'

type PartnerReviewVm = {
  flow: PartnerReviewFlow
  titleKey: 'before' | 'after'
  attemptNumber: number
  submittedAt: string | null
  photos: PartnerTaskPhoto[]
}

export type PartnerTaskDetailsStatusKind =
  | 'waiting_before_submission'
  | 'review_before'
  | 'before_rejected_waiting'
  | 'waiting_after_submission'
  | 'review_after'
  | 'after_rejected_waiting'
  | 'done'

export type PartnerTaskDetailsVm = {
  orderId: string
  orderNumber: string
  location: string | null
  foremanContact: PartnerTaskDetails['foremanContact']
  workDocumentation: PartnerTaskDetails['workDocumentation']
  statusKind: PartnerTaskDetailsStatusKind
  currentReview: PartnerReviewVm | null
  approvedBefore: PartnerReviewVm | null
  approvedAfter: PartnerReviewVm | null
}

function latestAttempt(attempts: PartnerTaskAttempt[], status?: string): PartnerTaskAttempt | null {
  const filtered = status ? attempts.filter((attempt) => attempt.status === status) : attempts
  return [...filtered].sort((left, right) => right.attemptNumber - left.attemptNumber)[0] ?? null
}

function toReviewVm(flow: PartnerReviewFlow, attempt: PartnerTaskAttempt | null): PartnerReviewVm | null {
  if (!attempt) {
    return null
  }

  return {
    flow,
    titleKey: flow,
    attemptNumber: attempt.attemptNumber,
    submittedAt: attempt.submittedAt,
    photos: attempt.photos,
  }
}

function hasAction(details: PartnerTaskDetails, action: string): boolean {
  return details.availableActions.includes(action)
}

export function buildPartnerTaskDetailsVm(details: PartnerTaskDetails): PartnerTaskDetailsVm {
  const approvedBefore = toReviewVm('before', latestAttempt(details.beforeAttempts, 'approved'))
    ?? (details.beforePartnerConfirmation.status === 'confirmed' ? toReviewVm('before', latestAttempt(details.beforeAttempts)) : null)
  const approvedAfter = toReviewVm('after', latestAttempt(details.afterAttempts, 'approved'))
    ?? (details.afterPartnerConfirmation.status === 'confirmed' ? toReviewVm('after', latestAttempt(details.afterAttempts)) : null)
  const base = {
    orderId: details.orderId,
    orderNumber: details.orderNumber,
    location: details.location,
    foremanContact: details.foremanContact,
    workDocumentation: details.workDocumentation,
  }

  if (hasAction(details, 'approve_before') || hasAction(details, 'reject_before')) {
    return {
      ...base,
      statusKind: 'review_before',
      currentReview: toReviewVm('before', latestAttempt(details.beforeAttempts, 'pending')),
      approvedBefore,
      approvedAfter,
    }
  }

  if (details.beforePartnerConfirmation.status === 'rejected') {
    return {
      ...base,
      statusKind: 'before_rejected_waiting',
      currentReview: null,
      approvedBefore,
      approvedAfter,
    }
  }

  if (details.beforePartnerConfirmation.status !== 'confirmed') {
    return {
      ...base,
      statusKind: 'waiting_before_submission',
      currentReview: null,
      approvedBefore,
      approvedAfter,
    }
  }

  if (hasAction(details, 'approve_after') || hasAction(details, 'reject_after')) {
    return {
      ...base,
      statusKind: 'review_after',
      currentReview: toReviewVm('after', latestAttempt(details.afterAttempts, 'pending')),
      approvedBefore,
      approvedAfter,
    }
  }

  if (details.afterPartnerConfirmation.status === 'rejected') {
    return {
      ...base,
      statusKind: 'after_rejected_waiting',
      currentReview: null,
      approvedBefore,
      approvedAfter,
    }
  }

  return {
    ...base,
    statusKind: approvedAfter ? 'done' : 'waiting_after_submission',
    currentReview: null,
    approvedBefore,
    approvedAfter,
  }
}
