import { useState, useCallback } from 'react';
import { Box, Typography, Snackbar, Alert } from '@mui/material';
import ConstructionIcon from '@mui/icons-material/Construction';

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
 * Hook that returns a trigger function and a Snackbar alert component.
 * Use it when an icon/button leads to an unimplemented feature.
 *
 * Usage:
 *   const { showAlert, AlertComponent } = useNotImplementedAlert();
 *   // call showAlert() on click
 *   // render {AlertComponent} somewhere in your JSX
 */
export const useNotImplementedAlert = () => {
  const [open, setOpen] = useState(false);

  const showAlert = useCallback(() => {
    setOpen(true);
  }, []);

  const AlertComponent = (
    <Snackbar
      open={open}
      autoHideDuration={3000}
      onClose={() => setOpen(false)}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
    >
      <Alert
        onClose={() => setOpen(false)}
        severity="warning"
        variant="filled"
        sx={{ width: '100%' }}
      >
        Esta funcionalidad aún no ha sido implementada.
      </Alert>
    </Snackbar>
  );

  return { showAlert, AlertComponent };
};
