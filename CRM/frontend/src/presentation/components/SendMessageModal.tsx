import { useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, TextField, Autocomplete, CircularProgress
} from '@mui/material';
import { api } from '../../infrastructure/api';

interface Instance {
  instance_key: string;
  status: string;
}

interface SendMessageModalProps {
  open: boolean;
  onClose: () => void;
  instances: Instance[];
}

export const SendMessageModal: React.FC<SendMessageModalProps> = ({ open, onClose, instances }) => {
  const [selectedInstance, setSelectedInstance] = useState<Instance | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const connectedInstances = instances.filter(i => i.status === 'connected');

  const handleSendMessage = async () => {
    if (!selectedInstance || !phoneNumber || !message) return;
    try {
      setLoading(true);
      await api.sendMessage(selectedInstance.instance_key, phoneNumber, message);
      alert('Message sent successfully!');
      setMessage('');
      onClose();
    } catch (e) {
      console.error(e);
      alert('Error sending message');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>✉️ Envio Simple</DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <Autocomplete
            options={connectedInstances}
            getOptionLabel={(option) => option.instance_key}
            value={selectedInstance}
            onChange={(_, newValue) => setSelectedInstance(newValue)}
            renderInput={(params) => <TextField {...params} label="Seleccionar dispositivo" required />}
          />
          
          <TextField 
            fullWidth 
            label="Número destinatario (ej. 5491122334455)" 
            required
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
          />
          
          <TextField 
            fullWidth 
            multiline 
            rows={4} 
            label="Mensaje" 
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Box>
      </DialogContent>
      <DialogActions>
        {loading && <CircularProgress size={24} sx={{ mr: 2 }} />}
        <Button onClick={onClose} color="inherit">Cancelar</Button>
        <Button 
          onClick={handleSendMessage} 
          variant="contained" 
          color="primary"
          disabled={!selectedInstance || !phoneNumber || !message || loading}
        >
          Enviar Mensaje
        </Button>
      </DialogActions>
    </Dialog>
  );
};
