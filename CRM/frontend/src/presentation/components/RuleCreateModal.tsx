import { useState, useEffect, useMemo } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    TextField,
    Autocomplete,
    Select,
    MenuItem,
    InputLabel,
    FormControl,
    Box,
    Typography,
    InputAdornment,
    Alert,
    Snackbar,
    Alert as MuiAlert
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import { api } from '../../infrastructure/api';

interface RuleCreateModalProps {
    open: boolean;
    onClose: () => void;
    onCreated: () => void;
}

interface Instance {
    instance_key: string;
    status: string;
}

interface Template {
    id: number;
    name: string;
    template: string;
}

export const RuleCreateModal: React.FC<RuleCreateModalProps> = ({ open, onClose, onCreated }) => {
    const [name, setName] = useState('');
    const [instanceKey, setInstanceKey] = useState('');
    const [triggerType, setTriggerType] = useState<'keyword' | 'regex'>('keyword');
    const [trigger, setTrigger] = useState('');
    const [templateId, setTemplateId] = useState<number | ''>('');
    const [status, setStatus] = useState<'active' | 'paused'>('active');

    const [instances, setInstances] = useState<Instance[]>([]);
    const [templates, setTemplates] = useState<Template[]>([]);
    const [activeRuleCount, setActiveRuleCount] = useState<number | null>(null);

    const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
        open: false,
        message: '',
        severity: 'success'
    });

    useEffect(() => {
        if (open) {
            resetForm();
            fetchDropdownData();
        }
    }, [open]);

    useEffect(() => {
        const checkActiveRules = async () => {
            if (instanceKey && status === 'active') {
                try {
                    const res = await api.getRules(instanceKey);
                    if (res.success) {
                        const count = res.data.filter((r: any) => r.status === 'active').length;
                        setActiveRuleCount(count);
                    }
                } catch (e) {
                    console.error('Error fetching rules for instance', e);
                }
            } else {
                setActiveRuleCount(null);
            }
        };

        checkActiveRules();
    }, [instanceKey, status]);

    const fetchDropdownData = async () => {
        try {
            const [instancesRes, templatesRes] = await Promise.all([
                api.listInstances(),
                api.getTemplates()
            ]);
            
            if (instancesRes && !instancesRes.error) {
                const connectedInstances = instancesRes.data.filter((i: Instance) => i.status === 'connected');
                setInstances(connectedInstances);
            }
            if (templatesRes.success) {
                setTemplates(templatesRes.data);
            }
        } catch (e) {
            console.error('Error fetching dependencies', e);
        }
    };

    const resetForm = () => {
        setName('');
        setInstanceKey('');
        setTriggerType('keyword');
        setTrigger('');
        setTemplateId('');
        setStatus('active');
        setActiveRuleCount(null);
    };

    const isValidRegex = useMemo(() => {
        if (triggerType !== 'regex' || !trigger) return true;
        try {
            new RegExp(trigger);
            return true;
        } catch {
            return false;
        }
    }, [trigger, triggerType]);

    const isLimitReached = activeRuleCount !== null && activeRuleCount >= 5;

    const isFormValid = name.trim() !== '' &&
                        instanceKey !== '' &&
                        trigger.trim() !== '' &&
                        isValidRegex &&
                        templateId !== '' &&
                        !isLimitReached;

    const handleSave = async () => {
        if (!isFormValid) return;
        try {
            await api.createRule({
                name: name.trim(),
                instanceKey,
                triggerType,
                trigger: trigger.trim(),
                templateId: Number(templateId),
                status
            });
            onCreated();
            onClose();
        } catch (err: any) {
            console.error(err);
            const msg = err.response?.data?.error || 'Error al crear la regla.';
            setSnackbar({ open: true, message: msg, severity: 'error' });
        }
    };

    const closeSnackbar = () => setSnackbar(prev => ({ ...prev, open: false }));
    const selectedTemplateData = templates.find(t => t.id === templateId);

    return (
        <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
            <DialogTitle>Nueva Regla de Auto-Respuesta</DialogTitle>
            <DialogContent dividers>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, pt: 1 }}>
                    <TextField
                        label="Nombre"
                        fullWidth
                        required
                        value={name}
                        onChange={e => setName(e.target.value)}
                        slotProps={{ htmlInput: { maxLength: 60 } }}
                        helperText={`${name.length}/60`}
                    />

                    <Autocomplete
                        options={instances}
                        getOptionLabel={(option) => option.instance_key}
                        value={instances.find(i => i.instance_key === instanceKey) || null}
                        onChange={(_, newValue) => setInstanceKey(newValue ? newValue.instance_key : '')}
                        renderInput={(params) => <TextField {...params} label="Instancia" required />}
                    />

                    <FormControl fullWidth required>
                        <InputLabel>Tipo de Trigger</InputLabel>
                        <Select
                            value={triggerType}
                            label="Tipo de Trigger"
                            onChange={(e) => setTriggerType(e.target.value as 'keyword' | 'regex')}
                        >
                            <MenuItem value="keyword">Palabra clave</MenuItem>
                            <MenuItem value="regex">Expresión Regular</MenuItem>
                        </Select>
                    </FormControl>

                    <TextField
                        label="Trigger"
                        fullWidth
                        required
                        value={trigger}
                        onChange={(e) => setTrigger(e.target.value)}
                        slotProps={{
                            input: {
                                endAdornment: triggerType === 'regex' && trigger && (
                                    <InputAdornment position="end">
                                        {isValidRegex ? (
                                            <CheckCircleIcon color="success" />
                                        ) : (
                                            <ErrorIcon color="error" />
                                        )}
                                    </InputAdornment>
                                ),
                            }
                        }}
                        error={triggerType === 'regex' && trigger !== '' && !isValidRegex}
                        helperText={triggerType === 'regex' && trigger !== '' && !isValidRegex ? "Expresión regular inválida" : ""}
                    />

                    <Autocomplete
                        options={templates}
                        getOptionLabel={(option) => option.name}
                        value={templates.find(t => t.id === templateId) || null}
                        onChange={(_, newValue) => setTemplateId(newValue ? newValue.id : '')}
                        renderInput={(params) => <TextField {...params} label="Plantilla" required />}
                    />

                    {selectedTemplateData && (
                        <Box sx={{ p: 2, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
                            <Typography variant="caption" color="text.secondary" gutterBottom>Vista previa del mensaje:</Typography>
                            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                                {selectedTemplateData.template}
                            </Typography>
                        </Box>
                    )}

                    <FormControl fullWidth required>
                        <InputLabel>Estado Inicial</InputLabel>
                        <Select
                            value={status}
                            label="Estado Inicial"
                            onChange={(e) => setStatus(e.target.value as 'active' | 'paused')}
                        >
                            <MenuItem value="active">Activa</MenuItem>
                            <MenuItem value="paused">Pausada</MenuItem>
                        </Select>
                    </FormControl>

                    {isLimitReached && status === 'active' && (
                        <Alert severity="warning">
                            Esta instancia ya tiene 5 reglas activas. Debe pausar o eliminar una regla existente, o crear esta regla en estado Pausada.
                        </Alert>
                    )}
                </Box>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} color="inherit">Cancelar</Button>
                <Button onClick={handleSave} variant="contained" color="primary" disabled={!isFormValid}>Guardar Regla</Button>
            </DialogActions>

            <Snackbar
                open={snackbar.open}
                autoHideDuration={6000}
                onClose={closeSnackbar}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            >
                <MuiAlert onClose={closeSnackbar} severity={snackbar.severity} sx={{ width: '100%' }}>
                    {snackbar.message}
                </MuiAlert>
            </Snackbar>
        </Dialog>
    );
};
