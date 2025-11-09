'use client';

import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#1e3a5f', // navy-blue
      light: '#2c5082', // light-navy
      dark: '#0f1f35',
      contrastText: '#ffffff',
    },
    secondary: {
      main: '#f4c430', // gold
      light: '#f7d464', // light-gold
      dark: '#d4a824',
      contrastText: '#1e3a5f',
    },
    background: {
      default: '#f8f9fa', // light-gray
      paper: '#ffffff', // white
    },
    text: {
      primary: '#333333', // text-dark
      secondary: '#2c5082', // light-navy
    },
    success: {
      main: '#28a745', // success-green
      light: '#34ce57',
    },
    error: {
      main: '#dc3545', // error-red
    },
    grey: {
      100: '#f8f9fa', // light-gray
      200: '#e9ecef', // border-gray
      300: '#dee2e6',
      400: '#ced4da',
      500: '#adb5bd',
      600: '#6c757d',
      700: '#495057',
      800: '#343a40',
      900: '#212529',
    },
  },
  typography: {
    fontFamily: '"Segoe UI", Tahoma, Geneva, Verdana, sans-serif',
    h1: {
      fontWeight: 700,
      letterSpacing: '-0.5px',
    },
    h2: {
      fontWeight: 700,
      letterSpacing: '-0.5px',
    },
    h3: {
      fontWeight: 600,
    },
    h4: {
      fontWeight: 600,
    },
    h5: {
      fontWeight: 600,
    },
    h6: {
      fontWeight: 600,
    },
    button: {
      fontWeight: 600,
      textTransform: 'uppercase',
      letterSpacing: '0.5px',
    },
  },
  shape: {
    borderRadius: 12,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 25,
          padding: '12px 24px',
          boxShadow: '0 5px 15px rgba(0, 0, 0, 0.1)',
          transition: 'all 0.3s ease',
          '&:hover': {
            transform: 'translateY(-2px)',
            boxShadow: '0 8px 25px rgba(0, 0, 0, 0.15)',
          },
        },
        contained: {
          background: 'linear-gradient(135deg, #1e3a5f 0%, #2c5082 100%)',
          '&:hover': {
            background: 'linear-gradient(135deg, #2c5082 0%, #1e3a5f 100%)',
          },
        },
        containedSecondary: {
          background: 'linear-gradient(135deg, #f4c430 0%, #f7d464 100%)',
          color: '#1e3a5f',
          '&:hover': {
            background: 'linear-gradient(135deg, #f7d464 0%, #f4c430 100%)',
          },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 20,
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.1)',
          border: '1px solid #e9ecef',
          position: 'relative',
          overflow: 'hidden',
          '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '5px',
            background: 'linear-gradient(90deg, #f4c430 0%, #f7d464 100%)',
          },
        },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            borderRadius: 15,
            backgroundColor: '#f8f9fa',
            transition: 'all 0.3s ease',
            '&:hover': {
              backgroundColor: '#ffffff',
            },
            '&.Mui-focused': {
              backgroundColor: '#ffffff',
              boxShadow: '0 0 0 4px rgba(244, 196, 48, 0.2)',
            },
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: 20,
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.1)',
        },
      },
    },
  },
});

export function ThemeRegistry({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}

