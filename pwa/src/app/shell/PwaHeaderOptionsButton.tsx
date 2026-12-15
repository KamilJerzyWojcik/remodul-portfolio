import { IconButton } from '@remodul/ui-web'
import { Settings } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'

function getReturnTo(pathname: string, search: string): string {
  if (pathname === '/options') {
    return '/tasks'
  }

  return `${pathname}${search}`
}

export function PwaHeaderOptionsButton() {
  const { t } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()

  return (
    <IconButton
      testId="pwa-options-open"
      type="button"
      variant="ghost"
      className="min-h-11 min-w-11"
      label={t('shell.optionsLabel')}
      icon={<Settings className="h-5 w-5" aria-hidden="true" />}
      onClick={() => {
        navigate('/options', {
          state: {
            returnTo: getReturnTo(location.pathname, location.search),
          },
        })
      }}
    />
  )
}
