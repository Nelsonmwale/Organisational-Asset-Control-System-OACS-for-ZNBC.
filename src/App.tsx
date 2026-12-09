import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import DashboardLayout from './components/layout/DashboardLayout';
import LoginPage from './pages/auth/LoginPage';
import { LoadingSpinner } from './components/common';

const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const AssetListPage = lazy(() => import('./pages/assets/AssetListPage'));
const AssetDetailPage = lazy(() => import('./pages/assets/AssetDetailPage'));
const AssetFormPage = lazy(() => import('./pages/assets/AssetFormPage'));
const RequestListPage = lazy(() => import('./pages/requests/RequestListPage'));
const RequestDetailPage = lazy(() => import('./pages/requests/RequestDetailPage'));
const NewRequestPage = lazy(() => import('./pages/requests/NewRequestPage'));
const AssessmentListPage = lazy(() => import('./pages/assessments/AssessmentListPage'));
const AssessmentDetailPage = lazy(() => import('./pages/assessments/AssessmentDetailPage'));
const AssessmentFormPage = lazy(() => import('./pages/assessments/AssessmentFormPage'));
const ApprovalCentrePage = lazy(() => import('./pages/approvals/ApprovalCentrePage'));
const IssuancePage = lazy(() => import('./pages/issuance/IssuancePage'));
const IssuanceDetailPage = lazy(() => import('./pages/issuance/IssuanceDetailPage'));
const MaintenancePage = lazy(() => import('./pages/maintenance/MaintenancePage'));
const EmployeesPage = lazy(() => import('./pages/employees/EmployeesPage'));
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage'));
const AuditLogsPage = lazy(() => import('./pages/administration/AuditLogsPage'));
const UsersPage = lazy(() => import('./pages/administration/UsersPage'));

function PageFallback() {
  return (
    <div className="flex h-64 items-center justify-center">
      <LoadingSpinner size="lg" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-50">
        <LoadingSpinner size="lg" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user || user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function SettingsPage() {
  return (
    <div className="space-y-5 max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
        <h2 className="text-base font-semibold text-gray-900">System Configuration</h2>
        {[
          ['Uncollected Asset Expiry (days)', '3'],
          ['Discrepancy Response Window (working days)', '5'],
          ['Overdue Escalation Threshold (days)', '7'],
          ['Minimum Assessment Photos (Laptop)', '2'],
          ['Minimum Assessment Photos (Projector)', '2'],
        ].map(([label, def]) => (
          <div key={label} className="flex items-center justify-between gap-4">
            <label className="text-sm text-gray-700">{label}</label>
            <input defaultValue={def} type="number" min="1" className="w-20 rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-center focus:border-blue-500 focus:outline-none" />
          </div>
        ))}
        <button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Save Settings</button>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />

        <Route
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />

          {/* Assets */}
          <Route path="/assets" element={<AssetListPage />} />
          <Route path="/assets/new" element={<AssetFormPage />} />
          <Route path="/assets/:id" element={<AssetDetailPage />} />
          <Route path="/assets/:id/edit" element={<AssetFormPage />} />

          {/* Requests */}
          <Route path="/requests" element={<RequestListPage />} />
          <Route path="/requests/new" element={<NewRequestPage />} />
          <Route path="/requests/:id" element={<RequestDetailPage />} />

          {/* ICT Assessments */}
          <Route path="/assessments" element={<AssessmentListPage />} />
          <Route path="/assessments/new" element={<AssessmentFormPage />} />
          <Route path="/assessments/:id" element={<AssessmentDetailPage />} />

          {/* Approvals */}
          <Route path="/approvals" element={<AdminRoute><ApprovalCentrePage /></AdminRoute>} />

          {/* Issuance & Returns */}
          <Route path="/issuance" element={<IssuancePage />} />
          <Route path="/issuance/:id" element={<IssuanceDetailPage />} />

          {/* Maintenance */}
          <Route path="/maintenance" element={<MaintenancePage />} />

          {/* Employees & Departments */}
          <Route path="/employees" element={<EmployeesPage />} />

          {/* Reports */}
          <Route path="/reports" element={<AdminRoute><ReportsPage /></AdminRoute>} />

          {/* Administration */}
          <Route path="/users" element={<AdminRoute><UsersPage /></AdminRoute>} />
          <Route path="/audit-logs" element={<AdminRoute><AuditLogsPage /></AdminRoute>} />
          <Route path="/settings" element={<AdminRoute><SettingsPage /></AdminRoute>} />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
