import { IconButton, Tooltip, Fab } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useIsMobile } from '../../hooks/useIsMobile';

interface AddButtonProps {
  onClick: () => void;
  tooltip?: string;
}

export const AddButton = ({ onClick, tooltip = 'Crear nuevo' }: AddButtonProps) => {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <Fab
        color="primary"
        aria-label={tooltip}
        onClick={onClick}
        sx={{
          position: 'fixed',
          bottom: 74,
          right: 20,
          zIndex: 990,
          bgcolor: '#25D366',
          color: '#ffffff',
          width: 56,
          height: 56,
          boxShadow: '0 4px 12px rgba(37, 211, 102, 0.4)',
          '&:hover': { bgcolor: '#128C7E' },
        }}
      >
        <AddIcon sx={{ fontSize: 28 }} />
      </Fab>
    );
  }

  return (
    <Tooltip title={tooltip}>
      <IconButton
        onClick={onClick}
        sx={{
          bgcolor: '#2196F3',
          color: 'white',
          borderRadius: 1.5,
          width: 48,
          height: 48,
          '&:hover': { bgcolor: '#1976D2' },
          boxShadow: '0 2px 8px rgba(33, 150, 243, 0.3)',
        }}
      >
        <AddIcon />
      </IconButton>
    </Tooltip>
  );
};
