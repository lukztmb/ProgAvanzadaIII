import React from 'react';
import {
  IonTabBar,
  IonTabButton,
  IonIcon,
  IonLabel,
} from '@ionic/react';
import { useNavigate } from 'react-router-dom';
import {
  home,
  homeOutline,
  mail,
  mailOutline,
  settings,
  settingsOutline,
  card,
  cardOutline,
} from 'ionicons/icons';

interface MobileTabBarProps {
  currentSection: string;
}

export const MobileTabBar: React.FC<MobileTabBarProps> = ({ currentSection }) => {
  const navigate = useNavigate();

  const tabs = [
    {
      section: 'inicio',
      label: 'Inicio',
      path: '/inicio/instancias',
      icon: homeOutline,
      activeIcon: home,
    },
    {
      section: 'mensajeria',
      label: 'Mensajería',
      path: '/mensajeria/envios',
      icon: mailOutline,
      activeIcon: mail,
    },
    {
      section: 'automatizacion',
      label: 'Auto',
      path: '/automatizacion/plantillas',
      icon: settingsOutline,
      activeIcon: settings,
    },
    {
      section: 'cobranzas',
      label: 'Cobranzas',
      path: '/cobranzas/clientes',
      icon: cardOutline,
      activeIcon: card,
    },
  ];

  return (
    <IonTabBar
      slot="bottom"
      className="crm-mobile-tab-bar"
    >
      {tabs.map((tab) => {
        const isActive = currentSection === tab.section;
        return (
          <IonTabButton
            key={tab.section}
            tab={tab.section}
            onClick={() => navigate(tab.path)}
            className={`crm-mobile-tab-btn ${isActive ? 'active' : ''}`}
          >
            <IonIcon icon={isActive ? tab.activeIcon : tab.icon} />
            <IonLabel style={{ fontSize: '0.72rem', fontWeight: isActive ? 600 : 400 }}>
              {tab.label}
            </IonLabel>
          </IonTabButton>
        );
      })}
    </IonTabBar>
  );
};
