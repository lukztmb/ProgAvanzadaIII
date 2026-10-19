import { Box, Typography, Paper } from '@mui/material';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import PeopleIcon from '@mui/icons-material/People';
import ScheduleIcon from '@mui/icons-material/Schedule';

export const MetricasPage = () => {
  return (
    <Box>
      <Typography variant="h4" sx={{ fontSize: { xs: '1.4rem', sm: '2rem' }, fontWeight: 'bold' }} gutterBottom>
        Métricas y Analíticas
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: { xs: 2, sm: 4 }, fontSize: { xs: '0.9rem', sm: '1rem' } }}>
        Resumen general del rendimiento del sistema CRM WhatsApp.
      </Typography>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: { xs: 1.5, sm: 3 } }}>
        <Box sx={{ flex: { xs: '1 1 100%', sm: '1 1 200px' } }}>
          <Paper sx={{ p: { xs: 2, sm: 3 }, display: 'flex', alignItems: 'center', gap: 2, bgcolor: 'primary.light', color: 'white', borderRadius: 2.5 }}>
            <PeopleIcon fontSize="large" />
            <Box>
              <Typography variant="h4" sx={{ fontSize: { xs: '1.6rem', sm: '2.1rem' }, fontWeight: 700 }}>124</Typography>
              <Typography variant="body2">Contactos Activos</Typography>
            </Box>
          </Paper>
        </Box>
        <Box sx={{ flex: { xs: '1 1 100%', sm: '1 1 200px' } }}>
          <Paper sx={{ p: { xs: 2, sm: 3 }, display: 'flex', alignItems: 'center', gap: 2, bgcolor: 'success.light', color: 'white', borderRadius: 2.5 }}>
            <CheckCircleIcon fontSize="large" />
            <Box>
              <Typography variant="h4" sx={{ fontSize: { xs: '1.6rem', sm: '2.1rem' }, fontWeight: 700 }}>892</Typography>
              <Typography variant="body2">Mensajes Enviados</Typography>
            </Box>
          </Paper>
        </Box>
        <Box sx={{ flex: { xs: '1 1 100%', sm: '1 1 200px' } }}>
          <Paper sx={{ p: { xs: 2, sm: 3 }, display: 'flex', alignItems: 'center', gap: 2, bgcolor: 'info.light', color: 'white', borderRadius: 2.5 }}>
            <ScheduleIcon fontSize="large" />
            <Box>
              <Typography variant="h4" sx={{ fontSize: { xs: '1.6rem', sm: '2.1rem' }, fontWeight: 700 }}>15</Typography>
              <Typography variant="body2">Agendas Activas</Typography>
            </Box>
          </Paper>
        </Box>
        <Box sx={{ flex: { xs: '1 1 100%', sm: '1 1 200px' } }}>
          <Paper sx={{ p: { xs: 2, sm: 3 }, display: 'flex', alignItems: 'center', gap: 2, bgcolor: 'warning.light', color: 'white', borderRadius: 2.5 }}>
            <TrendingUpIcon fontSize="large" />
            <Box>
              <Typography variant="h4" sx={{ fontSize: { xs: '1.6rem', sm: '2.1rem' }, fontWeight: 700 }}>98%</Typography>
              <Typography variant="body2">Tasa de Entrega</Typography>
            </Box>
          </Paper>
        </Box>
      </Box>

      <Box sx={{ mt: { xs: 3, sm: 5 }, p: { xs: 2.5, sm: 4 }, bgcolor: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 2.5, textAlign: 'center' }}>
        <Typography variant="subtitle1" color="text.secondary">
          Gráficos detallados próximamente en la versión 2.0
        </Typography>
      </Box>
    </Box>
  );
};
