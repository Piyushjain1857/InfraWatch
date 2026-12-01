import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { LoadingSkeleton } from './FeedbackStates.jsx';

export function getHomeRouteForRole(role) {
  if (role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'DEPARTMENT_MANAGER') {
    return '/admin';
  }
  if (role === 'FIELD_WORKER') {
    return '/worker';
  }
  if (role === 'AUDITOR') {
    return '/auditor';
  }
  return '/citizen';
}

export function ProtectedRoute({ allowedRoles = null, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="iw-container" style={{ paddingBlock: '3rem' }}>
        <LoadingSkeleton rows={5} height={52} />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  }

  return children;
}

export function GuestOnlyRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="iw-container" style={{ paddingBlock: '3rem' }}>
        <LoadingSkeleton rows={4} height={46} />
      </div>
    );
  }

  if (user) {
    return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  }

  return children;
}
