import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  FileText,
  ClipboardCheck,
  CheckCircle,
  ArrowLeftRight,
  Wrench,
  Users,
  BarChart3,
  ScrollText,
  Settings,
  ChevronLeft,
  ChevronRight,
  User,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';
import { getRoleLabel } from '../../utils/permissions';
import type { UserRole } from '../../types';
import type { LucideIcon } from 'lucide-react';

interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  roles: UserRole[] | 'all';
}

const navItems: NavItem[] = [
  // Available to ALL roles
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, roles: 'all' },
  { label: 'Asset Inventory', path: '/assets', icon: Package, roles: 'all' },

  // Role-specific items
  { label: 'Asset Requests', path: '/requests', icon: FileText, roles: ['dept_supervisor', 'giving_officer', 'ict_officer', 'admin'] },
  { label: 'ICT Assessments', path: '/assessments', icon: ClipboardCheck, roles: ['ict_officer', 'admin'] },
  { label: 'Approvals', path: '/approvals', icon: CheckCircle, roles: ['admin'] },
  { label: 'Issuance & Returns', path: '/issuance', icon: ArrowLeftRight, roles: ['dept_supervisor', 'giving_officer', 'ict_officer', 'admin'] },
  { label: 'Maintenance', path: '/maintenance', icon: Wrench, roles: ['ict_officer', 'admin'] },
  { label: 'My Employees', path: '/employees', icon: Users, roles: ['dept_supervisor'] },
  { label: 'Employees & Departments', path: '/employees', icon: Users, roles: ['admin'] },
  { label: 'User Management', path: '/users', icon: User, roles: ['admin'] },
  { label: 'Reports & Analytics', path: '/reports', icon: BarChart3, roles: ['admin'] },
  { label: 'Audit Logs', path: '/audit-logs', icon: ScrollText, roles: ['admin'] },
  { label: 'Settings', path: '/settings', icon: Settings, roles: ['admin'] },
];

function getVisibleNavItems(role: UserRole): NavItem[] {
  return navItems.filter((item) => item.roles === 'all' || item.roles.includes(role));
}

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

export default function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) return null;

  const visibleItems = getVisibleNavItems(user.role);

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-30 flex flex-col bg-gradient-to-b from-[#003b73] via-[#00529b] to-[#003566] text-white transition-all duration-300 ease-in-out shadow-lg',
        collapsed ? 'w-16' : 'w-64'
      )}
    >
      {/* Logo Area */}
      <div className="flex h-16 items-center justify-between bg-white px-3 border-b border-gray-200">
        <Link to="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
          <img
            src={`${import.meta.env.BASE_URL}znbc-logo.png`}
            alt="ZNBC Logo"
            className={cn('object-contain shrink-0', collapsed ? 'h-9 w-10' : 'h-10 w-auto')}
          />
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <span className="block text-[11px] font-extrabold tracking-tight text-blue-700 leading-snug">
                Zambia National Broadcasting Corporation
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-wider text-red-600">
                Asset Control
              </span>
            </div>
          )}
        </Link>
      </div>
      <div className="grid grid-cols-3 h-1 shrink-0">
        <div className="bg-green-600" />
        <div className="bg-red-600" />
        <div className="bg-blue-500" />
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-2 py-4">
        <ul className="space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              location.pathname === item.path ||
              (item.path !== '/dashboard' && location.pathname.startsWith(item.path + '/'));

            return (
              <li key={item.label}>
                <Link
                  to={item.path}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-200',
                    isActive
                      ? 'bg-white/15 text-white shadow-sm border-l-4 border-green-500'
                      : 'text-blue-100 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  {!collapsed && (
                    <span className="truncate">{item.label}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Collapse Toggle */}
      <button
        onClick={onToggle}
        className="flex items-center justify-center border-t border-blue-600 p-3 text-blue-200 transition-colors hover:bg-blue-600/40 hover:text-white"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? (
          <ChevronRight className="h-5 w-5" />
        ) : (
          <ChevronLeft className="h-5 w-5" />
        )}
      </button>

      {/* User Info */}
      <div className="border-t border-blue-600 p-3">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500 text-sm font-semibold">
            <User className="h-4 w-4" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user.full_name}</p>
              <p className="truncate text-xs text-blue-200">
                {getRoleLabel(user.role)}
              </p>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
