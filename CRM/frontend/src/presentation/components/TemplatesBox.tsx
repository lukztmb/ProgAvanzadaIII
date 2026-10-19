import { useState, useEffect } from 'react';
import { Paper, Typography, TextField, Button, Box, List, ListItem, ListItemText, IconButton, Divider, Alert, Tooltip, CircularProgress } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import { api } from '../../infrastructure/api';

interface Template {
  id: number;
  name: string;
  template: string;
}

interface TemplatesBoxProps {
  refreshTrigger?: number;
}

export const TemplatesBox = ({ refreshTrigger = 0 }: TemplatesBoxProps) => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [templateContent, setTemplateContent] = useState('');

  useEffect(() => {
    fetchTemplates();
  }, [refreshTrigger]);

  const fetchTemplates = async () => {
    setLoading(true);
    try {
      const res = await api.getTemplates();
      if (res.success) setTemplates(res.data);
    } catch (err) {
      console.error("Failed to load templates", err);
    }
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.length > 60 || !name.trim()) return;
    if (templateContent.length > 300 || !templateContent.trim()) return;

    try {
      const payload = { name, template: templateContent };
      
      if (editingId) {
        await api.updateTemplate(editingId, payload);
      } else {
        await api.createTemplate(payload);
      }
      
      resetForm();
      fetchTemplates();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to save template');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this template?')) return;
    try {
      await api.deleteTemplate(id);
      fetchTemplates();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Cannot delete this template');
    }
  };

  const handleEdit = (t: Template) => {
    setEditingId(t.id);
    setName(t.name);
    setTemplateContent(t.template);
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setTemplateContent('');
  };

  // UI Helpers
  const charsLeft = 300 - templateContent.length;
  const isWarning = charsLeft <= 50 && charsLeft > 0;
  const isError = charsLeft < 0;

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
      <Typography variant="h6" color="secondary" gutterBottom sx={{ fontWeight: 'bold' }}>
        📝 Message Templates
      </Typography>

      <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 3 }}>
        <TextField 
          size="small"
          label="Template Name" 
          required 
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={name.length > 60}
          helperText={name.length > 60 ? 'Max 60 characters' : ''}
        />
        <TextField 
          size="small"
          label="Template Body" 
          required 
          multiline 
          rows={3}
          value={templateContent}
          onChange={(e) => {
            // Strict limit enforcement to prevent typing past 300
            if (e.target.value.length <= 300) {
              setTemplateContent(e.target.value);
            }
          }}
          error={isError}
          helperText={
            <Box component="span" sx={{ color: isError ? 'error.main' : isWarning ? 'warning.main' : 'text.secondary' }}>
              {templateContent.length}/300 characters {charsLeft <= 50 && `(${charsLeft} left)`}
            </Box>
          }
        />
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button 
            type="submit" 
            variant="contained"
            color="secondary"
            disabled={!name.trim() || !templateContent.trim() || name.length > 60 || templateContent.length > 300}
            fullWidth
            sx={{ borderRadius: 2 }}
          >
            {editingId ? 'Update Template' : 'Create Template'}
          </Button>
          {editingId && (
            <Button variant="outlined" onClick={resetForm} sx={{ borderRadius: 2 }}>
              Cancel
            </Button>
          )}
        </Box>
      </Box>

      <Divider sx={{ mb: 2 }} />

      <Box sx={{ flexGrow: 1, overflowY: 'auto' }}>
        {loading ? (
           <Box sx={{ display: 'flex', justifyContent: 'center', p: 2 }}><CircularProgress size={24} color="secondary" /></Box>
        ) : templates.length === 0 ? (
          <Alert severity="info" sx={{ borderRadius: 2 }}>No templates available.</Alert>
        ) : (
          <List disablePadding>
            {templates.map((t) => (
              <ListItem 
                key={t.id} 
                disablePadding 
                sx={{ 
                  mb: 1, 
                  bgcolor: 'background.paper',
                  borderRadius: 2,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                  '&:hover': { bgcolor: '#f8fafc' },
                  alignItems: 'flex-start',
                  p: 2
                }}
              >
                <ListItemText 
                  primary={<Typography color="text.primary" sx={{ fontWeight: 'bold' }}>{t.name}</Typography>} 
                  secondary={
                    <Box sx={{ mt: 1, p: 1, bgcolor: '#f1f5f9', borderRadius: 1 }}>
                      <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                        {t.template}
                      </Typography>
                    </Box>
                  } 
                />
                <Box sx={{ ml: 1, display: 'flex', flexDirection: 'column' }}>
                  <Tooltip title="Edit">
                    <IconButton size="small" color="primary" onClick={() => handleEdit(t)}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Delete">
                    <IconButton size="small" color="error" onClick={() => handleDelete(t.id)}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
              </ListItem>
            ))}
          </List>
        )}
      </Box>
    </Paper>
  );
};
