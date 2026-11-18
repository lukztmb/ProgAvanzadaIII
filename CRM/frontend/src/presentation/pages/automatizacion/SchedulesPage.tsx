import { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Typography,
  IconButton,
  Tooltip,
  Chip,
  Switch,
  FormControlLabel,
  Alert,
  Paper
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import NotificationsOffIcon from '@mui/icons-material/NotificationsOff';
import { api } from '../../../infrastructure/api';
import { isDueToday } from '../../../infrastructure/notifications/agendaPlanner';
import {
  getNotificationsEnabledPref,
  getPermissionState,
  isNotificationsSupported,
  requestPermission,
  setNotificationsEnabledPref,
  setPermissionPromptDismissed,
  syncAgendaNotifications,
  wasPermissionPromptDismissed,
  type NotificationPermissionState
} from '../../../infrastructure/notifications/scheduleNotifications';
import { EntityListCard } from '../../components/common/EntityListCard';
import { AddButton } from '../../components/common/AddButton';
import { ScheduleModal } from '../../components/ScheduleModal';
import { useAppFeedback } from '../../hooks/useAppFeedback';
import { notifyAgendasChanged } from '../../hooks/useScheduleNotifications';

interface Schedule {
  id: number;
  contactId: number;
  instanceKey: string;
  intervalDays: number;
  startDate: string;
  nextSendDate: string;
  templateId: number;
  status: string;
  lastSentAt: string | null;
  contactName?: string;
  contactNumber?: string;
  templateName?: string;
}

export const SchedulesPage = () => {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [scheduleToEdit, setScheduleToEdit] = useState<Schedule | null>(null);

  // Notification permission & preference state
  const nativeNotifications = isNotificationsSupported();
  const [notifEnabled, setNotifEnabled] = useState<boolean>(() => getNotificationsEnabledPref());
  const [permState, setPermState] = useState<NotificationPermissionState>('prompt');

  const { confirm, toast } = useAppFeedback();

  const fetchSchedules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSchedules();
      if (res.success && Array.isArray(res.data)) {
        setSchedules(res.data);
        await syncAgendaNotifications(res.data, new Date());
      }
    } catch (err) {
      console.error('[SchedulesPage] Error loading schedules:', err);
      toast('Error al cargar las agendas de envío.', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // Check and request contextual notification permissions on first visit to Agendas
  useEffect(() => {
    fetchSchedules();

    if (!nativeNotifications) return;

    let cancelled = false;
    (async () => {
      const currentPerm = await getPermissionState();
      if (cancelled) return;
      setPermState(currentPerm);

      if (currentPerm === 'prompt' && !wasPermissionPromptDismissed() && getNotificationsEnabledPref()) {
        const accepted = await confirm({
          header: 'Avisos de agendas',
          message:
            '¿Querés recibir una notificación en tu teléfono cuando la fecha actual coincida con una agenda de envío programada?',
          confirmText: 'Activar',
          cancelText: 'Ahora no',
          destructive: false
        });
        if (cancelled) return;

        if (accepted) {
          const granted = await requestPermission();
          const updatedPerm = await getPermissionState();
          setPermState(updatedPerm);
          if (granted) {
            setNotificationsEnabledPref(true);
            setNotifEnabled(true);
            notifyAgendasChanged();
            toast('Avisos de agendas activados.', 'success');
          } else {
            toast('Permiso de notificaciones denegado.', 'warning');
          }
        } else {
          setPermissionPromptDismissed(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fetchSchedules, nativeNotifications, confirm, toast]);

  const handleToggleNotificationsPref = async (checked: boolean) => {
    if (checked && nativeNotifications && permState !== 'granted') {
      const granted = await requestPermission();
      const updatedPerm = await getPermissionState();
      setPermState(updatedPerm);
      if (!granted) {
        setNotificationsEnabledPref(false);
        setNotifEnabled(false);
        toast('Debés habilitar el permiso de notificaciones en Ajustes de Android.', 'warning');
        return;
      }
    }

    setNotificationsEnabledPref(checked);
    setNotifEnabled(checked);
    setPermissionPromptDismissed(false);
    await syncAgendaNotifications(schedules, new Date());
    toast(
      checked ? 'Avisos de agendas activados.' : 'Avisos de agendas desactivados.',
      checked ? 'success' : 'info'
    );
  };

  // ---------- Handlers ----------
  const handleOpenCreate = () => {
    setScheduleToEdit(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (schedule: Schedule) => {
    setScheduleToEdit(schedule);
    setModalOpen(true);
  };

  const handleSaved = async () => {
    await fetchSchedules();
    notifyAgendasChanged();
  };

  const handleToggleStatus = async (schedule: Schedule) => {
    try {
      await api.toggleSchedule(schedule.id);
      await fetchSchedules();
      notifyAgendasChanged();
      toast(
        schedule.status === 'active' ? 'Agenda pausada.' : 'Agenda reanudada.',
        'success'
      );
    } catch (err) {
      console.error(err);
      toast('Error al cambiar el estado de la agenda.', 'error');
    }
  };

  const handleDelete = async (schedule: Schedule) => {
    const confirmed = await confirm({
      header: 'Eliminar agenda',
      message: '¿Seguro que deseas eliminar esta programación de envío?',
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      destructive: true
    });
    if (!confirmed) return;

    try {
      await api.deleteSchedule(schedule.id);
      await fetchSchedules();
      notifyAgendasChanged();
      toast('Agenda eliminada correctamente.', 'success');
    } catch (err) {
      console.error(err);
      toast('Error al eliminar la agenda.', 'error');
    }
  };

  // ---------- Table configuration ----------
  const columns = [
    {
      key: 'contactName',
      label: 'Contacto',
      render: (item: Schedule) => (
        <Typography variant="body2">
          {item.contactName || `Contacto #${item.contactId}`}
        </Typography>
      ),
    },
    {
      key: 'intervalDays',
      label: 'Intervalo',
      width: '120px',
      render: (item: Schedule) => (
        <Typography variant="body2">Cada {item.intervalDays} días</Typography>
      ),
    },
    {
      key: 'nextSendDate',
      label: 'Próximo Envío',
      width: '170px',
      render: (item: Schedule) => {
        const dueToday = isDueToday(item);
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
            <Typography variant="body2">{item.nextSendDate}</Typography>
            {dueToday && (
              <Chip
                size="small"
                color="success"
                label="Hoy"
                sx={{ fontWeight: 700, height: 20, fontSize: '0.7rem' }}
              />
            )}
          </Box>
        );
      }
    },
    {
      key: 'status',
      label: 'Estado',
      width: '120px',
      render: (item: Schedule) => (
        <Chip
          size="small"
          label={item.status === 'active' ? 'Activo' : 'Pausado'}
          color={item.status === 'active' ? 'success' : 'default'}
          variant="outlined"
        />
      ),
    },
  ];

  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 1.5,
          mb: 2.5
        }}
      >
        <AddButton onClick={handleOpenCreate} tooltip="Nueva agenda de envío" />

        {nativeNotifications && (
          <Paper
            variant="outlined"
            sx={{
              px: 1.5,
              py: 0.5,
              borderRadius: 2,
              display: 'flex',
              alignItems: 'center',
              gap: 1
            }}
          >
            {notifEnabled && permState === 'granted' ? (
              <NotificationsActiveIcon color="success" fontSize="small" />
            ) : (
              <NotificationsOffIcon color="action" fontSize="small" />
            )}
            <FormControlLabel
              sx={{ m: 0 }}
              control={
                <Switch
                  size="small"
                  color="success"
                  checked={notifEnabled && permState === 'granted'}
                  onChange={(e) => handleToggleNotificationsPref(e.target.checked)}
                />
              }
              label={
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  Avisos de agendas
                </Typography>
              }
            />
          </Paper>
        )}
      </Box>

      {nativeNotifications && permState === 'denied' && (
        <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>
          Los permisos de notificaciones están desactivados. Para recibir avisos cuando una agenda coincida con la fecha del día, habilitalos en{' '}
          <strong>Ajustes › Aplicaciones › warap › Notificaciones</strong>.
        </Alert>
      )}

      <EntityListCard
        columns={columns}
        data={schedules}
        keyField="id"
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
        loading={loading}
        emptyMessage="No hay envíos programados."
        onRefresh={fetchSchedules}
        extraActions={(schedule) => (
          <Tooltip title={schedule.status === 'active' ? 'Pausar' : 'Reanudar'}>
            <IconButton
              size="small"
              color={schedule.status === 'active' ? 'warning' : 'success'}
              onClick={(e) => {
                e.stopPropagation();
                handleToggleStatus(schedule);
              }}
            >
              {schedule.status === 'active' ? (
                <PauseIcon fontSize="small" />
              ) : (
                <PlayArrowIcon fontSize="small" />
              )}
            </IconButton>
          </Tooltip>
        )}
        renderExpandedContent={(schedule) => (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Typography variant="body2">
              <strong>Plantilla:</strong> {schedule.templateName || `Plantilla #${schedule.templateId}`}
            </Typography>
            <Typography variant="body2">
              <strong>Instancia:</strong> {schedule.instanceKey}
            </Typography>
            <Typography variant="body2">
              <strong>Teléfono:</strong> +{schedule.contactNumber || 'Desconocido'}
            </Typography>
            <Typography variant="body2">
              <strong>Fecha inicio:</strong> {schedule.startDate}
            </Typography>
            {schedule.lastSentAt && (
              <Typography variant="body2">
                <strong>Último envío:</strong> {schedule.lastSentAt}
              </Typography>
            )}
          </Box>
        )}
      />

      {modalOpen && (
        <ScheduleModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onSave={handleSaved}
          scheduleToEdit={scheduleToEdit}
        />
      )}
    </Box>
  );
};
