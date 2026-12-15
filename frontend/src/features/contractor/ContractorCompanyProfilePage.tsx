import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import { Building2, FileImage, Sparkles, Upload } from 'lucide-react'
import { useI18n } from '../../i18n/I18nProvider'
import { useAbortableEffect } from '../../shared/hooks/useAbortableEffect'
import { Button } from '../../shared/ui/Button'
import { Card } from '../../shared/ui/Card'
import { Input } from '../../shared/ui/Input'
import { useAuth } from '../auth/AuthProvider'
import { isApiError } from '../auth/authErrors'
import type { ContractorCompanyProfile } from './contractorCompanyProfileApi'
import * as contractorCompanyProfileApi from './contractorCompanyProfileApi'

export function ContractorCompanyProfilePage() {
  const { session } = useAuth()
  const { t } = useI18n()
  const logoInputRef = useRef<HTMLInputElement>(null)

  const [profile, setProfile] = useState<ContractorCompanyProfile | null>(null)
  const [companyName, setCompanyName] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [uploadHint, setUploadHint] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isRemovingLogo, setIsRemovingLogo] = useState(false)
  useAbortableEffect((signal) => {
    contractorCompanyProfileApi
      .getCompanyProfile()
      .then((nextProfile) => {
        if (signal.aborted) return
        setProfile(nextProfile)
        setCompanyName(nextProfile.companyName)
      })
      .catch(() => {
        if (signal.aborted) return
        setActionError(t('contractor.company.errors.load'))
      })
  }, [t])

  async function handleSave() {
    setActionError(null)
    setIsSaving(true)

    try {
      const nextProfile = await contractorCompanyProfileApi.updateCompanyProfile({
        companyName,
      })
      setProfile(nextProfile)
      setCompanyName(nextProfile.companyName)
    } catch (error: unknown) {
      if (isApiError(error) && error.fieldErrors.some((item) => item.field === 'companyName')) {
        setActionError(t('contractor.company.errors.invalidName'))
      } else {
        setActionError(t('contractor.company.errors.save'))
      }
    } finally {
      setIsSaving(false)
    }
  }

  async function handleLogoSelected(file: File | null) {
    if (!file) return

    setActionError(null)
    setUploadHint(file.name)
    setIsUploading(true)

    try {
      const nextProfile = await contractorCompanyProfileApi.uploadCompanyLogo(file)
      setProfile(nextProfile)
      setCompanyName(nextProfile.companyName)
      setUploadHint(null)
    } catch (error: unknown) {
      if (isApiError(error)) {
        setActionError(t('contractor.company.errors.logoInvalid'))
      } else {
        setActionError(t('contractor.company.errors.logoUpload'))
      }
    } finally {
      setIsUploading(false)
      if (logoInputRef.current) {
        logoInputRef.current.value = ''
      }
    }
  }

  async function handleRemoveLogo() {
    if (!profile?.hasLogo) return

    setActionError(null)
    setIsRemovingLogo(true)

    try {
      await contractorCompanyProfileApi.removeCompanyLogo()
      setProfile({
        ...profile,
        hasLogo: false,
        logoDataUrl: null,
        logoUpdatedAtUtc: null,
      })
    } catch {
      setActionError(t('contractor.company.errors.logoRemove'))
    } finally {
      setIsRemovingLogo(false)
    }
  }

  const companyInitials = buildInitials(companyName || profile?.companyName || session?.companyName || 'R')
  const lastUpdatedLabel = formatUpdatedAt(profile?.logoUpdatedAtUtc)

  return (
    <div data-testid="contractor-company-page" className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,420px)]">
        <Card className="overflow-hidden p-0">
          <div className="border-b border-border bg-[linear-gradient(135deg,rgba(15,23,42,0.04),rgba(2,132,199,0.08),rgba(249,115,22,0.08))] px-6 py-6 sm:px-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
              <Sparkles className="h-3.5 w-3.5" />
              {t('contractor.company.kicker')}
            </div>
            <h1 className="mt-4 max-w-2xl text-2xl font-semibold tracking-tight text-slate-950 sm:text-[2rem]">
              {t('contractor.company.title')}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
              {t('contractor.company.description')}
            </p>
          </div>

          <div className="grid gap-6 px-6 py-6 sm:px-7 lg:grid-cols-[minmax(0,1fr)_280px]">
            <section className="space-y-5">
              <div className="rounded-[28px] border border-border bg-surface2/80 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-ink">{t('contractor.company.fields.companyName')}</div>
                    <p className="mt-1 text-sm text-muted">{t('contractor.company.fields.companyNameHint')}</p>
                  </div>
                  <div className="rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-500 shadow-sm">
                    {t('contractor.company.preview.badge')}
                  </div>
                </div>

                <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
                  <Input
                    id="contractorCompanyName"
                    testId="contractor-company-name"
                    label={t('contractor.company.fields.companyName')}
                    value={companyName}
                    onChange={(event) => setCompanyName(event.target.value)}
                  />
                  <div className="flex items-end">
                    <Button
                      type="button"
                      testId="contractor-company-save"
                      loading={isSaving}
                      onClick={handleSave}
                    >
                      {t('contractor.company.actions.save')}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="rounded-[28px] border border-border bg-slate-950 px-5 py-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">{t('contractor.company.fields.logo')}</div>
                    <p className="mt-1 text-sm text-slate-300">{t('contractor.company.fields.logoHint')}</p>
                  </div>
                  <div className="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-300">
                    {t('contractor.company.logoSpec')}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-3">
                  <input
                    ref={logoInputRef}
                    data-testid="contractor-company-logo-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(event) => handleLogoSelected(event.target.files?.[0] ?? null)}
                  />

                  <Button
                    type="button"
                    variant="secondary"
                    testId="contractor-company-upload"
                    loading={isUploading}
                    leftIcon={<Upload className="h-4 w-4" />}
                    className="border-white/20 bg-white/10 text-white hover:bg-white/15"
                    onClick={() => logoInputRef.current?.click()}
                  >
                    {profile?.hasLogo ? t('contractor.company.actions.replaceLogo') : t('contractor.company.actions.uploadLogo')}
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    testId="contractor-company-remove-logo"
                    disabled={!profile?.hasLogo}
                    loading={isRemovingLogo}
                    className="text-white hover:bg-white/10"
                    onClick={handleRemoveLogo}
                  >
                    {t('contractor.company.actions.removeLogo')}
                  </Button>
                </div>

                <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200">
                  {uploadHint
                    ? `${t('contractor.company.uploading')}: ${uploadHint}`
                    : profile?.hasLogo
                      ? `${t('contractor.company.lastUpdated')}: ${lastUpdatedLabel}`
                      : t('contractor.company.emptyLogo')}
                </div>
              </div>

              {actionError ? (
                <div
                  data-testid="contractor-company-error"
                  role="alert"
                  className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600"
                >
                  {actionError}
                </div>
              ) : null}
            </section>

            <aside className="space-y-4">
              <div className="rounded-[32px] border border-border bg-[#f6f1ea] p-5 shadow-[0_24px_80px_-48px_rgba(15,23,42,0.5)]">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                    {t('contractor.company.preview.sheet')}
                  </div>
                  <div className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-slate-500 shadow-sm">
                    A4 PDF
                  </div>
                </div>

                <div className="mt-4 rounded-[28px] bg-white p-5 shadow-[0_22px_50px_-34px_rgba(15,23,42,0.35)]">
                  <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
                    <div className="flex items-center gap-3">
                      {profile?.logoDataUrl ? (
                        <img
                          src={profile.logoDataUrl}
                          alt={t('contractor.company.preview.logoAlt')}
                          data-testid="contractor-company-logo-preview"
                          className="h-16 w-32 shrink-0 rounded-2xl border border-slate-200 bg-white object-contain p-2"
                        />
                      ) : (
                        <div
                          data-testid="contractor-company-logo-fallback"
                          className="flex h-16 w-32 shrink-0 items-center justify-center rounded-2xl bg-slate-950 px-3 text-sm font-semibold text-white"
                        >
                          {companyInitials}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {companyName || profile?.companyName || t('contractor.company.preview.companyFallback')}
                        </div>
                        <div className="mt-1 truncate text-xs text-slate-500">
                          {t('contractor.company.preview.documentTitle')}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-full bg-slate-950 px-3 py-1 text-[11px] font-medium text-white">
                      {t('contractor.company.preview.watermark')}
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <PreviewRow icon={<Building2 className="h-4 w-4" />} label={t('contractor.company.preview.sectionClient')} />
                    <PreviewRow icon={<FileImage className="h-4 w-4" />} label={t('contractor.company.preview.sectionPhotos')} />
                    <PreviewRow icon={<Sparkles className="h-4 w-4" />} label={t('contractor.company.preview.sectionFinish')} />
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </Card>
      </div>
    </div>
  )
}

function PreviewRow({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-500 shadow-sm">
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </div>
  )
}

function buildInitials(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'R'
}

function formatUpdatedAt(value: string | null | undefined): string {
  if (!value) return '-'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'

  return new Intl.DateTimeFormat('pl-PL', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}
