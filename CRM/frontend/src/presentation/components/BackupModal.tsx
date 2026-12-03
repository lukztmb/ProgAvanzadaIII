import { useState, useRef } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, Typography,
  Checkbox, FormControlLabel, FormGroup, Divider, Alert, CircularProgress,
  Select, MenuItem, InputLabel, FormControl, IconButton, Tooltip
} from '@mui/material';
import SaveAltIcon from '@mui/icons-material/SaveAlt';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { api } from '../../infrastructure/api';
import {
  isAndroidNative,
  saveFileWithAndroidPicker,
  saveMultipleFilesWithAndroidPicker
} from '../../infrastructure/native/androidFileSaver';
import { useResponsiveDialog } from '../hooks/useResponsiveDialog';
import { notifyAgendasChanged } from '../hooks/useScheduleNotifications';

interface BackupModalProps {
  open: boolean;
  onClose: () => void;
  onImportSuccess?: () => void;
}

type ExportableEntity = 'contacts' | 'templates' | 'schedules' | 'rules' | 'all';

interface EntityOption {
  type: 'contacts' | 'templates' | 'schedules' | 'rules';
  label: string;
  filename: string;
  checked: boolean;
  setChecked: (val: boolean) => void;
}

interface ExportOutcome {
  saved: boolean;
  cancelled?: boolean;
  displayName?: string;
  count?: number;
}

export const BackupModal: React.FC<BackupModalProps> = ({ open, onClose, onImportSuccess }) => {
  const [exportContacts, setExportContacts] = useState(true);
  const [exportTemplates, setExportTemplates] = useState(true);
  const [exportSchedules, setExportSchedules] = useState(true);
  const [exportRules, setExportRules] = useState(true);

  const [importType, setImportType] = useState<ExportableEntity>('contacts');
  const [importFile, setImportFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info', message: string } | null>(null);
  const dialogProps = useResponsiveDialog(open, onClose);

  const entities: EntityOption[] = [
    { type: 'contacts', label: 'Contactos', filename: 'contacts.csv', checked: exportContacts, setChecked: setExportContacts },
    { type: 'templates', label: 'Plantillas', filename: 'templates.csv', checked: exportTemplates, setChecked: setExportTemplates },
    { type: 'schedules', label: 'Configuraciones de Agenda', filename: 'schedules.csv', checked: exportSchedules, setChecked: setExportSchedules },
    { type: 'rules', label: 'Reglas de Auto-respuesta', filename: 'auto_reply_rules.csv', checked: exportRules, setChecked: setExportRules },
  ];

  const fetchCsvBlob = async (type: ExportableEntity): Promise<Blob> => {
    const rawData = await api.exportData(type);
    return rawData instanceof Blob ? rawData : new Blob([rawData], { type: 'text/csv;charset=utf-8;' });
  };

  const triggerWebDownload = (blob: Blob, filename: string) => {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
      window.URL.revokeObjectURL(url);
    }, 1500);
  };

  const downloadCSV = async (type: ExportableEntity, filename: string): Promise<ExportOutcome> => {
    const blob = await fetchCsvBlob(type);

    if (isAndroidNative()) {
      const csvText = await blob.text();
      const result = await saveFileWithAndroidPicker({
        filename,
        mimeType: 'text/csv',
        content: csvText
      });
      return {
        saved: result.saved,
        cancelled: result.cancelled,
        displayName: result.displayName || filename,
        count: result.saved ? 1 : 0
      };
    }

    if (Capacitor.isNativePlatform()) {
      const csvText = await blob.text();
      const cachedFile = await Filesystem.writeFile({
        path: filename,
        data: csvText,
        directory: Directory.Cache,
        encoding: Encoding.UTF8
      });

      await Share.share({
        title: filename,
        text: `Respaldo CSV (${filename})`,
        url: cachedFile.uri,
        dialogTitle: 'Guardar o compartir respaldo CSV'
      });
      return { saved: true, displayName: filename, count: 1 };
    }

    triggerWebDownload(blob, filename);
    return { saved: true, displayName: filename, count: 1 };
  };

  const handleExportSingle = async (entity: EntityOption) => {
    try {
      setLoading(true);
      setFeedback(null);
      const outcome = await downloadCSV(entity.type, entity.filename);
      if (outcome.cancelled) {
        setFeedback({ type: 'info', message: 'Exportación cancelada por el usuario.' });
      } else {
        setFeedback({
          type: 'success',
          message: `Archivo ${outcome.displayName || entity.filename} guardado exitosamente.`
        });
      }
    } catch (err) {
      console.error('Export error', err);
      setFeedback({ type: 'error', message: `Error al exportar ${entity.filename}.` });
    } finally {
      setLoading(false);
    }
  };

  const handleExportSelected = async () => {
    try {
      setLoading(true);
      setFeedback(null);
      const selected = entities.filter(e => e.checked);

      if (selected.length === 0) {
        setFeedback({ type: 'error', message: 'Selecciona al menos una entidad para exportar.' });
        return;
      }

      if (isAndroidNative()) {
        if (selected.length === 1) {
          const single = selected[0];
          const outcome = await downloadCSV(single.type, single.filename);
          if (outcome.cancelled) {
            setFeedback({ type: 'info', message: 'Exportación cancelada por el usuario.' });
          } else {
            setFeedback({
              type: 'success',
              message: `Archivo ${outcome.displayName || single.filename} guardado exitosamente.`
            });
          }
          return;
        }

        const filesToSave = await Promise.all(
          selected.map(async (item) => {
            const blob = await fetchCsvBlob(item.type);
            const content = await blob.text();
            return {
              filename: item.filename,
              mimeType: 'text/csv',
              content
            };
          })
        );

        const result = await saveMultipleFilesWithAndroidPicker(filesToSave);
        if (result.cancelled) {
          setFeedback({ type: 'info', message: 'Exportación cancelada por el usuario.' });
        } else {
          setFeedback({
            type: 'success',
            message: `${result.count} archivo(s) CSV guardado(s) en la carpeta seleccionada.`
          });
        }
        return;
      }

      for (let i = 0; i < selected.length; i++) {
        const item = selected[i];
        await downloadCSV(item.type, item.filename);
        if (i < selected.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }
      setFeedback({ type: 'success', message: `${selected.length} archivo(s) CSV descargado(s) exitosamente.` });
    } catch (err) {
      console.error('Export error', err);
      setFeedback({ type: 'error', message: 'Error durante la exportación de archivos CSV.' });
    } finally {
      setLoading(false);
    }
  };

  const handleExportAll = async () => {
    try {
      setLoading(true);
      setFeedback(null);
      const outcome = await downloadCSV('all', 'backup_all.csv');
      if (outcome.cancelled) {
        setFeedback({ type: 'info', message: 'Exportación cancelada por el usuario.' });
      } else {
        setFeedback({
          type: 'success',
          message: `Archivo de respaldo completo ${outcome.displayName || 'backup_all.csv'} guardado exitosamente.`
        });
      }
    } catch (err) {
      console.error('Export error', err);
      setFeedback({ type: 'error', message: 'Error durante la exportación del respaldo completo.' });
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setImportFile(e.target.files[0]);
    }
  };

  const handleImport = async () => {
    if (!importFile) {
      setFeedback({ type: 'error', message: 'Por favor selecciona un archivo CSV.' });
      return;
    }

    try {
      setLoading(true);
      setFeedback(null);
      const res = await api.importData(importFile, importType);
      if (res.success) {
        setFeedback({ type: 'success', message: res.message || `Importación completada exitosamente.` });
        setImportFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (importType === 'schedules' || importType === 'all') {
          notifyAgendasChanged();
        }
        if (onImportSuccess) onImportSuccess();
      } else {
        setFeedback({ type: 'error', message: res.error || 'Error al importar archivo.' });
      }
    } catch (err) {
      console.error('Import error', err);
      setFeedback({ type: 'error', message: 'Error en la comunicación con el servidor al importar.' });
    } finally {
      setLoading(false);
    }
  };

  const hasAnySelected = entities.some(e => e.checked);

  return (
    <Dialog {...dialogProps} open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>💾 Exportar / Importar Datos (CSV)</DialogTitle>
      <DialogContent dividers>

        {feedback && (
          <Alert severity={feedback.type} sx={{ mb: 2 }}>{feedback.message}</Alert>
        )}

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* EXPORT SECTION */}
          <Box>
            <Typography variant="h6" gutterBottom>Exportar Datos (CSV)</Typography>
            <Typography variant="body2" color="textSecondary" sx={{ mb: 1.5 }}>
              {isAndroidNative()
                ? 'Elige dónde guardar cada tabla en formato CSV estándar delimitado por punto y coma (;) mediante el selector de archivos de Android.'
                : 'Descarga cada tabla en formato CSV estándar delimitado por punto y coma (;) listo para Excel o Google Sheets.'}
            </Typography>

            <FormGroup sx={{ gap: 0.5 }}>
              {entities.map((entity) => (
                <Box
                  key={entity.type}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    p: 0.5,
                    px: 1,
                    borderRadius: 1,
                    '&:hover': { bgcolor: 'action.hover' }
                  }}
                >
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={entity.checked}
                        onChange={(e) => entity.setChecked(e.target.checked)}
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="body1" component="span">{entity.label}</Typography>
                        <Typography variant="caption" color="textSecondary" sx={{ ml: 1, fontFamily: 'monospace' }}>
                          ({entity.filename})
                        </Typography>
                      </Box>
                    }
                  />
                  <Tooltip title={isAndroidNative() ? `Guardar ${entity.filename}...` : `Descargar solo ${entity.filename}`}>
                    <span>
                      <IconButton
                        size="small"
                        color="primary"
                        onClick={() => handleExportSingle(entity)}
                        disabled={loading}
                      >
                        <SaveAltIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                </Box>
              ))}
            </FormGroup>

            <Box sx={{ display: 'flex', gap: 1.5, mt: 2, flexWrap: 'wrap' }}>
              <Button
                variant="contained"
                color="primary"
                onClick={handleExportSelected}
                disabled={loading || !hasAnySelected}
                startIcon={<SaveAltIcon />}
              >
                {isAndroidNative() ? 'Elegir carpeta y guardar CSV(s)' : 'Descargar CSV(s) seleccionados'}
              </Button>
              <Button
                variant="outlined"
                color="secondary"
                onClick={handleExportAll}
                disabled={loading}
                startIcon={<SaveAltIcon />}
              >
                {isAndroidNative() ? 'Guardar Todo (backup_all.csv)...' : 'Descargar Todo en Un Archivo (backup_all.csv)'}
              </Button>
            </Box>
          </Box>

          <Divider />

          {/* IMPORT SECTION */}
          <Box>
            <Typography variant="h6" gutterBottom>Importar Datos (CSV)</Typography>
            <Alert severity="warning" sx={{ mb: 2 }}>
              La importación actualizará registros con ID coincidente y añadirá los nuevos. Ningún dato existente en el sistema será eliminado.
            </Alert>

            <FormControl fullWidth sx={{ mb: 2 }}>
              <InputLabel>Entidad de destino</InputLabel>
              <Select
                value={importType}
                label="Entidad de destino"
                onChange={(e) => setImportType(e.target.value as ExportableEntity)}
              >
                <MenuItem value="all">Respaldo Completo Unificado (backup_all.csv)</MenuItem>
                <MenuItem value="contacts">Contactos (contacts.csv)</MenuItem>
                <MenuItem value="templates">Plantillas (templates.csv)</MenuItem>
                <MenuItem value="schedules">Configuraciones de Agenda (schedules.csv)</MenuItem>
                <MenuItem value="rules">Reglas de Auto-respuesta (auto_reply_rules.csv)</MenuItem>
              </Select>
            </FormControl>

            <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
              <Button variant="outlined" component="label">
                Seleccionar Archivo
                <input type="file" hidden accept=".csv" ref={fileInputRef} onChange={handleFileChange} />
              </Button>
              <Typography variant="body2" color="textSecondary" noWrap sx={{ maxWidth: '200px' }}>
                {importFile ? importFile.name : 'Ningún archivo seleccionado'}
              </Typography>
            </Box>

            <Button
              variant="contained"
              color="primary"
              onClick={handleImport}
              disabled={loading || !importFile}
              sx={{ mt: 2, display: 'block' }}
            >
              Procesar Importación
            </Button>
          </Box>
        </Box>
      </DialogContent>
      <DialogActions>
        {loading && <CircularProgress size={24} sx={{ mr: 2 }} />}
        <Button onClick={onClose} color="inherit">Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
};
