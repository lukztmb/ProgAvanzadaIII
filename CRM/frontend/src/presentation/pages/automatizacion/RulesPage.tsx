import { useState, useEffect } from 'react';
import { Box, Typography, IconButton, Tooltip, Chip, Snackbar, Alert as MuiAlert } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import { api } from '../../../infrastructure/api';
import { EntityListCard } from '../../components/common/EntityListCard';
import { AddButton } from '../../components/common/AddButton';
import { RuleCreateModal } from '../../components/RuleCreateModal';

interface Rule {
    id: number;
    name: string;
    instanceKey: string;
    triggerType: 'keyword' | 'regex';
    trigger: string;
    templateId: number;
    templateName?: string;
    status: 'active' | 'paused';
    createdAt: string;
}

export const RulesPage = () => {
    const [rules, setRules] = useState<Rule[]>([]);
    const [loading, setLoading] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
        open: false,
        message: '',
        severity: 'success'
    });

    const fetchRules = async () => {
        setLoading(true);
        try {
            const res = await api.getRules();
            if (res.success) setRules(res.data);
        } catch (err: any) {
            console.error(err);
            setSnackbar({ open: true, message: 'Error al cargar las reglas.', severity: 'error' });
        }
        setLoading(false);
    };

    useEffect(() => {
        fetchRules();
    }, []);

    const handleToggleStatus = async (rule: Rule) => {
        try {
            await api.toggleRule(rule.id);
            fetchRules();
            setSnackbar({ open: true, message: 'Estado de la regla actualizado.', severity: 'success' });
        } catch (err: any) {
            console.error(err);
            const msg = err.response?.data?.error || 'Error al cambiar estado de la regla.';
            setSnackbar({ open: true, message: msg, severity: 'error' });
        }
    };

    const handleDelete = async (rule: Rule) => {
        if (!confirm('¿Seguro que deseas eliminar esta regla?')) return;
        try {
            await api.deleteRule(rule.id);
            fetchRules();
            setSnackbar({ open: true, message: 'Regla eliminada correctamente.', severity: 'success' });
        } catch (err: any) {
            console.error(err);
            setSnackbar({ open: true, message: 'Error al eliminar la regla.', severity: 'error' });
        }
    };

    const closeSnackbar = () => setSnackbar(prev => ({ ...prev, open: false }));

    const columns = [
        {
            key: 'name',
            label: 'Nombre',
        },
        {
            key: 'instanceKey',
            label: 'Instancia',
        },
        {
            key: 'triggerType',
            label: 'Tipo',
            render: (item: Rule) => (
                <Typography variant="body2">
                    {item.triggerType === 'keyword' ? 'Palabra clave' : 'Regex'}
                </Typography>
            ),
        },
        {
            key: 'trigger',
            label: 'Trigger',
            render: (item: Rule) => (
                <Typography variant="body2">
                    {item.trigger.length > 30 ? item.trigger.substring(0, 30) + '...' : item.trigger}
                </Typography>
            ),
        },
        {
            key: 'status',
            label: 'Estado',
            width: '120px',
            render: (item: Rule) => (
                <Chip
                    size="small"
                    label={item.status === 'active' ? 'Activa' : 'Pausada'}
                    color={item.status === 'active' ? 'success' : 'default'}
                    variant="outlined"
                />
            ),
        },
    ];

    return (
        <Box>
            <Box sx={{ mb: 3 }}>
                <AddButton onClick={() => setModalOpen(true)} tooltip="Nueva regla" />
            </Box>

            <EntityListCard
                columns={columns}
                data={rules}
                keyField="id"
                onDelete={handleDelete}
                loading={loading}
                emptyMessage="No hay reglas configuradas."
                onRefresh={fetchRules}
                extraActions={(rule) => (
                    <Tooltip title={rule.status === 'active' ? 'Pausar' : 'Activar'}>
                        <IconButton
                            size="small"
                            color={rule.status === 'active' ? 'warning' : 'success'}
                            onClick={(e) => {
                                e.stopPropagation();
                                handleToggleStatus(rule);
                            }}
                        >
                            {rule.status === 'active' ? (
                                <PauseIcon fontSize="small" />
                            ) : (
                                <PlayArrowIcon fontSize="small" />
                            )}
                        </IconButton>
                    </Tooltip>
                )}
                renderExpandedContent={(rule) => (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        <Typography variant="body2">
                            <strong>Trigger Completo:</strong> {rule.trigger}
                        </Typography>
                        <Typography variant="body2">
                            <strong>Plantilla:</strong> {rule.templateName || `ID ${rule.templateId}`}
                        </Typography>
                        <Typography variant="body2">
                            <strong>Fecha Creación:</strong> {rule.createdAt}
                        </Typography>
                    </Box>
                )}
            />

            {modalOpen && (
                <RuleCreateModal
                    open={modalOpen}
                    onClose={() => setModalOpen(false)}
                    onCreated={() => {
                        fetchRules();
                        setSnackbar({ open: true, message: 'Regla creada correctamente.', severity: 'success' });
                    }}
                />
            )}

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
        </Box>
    );
};
