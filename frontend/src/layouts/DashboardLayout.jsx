import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  PlusCircle,
  FileText,
  History,
  Bell,
  User,
  Settings,
  LogOut,
  Menu,
  X,
  AlertTriangle,
  Clock,
  RefreshCw,
  CheckCircle2,
  MapPin,
  Building2,
  BarChart3,
  FileSpreadsheet,
  Users,
  Tags,
  ShieldCheck,
  Sliders,
  Landmark,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { NotificationBell } from '../components/NotificationBell.jsx';

const CITIZEN_NAV = [
  { to: '/citizen', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/citizen/report', label: 'Report an Issue', icon: PlusCircle },
  { to: '/citizen/complaints', label: 'My Complaints', icon: FileText },
  { to: '/citizen/history', label: 'Complaint History', icon: History },
  { to: '/citizen/notifications', label: 'Notifications', icon: Bell },
  { to: '/citizen/profile', label: 'My Profile', icon: User },
  { to: '/citizen/settings', label: 'Settings', icon: Settings },
];

const ADMIN_NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/complaints', label: 'All Complaints', icon: FileText, end: true },
  { to: '/admin/complaints/pending', label: 'Pending Complaints', icon: Clock },
  { to: '/admin/complaints/in-progress', label: 'In Progress', icon: RefreshCw },
  { to: '/admin/complaints/resolved', label: 'Resolved Complaints', icon: CheckCircle2 },
  { to: '/admin/complaints/critical', label: 'Critical Issues', icon: AlertTriangle },
  { to: '/admin/map', label: 'Infrastructure Map', icon: MapPin },
  { to: '/admin/departments', label: 'Departments', icon: Building2 },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/reports', label: 'Reports', icon: FileSpreadsheet },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/profile', label: 'Profile', icon: User },
];

const SUPER_ADMIN_NAV = [
  { to: '/admin/users', label: 'Users & Admins', icon: Users },
  { to: '/admin/categories', label: 'Categories', icon: Tags },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ShieldCheck },
  { to: '/admin/settings', label: 'Platform Settings', icon: Sliders },
];

function SidebarContent({ navItems, superAdminItems, onNavigate, onLogout, userRole }) {
  return (
    <>
      <Link to="/" className="iw-sidebar-brand" onClick={onNavigate}>
        <Landmark size={24} aria-hidden="true" />
        <div>
          <div style={{ fontWeight: 700, fontSize: '1.0625rem', lineHeight: 1.1 }}>InfraWatch</div>
          <div style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>Report. Monitor. Resolve.</div>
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
              <Icon size={18} aria-hidden="true" />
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
                  <Icon size={18} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </>
        )}

        <div style={{ marginTop: 'auto', paddingTop: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          <button type="button" className="iw-nav-item" onClick={onLogout}>
            <LogOut size={18} aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </nav>
    </>
  );
}

export function DashboardLayout({ portal = 'citizen' }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const drawerRef = useRef(null);
  const drawerId = useId();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isAdminPortal = portal === 'admin';
  const navItems = isAdminPortal ? ADMIN_NAV : CITIZEN_NAV;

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
          superAdminItems={isAdminPortal ? SUPER_ADMIN_NAV : []}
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
          superAdminItems={isAdminPortal ? SUPER_ADMIN_NAV : []}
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
            <span style={{ fontWeight: 600, fontSize: '0.9375rem', color: 'var(--color-text)' }}>
              {isAdminPortal ? 'Operations Console' : 'Citizen Portal'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <NotificationBell />
            <div style={{ textAlign: 'end', lineHeight: 1.25 }}>
              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{user?.fullName}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--color-text-secondary)' }}>
                {user?.role?.replace('_', ' ')}
              </div>
            </div>
          </div>
        </header>

        <main id="main-content" className="iw-page-content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
