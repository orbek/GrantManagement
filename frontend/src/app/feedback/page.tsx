'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Box,
  Typography,
  Button,
  Container,
  Grid,
  Card,
  CardContent,
  CircularProgress,
  Alert,
} from '@mui/material';
import { ArrowBack as ArrowBackIcon } from '@mui/icons-material';
import { reefsApi, FeedbackSubmission } from '@/services/api/reefsApi';

const RATINGS = [
  { value: 1, label: 'Poor', image: 'poor.png' },
  { value: 2, label: 'Average', image: 'average.png' },
  { value: 3, label: 'Good', image: 'good.png' },
  { value: 4, label: 'Excellent', image: 'excellent.png' },
];

export default function FeedbackPage() {
  const [currentTime, setCurrentTime] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [selectedRating, setSelectedRating] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    // Set current time in Eastern Time
    const updateTime = () => {
      const now = new Date();
      const estTime = now.toLocaleString('en-US', {
        timeZone: 'America/New_York',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      setCurrentTime(estTime);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleRatingSelect = async (rating: any) => {
    setIsSubmitting(true);
    setError(null);

    try {
      const feedbackData: FeedbackSubmission = {
        score: rating.value,
        device_id: 'kiosk_default',
      };

      const result = await reefsApi.submitFeedback(feedbackData);

      if (result.status === 'success') {
        setSelectedRating(rating);
        setShowSuccess(true);
        startCountdown();
      } else {
        setError(result.message || 'Failed to submit feedback. Please try again.');
      }
    } catch (err) {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const startCountdown = () => {
    let seconds = 3;
    const timer = setInterval(() => {
      setCountdown(seconds);
      seconds--;
      if (seconds < 0) {
        clearInterval(timer);
        resetInterface();
      }
    }, 1000);
  };

  const resetInterface = () => {
    setShowSuccess(false);
    setSelectedRating(null);
    setError(null);
    setCountdown(3);
  };

  if (showSuccess && selectedRating) {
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
              background: 'linear-gradient(135deg, #d4edda, #c3e6cb)',
              border: '2px solid #28a745',
              '&::before': {
                content: '""',
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '5px',
                background: 'linear-gradient(90deg, #28a745, #34ce57)',
              },
            }}
          >
            <CardContent sx={{ p: 4, textAlign: 'center' }}>
              <Typography
                variant="h4"
                sx={{
                  color: '#28a745',
                  fontWeight: 600,
                  mb: 3,
                }}
              >
                🎉 Thank you for your feedback!
              </Typography>

              <Typography
                variant="h6"
                sx={{
                  color: '#155724',
                  mb: 3,
                }}
              >
                You rated your experience as:
              </Typography>

              <Box sx={{ 
                mb: 3, 
                display: 'flex', 
                flexDirection: 'column', 
                alignItems: 'center',
                textAlign: 'center'
              }}>
                <Image
                  src={`/${selectedRating.image}`}
                  alt={selectedRating.label}
                  width={100}
                  height={100}
                  style={{
                    borderRadius: '50%',
                    border: '3px solid #28a745',
                    padding: '1rem',
                    backgroundColor: 'white',
                    width: 'auto',
                    height: 'auto',
                    display: 'block',
                    margin: '0 auto'
                  }}
                />
                <Typography
                  variant="h5"
                  sx={{
                    color: '#28a745',
                    fontWeight: 700,
                    mt: 2,
                    textTransform: 'uppercase',
                    letterSpacing: '1px',
                  }}
                >
                  {selectedRating.label}
                </Typography>
              </Box>

              <Typography
                variant="body1"
                sx={{
                  color: '#155724',
                  fontStyle: 'italic',
                  mb: 2,
                }}
              >
                Your input helps us improve the STEM REEFS Center experience.
              </Typography>

              <Typography
                variant="h6"
                sx={{
                  color: '#1e3a5f',
                  fontWeight: 600,
                }}
              >
                Page will reset in {countdown} seconds...
              </Typography>
            </CardContent>
          </Card>
        </Container>
      </Box>
    );
  }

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
      <Container maxWidth="lg">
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
          <CardContent sx={{ p: 4 }}>
            {/* Header Section */}
            <Box sx={{ textAlign: 'center', mb: 5 }}>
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
              <Typography
                variant="h3"
                sx={{
                  color: '#1e3a5f',
                  fontSize: '2.2rem',
                  fontWeight: 700,
                  mb: 1,
                  letterSpacing: '-0.5px',
                }}
              >
                STEM REEFS Center
              </Typography>
              <Typography
                variant="h5"
                sx={{
                  color: '#333333',
                  fontSize: '1.3rem',
                  fontWeight: 500,
                  mb: 1,
                  lineHeight: 1.4,
                }}
              >
                How was your experience in the STEM REEFS Center?
              </Typography>
              <Typography
                variant="body1"
                sx={{
                  color: '#2c5082',
                  fontSize: '0.9rem',
                  fontWeight: 500,
                }}
              >
                {currentTime}
              </Typography>
            </Box>

            {/* Error Alert */}
            {error && (
              <Alert severity="error" sx={{ mb: 3 }}>
                {error}
              </Alert>
            )}

            {/* Loading State */}
            {isSubmitting && (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <CircularProgress size={50} sx={{ mb: 2 }} />
                <Typography variant="h6" sx={{ color: '#1e3a5f' }}>
                  Submitting your feedback...
                </Typography>
              </Box>
            )}

            {/* Rating Options */}
            {!isSubmitting && !showSuccess && (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: 3,
                  maxWidth: 800,
                  mx: 'auto',
                  mb: 4,
                }}
              >
                {RATINGS.map((rating) => (
                  <Box
                    key={rating.value}
                    onClick={() => handleRatingSelect(rating)}
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      p: 3,
                      border: '3px solid #e9ecef',
                      borderRadius: 4,
                      cursor: 'pointer',
                      transition: 'all 0.3s ease',
                      backgroundColor: 'white',
                      position: 'relative',
                      overflow: 'hidden',
                      '&:hover': {
                        borderColor: '#f4c430',
                        transform: 'translateY(-5px)',
                        boxShadow: '0 10px 30px rgba(244, 196, 48, 0.3)',
                      },
                      '&:active': {
                        transform: 'translateY(-2px)',
                      },
                    }}
                  >
                    <Image
                      src={`/${rating.image}`}
                      alt={rating.label}
                      width={80}
                      height={80}
                      style={{ marginBottom: '1rem', width: 'auto', height: 'auto' }}
                    />
                    <Typography
                      variant="h6"
                      sx={{
                        color: '#1e3a5f',
                        fontSize: '1.2rem',
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                      }}
                    >
                      {rating.label}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}

            {/* Footer */}
            <Box sx={{ textAlign: 'center', mt: 4, pt: 3, borderTop: '1px solid #e9ecef' }}>
              <Link href="/reefs" style={{ textDecoration: 'none' }}>
                <Button
                  startIcon={<ArrowBackIcon />}
                  sx={{
                    background: '#1e3a5f',
                    color: 'white',
                    px: 3,
                    py: 1,
                    borderRadius: 3,
                    fontWeight: 500,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    '&:hover': {
                      background: '#2c5082',
                      transform: 'translateY(-2px)',
                      boxShadow: '0 5px 15px rgba(30, 58, 95, 0.3)',
                    },
                    transition: 'all 0.3s ease',
                  }}
                >
                  Back to Home
                </Button>
              </Link>
              <Typography
                variant="body2"
                sx={{
                  color: '#6c757d',
                  mt: 2,
                  fontStyle: 'italic',
                }}
              >
                STEM REEFS Center Feedback System | {currentTime} | Tap any image above to rate your experience
              </Typography>
            </Box>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
}
