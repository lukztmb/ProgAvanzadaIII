import { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation, Outlet } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import {
  IonApp,
  IonContent,
  IonRefresher,
  IonRefresherContent,
  type RefresherEventDetail
} from '@ionic/react';
import SmartphoneIcon from '@mui/icons-material/Smartphone';
import BarChartIcon from '@mui/icons-material/BarChart';
import SendIcon from '@mui/icons-material/Send';
import PeopleIcon from '@mui/icons-material/People';
import DescriptionIcon from '@mui/icons-material/Description';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import GavelIcon from '@mui/icons-material/Gavel';
import PeopleAltIcon from '@mui/icons-material/PeopleAlt';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';

import { ProtectedRoute } from './components/common/ProtectedRoute';
import { LoginPage } from './pages/auth/LoginPage';
import { AuthProvider } from './context/AuthContext';

import { Sidebar } from './components/common/Sidebar';
import { MobileMenu } from './components/common/MobileMenu';
import { MobileHeader } from './components/common/MobileHeader';
import { MobileTabBar } from './components/common/MobileTabBar';
import { ScreenIconBar, type ScreenIcon } from './components/common/ScreenIconBar';
import { Breadcrumb } from './components/common/Breadcrumb';
import { BackupModal } from './components/BackupModal';
import {
  getActiveRefreshHandler,
  subscribeRefreshAvailability
} from './components/common/PullToRefresh';
import { useIsMobile } from './hooks/useIsMobile';
import { useAndroidBackButton } from './hooks/useAndroidBackButton';
import { useScheduleNotifications } from './hooks/useScheduleNotifications';

// Lazy load pages
const InstancesPage = lazy(() => import('./pages/inicio/InstancesPage').then(module => ({ default: module.InstancesPage })));
const MetricasPage = lazy(() => import('./pages/inicio/MetricasPage').then(module => ({ default: module.MetricasPage })));
const MessagingPage = lazy(() => import('./pages/mensajeria/MessagingPage').then(module => ({ default: module.MessagingPage })));
const ContactsPage = lazy(() => import('./pages/mensajeria/ContactsPage').then(module => ({ default: module.ContactsPage })));
const TemplatesPage = lazy(() => import('./pages/automatizacion/TemplatesPage').then(module => ({ default: module.TemplatesPage })));
const SchedulesPage = lazy(() => import('./pages/automatizacion/SchedulesPage').then(module => ({ default: module.SchedulesPage })));
const RulesPage = lazy(() => import('./pages/automatizacion/RulesPage').then(module => ({ default: module.RulesPage })));
const ClientsPage = lazy(() => import('./pages/cobranzas/ClientsPage').then(module => ({ default: module.ClientsPage })));
const MpSubscriptionsPage = lazy(() => import('./pages/cobranzas/MpSubscriptionsPage').then(module => ({ default: module.MpSubscriptionsPage })));
const PaymentsPage = lazy(() => import('./pages/cobranzas/PaymentsPage').then(module => ({ default: module.PaymentsPage })));
const DebitBatchesPage = lazy(() => import('./pages/cobranzas/DebitBatchesPage').then(module => ({ default: module.DebitBatchesPage })));

// ---------------------------------------------------------------------------
// Section configuration — drives the ScreenIconBar and Breadcrumb per section
// ---------------------------------------------------------------------------
const sectionConfig: Record<
  string,
  { icons: ScreenIcon[]; breadcrumbBase: string }
> = {
  inicio: {
    icons: [
      { icon: <SmartphoneIcon />, label: 'Instancias', path: '/inicio/instancias', implemented: true },
      { icon: <BarChartIcon />, label: 'Métricas', path: '/inicio/metricas', implemented: true },
    ],
    breadcrumbBase: 'Inicio',
  },
  mensajeria: {
    icons: [
      { icon: <SendIcon />, label: 'Envíos', path: '/mensajeria/envios', implemented: true },
      { icon: <PeopleIcon />, label: 'Contactos', path: '/mensajeria/contactos', implemented: true },
    ],
    breadcrumbBase: 'Mensajería',
  },
  automatizacion: {
    icons: [
      { icon: <DescriptionIcon />, label: 'Plantillas', path: '/automatizacion/plantillas', implemented: true },
      { icon: <CalendarMonthIcon />, label: 'Agendas', path: '/automatizacion/agendas', implemented: true },
      { icon: <GavelIcon />, label: 'Reglas', path: '/automatizacion/reglas', implemented: true },
    ],
    breadcrumbBase: 'Automatización',
  },
  cobranzas: {
    icons: [
      { icon: <PeopleAltIcon />, label: 'Clientes', path: '/cobranzas/clientes', implemented: true },
      { icon: <CreditCardIcon />, label: 'Mercado Pago', path: '/cobranzas/mercadopago', implemented: true },
      { icon: <ReceiptLongIcon />, label: 'Pagos', path: '/cobranzas/pagos', implemented: true },
      { icon: <AccountBalanceIcon />, label: 'Pagos360', path: '/cobranzas/pagos360', implemented: true },
    ],
    breadcrumbBase: 'Cobranzas',
  },
};

/** Maps every known route to a human-readable sub-page label for the Breadcrumb */
const subPageLabels: Record<string, string> = {
  '/inicio/instancias': 'Instancias',
  '/inicio/metricas': 'Métricas',
  '/mensajeria/envios': 'Envíos',
  '/mensajeria/contactos': 'Contactos',
  '/automatizacion/plantillas': 'Plantillas',
  '/automatizacion/agendas': 'Agendas',
  '/automatizacion/reglas': 'Reglas',
  '/cobranzas/clientes': 'Clientes',
  '/cobranzas/mercadopago': 'Mercado Pago',
  '/cobranzas/pagos': 'Pagos',
  '/cobranzas/pagos360': 'Pagos360',
};

// ---------------------------------------------------------------------------
// MainLayout — shell with Sidebar/IonMenu, IonHeader, IonContent+IonRefresher, and <Outlet />
// ---------------------------------------------------------------------------
const MainLayout = () => {
  const isMobile = useIsMobile();
  const location = useLocation();
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [hasRefreshHandler, setHasRefreshHandler] = useState(false);

  // Native Android back button & Agenda local notifications synchronization
  useAndroidBackButton();
  useScheduleNotifications();

  useEffect(() => {
    return subscribeRefreshAvailability(setHasRefreshHandler);
  }, []);

  const handleIonRefresh = async (event: CustomEvent<RefresherEventDetail>) => {
    try {
      const handler = getActiveRefreshHandler();
      if (handler) {
        await Promise.resolve(handler());
      }
    } catch (err) {
      console.error('[MainLayout] Error during IonRefresher refresh:', err);
    } finally {
      event.detail.complete();
    }
  };

  const currentSection = location.pathname.split('/')[1] || 'inicio';
  const config = sectionConfig[currentSection] || sectionConfig.inicio;
  const subPageLabel = subPageLabels[location.pathname] || '';

  const breadcrumbItems = useMemo(
    () => [config.breadcrumbBase, subPageLabel].filter(Boolean),
    [config.breadcrumbBase, subPageLabel],
  );

  if (isMobile) {
    return (
      <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column', bgcolor: 'background.default', overflow: 'hidden' }}>
        <MobileMenu
          contentId="main-content"
          onExportImport={() => setBackupModalOpen(true)}
        />

        <Box
          id="main-content"
          sx={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          <MobileHeader
            title={subPageLabel ? `${config.breadcrumbBase} • ${subPageLabel}` : config.breadcrumbBase}
            onExportImport={() => setBackupModalOpen(true)}
          />

          {/* Barra horizontal de submódulos */}
          <Box sx={{ px: 2, pt: 1.5, pb: 0.5, overflowX: 'auto', flexShrink: 0, bgcolor: 'background.default' }}>
            <ScreenIconBar icons={config.icons} />
          </Box>

          {/* Contenido desplazable reactivo de Ionic con IonRefresher */}
          <IonContent className="crm-mobile-content">
            <IonRefresher
              slot="fixed"
              disabled={!hasRefreshHandler}
              onIonRefresh={handleIonRefresh}
            >
              <IonRefresherContent
                pullingText="Desliza para actualizar"
                refreshingSpinner="crescent"
                refreshingText="Actualizando..."
              />
            </IonRefresher>

            <Box sx={{ px: 2, py: 1.5, pb: '82px' }}>
              <Suspense fallback={<Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}><CircularProgress /></Box>}>
                <Outlet />
              </Suspense>
            </Box>
          </IonContent>
        </Box>

        {/* Tab bar fija inferior */}
        <Box sx={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 1000 }}>
          <MobileTabBar currentSection={currentSection} />
        </Box>

        {/* Global Backup Modal */}
        {backupModalOpen && (
          <BackupModal
            open={backupModalOpen}
            onClose={() => setBackupModalOpen(false)}
          />
        )}
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, minHeight: '100vh', bgcolor: 'background.default' }}>
      <Sidebar onExportImport={() => setBackupModalOpen(true)} />

      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
        {/* Top bar — icons left, breadcrumb right */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            px: 3,
            pt: 2,
            pb: 1,
          }}
        >
          <ScreenIconBar icons={config.icons} />
          <Breadcrumb items={breadcrumbItems} />
        </Box>

        {/* Page content */}
        <Box sx={{ flex: 1, px: 3, py: 2 }}>
          <Suspense fallback={<Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}><CircularProgress /></Box>}>
            <Outlet />
          </Suspense>
        </Box>
      </Box>

      {/* Global Backup Modal */}
      {backupModalOpen && (
        <BackupModal
          open={backupModalOpen}
          onClose={() => setBackupModalOpen(false)}
        />
      )}
    </Box>
  );
};

// ---------------------------------------------------------------------------
// App — root router
// ---------------------------------------------------------------------------
function App() {
  return (
    <IonApp>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* Default redirect */}
          <Route path="/" element={<Navigate to="/inicio/instancias" replace />} />

          {/* Main layout shell - Protected */}
          <Route element={<ProtectedRoute />}>
            <Route element={<MainLayout />}>
              {/* Inicio */}
              <Route path="/inicio/instancias" element={<InstancesPage />} />
              <Route path="/inicio/metricas" element={<MetricasPage />} />

              {/* Mensajería */}
              <Route path="/mensajeria/envios" element={<MessagingPage />} />
              <Route path="/mensajeria/contactos" element={<ContactsPage />} />

              {/* Automatización */}
              <Route path="/automatizacion/plantillas" element={<TemplatesPage />} />
              <Route path="/automatizacion/agendas" element={<SchedulesPage />} />
              <Route path="/automatizacion/reglas" element={<RulesPage />} />

              {/* Cobranzas */}
              <Route path="/cobranzas/clientes" element={<ClientsPage />} />
              <Route path="/cobranzas/mercadopago" element={<MpSubscriptionsPage />} />
              <Route path="/cobranzas/pagos" element={<PaymentsPage />} />
              <Route path="/cobranzas/pagos360" element={<DebitBatchesPage />} />
            </Route>
          </Route>

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/inicio/instancias" replace />} />
        </Routes>
      </AuthProvider>
    </IonApp>
  );
}

export default App;
