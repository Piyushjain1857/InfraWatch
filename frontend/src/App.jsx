import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { PublicLayout } from './layouts/PublicLayout.jsx';
import { DashboardLayout } from './layouts/DashboardLayout.jsx';
import { GuestOnlyRoute, ProtectedRoute } from './components/ProtectedRoute.jsx';
import { LoadingSkeleton } from './components/FeedbackStates.jsx';

// Lazy-loaded pages for optimal route splitting
const LandingPage = lazy(() => import('./pages/public/LandingPage.jsx').then((m) => ({ default: m.LandingPage })));
const TrackComplaintPage = lazy(() =>
  import('./pages/public/TrackComplaintPage.jsx').then((m) => ({ default: m.TrackComplaintPage }))
);
const PublicMapPage = lazy(() =>
  import('./pages/public/PublicMapPage.jsx').then((m) => ({ default: m.PublicMapPage }))
);

const LoginPage = lazy(() => import('./pages/auth/LoginPage.jsx').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage.jsx').then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() =>
  import('./pages/auth/ForgotPasswordPage.jsx').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/auth/ResetPasswordPage.jsx').then((m) => ({ default: m.ResetPasswordPage }))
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

const NotificationsPage = lazy(() =>
  import('./pages/shared/NotificationsPage.jsx').then((m) => ({ default: m.NotificationsPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/shared/ProfilePage.jsx').then((m) => ({ default: m.ProfilePage }))
);
const SettingsPage = lazy(() =>
  import('./pages/shared/ProfilePage.jsx').then((m) => ({ default: m.SettingsPage }))
);

const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage.jsx').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminComplaintsPage = lazy(() =>
  import('./pages/admin/AdminComplaintsPage.jsx').then((m) => ({ default: m.AdminComplaintsPage }))
);
const AdminComplaintDetailPage = lazy(() =>
  import('./pages/admin/AdminComplaintDetailPage.jsx').then((m) => ({ default: m.AdminComplaintDetailPage }))
);
const AdminMapPage = lazy(() =>
  import('./pages/admin/AdminMapPage.jsx').then((m) => ({ default: m.AdminMapPage }))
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

function RouteFallback() {
  return (
    <div className="iw-container" style={{ paddingBlock: '2rem' }}>
      <LoadingSkeleton rows={4} height={56} />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <NotificationProvider>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                {/* Public Routes */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/track" element={<TrackComplaintPage />} />
                  <Route path="/issues-map" element={<PublicMapPage />} />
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
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
                </Route>

                {/* Citizen Portal */}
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
                  <Route path="complaints" element={<MyComplaintsPage historyMode={false} />} />
                  <Route path="history" element={<MyComplaintsPage historyMode />} />
                  <Route path="complaints/:id" element={<ComplaintDetailPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>

                {/* Admin & Super Admin Portal */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
                      <DashboardLayout portal="admin" />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<AdminDashboardPage />} />
                  <Route path="complaints" element={<AdminComplaintsPage title="All Complaints" />} />
                  <Route
                    path="complaints/pending"
                    element={<AdminComplaintsPage title="Pending Complaints" presetStatus="PENDING" />}
                  />
                  <Route
                    path="complaints/in-progress"
                    element={<AdminComplaintsPage title="In Progress Complaints" presetStatus="IN_PROGRESS" />}
                  />
                  <Route
                    path="complaints/resolved"
                    element={<AdminComplaintsPage title="Resolved Complaints" presetStatus="RESOLVED" />}
                  />
                  <Route
                    path="complaints/critical"
                    element={<AdminComplaintsPage title="Critical Issues" presetPriority="CRITICAL" />}
                  />
                  <Route path="complaints/:id" element={<AdminComplaintDetailPage />} />
                  <Route path="map" element={<AdminMapPage />} />
                  <Route path="departments" element={<AdminDepartmentsPage />} />
                  <Route path="analytics" element={<AdminAnalyticsPage />} />
                  <Route path="reports" element={<AdminReportsPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="profile" element={<ProfilePage includeSecurity />} />

                  {/* Super Admin Exclusive Routes */}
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

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </NotificationProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
