import { useCallback } from 'react';
import { Box, Typography } from '@mui/material';
import ConstructionIcon from '@mui/icons-material/Construction';
import { useAppFeedback } from '../../hooks/useAppFeedback';

/**
 * Full-page placeholder for routes that haven't been implemented yet.
 * Drop this component directly into a Route's element prop.
 */
export const NotImplementedPage = () => (
  <Box
    sx={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100%',
      minHeight: 400,
      gap: 2,
      color: '#9E9E9E',
    }}
  >
    <ConstructionIcon sx={{ fontSize: 80 }} />
    <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#616161' }}>
      Funcionalidad en desarrollo
    </Typography>
    <Typography variant="body1" color="text.secondary">
      Esta página aún no ha sido implementada.
    </Typography>
  </Box>
);

/**
 * Hook that triggers an Ionic toast when an unimplemented feature is clicked.
 */
export const useNotImplementedAlert = () => {
  const { toast } = useAppFeedback();

  const showAlert = useCallback(() => {
    toast('Esta funcionalidad aún no ha sido implementada.', 'warning');
  }, [toast]);

  return { showAlert, AlertComponent: null };
};
