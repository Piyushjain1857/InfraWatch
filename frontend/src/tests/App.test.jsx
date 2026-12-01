import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { I18nProvider } from '../utils/i18n.jsx';
import { App } from '../App.jsx';
import { api } from '../services/api.js';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { NotificationProvider } from '../context/NotificationContext.jsx';
import { ProtectedRoute } from '../components/ProtectedRoute.jsx';
import { LoginPage } from '../pages/auth/LoginPage.jsx';
import { PublicTransparencyPage } from '../pages/public/PublicTransparencyPage.jsx';
import { WorkerDashboardPage } from '../pages/worker/WorkerDashboardPage.jsx';

vi.mock('socket.io-client', () => ({
  io: () => ({
    on: vi.fn(),
    off: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn(),
    connected: false,
  }),
}));

vi.mock('../services/api.js', async () => {
  const actual = await vi.importActual('../services/api.js');
  return {
    ...actual,
    ensureCsrfToken: vi.fn().mockResolvedValue('mock-csrf'),
    setCsrfToken: vi.fn(),
    api: {
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    },
  };
});

function createTestWrapper(children, initialEntries = ['/']) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <AuthProvider>
            <ToastProvider>
              <NotificationProvider>{children}</NotificationProvider>
            </ToastProvider>
          </AuthProvider>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

describe('InfraWatch AI 2.0 Frontend Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('renders public landing page with InfraWatch AI headline and live stats', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') return Promise.reject({ response: { status: 401 } });
      if (url === '/public/stats') {
        return Promise.resolve({
          data: {
            data: {
              stats: {
                totalComplaints: 18,
                pendingComplaints: 4,
                inProgressComplaints: 6,
                resolvedComplaints: 8,
                resolutionRate: 44.4,
                avgResolutionHours: 14.5,
                activeDepartmentsCount: 6,
              },
              categories: [{ id: '1', name: 'Potholes', iconName: 'Construction', description: 'Road craters' }],
              recentResolved: [],
              settings: { platform_tagline: 'Smarter Infrastructure. Safer Cities.' },
            },
          },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <I18nProvider>
          <App />
        </I18nProvider>
      </QueryClientProvider>
    );

    expect(
      await screen.findByRole('heading', { name: /Smarter Infrastructure\. Safer Cities\./i })
    ).toBeInTheDocument();
    expect(await screen.findByText('18')).toBeInTheDocument();
    expect((await screen.findAllByText(/44\.4%/)).length).toBeGreaterThanOrEqual(1);
  });

  it('validates matching passwords in Citizen Registration form', async () => {
    window.history.replaceState({}, '', '/register');
    api.get.mockImplementation(() => Promise.reject({ response: { status: 401 } }));

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <I18nProvider>
          <App />
        </I18nProvider>
      </QueryClientProvider>
    );

    expect(await screen.findByRole('heading', { name: /Citizen Registration/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Rohan Sharma' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'rohan@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'Citizen@123!' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'Different@123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Citizen Account/i }));

    expect(await screen.findByText(/Passwords do not match/i)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalledWith('/auth/register', expect.anything());
  });

  it('handles 2-step TOTP MFA challenge flow in LoginPage', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') return Promise.reject({ response: { status: 401 } });
      return Promise.resolve({ data: { data: {} } });
    });
    api.post.mockImplementation((url) => {
      if (url === '/auth/login') {
        return Promise.resolve({
          data: {
            data: {
              mfaRequired: true,
              mfaChallengeToken: 'challenge-jwt-token',
            },
          },
        });
      }
      if (url === '/auth/mfa/verify-login') {
        return Promise.resolve({
          data: {
            data: {
              user: { id: 'admin-1', fullName: 'City Admin', role: 'ADMIN' },
              csrfToken: 'csrf-2',
            },
          },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    createTestWrapper(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin" element={<div>Admin Command Target</div>} />
      </Routes>,
      ['/login']
    );

    fireEvent.change(await screen.findByLabelText(/Email Address/i), {
      target: { value: 'admin@infrawatch.gov' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'StaffPassword@123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    expect(
      await screen.findByText(/Enter the 6-digit code from your authenticator app/i)
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Verification Code/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify & Sign In/i }));

    expect(await screen.findByText('Admin Command Target')).toBeInTheDocument();
  });

  it('enforces multi-role route guard redirecting Field Worker and blocking Citizen from Admin', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({
          data: {
            data: {
              user: { id: 'u-1', fullName: 'Citizen One', role: 'CITIZEN' },
            },
          },
        });
      }
      return Promise.resolve({ data: { data: { notifications: [], unreadCount: 0 } } });
    });

    createTestWrapper(
      <Routes>
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'DEPARTMENT_MANAGER', 'SUPER_ADMIN']}>
              <div>Restricted Admin Workspace</div>
            </ProtectedRoute>
          }
        />
        <Route path="/citizen" element={<div>Citizen Home</div>} />
      </Routes>,
      ['/admin']
    );

    await waitFor(() => {
      expect(screen.getByText('Citizen Home')).toBeInTheDocument();
    });
    expect(screen.queryByText('Restricted Admin Workspace')).not.toBeInTheDocument();
  });

  it('renders Field Worker work orders, explicit location consent toggle, and transparency portal', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({
          data: {
            data: {
              user: { id: 'w-1', fullName: 'Crew Lead', role: 'FIELD_WORKER' },
            },
          },
        });
      }
      if (url === '/work-orders') {
        return Promise.resolve({
          data: {
            data: {
              workOrders: [
                {
                  id: 'wo-1',
                  workOrderNumber: 'WO-2026-AB12',
                  status: 'ASSIGNED',
                  instructions: 'Compact hot asphalt patch and verify drainage slope.',
                  dueAt: new Date(Date.now() + 3600000).toISOString(),
                  complaint: {
                    id: 'c-1',
                    trackingId: 'INF-2026-000101',
                    title: 'Arterial Road Pothole',
                    priority: 'HIGH',
                    address: 'Ring Road Sector 4',
                    locality: 'Sector 4',
                    city: 'New Delhi',
                    latitude: 28.6139,
                    longitude: 77.209,
                  },
                },
              ],
            },
          },
        });
      }
      if (url === '/work-orders/worker-stats') {
        return Promise.resolve({
          data: {
            data: {
              profile: { badgeNumber: 'FW-404', specialization: 'Roads', locationConsentGranted: false },
              summary: { activeCount: 1, overdueCount: 0, completedCount: 4, estimatedWorkloadHours: 3 },
            },
          },
        });
      }
      if (url === '/public/stats') {
        return Promise.resolve({
          data: {
            data: {
              stats: { totalComplaints: 42, resolvedComplaints: 30, resolutionRate: 71.4, avgResolutionHours: 11.2 },
              recentResolved: [],
            },
          },
        });
      }
      if (url === '/public/transparency') {
        return Promise.resolve({
          data: {
            data: {
              categoryDistribution: [{ name: 'Potholes', total: 20, resolved: 15 }],
              departmentPerformance: [{ id: 'd-1', name: 'Road Maintenance', total: 20, resolved: 15, slaComplianceRate: 88.5 }],
              wardPerformance: [{ id: 'w-1', name: 'Connaught Place', total: 12, resolved: 10, resolutionRate: 83.3 }],
              hotspots: [{ locality: 'Sector 4', incidentCount: 5, openCount: 2, criticalCount: 1 }],
            },
          },
        });
      }
      return Promise.resolve({ data: { data: { notifications: [], unreadCount: 0 } } });
    });

    createTestWrapper(<WorkerDashboardPage />);
    expect(await screen.findByText(/WO-2026-AB12/)).toBeInTheDocument();
    expect(screen.getByText(/Enable Shift Location Consent/i)).toBeInTheDocument();
    expect(screen.getByText(/Arterial Road Pothole/i)).toBeInTheDocument();

    createTestWrapper(<PublicTransparencyPage />);
    expect(await screen.findByRole('heading', { name: /Public Transparency Portal/i })).toBeInTheDocument();
    expect(await screen.findByText('42')).toBeInTheDocument();
  });
});
