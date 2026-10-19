import { Box, Typography, Button, Divider } from '@mui/material';
import { useNavigate, useLocation } from 'react-router-dom';
import HomeIcon from '@mui/icons-material/Home';
import Mail from '@mui/icons-material/Mail';
import SettingsSuggestIcon from '@mui/icons-material/SettingsSuggest';
import SaveAltIcon from '@mui/icons-material/SaveAlt';
import PaymentIcon from '@mui/icons-material/Payment';

interface NavItem {
  icon: React.ReactNode;
  label: string;
  /** First path segment used to determine active state */
  section: string;
  /** Route navigated to when clicked */
  defaultPath: string;
}

const navItems: NavItem[] = [
  {
    icon: <HomeIcon sx={{ fontSize: 40 }} />,
    label: 'Inicio',
    section: 'inicio',
    defaultPath: '/inicio/instancias',
  },
  {
    icon: <Mail sx={{ fontSize: 40 }} />,
    label: 'Mensajería',
    section: 'mensajeria',
    defaultPath: '/mensajeria/envios',
  },
  {
    icon: <SettingsSuggestIcon sx={{ fontSize: 40 }} />,
    label: 'Automatización',
    section: 'automatizacion',
    defaultPath: '/automatizacion/plantillas',
  },
  {
    icon: <PaymentIcon sx={{ fontSize: 40 }} />,
    label: 'Cobranzas',
    section: 'cobranzas',
    defaultPath: '/cobranzas/clientes',
  },
];

import { useIsMobile } from '../../hooks/useIsMobile';

interface SidebarProps {
  onExportImport: () => void;
}

export const Sidebar = ({ onExportImport }: SidebarProps) => {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const location = useLocation();

  if (isMobile) {
    return null;
  }

  const currentSection = location.pathname.split('/')[1] || 'inicio';

  return (
    <Box
      sx={{
        width: { xs: '100%', md: 240 },
        minWidth: { md: 240 },
        bgcolor: '#5CB85C',
        display: 'flex',
        flexDirection: 'column',
        minHeight: { xs: 'auto', md: '100vh' },
        color: 'white',
      }}
    >
      {/* Title */}
      <Box sx={{ px: 2, pt: 3, pb: 1 }}>
        <Typography
          variant="h6"
          sx={{
            fontWeight: 'bold',
            letterSpacing: '1px',
            textTransform: 'uppercase',
            fontSize: '1rem',
          }}
        >
          Gestión de Clientes
        </Typography>
        <Divider sx={{ bgcolor: 'rgba(255,255,255,0.4)', mt: 1.5 }} />
      </Box>

      {/* Navigation items */}
      <Box
        role="navigation"
        aria-label="Menú principal"
        sx={{ flex: 1, display: 'flex', flexDirection: { xs: 'row', md: 'column' }, pt: { xs: 0, md: 2 }, justifyContent: 'space-around', flexWrap: 'wrap' }}
      >
        {navItems.map((item) => {
          const isActive = currentSection === item.section;
          return (
            <Box
              key={item.section}
              role="button"
              tabIndex={0}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => navigate(item.defaultPath)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate(item.defaultPath);
                }
              }}
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                py: 2,
                px: 3,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                ...(isActive && {
                  bgcolor: 'rgba(255, 255, 255, 0.15)',
                }),
                '&:hover': {
                  bgcolor: isActive
                    ? 'rgba(255,255,255,0.15)'
                    : 'rgba(255,255,255,0.08)',
                },
              }}
            >
              {/* Icon box — bordered when active */}
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 72,
                  height: 72,
                  borderRadius: 2,
                  transition: 'all 0.2s ease',
                  ...(isActive && {
                    border: '2px solid rgba(255,255,255,0.6)',
                    bgcolor: 'rgba(255,255,255,0.1)',
                  }),
                }}
              >
                {item.icon}
              </Box>

              <Typography
                sx={{
                  mt: 1,
                  fontSize: '0.9rem',
                  fontWeight: isActive ? 'bold' : 'normal',
                }}
              >
                {item.label}
              </Typography>
            </Box>
          );
        })}
      </Box>

      {/* Export / Import button — pinned to bottom */}
      <Box sx={{ p: 2 }}>
        <Button
          variant="outlined"
          startIcon={<SaveAltIcon />}
          onClick={onExportImport}
          sx={{
            color: 'white',
            borderColor: 'rgba(255,255,255,0.5)',
            width: '100%',
            borderRadius: 2,
            textTransform: 'none',
            '&:hover': {
              borderColor: 'white',
              bgcolor: 'rgba(255,255,255,0.1)',
            },
          }}
        >
          Exportar / Importar
        </Button>
      </Box>
    </Box>
  );
};
