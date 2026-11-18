import { useState, useEffect, useRef } from 'react';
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
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../../../infrastructure/api';
import { EntityListCard } from '../../components/common/EntityListCard';
import { AddButton } from '../../components/common/AddButton';
import { useAppFeedback } from '../../hooks/useAppFeedback';
import { useResponsiveDialog } from '../../hooks/useResponsiveDialog';

interface Instance {
  instance_key: string;
  status: string;
  qr?: string;
}

export const InstancesPage = () => {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(false);

  // ---------- Create instance dialog ----------
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newInstanceKey, setNewInstanceKey] = useState('');
  const [newInstanceData, setNewInstanceData] = useState<Instance | null>(null);
  const [isPolling, setIsPolling] = useState(false);
  const creatingKeyRef = useRef<string | null>(null);

  const { confirm, toast } = useAppFeedback();

  // ---------- Data loading ----------
  const loadInstances = async () => {
    setLoading(true);
    try {
      const res = await api.listInstances();
      if (!res.error) setInstances(res.data);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadInstances();
    const interval = setInterval(loadInstances, 10000);
    return () => clearInterval(interval);
  }, []);

  // ---------- QR polling during creation ----------
  useEffect(() => {
    creatingKeyRef.current = newInstanceData?.instance_key || null;
  }, [newInstanceData]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (isPolling && newInstanceData) {
      interval = setInterval(async () => {
        const key = creatingKeyRef.current;
        if (!key) return;
        try {
          const res = await api.getInstanceInfo(key);
          if (res && !res.error && res.instance_data) {
            setNewInstanceData((prev) => {
              if (prev && prev.instance_key === key) {
                if (
                  prev.status !== res.instance_data.status ||
                  prev.qr !== res.instance_data.qr
                ) {
                  return { ...prev, ...res.instance_data };
                }
              }
              return prev;
            });
          }
        } catch (e) {
          console.error('Error fetching instance info', e);
        }
      }, 1500);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isPolling]);

  // ---------- Handlers ----------
  const handleInitInstance = async () => {
    if (!newInstanceKey) return;
    try {
      setNewInstanceData({ instance_key: newInstanceKey, status: 'connecting', qr: '' });
      setIsPolling(true);
      await api.initInstance(newInstanceKey);
    } catch (e) {
      console.error(e);
      toast('Error al inicializar instancia.', 'error');
      setNewInstanceData(null);
      setIsPolling(false);
    }
  };

  const handleVerifyConnection = async () => {
    if (!newInstanceData) return;
    try {
      const res = await api.verifyConnection(newInstanceData.instance_key);
      if (res && res.connected) {
        toast('¡Conexión verificada exitosamente!', 'success');
        setNewInstanceData({ ...newInstanceData, status: 'connected' });
        setIsPolling(false);
        loadInstances();
      } else {
        toast('Aún no conectado.', 'warning');
      }
    } catch (e) {
      console.error(e);
      toast('Error al verificar conexión.', 'error');
    }
  };

  const handleCancelCreate = async () => {
    if (newInstanceData && newInstanceData.status !== 'connected') {
      try {
        await api.deleteInstance(newInstanceData.instance_key);
      } catch (e) {
        console.error(e);
      }
    }
    setCreateDialogOpen(false);
    setNewInstanceData(null);
    setNewInstanceKey('');
    setIsPolling(false);
    loadInstances();
  };

  const dialogProps = useResponsiveDialog(createDialogOpen, handleCancelCreate);

  const handleFinishCreate = () => {
    setCreateDialogOpen(false);
    setNewInstanceData(null);
    setNewInstanceKey('');
    setIsPolling(false);
    loadInstances();
  };

  const handleDeleteInstance = async (instance: Instance) => {
    const confirmed = await confirm({
      header: 'Eliminar instancia',
      message: `¿Seguro que deseas eliminar la instancia "${instance.instance_key}"?`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      destructive: true
    });
    if (!confirmed) return;
    try {
      await api.deleteInstance(instance.instance_key);
      loadInstances();
      toast('Instancia eliminada correctamente.', 'success');
    } catch (e) {
      console.error(e);
      toast('Error al eliminar instancia.', 'error');
    }
  };

  // ---------- Table configuration ----------
  const columns = [
    { key: 'instance_key', label: 'Nombre' },
    {
      key: 'status',
      label: 'Estado',
      width: '200px',
      render: (item: Instance) => (
        <Typography
          variant="body2"
          sx={{
            color: item.status === 'connected' ? 'success.main' : 'warning.main',
            fontWeight: 'bold',
          }}
        >
          {item.status === 'connected' ? 'Conectado' : item.status}
        </Typography>
      ),
    },
  ];

  return (
    <Box>
      <Box sx={{ mb: { xs: 1.5, sm: 3 } }}>
        <AddButton
          onClick={() => setCreateDialogOpen(true)}
          tooltip="Nueva instancia"
        />
      </Box>

      <EntityListCard
        columns={columns}
        data={instances}
        keyField="instance_key"
        onDelete={handleDeleteInstance}
        loading={loading}
        emptyMessage="No hay instancias. Crea una nueva."
        onRefresh={loadInstances}
      />

      {/* ---------- Create Instance Dialog ---------- */}
      <Dialog
        {...dialogProps}
        open={createDialogOpen}
        onClose={handleCancelCreate}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Nueva Instancia</DialogTitle>
        <DialogContent dividers>
          {!newInstanceData ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
              <TextField
                size="small"
                label="Nombre de Instancia"
                value={newInstanceKey}
                onChange={(e) => setNewInstanceKey(e.target.value)}
                autoFocus
              />
            </Box>
          ) : (
            <Box sx={{ textAlign: 'center', py: 2 }}>
              <Typography variant="subtitle1" gutterBottom>
                Instancia: {newInstanceData.instance_key}
              </Typography>

              {newInstanceData.status === 'qr_ready' && newInstanceData.qr ? (
                <Box
                  sx={{
                    mt: 2,
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    p: { xs: 2, sm: 3 },
                    borderRadius: 2,
                    border: '1px solid #e2e8f0',
                    maxWidth: 240,
                    mx: 'auto',
                    bgcolor: '#fff',
                  }}
                >
                  <QRCodeSVG value={newInstanceData.qr} size={180} />
                </Box>
              ) : newInstanceData.status === 'connected' ? (
                <Typography color="green" sx={{ mt: 2, mb: 2, fontWeight: 'bold' }}>
                  ¡Conectado exitosamente!
                </Typography>
              ) : (
                <Typography color="textSecondary" sx={{ mt: 2, mb: 2 }}>
                  Esperando QR...
                </Typography>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          {newInstanceData?.status === 'connected' ? (
            <Button variant="contained" color="primary" onClick={handleFinishCreate}>
              Finalizar
            </Button>
          ) : (
            <>
              <Button variant="outlined" onClick={handleCancelCreate}>
                Cancelar
              </Button>
              {!newInstanceData ? (
                <Button
                  variant="contained"
                  onClick={handleInitInstance}
                  disabled={!newInstanceKey}
                >
                  Obtener QR
                </Button>
              ) : (
                <Button
                  variant="contained"
                  color="success"
                  onClick={handleVerifyConnection}
                >
                  Verificar Conexión
                </Button>
              )}
            </>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
};
