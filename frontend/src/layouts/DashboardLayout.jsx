import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  CopyCheck,
  FileSpreadsheet,
  FileText,
  Globe,
  History,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Menu,
  PlusCircle,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Tags,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useI18n } from '../utils/i18n.jsx';
import { NotificationBell } from '../components/NotificationBell.jsx';
import { NetworkDraftBanner } from '../components/NetworkDraftBanner.jsx';
import { CopilotDrawer } from '../components/CopilotDrawer.jsx';

const CITIZEN_NAV = [
  { to: '/citizen', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/citizen/report', label: 'Report an Issue', icon: PlusCircle },
  { to: '/citizen/complaints', label: 'My Complaints', icon: FileText },
  { to: '/citizen/history', label: 'Complaint History', icon: History },
  { to: '/citizen/notifications', label: 'Notifications', icon: Bell },
  { to: '/citizen/profile', label: 'My Profile & MFA', icon: User },
  { to: '/citizen/settings', label: 'Preferences', icon: Settings },
];

const WORKER_NAV = [
  { to: '/worker', label: 'Work Orders', icon: ClipboardList, end: true },
  { to: '/worker/assets', label: 'Infrastructure Assets', icon: Boxes },
  { to: '/worker/notifications', label: 'Notifications', icon: Bell },
  { to: '/worker/profile', label: 'Profile & Security', icon: User },
];

const ADMIN_NAV = [
  { to: '/admin', label: 'Command Center', icon: LayoutDashboard, end: true },
  { to: '/admin/complaints', label: 'All Complaints', icon: FileText, end: true },
  { to: '/admin/complaints/pending', label: 'Pending Review', icon: Clock },
  { to: '/admin/complaints/in-progress', label: 'In Progress', icon: RefreshCw },
  { to: '/admin/complaints/resolved', label: 'Resolved', icon: CheckCircle2 },
  { to: '/admin/complaints/critical', label: 'Critical Alerts', icon: AlertTriangle },
  { to: '/admin/work-orders', label: 'Field Work Orders', icon: ClipboardList },
  { to: '/admin/duplicates', label: 'Duplicate Review', icon: CopyCheck },
  { to: '/admin/map', label: 'GIS Intelligence Map', icon: MapPin },
  { to: '/admin/assets', label: 'Asset Registry', icon: Boxes },
  { to: '/admin/predictive', label: 'Predictive Risk', icon: Activity },
  { to: '/admin/departments', label: 'Departments', icon: Building2 },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/reports', label: 'Reports & Export', icon: FileSpreadsheet },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/profile', label: 'Profile & MFA', icon: User },
];

const SUPER_ADMIN_NAV = [
  { to: '/admin/security', label: 'Security Operations', icon: Lock },
  { to: '/admin/sla-zones', label: 'SLA, Zones & Wards', icon: ShieldAlert },
  { to: '/admin/users', label: 'Users & RBAC', icon: Users },
  { to: '/admin/categories', label: 'Categories', icon: Tags },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ShieldCheck },
  { to: '/admin/settings', label: 'Settings & Flags', icon: Sliders },
];

const AUDITOR_NAV = [
  { to: '/auditor', label: 'Compliance Overview', icon: LayoutDashboard, end: true },
  { to: '/auditor/complaints', label: 'Complaint Timelines', icon: FileText },
  { to: '/auditor/analytics', label: 'SLA & Performance', icon: BarChart3 },
  { to: '/auditor/audit-logs', label: 'Audit Trail Search', icon: ShieldCheck },
  { to: '/auditor/reports', label: 'Compliance Reports', icon: FileSpreadsheet },
  { to: '/auditor/notifications', label: 'Notifications', icon: Bell },
  { to: '/auditor/profile', label: 'Profile & MFA', icon: User },
];

function SidebarContent({ navItems, superAdminItems, onNavigate, onLogout, userRole }) {
  return (
    <>
      <Link to="/" className="iw-sidebar-brand" onClick={onNavigate}>
        <Landmark size={22} aria-hidden="true" />
        <div>
          <div style={{ fontWeight: 700, fontSize: '1rem', lineHeight: 1.1 }}>InfraWatch AI</div>
          <div style={{ fontSize: '0.68rem', color: '#cbd5e1' }}>Smarter Infrastructure.</div>
        </div>
      </Link>

      <nav className="iw-sidebar-nav" aria-label="Workspace navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className="iw-nav-item"
              onClick={onNavigate}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        {userRole === 'SUPER_ADMIN' && superAdminItems.length > 0 && (
          <>
            <div className="iw-sidebar-section-label">Super Administration</div>
            {superAdminItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className="iw-nav-item"
                  onClick={onNavigate}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </>
        )}

        <div style={{ marginTop: 'auto', paddingTop: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          <button type="button" className="iw-nav-item" onClick={onLogout}>
            <LogOut size={17} aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </nav>
    </>
  );
}

export function DashboardLayout({ portal = 'citizen' }) {
  const { user, logout } = useAuth();
  const { locale, setLocale } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const drawerRef = useRef(null);
  const drawerId = useId();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);

  const navItems =
    portal === 'admin'
      ? ADMIN_NAV
      : portal === 'worker'
        ? WORKER_NAV
        : portal === 'auditor'
          ? AUDITOR_NAV
          : CITIZEN_NAV;

  const portalTitle =
    portal === 'admin'
      ? user?.role === 'DEPARTMENT_MANAGER'
        ? 'Department Operations Console'
        : 'Smart City Command Center'
      : portal === 'worker'
        ? 'Field Operations Console'
        : portal === 'auditor'
          ? 'Compliance & Audit Portal (Read-Only)'
          : 'Citizen Portal';

  const openDrawer = () => {
    const dialog = drawerRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      setDrawerOpen(true);
    }
  };

  const closeDrawer = () => {
    const dialog = drawerRef.current;
    if (dialog && dialog.open) {
      dialog.close();
      setDrawerOpen(false);
    }
  };

  useEffect(() => {
    closeDrawer();
  }, [location.pathname]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return undefined;
    const onClose = () => setDrawerOpen(false);
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, []);

  const handleLogout = async () => {
    closeDrawer();
    await logout();
    navigate('/login');
  };

  return (
    <div className="iw-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <aside className="iw-sidebar iw-sidebar--desktop" aria-label="Sidebar navigation">
        <SidebarContent
          navItems={navItems}
          superAdminItems={portal === 'admin' ? SUPER_ADMIN_NAV : []}
          onLogout={handleLogout}
          userRole={user?.role}
        />
      </aside>

      <dialog
        ref={drawerRef}
        id={drawerId}
        className="iw-drawer-dialog"
        aria-label="Mobile navigation drawer"
        closedby="any"
      >
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '0.75rem' }}>
          <button
            type="button"
            className="iw-btn iw-btn--ghost iw-btn--sm"
            aria-label="Close navigation menu"
            onClick={closeDrawer}
            style={{ color: '#ffffff' }}
            autoFocus
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <SidebarContent
          navItems={navItems}
          superAdminItems={portal === 'admin' ? SUPER_ADMIN_NAV : []}
          onNavigate={closeDrawer}
          onLogout={handleLogout}
          userRole={user?.role}
        />
      </dialog>

      <div className="iw-shell-main">
        <header className="iw-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button
              type="button"
              className="iw-btn iw-btn--secondary iw-btn--sm iw-mobile-menu-btn"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls={drawerId}
              onClick={openDrawer}
            >
              <Menu size={18} aria-hidden="true" />
              <span>Menu</span>
            </button>
            <span style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--color-text)' }}>
              {portalTitle}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <button
              type="button"
              className="iw-btn iw-btn--secondary iw-btn--sm"
              onClick={() => setCopilotOpen((prev) => !prev)}
              aria-expanded={copilotOpen}
            >
              <Bot size={16} aria-hidden="true" />
              <span>AI Copilot</span>
            </button>
            <button
              type="button"
              className="iw-btn iw-btn--ghost iw-btn--sm"
              aria-label="Switch language"
              onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
            >
              <Globe size={15} aria-hidden="true" />
              <span>{locale === 'en' ? 'हिन्दी' : 'EN'}</span>
            </button>
            <NotificationBell />
            <div style={{ textAlign: 'end', lineHeight: 1.25 }}>
              <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>{user?.fullName}</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--color-text-secondary)' }}>
                {user?.role?.replace(/_/g, ' ')}
              </div>
            </div>
          </div>
        </header>

        <main id="main-content" className="iw-page-content" tabIndex={-1}>
          <NetworkDraftBanner />
          <Outlet />
        </main>
      </div>

      <CopilotDrawer open={copilotOpen} onClose={() => setCopilotOpen(false)} />
    </div>
  );
}
