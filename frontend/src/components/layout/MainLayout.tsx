'use client';

import { useState } from 'react';
import {
  Box,
  AppBar,
  Toolbar,
  IconButton,
  Typography,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import {
  Menu as MenuIcon,
  AccountCircle as AccountCircleIcon,
} from '@mui/icons-material';
import Image from 'next/image';
import { Sidebar } from './Sidebar';

interface MainLayoutProps {
  children: React.ReactNode;
  title?: string;
  showHeader?: boolean;
}

const drawerWidth = 280;
const collapsedWidth = 64;

export function MainLayout({ 
  children, 
  title = 'STEM PACTS', 
  showHeader = true 
}: MainLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const handleSidebarToggle = () => {
    setSidebarOpen(!sidebarOpen);
  };

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar open={sidebarOpen} onToggle={handleSidebarToggle} />

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: '100%',
          background: 'linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%)',
          minHeight: '100vh',
        }}
      >
        {showHeader && (
          <AppBar
            position="static"
            elevation={0}
            sx={{
              background: 'linear-gradient(135deg, #1e3a5f 0%, #2c5082 100%)',
              borderBottom: '1px solid rgba(244, 196, 48, 0.2)',
            }}
          >
            <Toolbar>
              <IconButton
                color="inherit"
                aria-label="toggle sidebar"
                onClick={handleSidebarToggle}
                edge="start"
                sx={{ mr: 2 }}
              >
                <MenuIcon />
              </IconButton>
              
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexGrow: 1 }}>
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: 2,
                    overflow: 'hidden',
                    backgroundColor: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
                  }}
                >
                  <Image
                    src="/logo.png"
                    alt="STEM PACTS Logo"
                    width={32}
                    height={32}
                    style={{
                      objectFit: 'contain',
                    }}
                  />
                </Box>
                <Typography
                  variant="h6"
                  component="div"
                  sx={{
                    fontWeight: 600,
                    background: 'linear-gradient(45deg, #f4c430, #f7d464)',
                    backgroundClip: 'text',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }}
                >
                  {title}
                </Typography>
              </Box>

              <IconButton
                color="inherit"
                aria-label="account"
                sx={{
                  '&:hover': {
                    backgroundColor: 'rgba(244, 196, 48, 0.1)',
                  },
                }}
              >
                <AccountCircleIcon />
              </IconButton>
            </Toolbar>
          </AppBar>
        )}

        <Box
          sx={{
            p: { xs: 2, md: 3 },
            minHeight: showHeader ? 'calc(100vh - 64px)' : '100vh',
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
}
