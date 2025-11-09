'use client';

import { Box, Button, Container, Typography, Breadcrumbs, Link } from '@mui/material';
import { useRouter } from 'next/navigation';
import { ArrowBack as ArrowBackIcon, Home as HomeIcon } from '@mui/icons-material';

interface AdminLayoutProps {
  children: React.ReactNode;
  title?: string;
  showBackButton?: boolean;
}

export function AdminLayout({ children, title, showBackButton = true }: AdminLayoutProps) {
  const router = useRouter();

  return (
    <Container maxWidth="xl">
      <Box sx={{ my: 4 }}>
        {/* Navigation Bar */}
        {showBackButton && (
          <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
              <Button
                variant="outlined"
                startIcon={<ArrowBackIcon />}
                onClick={() => router.push('/admin')}
              >
                Back to Dashboard
              </Button>

              <Breadcrumbs aria-label="breadcrumb">
                <Link
                  underline="hover"
                  sx={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}
                  color="inherit"
                  onClick={() => router.push('/admin')}
                >
                  <HomeIcon sx={{ mr: 0.5 }} fontSize="inherit" />
                  Admin Dashboard
                </Link>
                {title && (
                  <Typography color="text.primary">{title}</Typography>
                )}
              </Breadcrumbs>
            </Box>
          </Box>
        )}

        {/* Page Content */}
        {children}
      </Box>
    </Container>
  );
}
