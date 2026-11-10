import { Navigate } from 'react-router-dom';
import { useSession } from '@/lib/session';
import { AdminDashboard, PlatformDashboard } from './dashboards/AdminDashboard';
import { DoctorWorkspace } from './dashboards/DoctorWorkspace';
import { FrontDesk } from './dashboards/FrontDesk';
import { NursingWorkspace } from './dashboards/NursingWorkspace';

/** Each role lands on the workspace designed for its job. */
export function DashboardPage() {
  const role = useSession((s) => s.user!.role);
  switch (role) {
    case 'HOSPITAL_ADMIN': return <AdminDashboard />;
    case 'PLATFORM_ADMIN': return <PlatformDashboard />;
    case 'DOCTOR': return <DoctorWorkspace />;
    case 'NURSE': return <NursingWorkspace />;
    case 'RECEPTIONIST': return <FrontDesk />;
    case 'LAB_TECHNICIAN': return <Navigate to="/laboratory" replace />;
    default: return null;
  }
}
