import { Navigate, useLocation } from 'react-router-dom'
import { getRole, mustChangePassword } from '../services/auth'

export default function ProtectedRoute({ children, adminOnly = false, superAdminOnly = false }) {
  const role = getRole()
  const location = useLocation()

  if (!role) {
    return <Navigate to="/login" state={{ next: location.pathname }} replace />
  }

  // Clave temporal: no se puede usar la app hasta definir una personal
  if (mustChangePassword() && location.pathname !== '/cambiar-clave') {
    return <Navigate to="/cambiar-clave" replace />
  }

  if (superAdminOnly && role !== 'superadmin') {
    return <Navigate to="/" replace />
  }

  if (adminOnly && role !== 'admin' && role !== 'superadmin') {
    return <Navigate to="/informe" replace />
  }

  return children
}
