import { useState, useEffect } from 'react';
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
import {
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  CircularProgress,
  Alert,
  Paper,
} from '@mui/material';
import { api } from '../../../infrastructure/api';
import { AddButton } from '../../components/common/AddButton';

interface Template {
  id: number;
  name: string;
  template: string;
}

export const TemplatesPage = () => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [templateContent, setTemplateContent] = useState('');

  const fetchTemplates = async () => {
    setLoading(true);
    try {
      const res = await api.getTemplates();
      if (res.success) setTemplates(res.data);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  // ---------- Dialog handlers ----------
  const openCreateDialog = () => {
    setEditingTemplate(null);
    setName('');
    setTemplateContent('');
    setDialogOpen(true);
  };

  const openEditDialog = (template: Template) => {
    setEditingTemplate(template);
    setName(template.name);
    setTemplateContent(template.template);
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (name.length > 60 || !name.trim()) return;
    if (templateContent.length > 300 || !templateContent.trim()) return;

    try {
      const payload = { name, template: templateContent };
      if (editingTemplate) {
        await api.updateTemplate(editingTemplate.id, payload);
      } else {
        await api.createTemplate(payload);
      }
      setDialogOpen(false);
      fetchTemplates();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Error al guardar la plantilla');
    }
  };

  const handleDelete = async (template: Template) => {
    if (!confirm(`¿Seguro que deseas eliminar la plantilla "${template.name}"?`))
      return;
    try {
      await api.deleteTemplate(template.id);
      setDialogOpen(false);
      fetchTemplates();
    } catch (err: any) {
      alert(err.response?.data?.error || 'No se puede eliminar esta plantilla');
    }
  };

  // ---------- Validation helpers ----------
  const charsLeft = 300 - templateContent.length;

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <AddButton onClick={openCreateDialog} tooltip="Nueva plantilla" />
      </Box>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : templates.length === 0 ? (
        <Alert severity="info" sx={{ borderRadius: 2 }}>
          No hay plantillas disponibles.
        </Alert>
      ) : (
        <Paper variant="outlined" sx={{ borderRadius: 2 }}>
          <List disablePadding>
            {templates.map((template, index) => (
              <ListItem
                key={template.id}
                disablePadding
                divider={index < templates.length - 1}
              >
                <ListItemButton onClick={() => openEditDialog(template)}>
                  <ListItemText primary={template.name} />
                  <Typography variant="body2" color="primary">
                    Editar
                  </Typography>
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        </Paper>
      )}

      {/* ---------- Create / Edit Template Dialog ---------- */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>
          {editingTemplate ? 'Editar Plantilla' : 'Nueva Plantilla'}
        </DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              size="small"
              label="Nombre de la plantilla"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={name.length > 60}
              helperText={name.length > 60 ? 'Máximo 60 caracteres' : ''}
              autoFocus
            />
            <TextField
              size="small"
              label="Contenido del mensaje"
              required
              multiline
              rows={4}
              value={templateContent}
              onChange={(e) => {
                if (e.target.value.length <= 300) setTemplateContent(e.target.value);
              }}
              error={charsLeft < 0}
              helperText={
                <Box
                  component="span"
                  sx={{
                    color:
                      charsLeft < 0
                        ? 'error.main'
                        : charsLeft <= 50
                          ? 'warning.main'
                          : 'text.secondary',
                  }}
                >
                  {templateContent.length}/300 caracteres
                  {charsLeft <= 50 && ` (${charsLeft} restantes)`}
                </Box>
              }
            />
          </Box>
        </DialogContent>
        <DialogActions>
          {editingTemplate && (
            <Button onClick={() => handleDelete(editingTemplate)} color="error" sx={{ mr: 'auto' }}>
              Eliminar
            </Button>
          )}
          <Button onClick={() => setDialogOpen(false)} color="inherit">
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            disabled={
              !name.trim() ||
              !templateContent.trim() ||
              name.length > 60 ||
              templateContent.length > 300
            }
          >
            {editingTemplate ? 'Actualizar' : 'Crear'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
