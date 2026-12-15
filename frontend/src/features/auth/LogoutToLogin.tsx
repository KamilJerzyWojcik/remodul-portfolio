import { useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from './AuthProvider'

export function LogoutToLogin() {
  const { logout } = useAuth()

  useEffect(() => {
    logout()
  }, [logout])

  return <Navigate to="/login" replace />
}
