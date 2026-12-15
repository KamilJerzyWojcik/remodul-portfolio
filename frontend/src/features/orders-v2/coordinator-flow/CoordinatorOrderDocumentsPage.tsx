import { ArrowLeft, Download, ExternalLink, FileText, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useI18n } from '../../../i18n/I18nProvider'
import { saveBlobAsFile } from '../../../shared/api/fileDownload'
import { Card } from '../../../shared/ui/Card'
import { formatDate } from '../../../lib/utils'
import {
  downloadOrderV2GeneratedWorkDocumentationPdf,
  downloadOrderV2ModernizationProtocolPdf,
  downloadOrderV2SealedWorkDocumentationPdf,
  downloadOrderV2SignedModernizationProtocolPackage,
  downloadOrderV2TechnicalAdditionalAttachment,
  downloadOrderV2TechnicalPdf,
  getOrderV2Documents,
  type OrdersV2DocumentsManifest,
  type OrdersV2OrderDocumentCategory,
  type OrdersV2OrderDocumentItem,
} from '../ordersV2Api'
import {
  coordinatorOrderHref,
  coordinatorOrderSubpageHref,
  resolveCoordinatorReturnTo,
} from './coordinatorFlowAnchors'

const CATEGORY_ORDER: OrdersV2OrderDocumentCategory[] = ['specialist', 'workDocumentation', 'modernizationProtocol']

export function CoordinatorOrderDocumentsPage() {
  const { orderId } = useParams<{ orderId: string }>()
  const location = useLocation()
  const { t, language } = useI18n()
  const [manifest, setManifest] = useState<OrdersV2DocumentsManifest | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!orderId) {
      return
    }

    setError(null)
    const nextManifest = await getOrderV2Documents(orderId)
    setManifest(nextManifest)
  }, [orderId])

  useEffect(() => {
    let cancelled = false
    async function run() {
      setIsLoading(true)
      try {
        await load()
      } catch {
        if (!cancelled) setError('ordersV2.coordinatorFlow.documents.error')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [load])

  const itemsByCategory = useMemo(() => {
    const grouped = new Map<OrdersV2OrderDocumentCategory, OrdersV2OrderDocumentItem[]>()
    for (const category of CATEGORY_ORDER) {
      grouped.set(category, [])
    }

    for (const item of manifest?.items ?? []) {
      grouped.get(item.category)?.push(item)
    }

    return grouped
  }, [manifest?.items])

  async function handleDownload(item: OrdersV2OrderDocumentItem) {
    if (!orderId || item.status !== 'available') {
      return
    }

    setDownloadingKey(item.documentKey)
    try {
      const { blob, fileName } = await downloadDocument(orderId, item)
      saveBlobAsFile(blob, fileName || item.fileName || 'document.bin')
    } finally {
      setDownloadingKey(null)
    }
  }

  if (!orderId) {
    return <PageMessage title={t('ordersV2.coordinatorFlow.errors.missingOrderId')} />
  }

  if (isLoading) {
    return <PageMessage title={t('ordersV2.coordinatorFlow.documents.loading')} />
  }

  if (error || !manifest) {
    return <PageMessage title={t(error ?? 'ordersV2.coordinatorFlow.documents.error')} />
  }

  const returnTo = resolveCoordinatorReturnTo(location.search)
  const flowHref = coordinatorOrderHref(orderId, returnTo)
  const workDocumentationHref = coordinatorOrderSubpageHref(orderId, 'workDocumentation', returnTo)
  const locale = language === 'pl' ? 'pl-PL' : 'en-US'

  return (
    <main className="mx-auto grid w-full max-w-7xl gap-5 px-4 py-5 md:px-6" data-testid="coordinator-documents-page">
      <header className="grid gap-4 rounded-surface border border-border bg-surface px-4 py-4 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="grid gap-2">
            <Link className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink" to={flowHref}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t('ordersV2.coordinatorFlow.documents.backToFlow')}
            </Link>
            <div>
              <p className="text-sm font-medium text-muted">{t('ordersV2.coordinatorFlow.documents.kicker')}</p>
              <h1 className="text-2xl font-semibold text-ink md:text-3xl">{t('ordersV2.coordinatorFlow.documents.title')}</h1>
            </div>
          </div>
          <Link
            to={workDocumentationHref}
            data-testid="coordinator-documents-work-documentation-link"
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-surface border border-border bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-sm transition hover:bg-surface2"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            {t('ordersV2.coordinatorFlow.documents.openWorkDocumentation')}
          </Link>
        </div>
        <div className="grid gap-3 text-sm text-muted sm:grid-cols-3">
          <MetaPill label={t('ordersV2.coordinatorFlow.completed.orderNumber')} value={manifest.orderNumber} />
          <MetaPill label={t('ordersV2.coordinatorFlow.header.location')} value={manifest.location} />
          <MetaPill label={t('ordersV2.coordinatorFlow.header.executionDate')} value={formatDate(manifest.executionDate, undefined, locale)} />
        </div>
        <p className="max-w-3xl text-sm text-muted">{t('ordersV2.coordinatorFlow.documents.description')}</p>
      </header>

      <div className="grid gap-4">
        {CATEGORY_ORDER.map((category) => (
          <DocumentSection
            key={category}
            category={category}
            items={itemsByCategory.get(category) ?? []}
            locale={locale}
            t={t}
            downloadingKey={downloadingKey}
            onDownload={handleDownload}
          />
        ))}
      </div>
    </main>
  )
}

function DocumentSection({
  category,
  items,
  locale,
  t,
  downloadingKey,
  onDownload,
}: {
  category: OrdersV2OrderDocumentCategory
  items: OrdersV2OrderDocumentItem[]
  locale: string
  t: (key: string) => string
  downloadingKey: string | null
  onDownload: (item: OrdersV2OrderDocumentItem) => void
}) {
  return (
    <section
      className="grid gap-3 rounded-surface border border-border bg-surface p-4 shadow-sm"
      data-testid={`coordinator-documents-section-${categoryTestId(category)}`}
    >
      <div className="flex items-center gap-2">
        <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
        <h2 className="text-lg font-semibold text-ink">{t(`ordersV2.coordinatorFlow.documents.sections.${category}`)}</h2>
      </div>
      <div className="grid gap-2">
        {items.map((item) => (
          <DocumentRow
            key={item.documentKey}
            item={item}
            locale={locale}
            t={t}
            isDownloading={downloadingKey === item.documentKey}
            onDownload={() => onDownload(item)}
          />
        ))}
      </div>
    </section>
  )
}

function categoryTestId(category: OrdersV2OrderDocumentCategory): string {
  return category.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
}

function DocumentRow({
  item,
  locale,
  t,
  isDownloading,
  onDownload,
}: {
  item: OrdersV2OrderDocumentItem
  locale: string
  t: (key: string) => string
  isDownloading: boolean
  onDownload: () => void
}) {
  const isAvailable = item.status === 'available'
  return (
    <div
      className="grid gap-3 rounded-surface border border-border bg-surface2 px-3 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
      data-testid={`coordinator-documents-row-${item.documentKey}`}
    >
      <div className="grid min-w-0 gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${isAvailable ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>
            {t(`ordersV2.coordinatorFlow.documents.status.${item.status}`)}
          </span>
        </div>
        {isAvailable ? (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <span>{t('ordersV2.coordinatorFlow.documents.labels.file')}: {item.fileName}</span>
            <span>{t('ordersV2.coordinatorFlow.documents.labels.source')}: {item.sourceRole}</span>
            {item.createdAt ? (
              <span>{t('ordersV2.coordinatorFlow.documents.labels.createdAt')}: {formatDate(item.createdAt, undefined, locale)}</span>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted">{t('ordersV2.coordinatorFlow.documents.pending')}</p>
        )}
      </div>
      {isAvailable ? (
        <button
          type="button"
          data-testid={`coordinator-documents-download-${item.documentKey}`}
          onClick={onDownload}
          disabled={isDownloading}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-surface bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isDownloading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
          {t('ordersV2.coordinatorFlow.documents.download')}
        </button>
      ) : null}
    </div>
  )
}

async function downloadDocument(orderId: string, item: OrdersV2OrderDocumentItem): Promise<{ blob: Blob; fileName: string }> {
  switch (item.downloadKind) {
    case 'technicalPdf':
      if (item.technology !== 'old' && item.technology !== 'new') {
        throw new Error('Missing technical document kind.')
      }
      return downloadOrderV2TechnicalPdf(orderId, item.technology)
    case 'technicalAdditionalAttachment':
      if (!item.attachmentId) {
        throw new Error('Missing technical attachment id.')
      }
      return downloadOrderV2TechnicalAdditionalAttachment(orderId, item.attachmentId)
    case 'generatedWorkDocumentationPdf':
      return downloadOrderV2GeneratedWorkDocumentationPdf(orderId)
    case 'sealedWorkDocumentationPdf':
      return downloadOrderV2SealedWorkDocumentationPdf(orderId)
    case 'modernizationProtocolPdf':
      return downloadOrderV2ModernizationProtocolPdf(orderId)
    case 'signedModernizationProtocolPackage':
      return downloadOrderV2SignedModernizationProtocolPackage(orderId)
    default:
      throw new Error('Unsupported document download kind.')
  }
}

function MetaPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-surface border border-border bg-surface2 px-3 py-2">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-sm font-medium text-ink">{value}</div>
    </div>
  )
}

function PageMessage({ title }: { title: string }) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <Card className="rounded-surface border border-border bg-surface p-5">
        <p className="text-sm text-ink">{title}</p>
      </Card>
    </main>
  )
}
