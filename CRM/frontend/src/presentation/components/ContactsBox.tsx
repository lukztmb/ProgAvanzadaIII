import { useState, useEffect } from 'react';
import { Paper, Typography, TextField, Button, Box, List, ListItem, ListItemText, IconButton, Divider, Alert, Tooltip, CircularProgress } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { api } from '../../infrastructure/api';

interface Contact {
  id: number;
  name: string;
  number: string;
  info: string | null;
}

interface ContactsBoxProps {
  refreshTrigger?: number;
}

export const ContactsBox = ({ refreshTrigger = 0 }: ContactsBoxProps) => {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [info, setInfo] = useState('');
  
  // Validation State
  const [phoneError, setPhoneError] = useState('');
  const [phoneSuccess, setPhoneSuccess] = useState(false);
  const [formattedPhone, setFormattedPhone] = useState('');

  useEffect(() => {
    fetchContacts();
  }, [refreshTrigger]);

  const fetchContacts = async () => {
    setLoading(true);
    try {
      const res = await api.getContacts();
      if (res.success) setContacts(res.data);
    } catch (err) {
      console.error("Failed to load contacts", err);
    }
    setLoading(false);
  };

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
      setPhoneError('Invalid international phone number');
      setPhoneSuccess(false);
    } else {
      setPhoneError('');
      setPhoneSuccess(true);
      setFormattedPhone(parsed.number.replace('+', ''));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.length > 100) return;
    if (info.length > 150) return;
    if (!phoneSuccess) return;

    try {
      const payload = { name, number: formattedPhone, info };
      
      if (editingId) {
        await api.updateContact(editingId, payload);
      } else {
        await api.createContact(payload);
      }
      
      resetForm();
      fetchContacts();
    } catch (err) {
      console.error("Save failed", err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this contact?')) return;
    try {
      await api.deleteContact(id);
      fetchContacts();
    } catch (err) {
      console.error("Delete failed", err);
    }
  };

  const handleEdit = (c: Contact) => {
    setEditingId(c.id);
    setName(c.name);
    handlePhoneChange(`+${c.number}`); // Re-trigger validation visually
    setInfo(c.info || '');
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setNumber('');
    setInfo('');
    setPhoneError('');
    setPhoneSuccess(false);
  };

  return (
    <Paper 
      elevation={4} 
      sx={{ 
        p: 3, 
        height: '100%', 
        display: 'flex', 
        flexDirection: 'column',
        borderRadius: 3,
        background: 'linear-gradient(145deg, #ffffff, #f3f4f6)',
        transition: 'transform 0.2s',
        '&:hover': { transform: 'translateY(-2px)' }
      }}
    >
      <Typography variant="h6" color="primary" gutterBottom sx={{ fontWeight: 'bold' }}>
        👥 Contact Management
      </Typography>

      <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 3 }}>
        <TextField 
          size="small"
          label="Full Name" 
          required 
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={name.length > 100}
          helperText={name.length > 100 ? 'Max 100 characters' : ''}
        />
        <TextField 
          size="small"
          label="Phone Number" 
          required 
          value={number}
          onChange={(e) => handlePhoneChange(e.target.value)}
          error={!!phoneError}
          helperText={phoneError || (phoneSuccess ? 'Valid international format' : 'Include country code (e.g. +54)')}
          slotProps={{
            input: {
              endAdornment: (
                phoneSuccess ? <CheckCircleIcon color="success" /> : (phoneError ? <ErrorIcon color="error" /> : null)
              )
            }
          }}
        />
        <TextField 
          size="small"
          label="Additional Info" 
          multiline 
          rows={2}
          value={info}
          onChange={(e) => setInfo(e.target.value)}
          error={info.length > 150}
          helperText={`${info.length}/150 characters`}
        />
        
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button 
            type="submit" 
            variant="contained" 
            disabled={!phoneSuccess || name.length > 100 || info.length > 150 || !name.trim()}
            fullWidth
            sx={{ borderRadius: 2 }}
          >
            {editingId ? 'Update Contact' : 'Save Contact'}
          </Button>
          {editingId && (
            <Button variant="outlined" color="secondary" onClick={resetForm} sx={{ borderRadius: 2 }}>
              Cancel
            </Button>
          )}
        </Box>
      </Box>

      <Divider sx={{ mb: 2 }} />

      <Box sx={{ flexGrow: 1, overflowY: 'auto' }}>
        {loading ? (
           <Box sx={{ display: 'flex', justifyContent: 'center', p: 2 }}><CircularProgress size={24} /></Box>
        ) : contacts.length === 0 ? (
          <Alert severity="info" sx={{ borderRadius: 2 }}>No contacts found.</Alert>
        ) : (
          <List disablePadding>
            {contacts.map((c) => (
              <ListItem 
                key={c.id} 
                disablePadding 
                sx={{ 
                  mb: 1, 
                  bgcolor: 'background.paper',
                  borderRadius: 2,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                  '&:hover': { bgcolor: '#f8fafc' }
                }}
              >
                <Box sx={{ p: 2, display: 'flex', alignItems: 'center', width: '100%' }}>
                  <ListItemText 
                    primary={<Typography sx={{ fontWeight: 'bold' }}>{c.name}</Typography>} 
                    secondary={
                      <>
                        <Typography variant="body2" color="text.secondary">+{c.number}</Typography>
                        {c.info && <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.5 }}>{c.info}</Typography>}
                      </>
                    } 
                  />
                  <Box>
                    <Tooltip title="Edit">
                      <IconButton size="small" color="primary" onClick={() => handleEdit(c)}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete">
                      <IconButton size="small" color="error" onClick={() => handleDelete(c.id)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </Box>
              </ListItem>
            ))}
          </List>
        )}
      </Box>
    </Paper>
  );
};
