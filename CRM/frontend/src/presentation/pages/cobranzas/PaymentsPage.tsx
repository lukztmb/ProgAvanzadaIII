import { useState, useEffect } from 'react';
import { 
  Box, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions, 
  TextField, Autocomplete, Chip, FormControl, InputLabel, Select, MenuItem,
  IconButton, Tooltip, CircularProgress
} from '@mui/material';
import SyncIcon from '@mui/icons-material/Sync';
import { api } from '../../../infrastructure/api';
import { EntityListCard } from '../../components/common/EntityListCard';
import { useAppFeedback } from '../../hooks/useAppFeedback';
import { useResponsiveDialog } from '../../hooks/useResponsiveDialog';

interface Transaction {
  id: number;
  clientId: number;
  amount: number;
  provider: string;
  status: string;
  type: string;
  externalId?: string;
  description?: string;
  createdAt: string;
  paidAt?: string;
}

interface Client {
  id: number;
  name: string;
  number: string;
}

interface Instance {
  instance_key: string;
  status: string;
}

const formatMoney = (amount: number) => {
  return new Intl.NumberFormat('es-AR', { style: 'decimal', minimumFractionDigits: 2 }).format(amount);
};

export const PaymentsPage = () => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [provider, setProvider] = useState('mercadopago');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [selectedInstance, setSelectedInstance] = useState('');
  const [syncingId, setSyncingId] = useState<number | null>(null);

  const { toast } = useAppFeedback();
  const dialogProps = useResponsiveDialog(modalOpen, () => setModalOpen(false));

  useEffect(() => {
    fetchData();
    const params = new URLSearchParams(window.location.search);
    const statusParam = params.get('status');
    if (statusParam === 'approved') {
      toast('El pago fue procesado como aprobado en Mercado Pago.', 'success');
    } else if (statusParam === 'pending') {
      toast('El pago quedó en estado pendiente en Mercado Pago.', 'warning');
    } else if (statusParam === 'failure') {
      toast('El pago no pudo completarse en Mercado Pago.', 'error');
    }
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [txRes, clientsRes, instRes] = await Promise.all([
        api.getTransactions(),
        api.getClients(),
        api.listInstances()
      ]);
      if (txRes.success) setTransactions(txRes.data);
      if (clientsRes.success) setClients(clientsRes.data);
      if (!instRes.error) setInstances(instRes.data);
    } catch (error) {
      console.error('[PaymentsPage] Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = () => {
    setSelectedClient(null);
    setProvider('mercadopago');
    setAmount('');
    setDescription('');
    setSelectedInstance('');
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
  };

  const handleSubmitLink = async () => {
    if (!selectedClient || !amount || !selectedInstance) return;
    
    try {
      const res = await api.sendPaymentLink({
        clientId: selectedClient.id,
        amount: parseFloat(amount),
        description,
        provider,
        instanceKey: selectedInstance
      });

      if (res.success) {
        toast('✅ Link enviado por WhatsApp', 'success');
        handleCloseModal();
        fetchData();
      } else {
        toast('Error al enviar el link: ' + (res.error || 'Desconocido'), 'error');
      }
    } catch (error) {
      console.error('[PaymentsPage] Send link error:', error);
      toast('Error de conexión.', 'error');
    }
  };

  const clientMap = clients.reduce<Record<number, Client>>((acc, c) => ({ ...acc, [c.id]: c }), {});
  const connectedInstances = instances.filter(i => i.status === 'connected');

  const handleSyncTransaction = async (item: Transaction) => {
    setSyncingId(item.id);
    try {
      const res = await api.syncTransaction(item.id);
      if (res?.success) {
        const currentStatus = res.data?.currentStatus || res.data?.transaction?.status || item.status;
        if (res.data?.foundInProvider === false) {
          toast('El link de pago aún no registra cobros en el proveedor (estado: pendiente).', 'info');
        } else {
          toast(`Estado sincronizado: ${currentStatus}`, 'success');
        }
        await fetchData();
      } else {
        toast(res?.error || 'Error al verificar estado.', 'error');
      }
    } catch (error: any) {
      console.error('[PaymentsPage] Error syncing transaction:', error);
      toast(error?.response?.data?.error || error.message || 'Error al verificar el estado del pago.', 'error');
    } finally {
      setSyncingId(null);
    }
  };

  const getStatusChip = (status: string) => {
    switch(status) {
      case 'approved': return <Chip label="Aprobado" color="success" size="small" />;
      case 'pending': return <Chip label="Pendiente" color="warning" size="small" />;
      case 'rejected': return <Chip label="Rechazado" color="error" size="small" />;
      case 'refunded': return <Chip label="Reembolsado" color="info" size="small" />;
      case 'cancelled': return <Chip label="Cancelado" color="default" size="small" />;
      default: return <Chip label={status} size="small" />;
    }
  };

  const columns = [
    { key: 'id', label: '#', width: '60px' },
    { key: 'clientId', label: 'Cliente', width: '200px', render: (item: Transaction) => clientMap[item.clientId]?.name || 'Desconocido' },
    { key: 'amount', label: 'Monto', width: '120px', render: (item: Transaction) => `$${formatMoney(item.amount)}` },
    { key: 'provider', label: 'Proveedor', width: '150px', render: (item: Transaction) => item.provider === 'mercadopago' ? 'Mercado Pago' : 'Pagos360' },
    { key: 'status', label: 'Estado', width: '120px', render: (item: Transaction) => getStatusChip(item.status) },
    { key: 'createdAt', label: 'Fecha', width: '120px', render: (item: Transaction) => new Date(item.createdAt).toLocaleDateString('es-AR') },
  ];

  return (
    <Box sx={{ p: { xs: 0, sm: 2 } }}>
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 1.5, mb: { xs: 2, sm: 3 } }}>
        <Typography variant="h4" sx={{ fontSize: { xs: '1.25rem', sm: '1.8rem' }, fontWeight: 'bold' }}>
          Transacciones y Links de Pago
        </Typography>
        <Button variant="contained" color="primary" onClick={handleOpenModal} sx={{ py: 1 }}>
          Enviar Link de Pago
        </Button>
      </Box>

      <EntityListCard
        columns={columns}
        data={transactions}
        keyField="id"
        onRefresh={fetchData}
        extraActions={(item: Transaction) => (
          <Tooltip title="Verificar Estado">
            <span>
              <IconButton
                size="small"
                color="primary"
                onClick={() => handleSyncTransaction(item)}
                disabled={syncingId === item.id}
              >
                {syncingId === item.id ? <CircularProgress size={18} /> : <SyncIcon fontSize="small" />}
              </IconButton>
            </span>
          </Tooltip>
        )}
        renderExpandedContent={(item: Transaction) => (
          <Box sx={{ p: 2 }}>
            <Typography variant="body2" sx={{ mb: 1 }}><strong>Tipo:</strong> {item.type}</Typography>
            <Typography variant="body2" sx={{ mb: 1 }}><strong>ID Externo:</strong> {item.externalId || '-'}</Typography>
            <Typography variant="body2" sx={{ mb: 1 }}><strong>Descripción:</strong> {item.description || '-'}</Typography>
            <Typography variant="body2" sx={{ mb: 2 }}><strong>Fecha de pago:</strong> {item.paidAt ? new Date(item.paidAt).toLocaleString('es-AR') : '-'}</Typography>
            <Button
              variant="outlined"
              size="small"
              color="primary"
              startIcon={syncingId === item.id ? <CircularProgress size={16} /> : <SyncIcon />}
              onClick={() => handleSyncTransaction(item)}
              disabled={syncingId === item.id}
            >
              Verificar Estado
            </Button>
          </Box>
        )}
        loading={loading}
        emptyMessage="No hay transacciones registradas."
      />

      <Dialog {...dialogProps} open={modalOpen} onClose={handleCloseModal} fullWidth maxWidth="sm">
        <DialogTitle>Enviar Link de Pago por WhatsApp</DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Autocomplete
            options={clients}
            getOptionLabel={(opt: Client) => `${opt.name} (+${opt.number})`}
            value={selectedClient}
            onChange={(_e, val) => setSelectedClient(val)}
            renderInput={(params) => <TextField {...params} label="Cliente" />}
            fullWidth
          />

          <FormControl fullWidth>
            <InputLabel>Proveedor</InputLabel>
            <Select
              value={provider}
              label="Proveedor"
              onChange={(e) => setProvider(e.target.value)}
            >
              <MenuItem value="mercadopago">Mercado Pago</MenuItem>
              <MenuItem value="pagos360">Pagos360</MenuItem>
            </Select>
          </FormControl>

          <TextField 
            label="Monto ($)" 
            type="number" 
            value={amount} 
            onChange={(e) => setAmount(e.target.value)}
            slotProps={{ htmlInput: { min: 0 } }}
            fullWidth 
          />

          <TextField 
            label="Descripción" 
            value={description} 
            onChange={(e) => setDescription(e.target.value)} 
            slotProps={{ htmlInput: { maxLength: 200 } }}
            helperText={`${description.length}/200`}
            fullWidth 
          />

          <FormControl fullWidth disabled={connectedInstances.length === 0}>
            <InputLabel>Instancia WhatsApp</InputLabel>
            <Select
              value={selectedInstance}
              label="Instancia WhatsApp"
              onChange={(e) => setSelectedInstance(e.target.value)}
            >
              {connectedInstances.map(inst => (
                <MenuItem key={inst.instance_key} value={inst.instance_key}>{inst.instance_key}</MenuItem>
              ))}
            </Select>
            {connectedInstances.length === 0 && (
              <Typography variant="caption" color="error" sx={{ mt: 1, ml: 2 }}>
                No hay instancias conectadas
              </Typography>
            )}
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseModal}>Cancelar</Button>
          <Button 
            variant="contained" 
            color="primary" 
            onClick={handleSubmitLink}
            disabled={!selectedClient || !amount || !selectedInstance}
          >
            Enviar Link
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
