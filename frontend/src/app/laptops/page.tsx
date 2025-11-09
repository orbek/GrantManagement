'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Box,
  Typography,
  Button,
  Container,
  TextField,
  Card,
  CardContent,
  Alert,
  CircularProgress,
  Grid,
  Tabs,
  Tab,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip,
} from '@mui/material';
import { ArrowBack as ArrowBackIcon } from '@mui/icons-material';
import { reefsApi, Laptop, LaptopCheckout, LaptopReturn } from '@/services/api/reefsApi';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`laptop-tabpanel-${index}`}
      aria-labelledby={`laptop-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export default function LaptopsPage() {
  const [currentTime, setCurrentTime] = useState<string>('');
  const [tabValue, setTabValue] = useState(0);
  const [laptops, setLaptops] = useState<Laptop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  
  // Checkout state
  const [checkoutDialogOpen, setCheckoutDialogOpen] = useState(false);
  const [selectedLaptop, setSelectedLaptop] = useState<Laptop | null>(null);
  const [studentId, setStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentValidated, setStudentValidated] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  
  // Return state
  const [returnDialogOpen, setReturnDialogOpen] = useState(false);
  const [returnNotes, setReturnNotes] = useState('');
  const [returnLoading, setReturnLoading] = useState(false);
  
  // Search state
  const [checkoutSearch, setCheckoutSearch] = useState('');
  const [returnSearch, setReturnSearch] = useState('');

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

  useEffect(() => {
    loadLaptops();
  }, []);

  const loadLaptops = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await reefsApi.getLaptops();
      if (result.status === 'success') {
        setLaptops(result.laptops || []);
      } else {
        setError(result.message || 'Failed to load laptops');
      }
    } catch (err) {
      setError('Network error. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleStudentIdChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value.replace(/[^0-9]/g, '');
    setStudentId(value);
    setStudentValidated(false);
    setStudentName('');

    if (value.length === 10 && /^[14]/.test(value)) {
      try {
        const result = await reefsApi.validateStudent(value);
        if (result.status === 'success' && result.valid) {
          setStudentValidated(true);
          setStudentName(result.student_name || '');
        }
      } catch (err) {
        // Student validation failed, keep form disabled
      }
    }
  };

  const handleCheckoutLaptop = (laptop: Laptop) => {
    setSelectedLaptop(laptop);
    setStudentId('');
    setStudentName('');
    setStudentValidated(false);
    setCheckoutDialogOpen(true);
  };

  const handleReturnLaptop = (laptop: Laptop) => {
    setSelectedLaptop(laptop);
    setReturnNotes('');
    setReturnDialogOpen(true);
  };

  const confirmCheckout = async () => {
    if (!selectedLaptop || !studentValidated) return;

    setCheckoutLoading(true);
    try {
      const checkoutData: LaptopCheckout = {
        laptop_id: selectedLaptop.id,
        student_id: studentId,
        device_id: 'kiosk_default',
      };

      const result = await reefsApi.checkoutLaptop(checkoutData);
      if (result.status === 'success') {
        setSuccess(`✅ Laptop PC# ${selectedLaptop.pc_number} successfully checked out to ${studentName} (${studentId})`);
        setCheckoutDialogOpen(false);
        await loadLaptops();
      } else {
        setError(result.message || 'Failed to checkout laptop');
      }
    } catch (err) {
      setError('Network error. Please try again.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  const confirmReturn = async () => {
    if (!selectedLaptop) return;

    setReturnLoading(true);
    try {
      const returnData: LaptopReturn = {
        laptop_id: selectedLaptop.id,
        device_id: 'kiosk_default',
        notes: returnNotes,
      };

      const result = await reefsApi.returnLaptop(returnData);
      if (result.status === 'success') {
        setSuccess(`✅ Laptop PC# ${selectedLaptop.pc_number} successfully returned`);
        setReturnDialogOpen(false);
        await loadLaptops();
      } else {
        setError(result.message || 'Failed to return laptop');
      }
    } catch (err) {
      setError('Network error. Please try again.');
    } finally {
      setReturnLoading(false);
    }
  };

  const filterLaptops = (laptops: Laptop[], searchTerm: string) => {
    if (!searchTerm) return laptops;
    return laptops.filter(laptop => 
      laptop.pc_number.endsWith(searchTerm)
    );
  };

  const availableLaptops = filterLaptops(
    laptops.filter(laptop => laptop.status === 'available'),
    checkoutSearch
  );

  const loanedLaptops = filterLaptops(
    laptops.filter(laptop => laptop.status === 'loaned'),
    returnSearch
  );

  const formatDateTime = (dateString: string) => {
    try {
      const date = new Date(dateString + 'Z');
      return date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: 'America/New_York',
      });
    } catch (error) {
      return dateString;
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #1e3a5f 0%, #2c5082 100%)',
        padding: 2,
      }}
    >
      <Container maxWidth="xl">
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
          <CardContent sx={{ p: 0 }}>
            {/* Header */}
            <Box sx={{ textAlign: 'center', p: 4, pb: 2 }}>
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
                  mb: 0.5,
                  letterSpacing: '-0.5px',
                }}
              >
                Laptop Management
              </Typography>
              <Typography
                variant="h6"
                sx={{
                  color: '#333333',
                  fontSize: '1.1rem',
                  mb: 0.5,
                  opacity: 0.8,
                }}
              >
                STEM REEFS Center Laptop Lending System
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

            {/* Alerts */}
            {error && (
              <Alert severity="error" sx={{ m: 3, mb: 0 }} onClose={() => setError(null)}>
                {error}
              </Alert>
            )}
            {success && (
              <Alert severity="success" sx={{ m: 3, mb: 0 }} onClose={() => setSuccess(null)}>
                {success}
              </Alert>
            )}

            {/* Loading State */}
            {loading && (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <CircularProgress size={50} sx={{ mb: 2 }} />
                <Typography variant="h6" sx={{ color: '#1e3a5f' }}>
                  Loading laptops...
                </Typography>
              </Box>
            )}

            {!loading && (
              <>
                {/* Tab Navigation */}
                <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
                  <Tabs
                    value={tabValue}
                    onChange={(_, newValue) => setTabValue(newValue)}
                    centered
                  >
                    <Tab label="📱 Laptop Checkout" />
                    <Tab label="🔄 Laptop Return" />
                  </Tabs>
                </Box>

                {/* Checkout Tab */}
                <TabPanel value={tabValue} index={0}>
                  <Box sx={{ mb: 3 }}>
                    <TextField
                      fullWidth
                      label="Search by PC# (partial match from end)"
                      value={checkoutSearch}
                      onChange={(e) => setCheckoutSearch(e.target.value)}
                      placeholder="e.g., 001, 15, 234"
                      sx={{ maxWidth: 400, mx: 'auto' }}
                    />
                  </Box>

                  <Grid container spacing={2}>
                    {availableLaptops.length === 0 ? (
                      <Grid size={12}>
                        <Box sx={{ textAlign: 'center', py: 4 }}>
                          <Typography variant="h4" sx={{ mb: 2, opacity: 0.5 }}>
                            💻
                          </Typography>
                          <Typography variant="h6" sx={{ color: '#2c5082' }}>
                            No laptops available for checkout
                          </Typography>
                        </Box>
                      </Grid>
                    ) : (
                      availableLaptops.map((laptop) => (
                        <Grid size={{ xs: 12, sm: 6, md: 4 }} key={laptop.id}>
                          <Card
                            onClick={() => handleCheckoutLaptop(laptop)}
                            sx={{
                              cursor: 'pointer',
                              transition: 'all 0.3s ease',
                              border: '2px solid #28a745',
                              borderRadius: 3,
                              p: 2,
                              '&:hover': {
                                transform: 'translateY(-3px)',
                                boxShadow: '0 10px 25px rgba(0, 0, 0, 0.1)',
                              },
                            }}
                          >
                            <Typography variant="h6" sx={{ color: '#1e3a5f', fontWeight: 700, mb: 1 }}>
                              PC# {laptop.pc_number}
                            </Typography>
                            <Chip
                              label="Available"
                              color="success"
                              size="small"
                              sx={{ mb: 1 }}
                            />
                            <Typography variant="body2" sx={{ color: '#666' }}>
                              Click to check out
                            </Typography>
                          </Card>
                        </Grid>
                      ))
                    )}
                  </Grid>
                </TabPanel>

                {/* Return Tab */}
                <TabPanel value={tabValue} index={1}>
                  <Box sx={{ mb: 3 }}>
                    <TextField
                      fullWidth
                      label="Search loaned laptops by PC#"
                      value={returnSearch}
                      onChange={(e) => setReturnSearch(e.target.value)}
                      placeholder="e.g., 001, 15, 234"
                      sx={{ maxWidth: 400, mx: 'auto' }}
                    />
                  </Box>

                  <Grid container spacing={2}>
                    {loanedLaptops.length === 0 ? (
                      <Grid size={12}>
                        <Box sx={{ textAlign: 'center', py: 4 }}>
                          <Typography variant="h4" sx={{ mb: 2, opacity: 0.5 }}>
                            ✅
                          </Typography>
                          <Typography variant="h6" sx={{ color: '#2c5082' }}>
                            No laptops currently on loan
                          </Typography>
                        </Box>
                      </Grid>
                    ) : (
                      loanedLaptops.map((laptop) => (
                        <Grid size={{ xs: 12, sm: 6, md: 4 }} key={laptop.id}>
                          <Card
                            onClick={() => handleReturnLaptop(laptop)}
                            sx={{
                              cursor: 'pointer',
                              transition: 'all 0.3s ease',
                              border: '2px solid #fd7e14',
                              borderRadius: 3,
                              p: 2,
                              '&:hover': {
                                transform: 'translateY(-3px)',
                                boxShadow: '0 10px 25px rgba(0, 0, 0, 0.1)',
                              },
                            }}
                          >
                            <Typography variant="h6" sx={{ color: '#1e3a5f', fontWeight: 700, mb: 1 }}>
                              PC# {laptop.pc_number}
                            </Typography>
                            <Chip
                              label="On Loan"
                              sx={{ 
                                backgroundColor: '#fd7e14', 
                                color: 'white', 
                                mb: 1 
                              }}
                              size="small"
                            />
                            <Typography variant="body2" sx={{ color: '#1e3a5f', fontWeight: 600, mb: 0.5 }}>
                              Student: {laptop.student_name || laptop.student_id}
                            </Typography>
                            <Typography variant="body2" sx={{ color: '#2c5082', fontStyle: 'italic' }}>
                              Since: {formatDateTime(laptop.checkout_time || '')}
                            </Typography>
                          </Card>
                        </Grid>
                      ))
                    )}
                  </Grid>
                </TabPanel>
              </>
            )}

            {/* Footer */}
            <Box sx={{ textAlign: 'center', p: 3, borderTop: '1px solid #e9ecef' }}>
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
            </Box>
          </CardContent>
        </Card>
      </Container>

      {/* Checkout Dialog */}
      <Dialog open={checkoutDialogOpen} onClose={() => setCheckoutDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Check Out Laptop</DialogTitle>
        <DialogContent>
          <Box sx={{ mb: 2 }}>
            <Typography variant="body1" sx={{ mb: 1 }}>
              <strong>Selected Laptop:</strong> PC# {selectedLaptop?.pc_number}
            </Typography>
          </Box>
          <TextField
            fullWidth
            label="Student ID"
            value={studentId}
            onChange={handleStudentIdChange}
            placeholder="Enter 10-digit Student ID"
            inputProps={{ maxLength: 10 }}
            sx={{ mb: 2 }}
          />
          {studentValidated && studentName && (
            <TextField
              fullWidth
              label="Student Name"
              value={studentName}
              InputProps={{ readOnly: true }}
              sx={{ mb: 2 }}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCheckoutDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={confirmCheckout}
            variant="contained"
            disabled={!studentValidated || checkoutLoading}
            startIcon={checkoutLoading ? <CircularProgress size={20} /> : null}
          >
            {checkoutLoading ? 'Processing...' : 'Confirm Checkout'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Return Dialog */}
      <Dialog open={returnDialogOpen} onClose={() => setReturnDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Return Laptop</DialogTitle>
        <DialogContent>
          <Box sx={{ mb: 2 }}>
            <Typography variant="body1" sx={{ mb: 1 }}>
              <strong>Returning Laptop:</strong> PC# {selectedLaptop?.pc_number}
            </Typography>
            <Typography variant="body1" sx={{ mb: 1 }}>
              <strong>Student:</strong> {selectedLaptop?.student_name || selectedLaptop?.student_id}
            </Typography>
            <Typography variant="body1" sx={{ mb: 2 }}>
              <strong>Student ID:</strong> {selectedLaptop?.student_id}
            </Typography>
          </Box>
          <TextField
            fullWidth
            label="Notes (optional)"
            value={returnNotes}
            onChange={(e) => setReturnNotes(e.target.value)}
            placeholder="Any issues or observations about the laptop condition..."
            multiline
            rows={3}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReturnDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={confirmReturn}
            variant="contained"
            disabled={returnLoading}
            startIcon={returnLoading ? <CircularProgress size={20} /> : null}
          >
            {returnLoading ? 'Processing...' : 'Confirm Return'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
