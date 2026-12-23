import React, { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { AttendanceRollView } from './components/AttendanceRollView';
import { CampusSettingsView } from './components/CampusSettingsView';
import { CareDeskView } from './components/CareDeskView';
import { FeesView } from './components/FeesView';
import { GradebookView } from './components/GradebookView';
import { MessagesView } from './components/MessagesView';
import { OverviewView } from './components/OverviewView';
import { SaaSProviderConsole } from './components/SaaSProviderConsole';
import { SignInView } from './components/SignInView';
import { StudentProfileView } from './components/StudentProfileView';
import { StudentsView } from './components/StudentsView';
import { TimetableView } from './components/TimetableView';
import { CampusProvider, useCampus } from './context/CampusContext';
import { SupportChatWidget } from './modules/ai-chat'; // [AI_CHAT_MODULE]
import { AccountingSuiteView } from './modules/accounting'; // [ACCOUNTING_MODULE]
import { TransportFleetView } from './modules/transport'; // [TRANSPORT_MODULE]

function WorkspaceRouter() {
  const { view, role, realm, authenticated, activeSchool, apiRequest, toast } = useCampus();
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const renderView = () => {
    switch (view) {
      case 'students':
        return <StudentsView />;
      case 'student-profile':
        return <StudentProfileView />;
      case 'attendance-roll':
        return <AttendanceRollView />;
      case 'gradebook':
        return <GradebookView />;
      case 'timetable':
        return <TimetableView />;
      case 'fees':
        return <FeesView />;
      case 'accounting': // [ACCOUNTING_MODULE]
        return <AccountingSuiteView />;
      case 'transport': // [TRANSPORT_MODULE]
        return <TransportFleetView />;
      case 'care':
        return <CareDeskView />;
      case 'messages':
        return <MessagesView />;
      case 'settings':
        return <CampusSettingsView />;
      case 'overview':
      default:
        return <OverviewView />;
    }
  };

  return (
    <>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {!authenticated || view === 'signin' ? (
        <SignInView />
      ) : role === 'saas_admin' || realm === 'provider' ? (
        <SaaSProviderConsole />
      ) : (
        <AppShell>{renderView()}</AppShell>
      )}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(8.75rem+env(safe-area-inset-bottom))] md:bottom-20 right-4 md:right-6 max-w-[calc(100vw-2rem)] z-50 px-gutter-md py-gutter-sm rounded-2xl md:rounded-full bg-light-inverse-surface text-light-inverse-on-surface shadow-lg font-body text-label-md flex items-center gap-gutter-sm"
        >
          <span
            className="material-symbols-outlined text-[16px] text-success-container shrink-0"
            aria-hidden="true"
          >
            check_circle
          </span>
          <span className="break-words">{toast.text}</span>
        </div>
      )}
      <SupportChatWidget
        currentView={view}
        userRole={authenticated ? role : ''}
        authenticated={authenticated}
        activeSchool={activeSchool}
        apiRequest={apiRequest}
      /> {/* [AI_CHAT_MODULE] */}
    </>
  );
}

export default function App() {
  return (
    <CampusProvider>
      <WorkspaceRouter />
    </CampusProvider>
  );
}
