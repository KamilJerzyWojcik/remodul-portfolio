import { render, screen } from '@testing-library/react'
import { I18nProvider, useI18n } from './I18nProvider'
import { MESSAGES } from './messages'

function TranslationProbe({ translationKey }: { translationKey: unknown }) {
  const { t } = useI18n()
  return <span data-testid="translation">{t(translationKey as string)}</span>
}

describe('I18nProvider', () => {
  it('does not crash when translation key is undefined', () => {
    expect(() => {
      render(
        <I18nProvider>
          <TranslationProbe translationKey={undefined} />
        </I18nProvider>,
      )
    }).not.toThrow()

    expect(screen.getByTestId('translation')).toHaveTextContent('')
  })

  it('keeps Orders v2 user-facing copy business-oriented in Polish and English', () => {
    expect(MESSAGES.pl.ordersV2.coordinatorFlow.header.kicker).toBe('Realizacja zlecenia')
    expect(MESSAGES.en.ordersV2.coordinatorFlow.header.kicker).toBe('Order execution')
    expect(MESSAGES.pl.ordersV2.coordinatorFlow.waiting.description).toBe(
      'Ten krok jest tylko informacyjny. Pełny kontekst sprawdzisz w podglądzie zlecenia.',
    )
    expect(MESSAGES.en.ordersV2.coordinatorFlow.waiting.description).toBe(
      'This step is informational. The full context is available in the order overview.',
    )
    expect(MESSAGES.pl.ordersV2.coordinatorFlow.completed.description).toBe(
      'Płatność potwierdzona. Dokumenty i historia są zapisane przy zleceniu.',
    )
    expect(MESSAGES.en.ordersV2.coordinatorFlow.completed.description).toBe(
      'Payment is confirmed. Documents and history are saved with the order.',
    )
    expect(MESSAGES.pl.ordersV2.coordinatorFlow.actions.openOverview).toBe('Podgląd zlecenia')
    expect(MESSAGES.en.ordersV2.coordinatorFlow.actions.openOverview).toBe('Order overview')
    expect(MESSAGES.pl.ordersV2.planning.todayBoard.subtitle).toBe('Najważniejsze sprawy koordynatora na dziś.')
    expect(MESSAGES.en.ordersV2.planning.todayBoard.subtitle).toBe("The coordinator's priority work for today.")
    expect(MESSAGES.pl.ordersV2.planning.todayBoard.empty).toBe('Brak spraw w tej grupie.')
    expect(MESSAGES.en.ordersV2.planning.todayBoard.empty).toBe('No orders in this group.')
    expect(MESSAGES.pl.ordersV2.kicker).toBe('Zlecenia')
    expect(MESSAGES.en.ordersV2.kicker).toBe('Orders')
    expect(MESSAGES.pl.ordersV2.noAccess.eyebrow).toBe('Zlecenia')
    expect(MESSAGES.en.ordersV2.noAccess.eyebrow).toBe('Orders')
    expect(MESSAGES.pl.ordersV2.details.stage3ReadonlyTitle).toBe('Etap 3: podsumowanie i rozliczenie')
    expect(MESSAGES.en.ordersV2.details.stage3ReadonlyTitle).toBe('Stage 3: summary and settlement')
    expect(MESSAGES.pl.ordersV2.details.stage4ReadonlyTitle).toBe('Etap 4: płatność i faktura')
    expect(MESSAGES.en.ordersV2.details.stage4ReadonlyTitle).toBe('Stage 4: payment and invoice')
    expect(MESSAGES.pl.ordersV2.details.dangerZoneTitle).toBe('Działania krytyczne')
    expect(MESSAGES.en.ordersV2.details.dangerZoneTitle).toBe('Critical actions')
    expect(MESSAGES.pl.ordersV2.workDocumentation.eyebrow).toBe('Dokumentacja prac')
    expect(MESSAGES.pl.ordersV2.workDocumentation.title).toBe('Dokumentacja prac')
    expect(MESSAGES.pl.ordersV2.workDocumentation.decisionPanel.title).toBe('Co dalej z dokumentacja prac?')
    expect(MESSAGES.pl.ordersV2.coordinatorPlanner.documents.executionReady).toBe('Dokumentacja prac jest juz dodana.')
    expect(MESSAGES.pl.ordersV2.coordinatorPlanner.documents.executionMissing).toBe('Brakuje dokumentacji prac.')
    expect(MESSAGES.pl.ordersV2.settlement.workDocumentationPdf).toBe('Dokumentacja prac (PDF)')
    expect(MESSAGES.pl.ordersV2.settlement.workDocumentationFileLabel).toBe('Dokumentacja prac PDF')
    expect(MESSAGES.pl.ordersV2.settlement.sealedWorkDocumentationTitle).toBe('Dokumentacja prac (PDF)')
    expect(MESSAGES.pl.ordersV2.workDocumentation.statusBanner.readyTitle).toBe(
      'Dokumentacja prac gotowa do zatwierdzenia',
    )
    expect(MESSAGES.pl.ordersV2.workDocumentation.banner.ready).toBe(
      'Dokumentacja prac jest kompletna i gotowa do kolejnych krokow.',
    )
    expect(MESSAGES.pl.ordersV2.workDocumentation.banner.sealed).toBe(
      'Dokumentacja prac jest zapieczetowana i dostepna juz tylko do podgladu oraz pobrania.',
    )
    expect(MESSAGES.pl.ordersV2.coordinatorFlow.invoice.description).toBe(
      'Po zaakceptowaniu protokolu potwierdz wystawienie faktury.',
    )
    expect(MESSAGES.en.ordersV2.workDocumentation.eyebrow).toBe('Work documentation')
    expect(MESSAGES.en.ordersV2.workDocumentation.title).toBe('Work documentation')
    expect(MESSAGES.en.ordersV2.coordinatorFlow.documents.openWorkDocumentation).toBe('Open work documentation')
  })
})
