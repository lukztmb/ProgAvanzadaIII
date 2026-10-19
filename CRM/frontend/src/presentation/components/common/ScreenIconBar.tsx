import { Box, IconButton, Tooltip, Chip } from '@mui/material';
import { useNavigate, useLocation } from 'react-router-dom';
import { useNotImplementedAlert } from './NotImplementedHandler';
import { useIsMobile } from '../../hooks/useIsMobile';

export interface ScreenIcon {
  icon: React.ReactNode;
  label: string;
  path: string;
  implemented: boolean;
}

interface ScreenIconBarProps {
  icons: ScreenIcon[];
}

/**
 * Sub-screen navigation bar:
 * - On desktop: Displays horizontal icon buttons with tooltips.
 * - On mobile: Displays horizontal scrollable pills (chips with icon + label)
 *   providing optimal touch targets and clear labels without needing hover.
 */
export const ScreenIconBar = ({ icons }: ScreenIconBarProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const { showAlert, AlertComponent } = useNotImplementedAlert();

  const handleClick = (item: ScreenIcon) => {
    if (!item.implemented) {
      showAlert();
      return;
    }
    navigate(item.path);
  };

  if (isMobile) {
    return (
      <>
        <Box
          sx={{
            display: 'flex',
            gap: 1,
            overflowX: 'auto',
            py: 0.5,
            width: '100%',
            scrollbarWidth: 'none',
            '&::-webkit-scrollbar': { display: 'none' },
          }}
        >
          {icons.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Chip
                key={item.path}
                icon={item.icon as React.ReactElement}
                label={item.label}
                clickable
                onClick={() => handleClick(item)}
                variant={isActive ? 'filled' : 'outlined'}
                sx={{
                  bgcolor: isActive ? '#5CB85C' : '#ffffff',
                  color: isActive ? '#ffffff' : '#444444',
                  borderColor: isActive ? '#5CB85C' : '#e0e0e0',
                  fontWeight: isActive ? 600 : 500,
                  fontSize: '0.82rem',
                  height: 36,
                  px: 0.5,
                  flexShrink: 0,
                  borderRadius: '18px',
                  '& .MuiChip-icon': {
                    color: isActive ? '#ffffff' : '#666666',
                    fontSize: 18,
                  },
                  boxShadow: isActive ? '0 2px 6px rgba(92, 184, 92, 0.35)' : 'none',
                }}
              />
            );
          })}
        </Box>
        {AlertComponent}
      </>
    );
  }

  return (
    <>
      <Box sx={{ display: 'flex', gap: 1 }}>
        {icons.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Tooltip key={item.path} title={item.label}>
              <IconButton
                onClick={() => handleClick(item)}
                sx={{
                  color: isActive ? '#4CAF50' : '#9E9E9E',
                  border: isActive ? '2px solid #4CAF50' : '2px solid transparent',
                  borderRadius: 1.5,
                  width: 48,
                  height: 48,
                  transition: 'all 0.2s ease',
                  '&:hover': {
                    color: item.implemented ? '#4CAF50' : '#9E9E9E',
                    bgcolor: 'rgba(76, 175, 80, 0.08)',
                  },
                }}
              >
                {item.icon}
              </IconButton>
            </Tooltip>
          );
        })}
      </Box>
      {AlertComponent}
    </>
  );
};
