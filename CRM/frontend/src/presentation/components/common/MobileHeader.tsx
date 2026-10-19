import React from 'react';
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonMenuButton,
  IonTitle,
  IonButton,
  IonIcon,
} from '@ionic/react';
import { saveOutline } from 'ionicons/icons';

interface MobileHeaderProps {
  title: string;
  onExportImport?: () => void;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({ title, onExportImport }) => {
  return (
    <IonHeader>
      <IonToolbar className="crm-mobile-header-toolbar">
        <IonButtons slot="start">
          <IonMenuButton />
        </IonButtons>
        <IonTitle style={{ fontWeight: 'bold', fontSize: '1.05rem' }}>
          {title}
        </IonTitle>
        {onExportImport && (
          <IonButtons slot="end">
            <IonButton
              onClick={onExportImport}
              aria-label="Exportar / Importar"
            >
              <IonIcon slot="icon-only" icon={saveOutline} />
            </IonButton>
          </IonButtons>
        )}
      </IonToolbar>
    </IonHeader>
  );
};
