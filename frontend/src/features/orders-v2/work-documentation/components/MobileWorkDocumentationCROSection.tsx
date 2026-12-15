import { useState } from 'react'
import { Camera, Check, AlertTriangle, Scale, ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '../../../../shared/ui/Button'
import { Input } from '../../../../shared/ui/Input'

export type CROStatus = 'pending_measurement' | 'confirmed_by_coordinator' | 'not_applicable'

export interface CROPhotoSlot {
  key: 'nameplate' | 'scaleWithCylinder'
  label: string
  previewUrl: string | null
  hasPhoto: boolean
  selectedFile?: File | null
}

export interface MobileWorkDocumentationCROSectionProps {
  status: CROStatus
  quantity: string | null
  isEditing: boolean
  canEdit: boolean
  canCoordinatorComplete: boolean
  photoSlots: CROPhotoSlot[]
  quantityDraft: string
  onQuantityChange: (value: string) => void
  onPhotoSelect: (key: 'nameplate' | 'scaleWithCylinder', file: File | null) => void
  onSubmit: () => void
  onStartEdit: () => void
  onCancelEdit: () => void
  isSubmitting?: boolean
  submitError?: string | null
  t: (key: string) => string
  testId?: string
}

const statusStyles: Record<CROStatus, { bg: string; border: string; icon: typeof Check; label: string }> = {
  pending_measurement: {
    bg: 'bg-amber-50 dark:bg-amber-900/20',
    border: 'border-amber-400 dark:border-amber-600',
    icon: AlertTriangle,
    label: 'Oczekuje na pomiar',
  },
  confirmed_by_coordinator: {
    bg: 'bg-emerald-50 dark:bg-emerald-900/20',
    border: 'border-emerald-400 dark:border-emerald-600',
    icon: Check,
    label: 'Potwierdzony',
  },
  not_applicable: {
    bg: 'bg-slate-50 dark:bg-slate-800/50',
    border: 'border-slate-300 dark:border-slate-600',
    icon: AlertTriangle,
    label: 'Nie dotyczy',
  },
}

function CROPhotoUpload({
  slot,
  onSelect,
  disabled,
}: {
  slot: CROPhotoSlot
  onSelect: (file: File | null) => void
  disabled?: boolean
}) {
  const inputId = `cro-photo-${slot.key}`
  const hasImage = slot.previewUrl || slot.selectedFile
  const previewSrc = slot.selectedFile
    ? URL.createObjectURL(slot.selectedFile)
    : slot.previewUrl

  return (
    <div className="relative">
      <label
        htmlFor={inputId}
        className={`
          relative block aspect-[4/3] w-full overflow-hidden rounded-xl border-2 transition-all
          ${hasImage
            ? 'border-emerald-400 dark:border-emerald-600'
            : 'border-dashed border-slate-300 dark:border-slate-600 hover:border-primary'
          }
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        `}
      >
        {previewSrc ? (
          <>
            <img
              src={previewSrc}
              alt={slot.label}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 transition-opacity hover:opacity-100 flex items-center justify-center">
              <span className="rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-900">
                Zmien zdjecie
              </span>
            </div>
            <div className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500">
              <Check className="h-4 w-4 text-white" />
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 bg-slate-100 p-4 dark:bg-slate-800">
            <Camera className="h-10 w-10 text-slate-400" />
            <p className="text-center text-sm font-medium text-slate-600 dark:text-slate-400">
              {slot.label}
            </p>
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              Dodaj zdjecie
            </span>
          </div>
        )}
      </label>
      <input
        id={inputId}
        type="file"
        accept="image/*"
        disabled={disabled}
        onChange={(e) => onSelect(e.target.files?.[0] ?? null)}
        className="sr-only"
      />
    </div>
  )
}

export function MobileWorkDocumentationCROSection({
  status,
  quantity,
  isEditing,
  canEdit,
  canCoordinatorComplete,
  photoSlots,
  quantityDraft,
  onQuantityChange,
  onPhotoSelect,
  onSubmit,
  onStartEdit,
  onCancelEdit,
  isSubmitting,
  submitError,
  t,
  testId = 'mobile-work-documentation-cro-section',
}: MobileWorkDocumentationCROSectionProps) {
  const [isExpanded, setIsExpanded] = useState(true)
  const styles = statusStyles[status]
  const StatusIcon = styles.icon

  const nameplateSlot = photoSlots.find((s) => s.key === 'nameplate')
  const scaleSlot = photoSlots.find((s) => s.key === 'scaleWithCylinder')

  const hasNameplate = nameplateSlot?.hasPhoto || nameplateSlot?.selectedFile
  const hasScale = scaleSlot?.hasPhoto || scaleSlot?.selectedFile
  const hasQuantity = quantityDraft.trim().length > 0
  const canSubmit = hasNameplate && hasScale && hasQuantity

  // Read-only view
  if (!isEditing && !canCoordinatorComplete) {
    return (
      <section
        data-testid={testId}
        className={`rounded-2xl border-2 bg-white dark:bg-slate-800 ${styles.border}`}
      >
        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex w-full items-center justify-between gap-3 p-4 text-left"
        >
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-full ${styles.bg}`}>
              <Scale className="h-5 w-5 text-slate-600 dark:text-slate-400" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t('ordersV2.workDocumentation.cro.title')}
              </h3>
              <div className="flex items-center gap-2 mt-0.5">
                <StatusIcon className={`h-4 w-4 ${status === 'confirmed_by_coordinator' ? 'text-emerald-500' : 'text-amber-500'}`} />
                <span className="text-sm text-slate-600 dark:text-slate-400">{styles.label}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {quantity && (
              <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
                {quantity} kg
              </span>
            )}
            {isExpanded ? (
              <ChevronUp className="h-5 w-5 text-slate-400" />
            ) : (
              <ChevronDown className="h-5 w-5 text-slate-400" />
            )}
          </div>
        </button>

        {isExpanded && (
          <div className="border-t border-slate-200 p-4 dark:border-slate-700">
            <div className="grid grid-cols-2 gap-3">
              {photoSlots.map((slot) => (
                <div key={slot.key} className="space-y-2">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">{slot.label}</p>
                  {slot.previewUrl ? (
                    <div className="aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                      <img src={slot.previewUrl} alt={slot.label} className="h-full w-full object-cover" />
                    </div>
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 dark:border-slate-600 dark:bg-slate-800">
                      <Camera className="h-8 w-8 text-slate-400" />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {canEdit && (
              <Button
                type="button"
                variant="outline"
                onClick={onStartEdit}
                className="mt-4 w-full"
              >
                Edytuj dane CRO
              </Button>
            )}
          </div>
        )}
      </section>
    )
  }

  // Editing/Input view
  return (
    <section
      data-testid={testId}
      className={`rounded-2xl border-2 bg-white dark:bg-slate-800 ${styles.border}`}
    >
      <div className="p-4">
        <div className="flex items-center gap-3 mb-4">
          <div className={`flex h-10 w-10 items-center justify-center rounded-full ${styles.bg}`}>
            <Scale className="h-5 w-5 text-slate-600 dark:text-slate-400" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t('ordersV2.workDocumentation.cro.title')}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('ordersV2.workDocumentation.cro.coordinatorHint.pending')}
            </p>
          </div>
        </div>

        {/* Checklist */}
        <div className="space-y-2 mb-4">
          <ChecklistItem label="Zdjecie tabliczki znamionowej" isReady={!!hasNameplate} />
          <ChecklistItem label="Zdjecie wagi z butla" isReady={!!hasScale} />
          <ChecklistItem label="Ilosc odzyskanego gazu" isReady={hasQuantity} />
        </div>

        {/* Photo uploads */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          {nameplateSlot && (
            <CROPhotoUpload
              slot={nameplateSlot}
              onSelect={(file) => onPhotoSelect('nameplate', file)}
              disabled={isSubmitting}
            />
          )}
          {scaleSlot && (
            <CROPhotoUpload
              slot={scaleSlot}
              onSelect={(file) => onPhotoSelect('scaleWithCylinder', file)}
              disabled={isSubmitting}
            />
          )}
        </div>

        {/* Quantity input */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            Ilosc odzyskanego gazu (kg)
          </label>
          <Input
            label="Ilosc odzyskanego gazu (kg)"
            type="number"
            value={quantityDraft}
            onChange={(e) => onQuantityChange(e.target.value)}
            placeholder="np. 2.5"
            disabled={isSubmitting}
            className="text-lg font-semibold"
          />
        </div>

        {/* Error message */}
        {submitError && (
          <div className="mb-4 rounded-lg bg-red-100 px-3 py-2 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
            {t(submitError)}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2">
          {isEditing && (
            <Button
              type="button"
              variant="ghost"
              onClick={onCancelEdit}
              disabled={isSubmitting}
              className="flex-1"
            >
              Anuluj
            </Button>
          )}
          <Button
            type="button"
            onClick={onSubmit}
            disabled={!canSubmit || isSubmitting}
            loading={isSubmitting}
            className="flex-1"
          >
            {isEditing ? 'Zapisz zmiany' : 'Potwierdz CRO'}
          </Button>
        </div>
      </div>
    </section>
  )
}

function ChecklistItem({ label, isReady }: { label: string; isReady: boolean }) {
  return (
    <div
      className={`
        flex items-center justify-between gap-3 rounded-xl border px-3 py-2
        ${isReady
          ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-900/20'
          : 'border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/20'
        }
      `}
    >
      <span className={`text-sm font-medium ${isReady ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>
        {label}
      </span>
      <span className="text-base">{isReady ? '●' : '○'}</span>
    </div>
  )
}
