import { useState, useEffect } from 'react';
import { 
  Box, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions, 
  TextField, Autocomplete
} from '@mui/material';
import { api } from '../../../infrastructure/api';
import { EntityListCard } from '../../components/common/EntityListCard';
import { AddButton } from '../../components/common/AddButton';
import { PaymentMethodsModal } from '../../components/PaymentMethodsModal';
import { useAppFeedback } from '../../hooks/useAppFeedback';
import { useResponsiveDialog } from '../../hooks/useResponsiveDialog';

interface Client {
  id: number;
  contactId: number;
  name: string;
  number: string;
  email?: string;
  cuit?: string;
  razonSocial?: string;
  domicilio?: string;
  localidad?: string;
  provincia?: string;
  notas?: string;
}

interface Contact {
  id: number;
  name: string;
  number: string;
}

export const ClientsPage = () => {
  const [clients, setClients] = useState<Client[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [email, setEmail] = useState('');
  const [cuit, setCuit] = useState('');
  const [razonSocial, setRazonSocial] = useState('');
  const [domicilio, setDomicilio] = useState('');
  const [localidad, setLocalidad] = useState('');
  const [provincia, setProvincia] = useState('');
  const [notas, setNotas] = useState('');

  const [paymentsModalOpen, setPaymentsModalOpen] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);

  const { confirm, toast } = useAppFeedback();
  const dialogProps = useResponsiveDialog(dialogOpen, () => setDialogOpen(false));

  const handleOpenPayments = (clientId: number) => {
    setSelectedClientId(clientId);
    setPaymentsModalOpen(true);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [clientsRes, contactsRes] = await Promise.all([
        api.getClients(),
        api.getContacts()
      ]);
      if (clientsRes.success) setClients(clientsRes.data);
      if (contactsRes.success) setContacts(contactsRes.data);
    } catch (error) {
      console.error('[ClientsPage] Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (client?: Client) => {
    if (client) {
      setEditingClient(client);
      setSelectedContact({ id: client.contactId, name: client.name, number: client.number });
      setEmail(client.email || '');
      setCuit(client.cuit || '');
      setRazonSocial(client.razonSocial || '');
      setDomicilio(client.domicilio || '');
      setLocalidad(client.localidad || '');
      setProvincia(client.provincia || '');
      setNotas(client.notas || '');
    } else {
      setEditingClient(null);
      setSelectedContact(null);
      setEmail('');
      setCuit('');
      setRazonSocial('');
      setDomicilio('');
      setLocalidad('');
      setProvincia('');
      setNotas('');
    }
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
  };

  const handleSubmit = async () => {
    if (!selectedContact) {
      toast('Debe seleccionar un contacto.', 'warning');
      return;
    }

    const payload = {
      contactId: selectedContact.id,
      email, cuit, razonSocial, domicilio, localidad, provincia, notas
    };

    try {
      if (editingClient) {
        const res = await api.updateClient(editingClient.id, payload);
        if (res.success) {
          fetchData();
          handleCloseDialog();
          toast('Cliente actualizado correctamente.', 'success');
        } else {
          toast('Error al actualizar el cliente.', 'error');
        }
      } else {
        const res = await api.createClient(payload);
        if (res.success) {
          fetchData();
          handleCloseDialog();
          toast('Cliente creado correctamente.', 'success');
        } else {
          toast('Error al crear el cliente.', 'error');
        }
      }
    } catch (error) {
      console.error('[ClientsPage] Submit error:', error);
      toast('Error de conexión.', 'error');
    }
  };

  const handleDelete = async (client: Client) => {
    const confirmed = await confirm({
      header: 'Eliminar cliente',
      message: '¿Eliminar este cliente? Los métodos de pago asociados también se eliminarán.',
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      destructive: true
    });
    if (confirmed) {
      try {
        const res = await api.deleteClient(client.id);
        if (res.success) {
          fetchData();
          toast('Cliente eliminado correctamente.', 'success');
        } else {
          toast('Error al eliminar cliente.', 'error');
        }
      } catch (error) {
        console.error('[ClientsPage] Delete error:', error);
        toast('Error de conexión.', 'error');
      }
    }
  };

  const columns = [
    { key: 'id', label: '#', width: '60px' },
    { key: 'name', label: 'Nombre', width: '200px' },
    { key: 'number', label: 'Teléfono', width: '150px' },
    { key: 'cuit', label: 'CUIT', width: '150px', render: (item: Client) => item.cuit || '-' },
    { key: 'razonSocial', label: 'Razón Social', width: '200px', render: (item: Client) => item.razonSocial || '-' },
  ];

  const availableContacts = contacts.filter(c => !clients.some(client => client.contactId === c.id));

  return (
    <Box sx={{ p: { xs: 0, sm: 2 } }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: { xs: 1.5, sm: 3 } }}>
        <Typography variant="h4" sx={{ fontSize: { xs: '1.4rem', sm: '2rem' }, fontWeight: 'bold' }}>
          Clientes
        </Typography>
        <AddButton onClick={() => handleOpenDialog()} />
      </Box>

      <EntityListCard
        columns={columns}
        data={clients}
        keyField="id"
        onEdit={handleOpenDialog}
        onDelete={handleDelete}
        onRefresh={fetchData}
        renderExpandedContent={(item: Client) => (
          <Box sx={{ p: 2 }}>
            <Typography variant="body2" sx={{ mb: 1 }}><strong>Email:</strong> {item.email || '-'}</Typography>
            <Typography variant="body2" sx={{ mb: 1 }}><strong>Domicilio:</strong> {item.domicilio || '-'}</Typography>
            <Typography variant="body2" sx={{ mb: 1 }}><strong>Localidad:</strong> {item.localidad || '-'}</Typography>
            <Typography variant="body2" sx={{ mb: 1 }}><strong>Provincia:</strong> {item.provincia || '-'}</Typography>
            <Typography variant="body2" sx={{ mb: 2 }}><strong>Notas:</strong> {item.notas || '-'}</Typography>
            <Button variant="outlined" size="small" onClick={() => handleOpenPayments(item.id)}>
              Gestionar CBU / Pagos
            </Button>
          </Box>
        )}
        loading={loading}
        emptyMessage="No hay clientes registrados."
      />

      <Dialog {...dialogProps} open={dialogOpen} onClose={handleCloseDialog} fullWidth maxWidth="sm">
        <DialogTitle>{editingClient ? 'Editar Cliente' : 'Nuevo Cliente'}</DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {editingClient ? (
            <TextField 
              label="Contacto" 
              value={`${selectedContact?.name || ''} (+${selectedContact?.number || ''})`} 
              disabled 
              fullWidth 
            />
          ) : (
            <Autocomplete
              options={availableContacts}
              getOptionLabel={(option: Contact) => `${option.name} (+${option.number})`}
              value={selectedContact}
              onChange={(_e, val) => setSelectedContact(val)}
              renderInput={(params) => <TextField {...params} label="Contacto" />}
              fullWidth
            />
          )}

          <TextField label="Email" value={email} onChange={e => setEmail(e.target.value)} fullWidth />
          <TextField 
            label="CUIT" 
            value={cuit} 
            onChange={e => setCuit(e.target.value)} 
            fullWidth 
            helperText="Formato: XX-XXXXXXXX-X"
          />
          <TextField label="Razón Social" value={razonSocial} onChange={e => setRazonSocial(e.target.value)} fullWidth />
          <TextField label="Domicilio" value={domicilio} onChange={e => setDomicilio(e.target.value)} fullWidth />
          <TextField label="Localidad" value={localidad} onChange={e => setLocalidad(e.target.value)} fullWidth />
          <TextField label="Provincia" value={provincia} onChange={e => setProvincia(e.target.value)} fullWidth />
          <TextField 
            label="Notas" 
            value={notas} 
            onChange={e => setNotas(e.target.value)} 
            fullWidth 
            multiline 
            rows={3} 
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancelar</Button>
          <Button variant="contained" onClick={handleSubmit}>Guardar</Button>
        </DialogActions>
      </Dialog>

      <PaymentMethodsModal
        open={paymentsModalOpen}
        onClose={() => setPaymentsModalOpen(false)}
        clientId={selectedClientId}
      />
    </Box>
  );
};
