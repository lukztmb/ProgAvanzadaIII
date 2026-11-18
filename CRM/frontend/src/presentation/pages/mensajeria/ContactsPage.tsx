import { useState, useEffect } from 'react';
import {
  Box,
  TextField,
  Button,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { api } from '../../../infrastructure/api';
import { EntityListCard } from '../../components/common/EntityListCard';
import { AddButton } from '../../components/common/AddButton';
import { useAppFeedback } from '../../hooks/useAppFeedback';
import { useResponsiveDialog } from '../../hooks/useResponsiveDialog';

interface Contact {
  id: number;
  name: string;
  number: string;
  info: string | null;
}

export const ContactsPage = () => {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(false);

  // ---------- Dialog state ----------
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);

  // ---------- Form state ----------
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [info, setInfo] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [phoneSuccess, setPhoneSuccess] = useState(false);
  const [formattedPhone, setFormattedPhone] = useState('');

  const { confirm, toast } = useAppFeedback();
  const dialogProps = useResponsiveDialog(dialogOpen, () => setDialogOpen(false));

  // ---------- Data fetching ----------
  const fetchContacts = async () => {
    setLoading(true);
    try {
      const res = await api.getContacts();
      if (res.success) setContacts(res.data);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchContacts();
  }, []);

  // ---------- Phone validation ----------
  const handlePhoneChange = (val: string) => {
    setNumber(val);
    if (!val.trim()) {
      setPhoneError('');
      setPhoneSuccess(false);
      return;
    }
    const cleanNumber = val.startsWith('+') ? val.trim() : `+${val.trim()}`;
    const parsed = parsePhoneNumberFromString(cleanNumber, 'AR');
    if (!parsed || !parsed.isValid()) {
      setPhoneError('Número de teléfono internacional inválido');
      setPhoneSuccess(false);
    } else {
      setPhoneError('');
      setPhoneSuccess(true);
      setFormattedPhone(parsed.number.replace('+', ''));
    }
  };

  // ---------- Dialog handlers ----------
  const openCreateDialog = () => {
    setEditingContact(null);
    resetForm();
    setDialogOpen(true);
  };

  const openEditDialog = (contact: Contact) => {
    setEditingContact(contact);
    setName(contact.name);
    handlePhoneChange(`+${contact.number}`);
    setInfo(contact.info || '');
    setDialogOpen(true);
  };

  const resetForm = () => {
    setName('');
    setNumber('');
    setInfo('');
    setPhoneError('');
    setPhoneSuccess(false);
    setFormattedPhone('');
  };

  const handleSubmit = async () => {
    if (name.length > 100 || !name.trim()) return;
    if (info.length > 150) return;
    if (!phoneSuccess) return;

    try {
      const payload = { name, number: formattedPhone, info };
      if (editingContact) {
        await api.updateContact(editingContact.id, payload);
        toast('Contacto actualizado correctamente.', 'success');
      } else {
        await api.createContact(payload);
        toast('Contacto creado correctamente.', 'success');
      }
      setDialogOpen(false);
      resetForm();
      fetchContacts();
    } catch (err) {
      console.error(err);
      toast('Error al guardar el contacto.', 'error');
    }
  };

  const handleDelete = async (contact: Contact) => {
    const confirmed = await confirm({
      header: 'Eliminar contacto',
      message: `¿Seguro que deseas eliminar el contacto "${contact.name}"?`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      destructive: true
    });
    if (!confirmed) return;
    try {
      await api.deleteContact(contact.id);
      fetchContacts();
      toast('Contacto eliminado correctamente.', 'success');
    } catch (err) {
      console.error(err);
      toast('Error al eliminar el contacto.', 'error');
    }
  };

  // ---------- Table configuration ----------
  const columns = [
    { key: 'name', label: 'Nombre' },
    {
      key: 'number',
      label: 'Teléfono',
      width: '200px',
      render: (item: Contact) => (
        <Typography variant="body2">+{item.number}</Typography>
      ),
    },
  ];

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <AddButton onClick={openCreateDialog} tooltip="Nuevo contacto" />
      </Box>

      <EntityListCard
        columns={columns}
        data={contacts}
        keyField="id"
        onEdit={openEditDialog}
        onDelete={handleDelete}
        loading={loading}
        emptyMessage="No hay contactos registrados."
        onRefresh={fetchContacts}
        renderExpandedContent={(contact) =>
          contact.info ? (
            <Typography variant="body2" color="text.secondary">
              <strong>Info:</strong> {contact.info}
            </Typography>
          ) : (
            <Typography variant="body2" color="text.disabled">
              Sin información adicional.
            </Typography>
          )
        }
      />

      {/* ---------- Create / Edit Contact Dialog ---------- */}
      <Dialog
        {...dialogProps}
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>
          {editingContact ? 'Editar Contacto' : 'Nuevo Contacto'}
        </DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              size="small"
              label="Nombre completo"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={name.length > 100}
              helperText={name.length > 100 ? 'Máximo 100 caracteres' : ''}
              autoFocus
            />
            <TextField
              size="small"
              label="Número de teléfono"
              required
              value={number}
              onChange={(e) => handlePhoneChange(e.target.value)}
              error={!!phoneError}
              helperText={
                phoneError ||
                (phoneSuccess
                  ? 'Formato internacional válido'
                  : 'Incluir código de país (ej. +54)')
              }
              slotProps={{
                input: {
                  endAdornment: phoneSuccess ? (
                    <CheckCircleIcon color="success" />
                  ) : phoneError ? (
                    <ErrorIcon color="error" />
                  ) : null,
                },
              }}
            />
            <TextField
              size="small"
              label="Información adicional"
              multiline
              rows={2}
              value={info}
              onChange={(e) => setInfo(e.target.value)}
              error={info.length > 150}
              helperText={`${info.length}/150 caracteres`}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)} color="inherit">
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            disabled={
              !phoneSuccess ||
              name.length > 100 ||
              info.length > 150 ||
              !name.trim()
            }
          >
            {editingContact ? 'Actualizar' : 'Guardar'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
