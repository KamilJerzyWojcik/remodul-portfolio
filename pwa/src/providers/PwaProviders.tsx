import type React from 'react'
import { AuthProvider } from '../features/auth/AuthProvider'
import { I18nProvider } from '../i18n/I18nProvider'
import { PwaRuntimeProvider } from '../features/runtime/PwaRuntimeProvider'
import { OrdersRealtimeProvider } from '../features/tasks/OrdersRealtimeProvider'
import { PwaBootstrapProvider } from './PwaBootstrapProvider'
import { ThemeProvider } from '../theme/ThemeProvider'

export function PwaProviders({ children }: { children: React.ReactNode }) {
  return (
    <PwaBootstrapProvider>
      <I18nProvider>
        <ThemeProvider>
          <AuthProvider>
            <OrdersRealtimeProvider>
              <PwaRuntimeProvider>{children}</PwaRuntimeProvider>
            </OrdersRealtimeProvider>
          </AuthProvider>
        </ThemeProvider>
      </I18nProvider>
    </PwaBootstrapProvider>
  )
}
