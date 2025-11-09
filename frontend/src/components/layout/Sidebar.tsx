'use client';

import { useState } from 'react';
import {
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Box,
  Typography,
  Divider,
  IconButton,
  Collapse,
  useTheme,
  useMediaQuery,
  Link,
} from '@mui/material';
import {
  Home as HomeIcon,
  School as SchoolIcon,
  Person as PersonIcon,
  Event as EventIcon,
  AdminPanelSettings as AdminIcon,
  Menu as MenuIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
} from '@mui/icons-material';
import Image from 'next/image';
import { useRouter, usePathname } from 'next/navigation';

interface SidebarProps {
  open: boolean;
  onToggle: () => void;
}

const navigationItems = [
  {
    title: 'Main',
    items: [
      {
        text: 'Home',
        icon: <HomeIcon />,
        path: '/',
      },
    ],
  },
  {
    title: 'Students',
    items: [
      {
        text: 'Tutor Booking',
        icon: <SchoolIcon />,
        path: '/student/booking',
      },
    ],
  },
  {
    title: 'Tutors',
    items: [
      {
        text: 'Session Tracker',
        icon: <PersonIcon />,
        path: '/tutor/session',
      },
    ],
  },
  {
    title: 'Events',
    items: [
      {
        text: 'Event Attendance',
        icon: <EventIcon />,
        path: '/events/attendance',
      },
    ],
  },
  {
    title: 'Administration',
    items: [
      {
        text: 'Admin Login',
        icon: <AdminIcon />,
        path: '/admin',
      },
    ],
  },
];

const drawerWidth = 280;
const collapsedWidth = 64;

export function Sidebar({ open, onToggle }: SidebarProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const router = useRouter();
  const pathname = usePathname();

  const handleNavigation = (path: string) => {
    router.push(path);
    if (isMobile) {
      onToggle();
    }
  };

  const isActive = (path: string) => {
    if (path === '/') {
      return pathname === '/';
    }
    return pathname.startsWith(path);
  };

  return (
    <Drawer
      variant="temporary"
      anchor="left"
      open={open}
      onClose={onToggle}
      ModalProps={{
        keepMounted: true, // Better open performance on mobile
      }}
      sx={{
        width: open ? drawerWidth : collapsedWidth,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width: open ? drawerWidth : collapsedWidth,
          boxSizing: 'border-box',
          background: 'linear-gradient(135deg, #1e3a5f 0%, #2c5082 100%)',
          color: '#ffffff',
          transition: theme.transitions.create('width', {
            easing: theme.transitions.easing.sharp,
            duration: theme.transitions.duration.enteringScreen,
          }),
          overflowX: 'hidden',
          border: 'none',
          boxShadow: '0 0 20px rgba(0, 0, 0, 0.1)',
        },
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: open ? 'space-between' : 'center',
          padding: 2,
          minHeight: 80,
        }}
      >
        {open ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flex: 1 }}>
            <Box
              sx={{
                width: 50,
                height: 50,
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
                width={40}
                height={40}
                style={{
                  objectFit: 'contain',
                }}
              />
            </Box>
            <Box>
              <Typography
                variant="h6"
                sx={{
                  fontWeight: 700,
                  background: 'linear-gradient(45deg, #f4c430, #f7d464)',
                  backgroundClip: 'text',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  lineHeight: 1.2,
                }}
              >
                STEM PACTS
              </Typography>
            </Box>
          </Box>
        ) : (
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
        )}
        <IconButton
          onClick={onToggle}
          sx={{
            color: '#ffffff',
            ml: open ? 1 : 0,
            '&:hover': {
              backgroundColor: 'rgba(244, 196, 48, 0.1)',
            },
          }}
        >
          {open ? <ChevronLeftIcon /> : <ChevronRightIcon />}
        </IconButton>
      </Box>

      <Divider sx={{ borderColor: 'rgba(255, 255, 255, 0.1)' }} />

      <List sx={{ flexGrow: 1, px: 1 }}>
        {navigationItems.map((section, sectionIndex) => (
          <Box key={section.title}>
            {open && (
              <Typography
                variant="caption"
                sx={{
                  color: 'rgba(255, 255, 255, 0.7)',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '1px',
                  px: 2,
                  py: 1,
                  display: 'block',
                }}
              >
                {section.title}
              </Typography>
            )}
            {section.items.map((item, itemIndex) => (
              <ListItem key={item.text} disablePadding sx={{ mb: 0.5 }}>
                <ListItemButton
                  onClick={() => handleNavigation(item.path)}
                  sx={{
                    borderRadius: 2,
                    mb: 0.5,
                    backgroundColor: isActive(item.path)
                      ? 'rgba(244, 196, 48, 0.2)'
                      : 'transparent',
                    border: isActive(item.path)
                      ? '1px solid rgba(244, 196, 48, 0.3)'
                      : '1px solid transparent',
                    '&:hover': {
                      backgroundColor: 'rgba(244, 196, 48, 0.1)',
                      transform: 'translateX(4px)',
                    },
                    transition: 'all 0.3s ease',
                    minHeight: 48,
                  }}
                >
                  <ListItemIcon
                    sx={{
                      color: isActive(item.path) ? '#f4c430' : '#ffffff',
                      minWidth: open ? 40 : 'auto',
                      justifyContent: 'center',
                    }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  {open && (
                    <ListItemText
                      primary={item.text}
                      sx={{
                        '& .MuiListItemText-primary': {
                          fontWeight: isActive(item.path) ? 600 : 400,
                          color: isActive(item.path) ? '#f4c430' : '#ffffff',
                          fontSize: '0.95rem',
                        },
                      }}
                    />
                  )}
                </ListItemButton>
              </ListItem>
            ))}
            {sectionIndex < navigationItems.length - 1 && (
              <Divider sx={{ borderColor: 'rgba(255, 255, 255, 0.1)', my: 1 }} />
            )}
          </Box>
        ))}
      </List>

      <Box
        sx={{
          p: 2,
          borderTop: '1px solid rgba(255, 255, 255, 0.1)',
        }}
      >
        {open && (
          <Typography
            variant="caption"
            sx={{
              color: 'rgba(255, 255, 255, 0.6)',
              fontSize: '0.75rem',
              textAlign: 'center',
              display: 'block',
            }}
          >
            STEM PACTS
            <br />
            Made by Carlos Barbosa
            <br />
            <Link
              href="https://kojoanalytics.com"
              target="_blank"
              rel="noopener noreferrer"
              sx={{
                color: '#f4c430',
                textDecoration: 'none',
                '&:hover': {
                  textDecoration: 'underline',
                  color: '#f7d464',
                },
              }}
            >
              kojoanalytics.com
            </Link>
          </Typography>
        )}
      </Box>
    </Drawer>
  );
}
