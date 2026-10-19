import { useState, useEffect } from 'react';
import {
  Paper, Typography, Box, Button, CircularProgress, Alert, Chip, IconButton, Tooltip
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { api } from '../../infrastructure/api';
import { ScheduleModal } from './ScheduleModal';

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
  // Enriched fields
  contactName?: string;
  contactNumber?: string;
  templateName?: string;
}

interface ScheduleBoxProps {
  refreshTrigger?: number;
}

export const ScheduleBox = ({ refreshTrigger = 0 }: ScheduleBoxProps) => {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(false);
  
  const [modalOpen, setModalOpen] = useState(false);
  const [scheduleToEdit, setScheduleToEdit] = useState<Schedule | null>(null);

  const fetchSchedules = async () => {
    setLoading(true);
    try {
      const res = await api.getSchedules();
      if (res.success) {
        setSchedules(res.data);
      }
    } catch (err) {
      console.error('Error fetching schedules', err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchSchedules();
  }, [refreshTrigger]);

  const handleOpenModal = (schedule?: Schedule) => {
    setScheduleToEdit(schedule || null);
    setModalOpen(true);
  };

  const handleToggleStatus = async (id: number) => {
    try {
      await api.toggleSchedule(id);
      fetchSchedules();
    } catch (err) {
      console.error('Error toggling schedule', err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Seguro que deseas eliminar esta programación?')) return;
    try {
      await api.deleteSchedule(id);
      fetchSchedules();
    } catch (err) {
      console.error('Error deleting schedule', err);
    }
  };

  return (
    <Paper 
      elevation={4} 
      sx={{ 
        p: 3, 
        height: '380px', 
        display: 'flex', 
        flexDirection: 'column',
        borderRadius: 3,
        background: 'linear-gradient(145deg, #ffffff, #f3f4f6)'
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold' }}>
          📅 Agenda de Envíos
        </Typography>
        <Button variant="contained" size="small" onClick={() => handleOpenModal()} sx={{ borderRadius: 2 }}>
          Configurar Envío
        </Button>
      </Box>

      <Box sx={{ flexGrow: 1, overflowY: 'auto', pr: 1 }}>
        {loading ? (
           <Box sx={{ display: 'flex', justifyContent: 'center', p: 2 }}><CircularProgress size={24} /></Box>
        ) : schedules.length === 0 ? (
          <Alert severity="info" sx={{ borderRadius: 2 }}>No hay envíos programados activos.</Alert>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {schedules.map((sched) => (
              <Paper 
                key={sched.id} 
                variant="outlined" 
                sx={{ 
                  p: 2, 
                  borderRadius: 2, 
                  borderColor: sched.status === 'active' ? '#e2e8f0' : '#fca5a5',
                  bgcolor: sched.status === 'active' ? '#ffffff' : '#fef2f2'
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Box>
                    <Typography sx={{ fontWeight: 'bold', fontSize: '1rem' }}>
                      {sched.contactName || `Contacto #${sched.contactId}`}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      +{sched.contactNumber || 'Desconocido'}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap' }}>
                      <Chip size="small" label={`Instancia: ${sched.instanceKey}`} variant="outlined" />
                      <Chip size="small" label={`Cada ${sched.intervalDays} días`} variant="outlined" />
                      <Chip 
                        size="small" 
                        label={`Próximo: ${sched.nextSendDate}`} 
                        color={sched.status === 'active' ? "primary" : "default"} 
                        sx={{ fontWeight: 'bold' }} 
                      />
                    </Box>
                  </Box>
                  
                  <Box sx={{ display: 'flex', gap: 0.5 }}>
                    <Tooltip title={sched.status === 'active' ? 'Pausar' : 'Reanudar'}>
                      <IconButton 
                        size="small" 
                        color={sched.status === 'active' ? 'warning' : 'success'} 
                        onClick={() => handleToggleStatus(sched.id)}
                      >
                        {sched.status === 'active' ? <PauseIcon fontSize="small" /> : <PlayArrowIcon fontSize="small" />}
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Editar">
                      <IconButton size="small" color="primary" onClick={() => handleOpenModal(sched)}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Eliminar">
                      <IconButton size="small" color="error" onClick={() => handleDelete(sched.id)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </Box>
              </Paper>
            ))}
          </Box>
        )}
      </Box>

      {modalOpen && (
        <ScheduleModal 
          open={modalOpen} 
          onClose={() => setModalOpen(false)}
          onSave={fetchSchedules}
          scheduleToEdit={scheduleToEdit}
        />
      )}
    </Paper>
  );
};
