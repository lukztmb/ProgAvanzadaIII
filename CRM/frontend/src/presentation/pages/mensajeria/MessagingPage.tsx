import { useState, useEffect } from 'react';
import {
  Box,
  TextField,
  Button,
  Autocomplete,
  Typography,
  Alert,
  Paper,
  CircularProgress,
} from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { api } from '../../../infrastructure/api';

interface Instance {
  instance_key: string;
  status: string;
}

/**
 * Full-page messaging view. Currently supports single-recipient send;
 * the architecture is ready to extend to multi-contact broadcasts.
 */
export const MessagingPage = () => {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [selectedInstance, setSelectedInstance] = useState<Instance | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const fetchInstances = async () => {
      try {
        const res = await api.listInstances();
        if (!res.error) {
          setInstances(res.data.filter((i: Instance) => i.status === 'connected'));
        }
      } catch (e) {
        console.error(e);
      }
    };
    fetchInstances();
  }, []);

  const handleSend = async () => {
    if (!selectedInstance || !phoneNumber || !message) return;
    try {
      setLoading(true);
      setFeedback(null);
      await api.sendMessage(selectedInstance.instance_key, phoneNumber, message);
      setFeedback({ type: 'success', text: '¡Mensaje enviado exitosamente!' });
      setMessage('');
    } catch (e) {
      console.error(e);
      setFeedback({ type: 'error', text: 'Error al enviar el mensaje.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ maxWidth: { xs: '100%', sm: 600 }, mx: 'auto' }}>
      <Paper elevation={2} sx={{ p: { xs: 2, sm: 3 }, borderRadius: { xs: 2.5, sm: 3 } }}>
        <Typography variant="h6" sx={{ fontWeight: 'bold', mb: { xs: 2, sm: 3 }, color: '#1e293b', fontSize: { xs: '1.1rem', sm: '1.25rem' } }}>
          ✉️ Envío de Mensajes
        </Typography>

        {feedback && (
          <Alert
            severity={feedback.type}
            sx={{ mb: 2 }}
            onClose={() => setFeedback(null)}
          >
            {feedback.text}
          </Alert>
        )}

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Autocomplete
            options={instances}
            getOptionLabel={(option) => option.instance_key}
            value={selectedInstance}
            onChange={(_, v) => setSelectedInstance(v)}
            renderInput={(params) => (
              <TextField {...params} label="Seleccionar dispositivo" required />
            )}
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

          <Button
            variant="contained"
            color="primary"
            startIcon={
              loading ? <CircularProgress size={20} color="inherit" /> : <SendIcon />
            }
            onClick={handleSend}
            disabled={!selectedInstance || !phoneNumber || !message || loading}
            sx={{ borderRadius: 2, py: 1.2 }}
          >
            Enviar Mensaje
          </Button>
        </Box>
      </Paper>
    </Box>
  );
};
