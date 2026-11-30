import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LandingPage } from '../pages/public/LandingPage.jsx';
import { LoginPage } from '../pages/auth/LoginPage.jsx';
import { RegisterPage } from '../pages/auth/RegisterPage.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { api } from '../services/api.js';

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    isAuthenticated: false,
    login: vi.fn().mockResolvedValue({ fullName: 'Test Citizen', role: 'CITIZEN' }),
    register: vi.fn().mockResolvedValue({ fullName: 'Test Citizen', role: 'CITIZEN' }),
  }),
}));

describe('InfraWatch Frontend Components', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders public landing page with live stats, categories, and action buttons', async () => {
    vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        data: {
          stats: {
            totalComplaints: 18,
            pendingComplaints: 5,
            inProgressComplaints: 4,
            resolvedComplaints: 9,
            resolutionRate: 50,
            avgResolutionHours: 14.2,
            activeDepartmentsCount: 6,
          },
          categories: [
            {
              id: 'cat-1',
              name: 'Potholes',
              slug: 'potholes',
              description: 'Road cavities',
              iconName: 'AlertOctagon',
              complaintCount: 7,
            },
          ],
          recentResolved: [
            {
              id: 'c-1',
              trackingId: 'INF-2026-000001',
              title: 'Main Ave Pothole Repaired',
              city: 'Springfield',
              state: 'IL',
              status: 'RESOLVED',
              resolvedAt: new Date().toISOString(),
              category: { name: 'Potholes' },
              department: { name: 'Road Maintenance Department' },
            },
          ],
          settings: {
            support_email: 'support@infrawatch.gov',
          },
        },
      },
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <LandingPage />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /Report\. Monitor\. Resolve\./i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Report an Issue/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Track Your Complaint/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('18')).toBeInTheDocument();
      expect(screen.getByText('Potholes')).toBeInTheDocument();
      expect(screen.getByText('INF-2026-000001')).toBeInTheDocument();
    });
  });

  it('supports accessible password visibility toggle on login page', () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>
    );

    const passwordInput = screen.getByLabelText(/Password/i, { selector: 'input' });
    const toggleBtn = screen.getByRole('button', { name: /Show password/i });

    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggleBtn);

    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('prevents citizen registration submission when passwords do not match', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <RegisterPage />
        </ToastProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Jane Citizen' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'jane@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Password/i, { selector: 'input' }), {
      target: { value: 'StrongPass#2026' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: 'DifferentPass#2026' },
    });

    fireEvent.submit(screen.getByRole('button', { name: /Create Citizen Account/i }).closest('form'));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Passwords do not match/i);
    });
  });
});
