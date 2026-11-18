import { useState, useEffect } from 'react';
import { 
  Box, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions, 
  Chip, FormControl, InputLabel, Select, MenuItem
} from '@mui/material';
import { api } from '../../../infrastructure/api';
import { EntityListCard } from '../../components/common/EntityListCard';
import { useAppFeedback } from '../../hooks/useAppFeedback';
import { useResponsiveDialog } from '../../hooks/useResponsiveDialog';

interface DebitBatch {
  id: number;
  provider: string;
  executionDate: string;
  status: string;
  totalAmount: number;
  totalItems: number;
  successCount: number;
  failureCount: number;
  providerBatchId?: string;
  createdAt: string;
  completedAt?: string;
}

const formatMoney = (amount: number) => {
  return new Intl.NumberFormat('es-AR', { style: 'decimal', minimumFractionDigits: 2 }).format(amount);
};

export const DebitBatchesPage = () => {
  const [batches, setBatches] = useState<DebitBatch[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [generateProvider, setGenerateProvider] = useState('pagos360');
  const [generating, setGenerating] = useState(false);

  const { toast } = useAppFeedback();
  const dialogProps = useResponsiveDialog(generateDialogOpen, () => {
    if (!generating) setGenerateDialogOpen(false);
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.getDebitBatches();
      if (res.success) {
        setBatches(res.data);
      }
    } catch (error) {
      console.error('[DebitBatchesPage] Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = () => {
    setGenerateProvider('pagos360');
    setGenerateDialogOpen(true);
  };

  const handleCloseDialog = () => {
    if (!generating) setGenerateDialogOpen(false);
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await api.generateDebitBatch({ provider: generateProvider });
      if (res.success) {
        toast('Lote generado exitosamente.', 'success');
        handleCloseDialog();
        fetchData();
      } else {
        toast('Error al generar lote: ' + (res.error || 'Desconocido'), 'error');
      }
    } catch (error) {
      console.error('[DebitBatchesPage] Generate error:', error);
      toast('Error de conexión.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const getStatusChip = (status: string) => {
    switch(status) {
      case 'generated': return <Chip label="Generado" color="default" size="small" />;
      case 'submitted': return <Chip label="Enviado" color="info" size="small" />;
      case 'partial': return <Chip label="Parcial" color="warning" size="small" />;
      case 'completed': return <Chip label="Completado" color="success" size="small" />;
      case 'failed': return <Chip label="Fallido" color="error" size="small" />;
      default: return <Chip label={status} size="small" />;
    }
  };

  const columns = [
    { key: 'id', label: '#', width: '60px' },
    { key: 'provider', label: 'Proveedor', width: '150px', render: (item: DebitBatch) => item.provider === 'mercadopago' ? 'Mercado Pago' : 'Pagos360' },
    { key: 'executionDate', label: 'Fecha Ejecución', width: '150px', render: (item: DebitBatch) => new Date(item.executionDate).toLocaleDateString('es-AR') },
    { key: 'totalItems', label: 'Items', width: '100px' },
    { key: 'totalAmount', label: 'Monto Total', width: '150px', render: (item: DebitBatch) => `$${formatMoney(item.totalAmount)}` },
    { key: 'status', label: 'Estado', width: '120px', render: (item: DebitBatch) => getStatusChip(item.status) },
  ];

  return (
    <Box sx={{ p: { xs: 0, sm: 2 } }}>
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 1.5, mb: { xs: 2, sm: 3 } }}>
        <Typography variant="h4" sx={{ fontSize: { xs: '1.25rem', sm: '1.8rem' }, fontWeight: 'bold' }}>
          Lotes de Débito
        </Typography>
        <Button variant="contained" color="primary" onClick={handleOpenDialog} sx={{ py: 1 }}>
          Generar Lote
        </Button>
      </Box>

      <EntityListCard
        columns={columns}
        data={batches}
        keyField="id"
        onRefresh={fetchData}
        renderExpandedContent={(item: DebitBatch) => (
          <Box sx={{ p: 2 }}>
            <Typography variant="body2" sx={{ mb: 1 }}><strong>ID Lote Proveedor:</strong> {item.providerBatchId || '-'}</Typography>
            <Typography variant="body2" sx={{ mb: 1 }}><strong>Éxitos:</strong> {item.successCount} | <strong>Fallos:</strong> {item.failureCount}</Typography>
            <Typography variant="body2" sx={{ mb: 1 }}><strong>Creado:</strong> {new Date(item.createdAt).toLocaleString('es-AR')}</Typography>
            <Typography variant="body2"><strong>Completado:</strong> {item.completedAt ? new Date(item.completedAt).toLocaleString('es-AR') : '-'}</Typography>
          </Box>
        )}
        loading={loading}
        emptyMessage="No hay lotes registrados."
      />

      <Dialog {...dialogProps} open={generateDialogOpen} onClose={handleCloseDialog} fullWidth maxWidth="sm">
        <DialogTitle>Generar Lote de Débitos CBU</DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography variant="body1">
            Se generará un nuevo lote de débitos directos para todos los clientes con método CBU activo.
          </Typography>

          <FormControl fullWidth sx={{ mt: 2 }}>
            <InputLabel>Proveedor</InputLabel>
            <Select
              value={generateProvider}
              label="Proveedor"
              onChange={(e) => setGenerateProvider(e.target.value)}
              disabled={generating}
            >
              <MenuItem value="pagos360">Pagos360</MenuItem>
              <MenuItem value="mercadopago">Mercado Pago</MenuItem>
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog} disabled={generating}>Cancelar</Button>
          <Button 
            variant="contained" 
            color="primary" 
            onClick={handleGenerate}
            disabled={generating}
          >
            {generating ? 'Generando...' : 'Generar'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
