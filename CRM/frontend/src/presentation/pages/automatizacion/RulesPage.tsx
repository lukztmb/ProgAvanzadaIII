import { useState, useEffect } from 'react';
import { Box, Typography, IconButton, Tooltip, Chip } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import { api } from '../../../infrastructure/api';
import { EntityListCard } from '../../components/common/EntityListCard';
import { AddButton } from '../../components/common/AddButton';
import { RuleCreateModal } from '../../components/RuleCreateModal';
import { useAppFeedback } from '../../hooks/useAppFeedback';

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
    const { confirm, toast } = useAppFeedback();

    const fetchRules = async () => {
        setLoading(true);
        try {
            const res = await api.getRules();
            if (res.success) setRules(res.data);
        } catch (err: any) {
            console.error(err);
            toast('Error al cargar las reglas.', 'error');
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
            toast('Estado de la regla actualizado.', 'success');
        } catch (err: any) {
            console.error(err);
            const msg = err.response?.data?.error || 'Error al cambiar estado de la regla.';
            toast(msg, 'error');
        }
    };

    const handleDelete = async (rule: Rule) => {
        const confirmed = await confirm({
            header: 'Eliminar regla',
            message: `¿Seguro que deseas eliminar la regla "${rule.name}"?`,
            confirmText: 'Eliminar',
            cancelText: 'Cancelar',
            destructive: true
        });
        if (!confirmed) return;
        try {
            await api.deleteRule(rule.id);
            fetchRules();
            toast('Regla eliminada correctamente.', 'success');
        } catch (err: any) {
            console.error(err);
            toast('Error al eliminar la regla.', 'error');
        }
    };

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
                        toast('Regla creada correctamente.', 'success');
                    }}
                />
            )}
        </Box>
    );
};
