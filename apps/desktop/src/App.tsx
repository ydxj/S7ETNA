import { PERMISSIONS } from '@s7etna/shared-types';
import { useEffect, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { Spinner } from './components/ui';
import { initClient, onSessionExpired, queryClient } from './lib/api';
import { connectRealtime } from './lib/realtime';
import { useCan, useSession } from './lib/session';
import { AdminPage } from './pages/AdminPage';
import { AdmissionsPage } from './pages/AdmissionsPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { AuditPage } from './pages/AuditPage';
import { DashboardPage } from './pages/DashboardPage';
import { EmergencyPage } from './pages/EmergencyPage';
import { IdentifyPage } from './pages/IdentifyPage';
import { LabPage } from './pages/LabPage';
import { LoginPage } from './pages/LoginPage';
import { HospitalsPage } from './pages/HospitalsPage';
import { OrganizationsPage } from './pages/OrganizationsPage';
import { PatientsPage } from './pages/PatientsPage';
import { ConsultationsPage } from './pages/ConsultationsPage';
import { ServicesPage } from './pages/ServicesPage';
import { ReportsPage } from './pages/ReportsPage';
import { PatientPage } from './pages/patient/PatientPage';
import { RegisterPage } from './pages/RegisterPage';
import { WorklistPage } from './pages/WorklistPage';
import type { Permission } from '@s7etna/shared-types';

/** Auto-logout after 15 minutes without interaction (shared workstations). */
const IDLE_MS = 15 * 60 * 1000;

export function App() {
  const { status, setUser, logout } = useSession();

  useEffect(() => {
    (async () => {
      const c = await initClient();
      onSessionExpired(() => {
        queryClient.clear();
        setUser(null);
      });
      const user = await c.restore();
      setUser(user);
      if (user) connectRealtime();
    })();
  }, [setUser]);

  useEffect(() => {
    if (status !== 'authenticated') return;
    let timer = setTimeout(() => logout(), IDLE_MS);
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => logout(), IDLE_MS);
    };
    const events = ['mousedown', 'keydown', 'wheel', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [status, logout]);

  if (status === 'loading') return <Spinner />;
  if (status === 'anonymous') return <LoginPage />;

  return (
    <HashRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/identify" element={<Guard p={[PERMISSIONS.PATIENT_IDENTIFY]}><IdentifyPage /></Guard>} />
          <Route path="/register" element={<Guard p={[PERMISSIONS.PATIENT_REGISTER]}><RegisterPage /></Guard>} />
          <Route path="/patients" element={<Guard p={[PERMISSIONS.PATIENT_READ_ADMIN]}><PatientsPage /></Guard>} />
          <Route path="/patients/:id" element={<PatientPage />} />
          <Route path="/consultations" element={<Guard p={[PERMISSIONS.ENCOUNTER_CREATE]}><ConsultationsPage /></Guard>} />
          <Route path="/services" element={<Guard p={[PERMISSIONS.DEPARTMENT_MANAGE]}><ServicesPage /></Guard>} />
          <Route path="/reports" element={<Guard p={[PERMISSIONS.HOSPITAL_DASHBOARD]}><ReportsPage /></Guard>} />
          <Route path="/medication" element={<Guard p={[PERMISSIONS.MEDADMIN_RECORD]}><WorklistPage /></Guard>} />
          <Route path="/laboratory" element={<Guard p={[PERMISSIONS.LAB_ORDER_PROCESS]}><LabPage /></Guard>} />
          <Route path="/admissions" element={<AdmissionsPage />} />
          <Route path="/appointments" element={<AppointmentsPage />} />
          <Route path="/emergency" element={<Guard p={[PERMISSIONS.EMERGENCY_ACCESS]}><EmergencyPage /></Guard>} />
          <Route path="/admin" element={<Guard p={[PERMISSIONS.STAFF_MANAGE]}><AdminPage /></Guard>} />
          <Route path="/audit" element={<Guard p={[PERMISSIONS.AUDIT_READ]}><AuditPage /></Guard>} />
          <Route path="/hospitals" element={<Guard p={[PERMISSIONS.HOSPITAL_MANAGE]}><HospitalsPage /></Guard>} />
          <Route path="/organizations" element={<Guard p={[PERMISSIONS.ORG_MANAGE]}><OrganizationsPage /></Guard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </HashRouter>
  );
}

function Guard({ p, children }: { p: Permission[]; children: ReactNode }) {
  const ok = useCan(...p);
  return ok ? <>{children}</> : <Navigate to="/" replace />;
}
