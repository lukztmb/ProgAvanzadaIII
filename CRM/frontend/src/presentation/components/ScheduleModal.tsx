import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Autocomplete,
  Select,
  MenuItem,
  InputLabel,
  FormControl,
  Box,
  Typography
} from '@mui/material';
import { api } from '../../infrastructure/api';
import { computeNextSendDate } from '../../infrastructure/dateUtils';
import { useAppFeedback } from '../hooks/useAppFeedback';
import { useResponsiveDialog } from '../hooks/useResponsiveDialog';

interface Contact {
  id: number;
  name: string;
  number: string;
}

interface Template {
  id: number;
  name: string;
  template: string;
}

interface Instance {
  instance_key: string;
  status: string;
}

interface ScheduleModalProps {
  open: boolean;
  onClose: () => void;
  onSave: () => void;
  scheduleToEdit?: any;
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({ open, onClose, onSave, scheduleToEdit }) => {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [instances, setInstances] = useState<Instance[]>([]);

  // Form states
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [instanceKey, setInstanceKey] = useState('');
  const [intervalDays, setIntervalDays] = useState<number | ''>('');
  const [startDate, setStartDate] = useState('');
  const [templateId, setTemplateId] = useState<number | ''>('');
  const [nextSendDate, setNextSendDate] = useState('');

  const { toast } = useAppFeedback();
  const dialogProps = useResponsiveDialog(open, onClose);

  useEffect(() => {
    if (open) {
      fetchDropdownData();
      if (scheduleToEdit) {
        setInstanceKey(scheduleToEdit.instanceKey);
        setIntervalDays(scheduleToEdit.intervalDays);
        setStartDate(scheduleToEdit.startDate);
        setTemplateId(scheduleToEdit.templateId);
      } else {
        resetForm();
      }
    }
  }, [open, scheduleToEdit]);

  const fetchDropdownData = async () => {
    try {
      const [contactsRes, templatesRes, instancesRes] = await Promise.all([
        api.getContacts(),
        api.getTemplates(),
        api.listInstances()
      ]);

      if (contactsRes.success) {
        setContacts(contactsRes.data);
        if (scheduleToEdit) {
          const contact = contactsRes.data.find((c: Contact) => c.id === scheduleToEdit.contactId);
          setSelectedContact(contact || null);
        }
      }
      if (templatesRes.success) setTemplates(templatesRes.data);
      if (instancesRes && !instancesRes.error) {
        const connectedInstances = instancesRes.data.filter((i: Instance) => i.status === 'connected');
        setInstances(connectedInstances);
      }
    } catch (err) {
      console.error('Error fetching dropdown data', err);
      toast('Error al cargar datos del formulario.', 'error');
    }
  };

  const resetForm = () => {
    setSelectedContact(null);
    setInstanceKey('');
    setIntervalDays('');
    setStartDate(getDefaultStartDate());
    setTemplateId('');
    setNextSendDate('');
  };

  const getDefaultStartDate = () => {
    const today = new Date();
    const day = String(today.getDate()).padStart(2, '0');
    const month = String(today.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}/${today.getFullYear()}`;
  };

  useEffect(() => {
    if (startDate && intervalDays && typeof intervalDays === 'number' && intervalDays >= 1) {
      const regex = /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[012])\/(19|20)\d\d$/;
      if (regex.test(startDate)) {
        const computed = computeNextSendDate(startDate, intervalDays);
        setNextSendDate(computed);
      } else {
        setNextSendDate('Fecha inválida');
      }
    } else {
      setNextSendDate('');
    }
  }, [startDate, intervalDays]);

  const handleSave = async () => {
    if (!selectedContact || !instanceKey || !intervalDays || !startDate || !templateId) {
      toast('Por favor completá todos los campos.', 'warning');
      return;
    }

    if (nextSendDate === 'Fecha inválida') {
      toast('El formato de la fecha de inicio es inválido. Usá DD/MM/AAAA.', 'error');
      return;
    }

    const payload = {
      contactId: selectedContact.id,
      instanceKey,
      intervalDays: Number(intervalDays),
      startDate,
      templateId
    };

    try {
      if (scheduleToEdit) {
        await api.updateSchedule(scheduleToEdit.id, payload);
        toast('Agenda actualizada correctamente.', 'success');
      } else {
        await api.createSchedule(payload);
        toast('Agenda creada correctamente.', 'success');
      }
      onSave();
      onClose();
    } catch (err) {
      console.error('Error saving schedule', err);
      toast('Hubo un error al guardar la programación.', 'error');
    }
  };

  const selectedTemplateData = templates.find(t => t.id === templateId);

  return (
    <Dialog {...dialogProps} open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{scheduleToEdit ? 'Editar Programación' : 'Configurar Nuevo Envío'}</DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, pt: 1 }}>
          <Autocomplete
            options={contacts}
            getOptionLabel={(option) => `${option.name} (+${option.number})`}
            value={selectedContact}
            onChange={(_, newValue) => setSelectedContact(newValue)}
            renderInput={(params) => <TextField {...params} label="Contacto Destinatario" required />}
          />

          <FormControl fullWidth required>
            <InputLabel>Instancia Emisora</InputLabel>
            <Select
              value={instanceKey}
              label="Instancia Emisora"
              onChange={(e) => setInstanceKey(e.target.value)}
            >
              {instances.map(inst => (
                <MenuItem key={inst.instance_key} value={inst.instance_key}>
                  {inst.instance_key}
                </MenuItem>
              ))}
              {instances.length === 0 && (
                <MenuItem disabled value="">No hay instancias conectadas</MenuItem>
              )}
            </Select>
          </FormControl>

          <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2 }}>
            <TextField
              label="Intervalo (días)"
              type="number"
              required
              fullWidth
              slotProps={{ htmlInput: { min: 1 } }}
              value={intervalDays}
              onChange={(e) => setIntervalDays(e.target.value === '' ? '' : Number(e.target.value))}
            />
            <TextField
              label="Fecha Inicial (DD/MM/AAAA)"
              required
              fullWidth
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Box>

          <TextField
            label="Siguiente Envío Calculado"
            disabled
            fullWidth
            value={nextSendDate}
            helperText="Calculado en tiempo real en base al inicio y el intervalo."
          />

          <FormControl fullWidth required>
            <InputLabel>Plantilla de Mensaje</InputLabel>
            <Select
              value={templateId}
              label="Plantilla de Mensaje"
              onChange={(e) => setTemplateId(Number(e.target.value))}
            >
              {templates.map(tpl => (
                <MenuItem key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {selectedTemplateData && (
            <Box sx={{ p: 2, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
              <Typography variant="caption" color="text.secondary" gutterBottom>Vista previa del mensaje:</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                {selectedTemplateData.template.replace('{{name}}', selectedContact?.name || '[Nombre]')}
              </Typography>
            </Box>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">Cancelar</Button>
        <Button onClick={handleSave} variant="contained" color="primary">Guardar Configuración</Button>
      </DialogActions>
    </Dialog>
  );
};
