import { useEffect } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthProvider'
import { AUTH_INVALIDATED_EVENT } from '../../shared/auth/authInvalidation'
import { useI18n } from '../../i18n/I18nProvider'
import { useTheme } from '../../theme/ThemeProvider'
import { Button } from '../../shared/ui/Button'
import { Toaster } from '../../shared/ui/Toaster'
import { resolveCoordinatorReturnTo } from '../../features/orders-v2/coordinator-flow/coordinatorFlowAnchors'

export function AppShell() {
  const { language, setLanguage, t } = useI18n()
  const { theme, setTheme } = useTheme()
  const { session, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const isCoordinatorOrderRoute = location.pathname.startsWith('/orders-v2/orders/')
  const isCoordinatorCalendarReturnRoute = isCoordinatorOrderRoute && resolveCoordinatorReturnTo(location.search) !== null
  const roleLabel =
    session?.role === 'Admin'
      ? t('nav.admin')
      : session?.role === 'Client'
        ? t('nav.client')
        : session?.role === 'Contractor'
          ? t('nav.contractor')
          : null

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    const handleAuthInvalidated = () => {
      if (location.pathname === '/login') {
        return
      }

      navigate('/login', { replace: true, state: { from: location.pathname } })
    }

    window.addEventListener(AUTH_INVALIDATED_EVENT, handleAuthInvalidated)
    return () => window.removeEventListener(AUTH_INVALIDATED_EVENT, handleAuthInvalidated)
  }, [location.pathname, navigate])

  return (
    <div data-testid="app-shell" data-language={language} data-theme={theme} className="min-h-screen bg-canvas">
      {/* Toast notifications */}
      <Toaster />

      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute left-[-8rem] top-[-8rem] h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute bottom-[-10rem] right-[-8rem] h-72 w-72 rounded-full bg-accent/10 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-[1680px] px-4 py-4 sm:px-6 lg:px-8">
        <div className={session ? 'grid gap-4 lg:grid-cols-[252px_minmax(0,1fr)]' : 'grid gap-4'}>
          {session ? (
            <aside
              data-testid="app-shell-sidebar"
              className="rounded-surface border border-border bg-surface p-3 lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)] lg:overflow-auto"
            >
              <nav className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
                {session.role === 'Admin' ? (
                  <NavItem
                    to="/admin"
                    testId="nav-admin"
                    label={t('nav.admin')}
                    active={isExactPath(location.pathname, '/admin')}
                  />
                ) : null}
                {session.role === 'Client' ? (
                  <>
                    {session.ordersRole === 'Specjalista' ? (
                      <>
                        <NavItem
                          to="/orders-v2/specialist"
                          testId="nav-orders-v2-specialist-dashboard"
                          label={t('nav.ordersV2Specialist')}
                          active={isExactPath(location.pathname, '/orders-v2/specialist') || location.pathname.startsWith('/orders-v2/orders/')}
                        />
                        <NavItem
                          to="/orders-v2/specialist/calendar"
                          testId="nav-orders-v2-specialist-calendar"
                          label={t('nav.ordersV2Calendar')}
                          active={location.pathname.startsWith('/orders-v2/specialist/calendar')}
                        />
                        <NavItem
                          to="/orders-v2/specialist/partners"
                          testId="nav-orders-v2-specialist-partners"
                          label={t('nav.ordersV2SpecialistPartners')}
                          active={location.pathname.startsWith('/orders-v2/specialist/partners')}
                        />
                        <NavItem
                          to="/orders-v2/specialist/warehousemen"
                          testId="nav-orders-v2-specialist-warehousemen"
                          label={t('nav.ordersV2SpecialistWarehousemen')}
                          active={location.pathname.startsWith('/orders-v2/specialist/warehousemen')}
                        />
                      </>
                    ) : session.ordersRole === 'Klient' ? (
                      <>
                        <NavItem
                          to="/client"
                          testId="nav-client"
                          label={t('nav.clientDashboard')}
                          active={isExactPath(location.pathname, '/client')}
                        />
                        <NavItem
                          to="/client/partnerships"
                          testId="nav-client-contracts"
                          label={t('nav.clientContracts')}
                          active={isExactPath(location.pathname, '/client/partnerships') || location.pathname.startsWith('/client/contracts/')}
                        />
                        {session.ordersRole === 'Klient' ? (
                          <NavItem
                            to="/orders-v2/client/personnel/specialists"
                            testId="nav-orders-v2-client-specialists"
                            label={t('nav.ordersV2ClientSpecialists')}
                            active={location.pathname.startsWith('/orders-v2/client/personnel/specialists')}
                          />
                        ) : null}
                      </>
                    ) : null}
                  </>
                ) : null}
                {session.role === 'Contractor' ? (
                  <>
                    {session.ordersRole === 'Koordynator' ? (
                      <>
                        <NavItem
                          to="/orders-v2/coordinator/calendar"
                          testId="nav-orders-v2-coordinator-calendar"
                          label={t('nav.ordersV2CoordinatorToday')}
                          active={location.pathname.startsWith('/orders-v2/coordinator/calendar') || isCoordinatorCalendarReturnRoute}
                        />
                        <NavItem
                          to="/orders-v2/coordinator"
                          testId="nav-orders-v2-coordinator-dashboard"
                          label={t('nav.ordersV2CoordinatorOrders')}
                          active={
                            location.pathname === '/orders-v2/coordinator'
                            || (isCoordinatorOrderRoute && !isCoordinatorCalendarReturnRoute)
                          }
                        />
                        <NavItem
                          to="/orders-v2/coordinator/cro"
                          testId="nav-orders-v2-coordinator-cro"
                          label={t('nav.ordersV2CoordinatorCro')}
                          active={location.pathname.startsWith('/orders-v2/coordinator/cro')}
                        />
                        <NavItem
                          to="/orders-v2/coordinator/personnel/subcontractors"
                          testId="nav-orders-v2-coordinator-subcontractors"
                          label={t('nav.ordersV2CoordinatorSubcontractors')}
                          active={location.pathname.startsWith('/orders-v2/coordinator/personnel/subcontractors')}
                        />
                        <NavItem
                          to="/orders-v2/coordinator/personnel/workers"
                          testId="nav-orders-v2-coordinator-workers"
                          label={t('nav.ordersV2CoordinatorWorkers')}
                          active={location.pathname.startsWith('/orders-v2/coordinator/personnel/workers')}
                        />
                      </>
                    ) : null}
                    {session.ordersRole === 'Podwykonawca' ? (
                      <>
                        <NavItem
                          to="/orders-v2/subcontractor"
                          testId="nav-orders-v2-subcontractor"
                          label={t('nav.ordersV2Subcontractor')}
                          active={location.pathname === '/orders-v2/subcontractor' || location.pathname.startsWith('/orders-v2/orders/')}
                        />
                        <NavItem
                          to="/orders-v2/subcontractor/calendar"
                          testId="nav-orders-v2-subcontractor-calendar"
                          label={t('nav.ordersV2Calendar')}
                          active={location.pathname.startsWith('/orders-v2/subcontractor/calendar')}
                        />
                        <NavItem
                          to="/orders-v2/subcontractor/workers"
                          testId="nav-orders-v2-subcontractor-workers"
                          label={t('nav.ordersV2SubcontractorWorkers')}
                          active={location.pathname.startsWith('/orders-v2/subcontractor/workers')}
                        />
                      </>
                    ) : null}
                    {session.ordersRole === 'Wykonawca' ? (
                      <>
                        <NavItem
                          to="/contractor"
                          testId="nav-contractor"
                          label={t('nav.contractorDashboard')}
                          active={isExactPath(location.pathname, '/contractor')}
                        />
                        <NavItem
                          to="/contractor/partnerships"
                          testId="nav-contractor-contracts"
                          label={t('nav.contractorContracts')}
                          active={isExactPath(location.pathname, '/contractor/partnerships') || location.pathname.startsWith('/contractor/contracts/')}
                        />
                        <NavItem
                          to="/contractor/company"
                          testId="nav-contractor-company"
                          label={t('nav.contractorCompany')}
                          active={isExactPath(location.pathname, '/contractor/company')}
                        />
                        <NavItem
                          to="/contractor/foremen"
                          testId="nav-contractor-foremen"
                          label={t('nav.contractorForemen')}
                          active={isExactPath(location.pathname, '/contractor/foremen')}
                        />
                        {session.ordersRole === 'Wykonawca' ? (
                          <NavItem
                            to="/orders-v2/contractor/personnel/coordinators"
                            testId="nav-orders-v2-contractor-coordinators"
                            label={t('nav.ordersV2ContractorCoordinators')}
                            active={location.pathname.startsWith('/orders-v2/contractor/personnel/coordinators')}
                          />
                        ) : null}
                      </>
                    ) : null}
                  </>
                ) : null}
              </nav>
            </aside>
          ) : null}

          <div className="min-w-0">
            <header
              data-testid="app-shell-topbar"
              className="rounded-surface border border-border bg-surface px-4 py-3 sm:px-5 sm:py-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div data-testid="app-shell-brand" className="inline-flex items-center gap-2 rounded-control bg-panel px-3 py-2">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">
                      R
                    </span>
                    <span className="text-sm font-semibold tracking-wide text-ink">{t('app.name')}</span>
                  </div>

                  {session && roleLabel ? (
                    <div
                      data-testid="app-shell-role-chip"
                      data-role={session.role}
                      className="rounded-control border border-border bg-surface2 px-3 py-1 text-xs font-medium text-muted"
                    >
                      {roleLabel}
                    </div>
                  ) : null}
                </div>

                {!session ? (
                  <nav className="flex items-center gap-2">
                    <NavItem to="/login" testId="nav-login" label={t('nav.login')} active={isExactPath(location.pathname, '/login')} />
                  </nav>
                ) : null}

                <div className="flex items-center gap-2">
                  <div
                    className="flex items-center gap-1 rounded-control border border-border bg-surface2 p-1"
                    data-testid="lang-toggle"
                  >
                    <button
                      type="button"
                      data-testid="lang-pl"
                      aria-pressed={language === 'pl'}
                      className={[
                        'rounded-control px-2 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                        language === 'pl' ? 'bg-surface text-ink' : 'text-muted hover:text-ink',
                      ].join(' ')}
                      onClick={() => setLanguage('pl')}
                    >
                      {t('toggles.pl')}
                    </button>
                    <button
                      type="button"
                      data-testid="lang-en"
                      aria-pressed={language === 'en'}
                      className={[
                        'rounded-control px-2 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                        language === 'en' ? 'bg-surface text-ink' : 'text-muted hover:text-ink',
                      ].join(' ')}
                      onClick={() => setLanguage('en')}
                    >
                      {t('toggles.en')}
                    </button>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    testId="theme-toggle"
                    onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  >
                    {theme === 'dark' ? t('toggles.dark') : t('toggles.light')}
                  </Button>

                  {session ? (
                    <Button
                      type="button"
                      variant="ghost"
                      testId="nav-logout"
                      onClick={() => {
                        logout()
                        navigate('/login', { replace: true })
                      }}
                    >
                      {t('nav.logout')}
                    </Button>
                  ) : null}
                </div>
              </div>
            </header>

            <main
              data-testid="app-shell-workspace"
              className="mt-4 rounded-surface border border-border bg-surface px-4 py-5 sm:px-6 sm:py-6"
            >
              <Outlet />
            </main>
          </div>
        </div>
      </div>
    </div>
  )
}

function isExactPath(pathname: string, expected: string): boolean {
  if (pathname === expected) return true
  return pathname.length > 1 && pathname.endsWith('/') && pathname.slice(0, -1) === expected
}

function NavItem({ to, label, testId, active }: { to: string; label: string; testId: string; active: boolean }) {
  return (
    <Link
      to={to}
      data-testid={testId}
      data-active={active ? 'true' : 'false'}
      aria-current={active ? 'page' : undefined}
      className={[
        'inline-flex items-center rounded-control px-3 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
        active
          ? 'bg-panel text-ink lg:translate-x-1'
          : 'text-muted hover:bg-surface2 hover:text-ink',
      ].join(' ')}
    >
      {label}
    </Link>
  )
}
