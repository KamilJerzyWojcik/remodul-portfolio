import type { OrdersV2ListItem } from '../ordersV2Api'

export type CoordinatorWorkspaceVm = {
  primaryStatusLabel: string
  blockerLabel: string
  crewSummaryLabel: string
  nextActionLabel: string
  priorityOrder: number
}

function hasEstimatedAmount(row: OrdersV2ListItem): boolean {
  return row.estimatedAmount.trim().length > 0
}

function crewSummaryLabel(row: OrdersV2ListItem): string {
  if (row.subcontractorAssigned) {
    return row.crewStatus === 'Completed' ? 'Podwykonawca - ekipa gotowa' : 'Podwykonawca - obsada w toku'
  }

  if (row.crewStatus === 'Completed') {
    return 'Wlasna ekipa - gotowa'
  }

  if (hasEstimatedAmount(row)) {
    return 'Wlasna ekipa - do obsadzenia'
  }

  return 'Model ekipy do decyzji'
}

export function buildCoordinatorWorkspaceVm(row: OrdersV2ListItem): CoordinatorWorkspaceVm {
  if (row.awaitingExceptionDecision) {
    return {
      primaryStatusLabel: 'Wyjatek do decyzji',
      blockerLabel: 'Czeka na decyzje koordynatora',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: 'Podejmij decyzje',
      priorityOrder: 0,
    }
  }

  if (row.businessStatus === 'WystawianieFaktury') {
    if (row.modernizationProtocolApproved !== true) {
      return {
        primaryStatusLabel: 'Czeka na zatwierdzony protokol modernizacji',
        blockerLabel: 'Brak zatwierdzonego protokolu modernizacji',
        crewSummaryLabel: crewSummaryLabel(row),
        nextActionLabel: 'Zatwierdz protokol modernizacji',
        priorityOrder: 7,
      }
    }

    return {
      primaryStatusLabel: 'Gotowe do faktury',
      blockerLabel: 'Faktura czeka na wystawienie',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: 'Wystaw fakture',
      priorityOrder: 7,
    }
  }

  if (row.businessStatus === 'FakturaWystawiona') {
    return {
      primaryStatusLabel: 'Oczekuje na platnosc',
      blockerLabel: 'Czeka na potwierdzenie platnosci',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: 'Zamknij po platnosci',
      priorityOrder: 8,
    }
  }

  if (row.businessStatus === 'Zamkniete') {
    return {
      primaryStatusLabel: 'Zamkniete',
      blockerLabel: 'Brak blockerow',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: 'Zobacz szczegoly',
      priorityOrder: 9,
    }
  }

  if (row.businessStatus === 'Odwolane') {
    return {
      primaryStatusLabel: 'Odwolane',
      blockerLabel: 'Zlecenie anulowane',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: 'Zobacz szczegoly',
      priorityOrder: 10,
    }
  }

  if (row.businessStatus === 'WRealizacji') {
    if (row.workDocumentationReadyForSealing) {
      return {
        primaryStatusLabel: 'Gotowe do zakonczenia realizacji',
        blockerLabel: 'PDF jest gotowy do zapieczetowania',
        crewSummaryLabel: crewSummaryLabel(row),
        nextActionLabel: 'Zakoncz realizacje',
        priorityOrder: 6,
      }
    }

    return {
      primaryStatusLabel: 'Do domkniecia dokumentacji prac',
      blockerLabel: 'Brakuje aktualnego i zatwierdzonego PDF',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: 'Domknij dokumentacje prac',
      priorityOrder: 6,
    }
  }

  if (row.businessStatus === 'Kara72h') {
    return {
      primaryStatusLabel: 'Czeka na dane specjalisty',
      blockerLabel: 'Po SLA / T-72h',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: 'Dopilnuj danych specjalisty',
      priorityOrder: 1,
    }
  }

  if (row.coordinatorStage2State === 'WaitingForSpecialistData' || (!row.coordinatorStage2State && !row.specialistDataComplete)) {
    return {
      primaryStatusLabel: 'Czeka na dane specjalisty',
      blockerLabel: 'Brak danych specjalisty',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: 'Dopilnuj danych specjalisty',
      priorityOrder: 2,
    }
  }

  if (row.coordinatorStage2State === 'AwaitingWarehouseObjects') {
    return {
      primaryStatusLabel: 'Czeka na obiekty do magazynu klienta',
      blockerLabel: 'Brak listy obiektow do wysylki',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: 'Uzupelnij obiekty',
      priorityOrder: 3,
    }
  }

  if (
    row.coordinatorStage2State === 'AwaitingEstimateAndCrew'
    || (!row.coordinatorStage2State && !hasEstimatedAmount(row))
  ) {
    const missingEstimate = !hasEstimatedAmount(row)

    return {
      primaryStatusLabel: 'Do wyceny i ekipy',
      blockerLabel: missingEstimate ? 'Brak wyceny' : 'Brak kompletnej obsady',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: missingEstimate ? 'Dodaj wycene' : 'Obsadz ekipe',
      priorityOrder: 3,
    }
  }

  if (row.coordinatorStage2State === 'AwaitingSubcontractorCrew') {
    return {
      primaryStatusLabel: 'Oczekuje na obsade podwykonawcy',
      blockerLabel: 'Podwykonawca nie domknal ekipy',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: 'Czekaj na podwykonawce',
      priorityOrder: 4,
    }
  }

  if (row.businessStatus === 'Gotowe72h') {
    return {
      primaryStatusLabel: 'Gotowe do realizacji',
      blockerLabel: 'Brak blockerow',
      crewSummaryLabel: crewSummaryLabel(row),
      nextActionLabel: 'Start realizacji',
      priorityOrder: 11,
    }
  }

  return {
    primaryStatusLabel: 'Do wyceny i ekipy',
    blockerLabel: row.requiresAction ? 'Wymaga decyzji koordynatora' : 'Brak blockerow',
    crewSummaryLabel: crewSummaryLabel(row),
    nextActionLabel: row.requiresAction ? 'Zobacz szczegoly' : 'Zobacz szczegoly',
    priorityOrder: 12,
  }
}
