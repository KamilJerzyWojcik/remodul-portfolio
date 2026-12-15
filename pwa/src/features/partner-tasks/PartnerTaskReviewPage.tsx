import { Button, Card } from '@remodul/ui-web'
import { Check, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useI18n, type MessageKey } from '../../i18n/I18nProvider'
import { PwaScreenScaffold } from '../../shared/ui/PwaMobileLayout'
import { buildPartnerTaskDetailsVm } from './partnerTaskDetailsVm'
import { fetchPartnerTaskPhotoPreview } from './partnerTasksApi'
import { usePartnerTasksRuntime } from './PartnerTasksRuntimeContext'
import type { PartnerReviewFlow, PartnerTaskPhoto } from './partnerTaskTypes'

const REJECT_NOTE_MAX_LENGTH = 300
type PartnerReviewDecisionMode = 'decision' | 'rejection_reason'

function isReviewFlow(flow: string | undefined): flow is PartnerReviewFlow {
  return flow === 'before' || flow === 'after'
}

function reviewLabelKey(flow: PartnerReviewFlow): MessageKey {
  return flow === 'before' ? 'partnerTasks.review.beforeTitle' : 'partnerTasks.review.afterTitle'
}

function getPhotoPrimaryLabel(photo: PartnerTaskPhoto, fallbackLabel: string): string {
  return typeof photo.primaryTag === 'string' && photo.primaryTag.trim().length > 0
    ? photo.primaryTag
    : fallbackLabel
}

function getAdditionalTagLabels(photo: PartnerTaskPhoto): string[] {
  return (photo.additionalTags ?? [])
    .map((tag) => tag.value.trim())
    .filter((value) => value.length > 0)
}

function PhotoPreview({
  photo,
  onOpen,
}: {
  photo: PartnerTaskPhoto
  onOpen: (preview: { url: string; label: string }) => void
}) {
  const { t } = useI18n()
  const label = getPhotoPrimaryLabel(photo, t('partnerTasks.review.photoFallbackLabel'))
  const additionalTags = getAdditionalTagLabels(photo)
  const [objectUrl, setObjectUrl] = useState<string | null>(photo.previewUrl?.startsWith('data:') ? photo.previewUrl : null)

  useEffect(() => {
    if (!photo.previewUrl || photo.previewUrl.startsWith('data:')) {
      return undefined
    }

    const controller = new AbortController()
    let currentObjectUrl: string | null = null
    void fetchPartnerTaskPhotoPreview(photo.previewUrl, controller.signal)
      .then((blob) => {
        currentObjectUrl = URL.createObjectURL(blob)
        setObjectUrl(currentObjectUrl)
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setObjectUrl(null)
        }
      })

    return () => {
      controller.abort()
      if (currentObjectUrl) {
        URL.revokeObjectURL(currentObjectUrl)
      }
    }
  }, [photo.previewUrl])

  return (
    <button
      type="button"
      data-testid="pwa-partner-review-photo"
      onClick={() => {
        if (objectUrl) {
          onOpen({ url: objectUrl, label })
        }
      }}
      className="ui-focus-ring overflow-hidden rounded-3xl border border-border bg-surface text-left transition hover:bg-surface-2"
    >
      {objectUrl ? (
        <img data-testid="pwa-partner-review-photo-image" src={objectUrl} alt={label} className="aspect-[4/3] w-full object-cover" />
      ) : (
        <div className="flex aspect-[4/3] w-full items-center justify-center bg-surface-2 px-4 text-center text-sm font-semibold text-muted">
          {t('partnerTasks.review.previewMissing')}
        </div>
      )}
      <div className="space-y-1 px-4 py-3">
        <p className="text-sm font-semibold text-ink">{label}</p>
        {additionalTags.length > 0 ? (
          <p className="text-xs text-muted">{additionalTags.join(', ')}</p>
        ) : null}
      </div>
    </button>
  )
}

export function PartnerTaskReviewPage() {
  const { orderId, flow } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { t } = useI18n()
  const {
    decidePartnerReview,
    detailsByOrderId,
    isHydrated,
    refreshTaskDetails,
    syncState,
  } = usePartnerTasksRuntime()
  const [isRefreshingDetails, setIsRefreshingDetails] = useState(false)
  const [decisionMode, setDecisionMode] = useState<PartnerReviewDecisionMode>('decision')
  const [rejectNote, setRejectNote] = useState('')
  const [showValidation, setShowValidation] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [selectedPhoto, setSelectedPhoto] = useState<{ url: string; label: string } | null>(null)
  const rejectNoteRef = useRef<HTMLTextAreaElement>(null)
  const details = orderId ? detailsByOrderId[orderId] : null
  const vm = useMemo(() => (details ? buildPartnerTaskDetailsVm(details) : null), [details])
  const currentReview = vm?.currentReview ?? null
  const review = currentReview?.flow === flow
    ? currentReview
    : flow === 'before'
      ? vm?.approvedBefore
      : vm?.approvedAfter
  const isReadOnlyReview = !!review && review !== currentReview
  const isOffline = syncState === 'offline'
  const trimmedRejectNote = rejectNote.trim()
  const rejectNoteInvalid = trimmedRejectNote.length === 0 || trimmedRejectNote.length > REJECT_NOTE_MAX_LENGTH
  const rejectNoteErrorKey = trimmedRejectNote.length > REJECT_NOTE_MAX_LENGTH
    ? 'partnerTasks.review.rejectNoteTooLong'
    : 'partnerTasks.review.rejectNoteRequired'
  const showRejectNoteError = decisionMode === 'rejection_reason' && showValidation && rejectNoteInvalid
  const fromTab = new URLSearchParams(location.search).get('fromTab') === 'completed' ? 'completed' : 'active'

  useEffect(() => {
    if (!orderId) {
      return undefined
    }

    let disposed = false
    setIsRefreshingDetails(true)
    void Promise.resolve(refreshTaskDetails(orderId)).finally(() => {
      if (!disposed) {
        setIsRefreshingDetails(false)
      }
    })

    return () => {
      disposed = true
    }
  }, [orderId, refreshTaskDetails])

  useEffect(() => {
    if (decisionMode === 'rejection_reason') {
      rejectNoteRef.current?.focus()
    }
  }, [decisionMode])

  function openRejectionReason() {
    setDecisionMode('rejection_reason')
    setShowValidation(false)
  }

  function cancelRejectionReason() {
    setDecisionMode('decision')
    setRejectNote('')
    setShowValidation(false)
  }

  if (!orderId || !isReviewFlow(flow)) {
    return <Navigate to="/tasks" replace />
  }

  async function submit(decision: 'approved' | 'rejected') {
    if (!orderId || !isReviewFlow(flow) || isReadOnlyReview || isOffline || submitting) {
      return
    }

    if (decision === 'rejected' && rejectNoteInvalid) {
      setShowValidation(true)
      return
    }

    setSubmitting(true)
    try {
      await decidePartnerReview(orderId, flow, {
        decision,
        note: decision === 'rejected' ? trimmedRejectNote : undefined,
      })
      navigate(`/tasks/${orderId}?fromTab=${fromTab}`)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PwaScreenScaffold
      testId="pwa-partner-review-page"
      contentMaxWidth="5xl"
      contentClassName="gap-6"
    >
        {!review && (isRefreshingDetails || !isHydrated || syncState === 'preparing' || syncState === 'reconnecting') ? (
          <Card className="animate-pulse space-y-4 bg-surface">
            <div className="h-6 w-56 rounded bg-surface-2" />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="h-56 rounded-3xl bg-surface-2" />
              <div className="h-56 rounded-3xl bg-surface-2" />
            </div>
          </Card>
        ) : null}

        {review ? (
          <>
            <Card className="space-y-3 bg-surface">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                {t('partnerTasks.review.eyebrow')}
              </p>
              <div className="space-y-1">
                <h1 className="text-3xl font-semibold tracking-tight text-ink">{t(reviewLabelKey(flow))}</h1>
                <p className="text-sm text-muted">
                  {t('partnerTasks.review.attemptPrefix')} {review.attemptNumber}
                </p>
              </div>
            </Card>

            <div className="grid gap-4 md:grid-cols-2">
              {review.photos.map((photo) => (
                <PhotoPreview key={photo.mediaId} photo={photo} onOpen={setSelectedPhoto} />
              ))}
            </div>

            {!isReadOnlyReview ? (
              <Card className="space-y-4 bg-surface">
                {isOffline ? (
                  <p className="rounded-2xl border border-border bg-surface-2 px-4 py-3 text-sm font-medium text-muted">
                    {t('partnerTasks.review.offlineDecision')}
                  </p>
                ) : null}

                <div className="space-y-1">
                  <h2 className="text-xl font-semibold text-ink">
                    {t(decisionMode === 'rejection_reason'
                      ? 'partnerTasks.review.rejectReasonTitle'
                      : 'partnerTasks.review.decisionTitle')}
                  </h2>
                  <p className="text-sm leading-6 text-muted">
                    {t(decisionMode === 'rejection_reason'
                      ? 'partnerTasks.review.rejectReasonHint'
                      : 'partnerTasks.review.decisionHint')}
                  </p>
                </div>

                {showRejectNoteError ? (
                  <div className="rounded-2xl border border-danger-accent/30 bg-surface-2 px-4 py-3 text-sm font-semibold text-ink">
                    {t(rejectNoteErrorKey)}
                  </div>
                ) : null}

                {decisionMode === 'rejection_reason' ? (
                  <div className="space-y-2">
                    <label htmlFor="partner-review-reject-note" className="text-sm font-semibold text-ink">
                      {t('partnerTasks.review.rejectNoteLabel')}
                    </label>
                    <p id="partner-review-reject-note-hint" className="text-sm leading-6 text-muted">
                      {t('partnerTasks.review.rejectNoteHint')}
                    </p>
                    <textarea
                      ref={rejectNoteRef}
                      id="partner-review-reject-note"
                      data-testid="pwa-partner-review-reject-note"
                      value={rejectNote}
                      maxLength={REJECT_NOTE_MAX_LENGTH}
                      aria-invalid={showRejectNoteError}
                      aria-describedby={showRejectNoteError ? 'partner-review-reject-note-error' : 'partner-review-reject-note-hint'}
                      onChange={(event) => setRejectNote(event.target.value)}
                      onBlur={() => setShowValidation(true)}
                      className="min-h-32 w-full rounded-3xl border border-border bg-surface-2 px-4 py-3 text-base text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                    {showRejectNoteError ? (
                      <p id="partner-review-reject-note-error" className="text-sm font-semibold text-danger-accent">
                        {t(rejectNoteErrorKey)}
                      </p>
                    ) : null}
                    <p className="text-xs text-muted">{rejectNote.length}/{REJECT_NOTE_MAX_LENGTH}</p>
                  </div>
                ) : null}

                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  {decisionMode === 'rejection_reason' ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        testId="pwa-partner-review-cancel-reject"
                        disabled={submitting}
                        onClick={cancelRejectionReason}
                      >
                        {t('partnerTasks.review.cancelReject')}
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        testId="pwa-partner-review-submit-reject"
                        disabled={isOffline || submitting || rejectNoteInvalid}
                        loading={submitting}
                        leftIcon={<X className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => void submit('rejected')}
                      >
                        {t('partnerTasks.review.rejectSubmit')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="danger"
                        testId="pwa-partner-review-reject"
                        disabled={isOffline || submitting}
                        leftIcon={<X className="h-4 w-4" aria-hidden="true" />}
                        onClick={openRejectionReason}
                      >
                        {t('partnerTasks.review.reject')}
                      </Button>
                      <Button
                        type="button"
                        testId="pwa-partner-review-approve"
                        disabled={isOffline || submitting}
                        loading={submitting}
                        leftIcon={<Check className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => void submit('approved')}
                      >
                        {t('partnerTasks.review.approve')}
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            ) : null}
          </>
        ) : null}

      {selectedPhoto ? (
        <button
          type="button"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 px-4 py-8"
          onClick={() => setSelectedPhoto(null)}
          aria-label={t('partnerTasks.review.closePreview')}
        >
          <img
            src={selectedPhoto.url}
            alt={selectedPhoto.label}
            className="max-h-full max-w-full rounded-3xl object-contain"
          />
        </button>
      ) : null}
    </PwaScreenScaffold>
  )
}
