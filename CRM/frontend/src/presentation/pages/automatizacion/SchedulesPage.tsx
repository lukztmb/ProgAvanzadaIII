import { useState, useEffect } from 'react';
import { Box, Typography, IconButton, Tooltip, Chip } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import { api } from '../../../infrastructure/api';
import { EntityListCard } from '../../components/common/EntityListCard';
import { AddButton } from '../../components/common/AddButton';
import { ScheduleModal } from '../../components/ScheduleModal';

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

  const fetchSchedules = async () => {
    setLoading(true);
    try {
      const res = await api.getSchedules();
      if (res.success) setSchedules(res.data);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchSchedules();
  }, []);

  // ---------- Handlers ----------
  const handleOpenCreate = () => {
    setScheduleToEdit(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (schedule: Schedule) => {
    setScheduleToEdit(schedule);
    setModalOpen(true);
  };

  const handleToggleStatus = async (schedule: Schedule) => {
    try {
      await api.toggleSchedule(schedule.id);
      fetchSchedules();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (schedule: Schedule) => {
    if (!confirm('¿Seguro que deseas eliminar esta programación?')) return;
    try {
      await api.deleteSchedule(schedule.id);
      fetchSchedules();
    } catch (err) {
      console.error(err);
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
      width: '150px',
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
      <Box sx={{ mb: 3 }}>
        <AddButton onClick={handleOpenCreate} tooltip="Nueva agenda de envío" />
      </Box>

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

      {/* Reuse existing ScheduleModal */}
      {modalOpen && (
        <ScheduleModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onSave={fetchSchedules}
          scheduleToEdit={scheduleToEdit}
        />
      )}
    </Box>
  );
};
