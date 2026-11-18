import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Autocomplete,
  Chip,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Link,
  IconButton,
  Tooltip,
  CircularProgress,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import SendIcon from '@mui/icons-material/Send';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import SyncIcon from '@mui/icons-material/Sync';
import CancelIcon from '@mui/icons-material/Cancel';
import PauseIcon from '@mui/icons-material/Pause';
import { api } from '../../../infrastructure/api';
import { EntityListCard } from '../../components/common/EntityListCard';
import { useAppFeedback } from '../../hooks/useAppFeedback';
import { useResponsiveDialog } from '../../hooks/useResponsiveDialog';

export interface MpSubscription {
  id: number;
  clientId: number;
  mpPreapprovalPlanId?: string;
  mpPreapprovalId?: string;
  status: string;
  reason: string;
  amount: number;
  frequency: number;
  frequencyType: string;
  initPoint?: string;
  externalReference: string;
  lastPaymentStatus?: string;
  lastPaymentDate?: string;
  createdAt: string;
  updatedAt: string;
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

export const MpSubscriptionsPage = () => {
  const [subscriptions, setSubscriptions] = useState<MpSubscription[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(true);

  // Create Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Post-creation Dialog state
  const [postDialogOpen, setPostDialogOpen] = useState(false);
  const [createdSubscription, setCreatedSubscription] = useState<MpSubscription | null>(null);
  const [postInstance, setPostInstance] = useState('');
  const [sendingWhatsapp, setSendingWhatsapp] = useState(false);

  // Sync & Cancel/Pause state
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [statusDialog, setStatusDialog] = useState<{
    open: boolean;
    subscription: MpSubscription | null;
    targetStatus: 'cancelled' | 'paused';
  }>({ open: false, subscription: null, targetStatus: 'cancelled' });
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const { toast } = useAppFeedback();
  const createDialogProps = useResponsiveDialog(modalOpen, () => {
    if (!submitting) setModalOpen(false);
  });
  const postDialogProps = useResponsiveDialog(postDialogOpen, () => setPostDialogOpen(false));
  const statusDialogProps = useResponsiveDialog(statusDialog.open, () => {
    if (!updatingStatus) setStatusDialog({ open: false, subscription: null, targetStatus: 'cancelled' });
  });

  useEffect(() => {
    fetchData();
    const params = new URLSearchParams(window.location.search);
    if (params.get('status') === 'success') {
      toast('El cliente completó el flujo de suscripción en Mercado Pago. Podés verificar el estado actualizado.', 'info');
    }
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [subsRes, clientsRes, instRes] = await Promise.all([
        api.getMpSubscriptions(),
        api.getClients(),
        api.listInstances(),
      ]);

      if (subsRes?.success && Array.isArray(subsRes.data)) {
        setSubscriptions(subsRes.data);
      } else if (Array.isArray(subsRes)) {
        setSubscriptions(subsRes);
      } else if (subsRes?.data && Array.isArray(subsRes.data)) {
        setSubscriptions(subsRes.data);
      }

      if (clientsRes?.success && Array.isArray(clientsRes.data)) {
        setClients(clientsRes.data);
      } else if (Array.isArray(clientsRes)) {
        setClients(clientsRes);
      }

      if (!instRes?.error && Array.isArray(instRes.data)) {
        setInstances(instRes.data);
      } else if (Array.isArray(instRes)) {
        setInstances(instRes);
      }
    } catch (error) {
      console.error('[MpSubscriptionsPage] Error fetching data:', error);
      showSnackbar('Error al cargar datos.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const showSnackbar = (message: string, severity: 'success' | 'error' | 'info' = 'success') => {
    toast(message, severity);
  };

  const handleOpenModal = () => {
    setSelectedClient(null);
    setAmount('');
    setReason('');
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    if (!submitting) {
      setModalOpen(false);
    }
  };

  const handleCreatePlan = async () => {
    if (!selectedClient || !amount || !reason.trim()) return;

    setSubmitting(true);
    try {
      const res = await api.createMpSubscriptionPlan({
        clientId: selectedClient.id,
        amount: parseFloat(amount),
        reason: reason.trim(),
      });

      if (res?.success) {
        const raw = res.data;
        const subData: MpSubscription = raw?.subscription
          ? { ...raw.subscription, initPoint: raw.initPoint || raw.subscription.initPoint }
          : raw;
        setCreatedSubscription(subData);
        setModalOpen(false);

        // Pre-select first connected instance if available
        const connected = instances.filter((i) => i.status === 'connected');
        if (connected.length > 0) {
          setPostInstance(connected[0].instance_key);
        } else {
          setPostInstance('');
        }

        setPostDialogOpen(true);
        showSnackbar('Plan de suscripción creado con éxito.', 'success');
        fetchData();
      } else {
        showSnackbar(res?.error || 'Error al crear el plan de suscripción.', 'error');
      }
    } catch (error: any) {
      console.error('[MpSubscriptionsPage] Error creating plan:', error);
      showSnackbar(error?.response?.data?.error || error.message || 'Error de conexión.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyLink = () => {
    const link = createdSubscription?.initPoint;
    if (link) {
      navigator.clipboard.writeText(link);
      showSnackbar('Enlace copiado al portapapeles.', 'info');
    }
  };

  const handleSendViaWhatsApp = async () => {
    if (!createdSubscription || !postInstance) return;

    const targetClient = clientMap[createdSubscription.clientId];
    if (!targetClient || !targetClient.number) {
      showSnackbar('El cliente no tiene un número registrado.', 'error');
      return;
    }

    if (!createdSubscription.initPoint) {
      showSnackbar('No se encontró el link de suscripción.', 'error');
      return;
    }

    setSendingWhatsapp(true);
    try {
      const textMessage = `Hola ${targetClient.name}, te compartimos el link para suscribirte a "${createdSubscription.reason}": ${createdSubscription.initPoint}`;
      const res = await api.sendMessage(postInstance, targetClient.number, textMessage);

      if (res?.error) {
        showSnackbar('Error al enviar WhatsApp: ' + res.error, 'error');
      } else {
        showSnackbar('✅ Enlace de suscripción enviado por WhatsApp.', 'success');
        setPostDialogOpen(false);
      }
    } catch (error: any) {
      console.error('[MpSubscriptionsPage] Error sending WhatsApp message:', error);
      showSnackbar('Error de conexión al enviar WhatsApp.', 'error');
    } finally {
      setSendingWhatsapp(false);
    }
  };

  const clientMap = clients.reduce<Record<number, Client>>((acc, c) => ({ ...acc, [c.id]: c }), {});
  const connectedInstances = instances.filter((i) => i.status === 'connected');

  const handleSyncSubscription = async (item: MpSubscription) => {
    setSyncingId(item.id);
    try {
      const res = await api.syncMpSubscription(item.id);
      if (res?.success) {
        const currentStatus = res.data?.currentStatus || res.data?.subscription?.status || item.status;
        showSnackbar(`Estado verificado con Mercado Pago: ${currentStatus}`, 'success');
        await fetchData();
      } else {
        showSnackbar(res?.error || 'No se pudo sincronizar el estado.', 'error');
      }
    } catch (error: any) {
      console.error('[MpSubscriptionsPage] Error syncing subscription:', error);
      showSnackbar(error?.response?.data?.error || error.message || 'Error al sincronizar con Mercado Pago.', 'error');
    } finally {
      setSyncingId(null);
    }
  };

  const handleOpenStatusDialog = (item: MpSubscription, targetStatus: 'cancelled' | 'paused') => {
    setStatusDialog({ open: true, subscription: item, targetStatus });
  };

  const handleCloseStatusDialog = () => {
    if (!updatingStatus) {
      setStatusDialog({ open: false, subscription: null, targetStatus: 'cancelled' });
    }
  };

  const handleConfirmStatusChange = async () => {
    const { subscription, targetStatus } = statusDialog;
    if (!subscription) return;

    setUpdatingStatus(true);
    try {
      const res = await api.updateMpSubscriptionStatus(subscription.id, targetStatus);
      if (res?.success) {
        showSnackbar(
          targetStatus === 'cancelled'
            ? 'Suscripción cancelada correctamente.'
            : 'Suscripción pausada correctamente.',
          'success'
        );
        setStatusDialog({ open: false, subscription: null, targetStatus: 'cancelled' });
        await fetchData();
      } else {
        showSnackbar(res?.error || 'Error al actualizar la suscripción.', 'error');
      }
    } catch (error: any) {
      console.error('[MpSubscriptionsPage] Error updating subscription status:', error);
      showSnackbar(error?.response?.data?.error || error.message || 'Error al actualizar el estado.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const getStatusChip = (status: string) => {
    switch (status) {
      case 'authorized':
        return <Chip label="Autorizado" color="success" size="small" />;
      case 'pending':
        return <Chip label="Pendiente" color="warning" size="small" />;
      case 'paused':
        return <Chip label="Pausado" color="default" size="small" />;
      case 'cancelled':
        return <Chip label="Cancelado" color="error" size="small" />;
      default:
        return <Chip label={status} size="small" />;
    }
  };

  const getLastPaymentChip = (item: MpSubscription) => {
    if (!item.lastPaymentStatus) {
      return <Typography variant="caption" color="text.secondary">-</Typography>;
    }

    let color: 'success' | 'warning' | 'error' | 'default' = 'default';
    let label = item.lastPaymentStatus;

    switch (item.lastPaymentStatus) {
      case 'approved':
        color = 'success';
        label = 'Aprobado';
        break;
      case 'pending':
        color = 'warning';
        label = 'Pendiente';
        break;
      case 'rejected':
        color = 'error';
        label = 'Rechazado';
        break;
      default:
        color = 'default';
        break;
    }

    const dateStr = item.lastPaymentDate
      ? new Date(item.lastPaymentDate).toLocaleDateString('es-AR')
      : '';

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        <Chip label={label} color={color} size="small" />
        {dateStr && (
          <Typography variant="caption" color="text.secondary">
            {dateStr}
          </Typography>
        )}
      </Box>
    );
  };

  const columns = [
    { key: 'id', label: '#', width: '60px' },
    {
      key: 'clientId',
      label: 'Cliente',
      width: '200px',
      render: (item: MpSubscription) => clientMap[item.clientId]?.name || `Cliente #${item.clientId}`,
    },
    {
      key: 'amount',
      label: 'Monto',
      width: '120px',
      render: (item: MpSubscription) => `$${formatMoney(item.amount)}`,
    },
    {
      key: 'status',
      label: 'Estado',
      width: '120px',
      render: (item: MpSubscription) => getStatusChip(item.status),
    },
    {
      key: 'lastPaymentStatus',
      label: 'Último Pago',
      width: '140px',
      render: (item: MpSubscription) => getLastPaymentChip(item),
    },
    {
      key: 'createdAt',
      label: 'Creado',
      width: '120px',
      render: (item: MpSubscription) =>
        item.createdAt ? new Date(item.createdAt).toLocaleDateString('es-AR') : '-',
    },
  ];

  return (
    <Box sx={{ p: { xs: 0, sm: 2 } }}>
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 1.5, mb: { xs: 2, sm: 3 } }}>
        <Typography variant="h4" sx={{ fontSize: { xs: '1.25rem', sm: '1.8rem' }, fontWeight: 'bold' }}>
          Suscripciones Mercado Pago
        </Typography>
        <Button variant="contained" color="primary" onClick={handleOpenModal} sx={{ py: 1 }}>
          Crear Plan de Suscripción
        </Button>
      </Box>

      <EntityListCard
        columns={columns}
        data={subscriptions}
        keyField="id"
        onRefresh={fetchData}
        extraActions={(item: MpSubscription) => (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Tooltip title="Verificar Estado en Mercado Pago">
              <span>
                <IconButton
                  size="small"
                  color="primary"
                  onClick={() => handleSyncSubscription(item)}
                  disabled={syncingId === item.id}
                >
                  {syncingId === item.id ? <CircularProgress size={18} /> : <SyncIcon fontSize="small" />}
                </IconButton>
              </span>
            </Tooltip>
            {item.status === 'authorized' && (
              <Tooltip title="Pausar Suscripción">
                <IconButton
                  size="small"
                  color="warning"
                  onClick={() => handleOpenStatusDialog(item, 'paused')}
                >
                  <PauseIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {(item.status === 'authorized' || item.status === 'pending' || item.status === 'paused') && (
              <Tooltip title="Cancelar Suscripción">
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => handleOpenStatusDialog(item, 'cancelled')}
                >
                  <CancelIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        )}
        renderExpandedContent={(item: MpSubscription) => (
          <Box sx={{ p: 2 }}>
            <Typography variant="body2" sx={{ mb: 1 }}>
              <strong>Motivo / Descripción:</strong> {item.reason || '-'}
            </Typography>
            <Typography variant="body2" sx={{ mb: 1 }}>
              <strong>ID Plan (Preapproval Plan):</strong> {item.mpPreapprovalPlanId || '-'}
            </Typography>
            <Typography variant="body2" sx={{ mb: 1 }}>
              <strong>ID Suscripción (Preapproval):</strong> {item.mpPreapprovalId || '-'}
            </Typography>
            <Typography variant="body2" sx={{ mb: 1 }}>
              <strong>Referencia Externa:</strong> {item.externalReference || '-'}
            </Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>
              <strong>Link de Pago (initPoint):</strong>{' '}
              {item.initPoint ? (
                <Link
                  href={item.initPoint}
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, wordBreak: 'break-all' }}
                >
                  {item.initPoint}
                  <OpenInNewIcon fontSize="small" />
                </Link>
              ) : (
                '-'
              )}
            </Typography>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              <Button
                variant="outlined"
                size="small"
                color="primary"
                startIcon={syncingId === item.id ? <CircularProgress size={16} /> : <SyncIcon />}
                onClick={() => handleSyncSubscription(item)}
                disabled={syncingId === item.id}
              >
                Verificar Estado
              </Button>
              {item.status === 'authorized' && (
                <Button
                  variant="outlined"
                  size="small"
                  color="warning"
                  startIcon={<PauseIcon />}
                  onClick={() => handleOpenStatusDialog(item, 'paused')}
                >
                  Pausar Suscripción
                </Button>
              )}
              {(item.status === 'authorized' || item.status === 'pending' || item.status === 'paused') && (
                <Button
                  variant="outlined"
                  size="small"
                  color="error"
                  startIcon={<CancelIcon />}
                  onClick={() => handleOpenStatusDialog(item, 'cancelled')}
                >
                  Cancelar Suscripción
                </Button>
              )}
            </Box>
          </Box>
        )}
        loading={loading}
        emptyMessage="No hay suscripciones registradas."
      />

      {/* Modal: Crear Plan de Suscripción */}
      <Dialog {...createDialogProps} open={modalOpen} onClose={handleCloseModal} fullWidth maxWidth="sm">
        <DialogTitle>Crear Plan de Suscripción</DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Autocomplete
            options={clients}
            getOptionLabel={(opt: Client) => `${opt.name} (+${opt.number})`}
            value={selectedClient}
            onChange={(_e, val) => setSelectedClient(val)}
            renderInput={(params) => <TextField {...params} label="Cliente" />}
            fullWidth
          />

          <TextField
            label="Monto Mensual ($)"
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            slotProps={{ htmlInput: { min: 0 } }}
            fullWidth
            helperText="Monto recurrente a cobrar mensualmente"
          />

          <TextField
            label="Motivo / Descripción"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 255 } }}
            helperText={`${reason.length}/255`}
            fullWidth
            placeholder="Ej: Suscripción mensual servicio estándar"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseModal} disabled={submitting}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            color="primary"
            onClick={handleCreatePlan}
            disabled={!selectedClient || !amount || !reason.trim() || submitting}
            startIcon={submitting ? <CircularProgress size={16} /> : undefined}
          >
            Generar Link de Suscripción
          </Button>
        </DialogActions>
      </Dialog>

      {/* Post-creation Dialog */}
      <Dialog
        {...postDialogProps}
        open={postDialogOpen}
        onClose={() => setPostDialogOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Link de Suscripción Generado</DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Typography variant="body2" color="text.secondary">
            El plan de suscripción fue creado exitosamente en Mercado Pago. Comparte el siguiente enlace con el cliente para que active su débito recurrente:
          </Typography>

          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              p: 1.5,
              borderRadius: 1,
              bgcolor: 'action.hover',
              border: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Typography
              variant="body2"
              sx={{
                flex: 1,
                fontFamily: 'monospace',
                wordBreak: 'break-all',
                color: 'primary.main',
                fontWeight: 500,
              }}
            >
              {createdSubscription?.initPoint || 'Link no disponible'}
            </Typography>
            <Tooltip title="Copiar enlace">
              <IconButton
                color="primary"
                onClick={handleCopyLink}
                disabled={!createdSubscription?.initPoint}
                size="small"
              >
                <ContentCopyIcon />
              </IconButton>
            </Tooltip>
          </Box>

          <Box sx={{ mt: 1 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Enviar por WhatsApp
            </Typography>
            <FormControl fullWidth disabled={connectedInstances.length === 0}>
              <InputLabel>Instancia WhatsApp</InputLabel>
              <Select
                value={postInstance}
                label="Instancia WhatsApp"
                onChange={(e) => setPostInstance(e.target.value)}
              >
                {connectedInstances.map((inst) => (
                  <MenuItem key={inst.instance_key} value={inst.instance_key}>
                    {inst.instance_key}
                  </MenuItem>
                ))}
              </Select>
              {connectedInstances.length === 0 && (
                <Typography variant="caption" color="error" sx={{ mt: 1, ml: 2 }}>
                  No hay instancias de WhatsApp conectadas para enviar mensajes
                </Typography>
              )}
            </FormControl>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between' }}>
          <Button onClick={handleCopyLink} startIcon={<ContentCopyIcon />} variant="outlined">
            Copiar Link
          </Button>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button onClick={() => setPostDialogOpen(false)} color="inherit">
              Cerrar
            </Button>
            <Button
              variant="contained"
              color="success"
              onClick={handleSendViaWhatsApp}
              disabled={!postInstance || sendingWhatsapp || !createdSubscription?.initPoint}
              startIcon={sendingWhatsapp ? <CircularProgress size={16} /> : <SendIcon />}
            >
              Enviar por WhatsApp
            </Button>
          </Box>
        </DialogActions>
      </Dialog>

      {/* Confirm Cancel / Pause Dialog */}
      <Dialog
        {...statusDialogProps}
        open={statusDialog.open}
        onClose={handleCloseStatusDialog}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>
          {statusDialog.targetStatus === 'cancelled'
            ? 'Cancelar Suscripción'
            : 'Pausar Suscripción'}
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2">
            {statusDialog.targetStatus === 'cancelled'
              ? `¿Estás seguro de que deseás cancelar la suscripción #${statusDialog.subscription?.id} (${statusDialog.subscription?.reason || ''})? Esta acción detendrá los cobros recurrentes en Mercado Pago.`
              : `¿Deseás pausar temporalmente la suscripción #${statusDialog.subscription?.id} (${statusDialog.subscription?.reason || ''}) en Mercado Pago?`}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseStatusDialog} disabled={updatingStatus}>
            Volver
          </Button>
          <Button
            variant="contained"
            color={statusDialog.targetStatus === 'cancelled' ? 'error' : 'warning'}
            onClick={handleConfirmStatusChange}
            disabled={updatingStatus}
            startIcon={updatingStatus ? <CircularProgress size={16} /> : undefined}
          >
            {statusDialog.targetStatus === 'cancelled' ? 'Confirmar Cancelación' : 'Confirmar Pausa'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
