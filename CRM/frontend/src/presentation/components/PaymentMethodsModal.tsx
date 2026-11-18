import { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, Box, Typography, Select, MenuItem, TextField,
  FormControl, InputLabel, List, ListItem, ListItemText, IconButton,
  Alert
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import { api } from '../../infrastructure/api';
import { useAppFeedback } from '../hooks/useAppFeedback';
import { useResponsiveDialog } from '../hooks/useResponsiveDialog';

interface PaymentMethodsModalProps {
  open: boolean;
  onClose: () => void;
  clientId: number | null;
}

export const PaymentMethodsModal: React.FC<PaymentMethodsModalProps> = ({ open, onClose, clientId }) => {
  const [methods, setMethods] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // New method form
  const [type, setType] = useState('cbu_debit');
  const [provider, setProvider] = useState('pagos360');
  const [token, setToken] = useState('');
  const [adding, setAdding] = useState(false);

  const { confirm, toast } = useAppFeedback();
  const dialogProps = useResponsiveDialog(open, onClose);

  useEffect(() => {
    if (open && clientId) {
      fetchMethods();
    }
  }, [open, clientId]);

  const fetchMethods = async () => {
    setLoading(true);
    try {
      const res = await api.getPaymentMethods(clientId!);
      if (res.success) {
        setMethods(res.data);
      }
    } catch (err: any) {
      setError('Error cargando métodos: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async () => {
    if (!token) return;
    setAdding(true);
    setError('');
    try {
      const res = await api.createPaymentMethod({
        clientId,
        type,
        provider,
        providerToken: token,
        meta: {}
      });
      if (res.success) {
        setToken('');
        fetchMethods();
      } else {
        setError(res.error || 'Error agregando método');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (id: number) => {
    const confirmed = await confirm({
      header: 'Eliminar método de pago',
      message: '¿Eliminar este método de pago?',
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      destructive: true
    });
    if (!confirmed) return;
    try {
      const res = await api.deletePaymentMethod(id);
      if (res.success) {
        fetchMethods();
        toast('Método de pago eliminado.', 'success');
      } else {
        setError(res.error || 'Error eliminando');
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <Dialog {...dialogProps} open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Gestión de Pagos / CBU</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        
        <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'bold' }}>
          Métodos Registrados
        </Typography>
        
        {loading ? (
          <Typography>Cargando...</Typography>
        ) : methods.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            No hay métodos registrados para este cliente.
          </Typography>
        ) : (
          <List sx={{ mb: 2 }}>
            {methods.map(m => (
              <ListItem 
                key={m.id} 
                secondaryAction={
                  <IconButton edge="end" color="error" onClick={() => handleDelete(m.id)}>
                    <DeleteIcon />
                  </IconButton>
                }
                sx={{ border: '1px solid #eee', borderRadius: 1, mb: 1 }}
              >
                <ListItemText 
                  primary={`${m.type === 'cbu_debit' ? 'CBU / Débito' : 'Tarjeta de Crédito'} - ${m.provider}`} 
                  secondary={`Token/CBU: ${m.providerToken}`} 
                />
              </ListItem>
            ))}
          </List>
        )}

        <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'bold', mt: 3 }}>
          Agregar Nuevo Método
        </Typography>
        
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
          <FormControl fullWidth>
            <InputLabel>Tipo</InputLabel>
            <Select value={type} label="Tipo" onChange={e => setType(e.target.value)}>
              <MenuItem value="cbu_debit">Débito CBU</MenuItem>
              <MenuItem value="credit_card_subscription">Tarjeta de Crédito</MenuItem>
            </Select>
          </FormControl>
          
          <FormControl fullWidth>
            <InputLabel>Proveedor</InputLabel>
            <Select value={provider} label="Proveedor" onChange={e => setProvider(e.target.value)}>
              <MenuItem value="pagos360">Pagos360</MenuItem>
              <MenuItem value="mercadopago">Mercado Pago</MenuItem>
            </Select>
          </FormControl>
          
          <TextField 
            fullWidth 
            label="Token del Proveedor o CBU" 
            value={token} 
            onChange={e => setToken(e.target.value)}
            placeholder="Ej: 00000031000..."
          />
          
          <Button 
            variant="contained" 
            onClick={handleAdd} 
            disabled={adding || !token}
          >
            {adding ? 'Agregando...' : 'Agregar Método'}
          </Button>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
};
