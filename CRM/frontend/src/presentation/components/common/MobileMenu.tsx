import React from 'react';
import {
  IonMenu,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonList,
  IonItem,
  IonIcon,
  IonLabel,
  IonFooter,
  IonButton,
  IonMenuToggle,
  IonNote,
} from '@ionic/react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  homeOutline,
  mailOutline,
  settingsOutline,
  cardOutline,
  saveOutline,
  logOutOutline,
} from 'ionicons/icons';
import { useAuth } from '../../context/AuthContext';

interface MobileMenuProps {
  contentId: string;
  onExportImport: () => void;
}

interface NavItem {
  icon: string;
  label: string;
  section: string;
  defaultPath: string;
}

const navItems: NavItem[] = [
  {
    icon: homeOutline,
    label: 'Inicio',
    section: 'inicio',
    defaultPath: '/inicio/instancias',
  },
  {
    icon: mailOutline,
    label: 'Mensajería',
    section: 'mensajeria',
    defaultPath: '/mensajeria/envios',
  },
  {
    icon: settingsOutline,
    label: 'Automatización',
    section: 'automatizacion',
    defaultPath: '/automatizacion/plantillas',
  },
  {
    icon: cardOutline,
    label: 'Cobranzas',
    section: 'cobranzas',
    defaultPath: '/cobranzas/clientes',
  },
];

export const MobileMenu: React.FC<MobileMenuProps> = ({ contentId, onExportImport }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { username, logout } = useAuth();

  const currentSection = location.pathname.split('/')[1] || 'inicio';

  return (
    <IonMenu contentId={contentId} type="overlay">
      <IonHeader>
        <IonToolbar className="crm-mobile-menu-toolbar">
          <IonTitle style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>
            Gestión de Clientes
          </IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding-top">
        {username && (
          <div style={{ padding: '8px 16px 16px', borderBottom: '1px solid #f0f0f0' }}>
            <IonNote style={{ fontSize: '0.8rem', color: '#666' }}>Conectado como:</IonNote>
            <div style={{ fontWeight: 600, color: '#333', fontSize: '0.95rem' }}>{username}</div>
          </div>
        )}

        <IonList lines="full" style={{ padding: 0 }}>
          {navItems.map((item) => {
            const isActive = currentSection === item.section;
            return (
              <IonMenuToggle key={item.section} autoHide={false}>
                <IonItem
                  button
                  onClick={() => navigate(item.defaultPath)}
                  className={`crm-mobile-menu-item ${isActive ? 'active' : ''}`}
                >
                  <IonIcon
                    slot="start"
                    icon={item.icon}
                    style={{
                      color: isActive ? '#5CB85C' : '#666666',
                      fontSize: '1.4rem',
                    }}
                  />
                  <IonLabel>{item.label}</IonLabel>
                </IonItem>
              </IonMenuToggle>
            );
          })}
        </IonList>

        <div style={{ padding: '20px 16px' }}>
          <IonMenuToggle autoHide={false}>
            <IonButton
              expand="block"
              fill="outline"
              onClick={onExportImport}
              className="crm-mobile-export-btn"
            >
              <IonIcon slot="start" icon={saveOutline} />
              Exportar / Importar
            </IonButton>
          </IonMenuToggle>
        </div>
      </IonContent>

      <IonFooter>
        <IonToolbar style={{ padding: '0 8px' }}>
          <IonMenuToggle autoHide={false}>
            <IonButton
              expand="block"
              fill="clear"
              color="danger"
              onClick={logout}
              style={{ textTransform: 'none', fontWeight: 500 }}
            >
              <IonIcon slot="start" icon={logOutOutline} />
              Cerrar Sesión
            </IonButton>
          </IonMenuToggle>
        </IonToolbar>
      </IonFooter>
    </IonMenu>
  );
};
