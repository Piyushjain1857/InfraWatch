import { Component, Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { GuestOnlyRoute, ProtectedRoute } from './components/ProtectedRoute.jsx';
import { LoadingSkeleton } from './components/FeedbackStates.jsx';
import { PublicLayout } from './layouts/PublicLayout.jsx';
import { DashboardLayout } from './layouts/DashboardLayout.jsx';
import { LandingPage } from './pages/public/LandingPage.jsx';
import { LoginPage } from './pages/auth/LoginPage.jsx';
import { RegisterPage } from './pages/auth/RegisterPage.jsx';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage.jsx';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage.jsx';

const PublicTransparencyPage = lazy(() =>
  import('./pages/public/PublicTransparencyPage.jsx').then((m) => ({ default: m.PublicTransparencyPage }))
);
const TrackComplaintPage = lazy(() =>
  import('./pages/public/TrackComplaintPage.jsx').then((m) => ({ default: m.TrackComplaintPage }))
);
const PublicMapPage = lazy(() =>
  import('./pages/public/PublicMapPage.jsx').then((m) => ({ default: m.PublicMapPage }))
);
const AssetQrReportPage = lazy(() =>
  import('./pages/public/AssetQrReportPage.jsx').then((m) => ({ default: m.AssetQrReportPage }))
);

const CitizenOverviewPage = lazy(() =>
  import('./pages/citizen/CitizenOverviewPage.jsx').then((m) => ({ default: m.CitizenOverviewPage }))
);
const ReportComplaintPage = lazy(() =>
  import('./pages/citizen/ReportComplaintPage.jsx').then((m) => ({ default: m.ReportComplaintPage }))
);
const MyComplaintsPage = lazy(() =>
  import('./pages/citizen/MyComplaintsPage.jsx').then((m) => ({ default: m.MyComplaintsPage }))
);
const ComplaintDetailPage = lazy(() =>
  import('./pages/citizen/ComplaintDetailPage.jsx').then((m) => ({ default: m.ComplaintDetailPage }))
);

const WorkerDashboardPage = lazy(() =>
  import('./pages/worker/WorkerDashboardPage.jsx').then((m) => ({ default: m.WorkerDashboardPage }))
);

const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage.jsx').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminComplaintsPage = lazy(() =>
  import('./pages/admin/AdminComplaintsPage.jsx').then((m) => ({ default: m.AdminComplaintsPage }))
);
const AuditorComplaintsPage = lazy(() =>
  import('./pages/admin/AuditorComplaintsPage.jsx').then((m) => ({ default: m.AuditorComplaintsPage }))
);
const AdminComplaintDetailPage = lazy(() =>
  import('./pages/admin/AdminComplaintDetailPage.jsx').then((m) => ({ default: m.AdminComplaintDetailPage }))
);
const AdminWorkOrdersPage = lazy(() =>
  import('./pages/admin/AdminWorkOrdersPage.jsx').then((m) => ({ default: m.AdminWorkOrdersPage }))
);
const AdminDuplicatesPage = lazy(() =>
  import('./pages/admin/AdminDuplicatesPage.jsx').then((m) => ({ default: m.AdminDuplicatesPage }))
);
const AdminMapPage = lazy(() =>
  import('./pages/admin/AdminMapPage.jsx').then((m) => ({ default: m.AdminMapPage }))
);
const AdminAssetsPage = lazy(() =>
  import('./pages/admin/AdminAssetsPage.jsx').then((m) => ({ default: m.AdminAssetsPage }))
);
const AdminPredictivePage = lazy(() =>
  import('./pages/admin/AdminPredictivePage.jsx').then((m) => ({ default: m.AdminPredictivePage }))
);
const AdminDepartmentsPage = lazy(() =>
  import('./pages/admin/AdminDepartmentsPage.jsx').then((m) => ({ default: m.AdminDepartmentsPage }))
);
const AdminAnalyticsPage = lazy(() =>
  import('./pages/admin/AdminAnalyticsPage.jsx').then((m) => ({ default: m.AdminAnalyticsPage }))
);
const AdminReportsPage = lazy(() =>
  import('./pages/admin/AdminReportsPage.jsx').then((m) => ({ default: m.AdminReportsPage }))
);

const SuperAdminSecurityPage = lazy(() =>
  import('./pages/superadmin/SuperAdminSecurityPage.jsx').then((m) => ({ default: m.SuperAdminSecurityPage }))
);
const SuperAdminSlaZonesPage = lazy(() =>
  import('./pages/superadmin/SuperAdminSlaZonesPage.jsx').then((m) => ({ default: m.SuperAdminSlaZonesPage }))
);
const SuperAdminUsersPage = lazy(() =>
  import('./pages/superadmin/SuperAdminUsersPage.jsx').then((m) => ({ default: m.SuperAdminUsersPage }))
);
const SuperAdminCategoriesPage = lazy(() =>
  import('./pages/superadmin/SuperAdminCategoriesPage.jsx').then((m) => ({ default: m.SuperAdminCategoriesPage }))
);
const SuperAdminAuditLogsPage = lazy(() =>
  import('./pages/superadmin/SuperAdminAuditLogsPage.jsx').then((m) => ({ default: m.SuperAdminAuditLogsPage }))
);
const SuperAdminSettingsPage = lazy(() =>
  import('./pages/superadmin/SuperAdminSettingsPage.jsx').then((m) => ({ default: m.SuperAdminSettingsPage }))
);

const NotificationsPage = lazy(() =>
  import('./pages/shared/NotificationsPage.jsx').then((m) => ({ default: m.NotificationsPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/shared/ProfilePage.jsx').then((m) => ({ default: m.ProfilePage }))
);
const SettingsPage = lazy(() =>
  import('./pages/shared/ProfilePage.jsx').then((m) => ({ default: m.SettingsPage }))
);

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="iw-container" style={{ paddingBlock: '3rem' }}>
          <div className="iw-card">
            <h1>Unexpected Workspace Error</h1>
            <p className="iw-muted">
              A rendering error occurred in the current view. Reload the page to restore a clean workspace session.
            </p>
            <button type="button" className="iw-btn iw-btn--primary" onClick={() => window.location.reload()}>
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function PageFallback() {
  return (
    <div className="iw-container" style={{ paddingBlock: '2rem' }}>
      <LoadingSkeleton rows={4} height={54} />
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/transparency" element={<PublicTransparencyPage />} />
          <Route path="/track" element={<TrackComplaintPage />} />
          <Route path="/issues-map" element={<PublicMapPage />} />
          <Route path="/asset/:qrToken" element={<AssetQrReportPage />} />
          <Route
            path="/login"
            element={
              <GuestOnlyRoute>
                <LoginPage />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <GuestOnlyRoute>
                <RegisterPage />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <GuestOnlyRoute>
                <ForgotPasswordPage />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/reset-password"
            element={
              <GuestOnlyRoute>
                <ResetPasswordPage />
              </GuestOnlyRoute>
            }
          />
        </Route>

        <Route
          path="/citizen"
          element={
            <ProtectedRoute allowedRoles={['CITIZEN']}>
              <DashboardLayout portal="citizen" />
            </ProtectedRoute>
          }
        >
          <Route index element={<CitizenOverviewPage />} />
          <Route path="report" element={<ReportComplaintPage />} />
          <Route path="complaints" element={<MyComplaintsPage />} />
          <Route path="history" element={<MyComplaintsPage historyMode />} />
          <Route path="complaints/:id" element={<ComplaintDetailPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage includeSecurity />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route
          path="/worker"
          element={
            <ProtectedRoute allowedRoles={['FIELD_WORKER']}>
              <DashboardLayout portal="worker" />
            </ProtectedRoute>
          }
        >
          <Route index element={<WorkerDashboardPage />} />
          <Route path="assets" element={<AdminAssetsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage includeSecurity />} />
        </Route>

        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'DEPARTMENT_MANAGER', 'SUPER_ADMIN']}>
              <DashboardLayout portal="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminDashboardPage />} />
          <Route path="complaints" element={<AdminComplaintsPage title="All Complaints" />} />
          <Route path="complaints/pending" element={<AdminComplaintsPage title="Pending Review" presetStatus="PENDING" />} />
          <Route path="complaints/in-progress" element={<AdminComplaintsPage title="In Progress Complaints" presetStatus="IN_PROGRESS" />} />
          <Route path="complaints/resolved" element={<AdminComplaintsPage title="Resolved Complaints" presetStatus="RESOLVED" />} />
          <Route path="complaints/critical" element={<AdminComplaintsPage title="Critical Safety Alerts" presetPriority="CRITICAL" />} />
          <Route path="complaints/:id" element={<AdminComplaintDetailPage />} />
          <Route path="work-orders" element={<AdminWorkOrdersPage />} />
          <Route path="duplicates" element={<AdminDuplicatesPage />} />
          <Route path="map" element={<AdminMapPage />} />
          <Route path="assets" element={<AdminAssetsPage />} />
          <Route path="predictive" element={<AdminPredictivePage />} />
          <Route path="departments" element={<AdminDepartmentsPage />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage includeSecurity />} />
          <Route
            path="security"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                <SuperAdminSecurityPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="sla-zones"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                <SuperAdminSlaZonesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="users"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                <SuperAdminUsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="categories"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                <SuperAdminCategoriesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="audit-logs"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                <SuperAdminAuditLogsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="settings"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                <SuperAdminSettingsPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route
          path="/auditor"
          element={
            <ProtectedRoute allowedRoles={['AUDITOR']}>
              <DashboardLayout portal="auditor" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminDashboardPage readOnly />} />
          <Route path="complaints" element={<AuditorComplaintsPage />} />
          <Route path="complaints/:id" element={<AdminComplaintDetailPage readOnly />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route
            path="audit-logs"
            element={
              <SuperAdminAuditLogsPage
                endpoint="/admin/audit-logs"
                title="Compliance Audit Trail"
                subtitle="Read-only inspection of lifecycle updates, priority overrides, AI reviews, and administrative actions."
              />
            }
          />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage includeSecurity />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <NotificationProvider>
              <AppRoutes />
            </NotificationProvider>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
