'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Box, Typography, Button, Container, Grid, Card, CardContent } from '@mui/material';
import {
  Feedback as FeedbackIcon,
  PersonAdd as AttendanceIcon,
  Laptop as LaptopIcon,
} from '@mui/icons-material';

export default function ReefsHomePage() {
  return (
    <Box
      sx={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #1e3a5f 0%, #2c5082 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 2,
      }}
    >
      <Container maxWidth="md">
        <Card
          sx={{
            borderRadius: 4,
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.1)',
            overflow: 'hidden',
            position: 'relative',
            '&::before': {
              content: '""',
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '5px',
              background: 'linear-gradient(90deg, #f4c430 0%, #f7d464 100%)',
            },
          }}
        >
          <CardContent sx={{ p: 4, textAlign: 'center' }}>
            {/* Logo */}
            <Box sx={{ mb: 3 }}>
            <Image
              src="/REEFS.png"
              alt="STEM REEFS Center Logo"
              width={200}
              height={200}
              style={{ 
                marginBottom: '1rem', 
                width: 'auto', 
                height: 'auto',
                display: 'block',
                margin: '0 auto 1rem auto'
              }}
            />
            </Box>

            {/* Title */}
            <Typography
              variant="h3"
              component="h1"
              sx={{
                color: '#1e3a5f',
                fontSize: '2.2rem',
                fontWeight: 700,
                mb: 2,
                letterSpacing: '-0.5px',
              }}
            >
              STEM REEFS Center
            </Typography>

            <Typography
              variant="h6"
              sx={{
                color: '#333333',
                fontSize: '1.1rem',
                mb: 4,
                opacity: 0.8,
              }}
            >
              Please select an option:
            </Typography>

            {/* Navigation Buttons */}
            <Box sx={{ 
              display: 'flex', 
              justifyContent: 'center', 
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 3,
              mt: 2,
              maxWidth: 800,
              mx: 'auto'
            }}>
              <Link href="/feedback" style={{ textDecoration: 'none' }}>
                <Button
                  variant="contained"
                  startIcon={<FeedbackIcon />}
                  sx={{
                    minWidth: 200,
                    py: 2,
                    px: 4,
                    fontSize: '1.2rem',
                    fontWeight: 600,
                    borderRadius: 3,
                    background: 'linear-gradient(135deg, #007bff, #0056b3)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #0056b3, #004085)',
                      transform: 'translateY(-2px)',
                      boxShadow: '0 8px 25px rgba(0, 123, 255, 0.3)',
                    },
                    transition: 'all 0.3s ease',
                  }}
                >
                  Submit Feedback
                </Button>
              </Link>

              <Link href="/attendance" style={{ textDecoration: 'none' }}>
                <Button
                  variant="contained"
                  startIcon={<AttendanceIcon />}
                  sx={{
                    minWidth: 200,
                    py: 2,
                    px: 4,
                    fontSize: '1.2rem',
                    fontWeight: 600,
                    borderRadius: 3,
                    background: 'linear-gradient(135deg, #28a745, #1e7e34)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #1e7e34, #155724)',
                      transform: 'translateY(-2px)',
                      boxShadow: '0 8px 25px rgba(40, 167, 69, 0.3)',
                    },
                    transition: 'all 0.3s ease',
                  }}
                >
                  Record Attendance
                </Button>
              </Link>

              <Link href="/laptops" style={{ textDecoration: 'none' }}>
                <Button
                  variant="contained"
                  startIcon={<LaptopIcon />}
                  sx={{
                    minWidth: 200,
                    py: 2,
                    px: 4,
                    fontSize: '1.2rem',
                    fontWeight: 600,
                    borderRadius: 3,
                    background: 'linear-gradient(135deg, #b36aeb, #8e44ad)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #8e44ad, #7d3c98)',
                      transform: 'translateY(-2px)',
                      boxShadow: '0 8px 25px rgba(179, 106, 235, 0.3)',
                    },
                    transition: 'all 0.3s ease',
                  }}
                >
                  Laptop Management
                </Button>
              </Link>
            </Box>

            {/* Footer */}
            <Box sx={{ mt: 4, pt: 3, borderTop: '1px solid #e9ecef' }}>
              <Typography
                variant="body2"
                sx={{
                  color: '#6c757d',
                  fontStyle: 'italic',
                }}
              >
                STEM REEFS Center Management System
              </Typography>
            </Box>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
}
