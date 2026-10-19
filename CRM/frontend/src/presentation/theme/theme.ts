import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    primary: {
      main: '#25D366', // WhatsApp Green
      contrastText: '#fff',
    },
    secondary: {
      main: '#128C7E', // WhatsApp Dark Green
    },
    background: {
      default: '#f8fafc',
    },
  },
  typography: {
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          borderRadius: 8,
          fontWeight: 500,
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 16,
          '@media (max-width: 767px)': {
            margin: '8px !important',
            width: 'calc(100% - 16px) !important',
            maxHeight: 'calc(100% - 16px) !important',
            borderRadius: '14px !important',
          },
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          '@media (max-width: 767px)': {
            fontSize: '1.1rem',
            padding: '16px 16px 12px',
          },
        },
      },
    },
    MuiDialogContent: {
      styleOverrides: {
        root: {
          '@media (max-width: 767px)': {
            padding: '16px 14px',
          },
        },
      },
    },
    MuiDialogActions: {
      styleOverrides: {
        root: {
          '@media (max-width: 767px)': {
            padding: '12px 16px',
            flexWrap: 'wrap',
            gap: 1,
          },
        },
      },
    },
  },
});
