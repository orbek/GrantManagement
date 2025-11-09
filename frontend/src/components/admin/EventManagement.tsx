'use client';

import { useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  CircularProgress,
  Grid,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Add as AddIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { DataGrid, GridRenderCellParams } from '@mui/x-data-grid';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';
import type { Event } from '@/services/api/adminApi';
import { MenuItem } from '@mui/material';

export function EventManagement() {
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const queryClient = useQueryClient();

  // Get events
  const { data: events = [], isLoading, refetch } = useQuery({
    queryKey: ['adminEvents'],
    queryFn: () => adminApi.getEvents(),
  });

  // Get event types for dropdown
  const { data: eventTypes = {} } = useQuery({
    queryKey: ['eventTypes'],
    queryFn: () => adminApi.getEventTypes(),
  });

  // Update event mutation
  const updateEventMutation = useMutation({
    mutationFn: (eventData: Partial<Event>) => adminApi.updateEvent(eventData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminEvents'] });
      setEditDialogOpen(false);
      setSelectedEvent(null);
      setSuccess('Event updated successfully!');
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to update event');
    },
  });

  // Delete event mutation
  const deleteEventMutation = useMutation({
    mutationFn: (eventId: string) => adminApi.deleteEvent(eventId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminEvents'] });
      setDeleteDialogOpen(false);
      setSelectedEvent(null);
      setSuccess('Event deleted successfully!');
    },
    onError: (error) => {
      const errorMessage = error instanceof Error ? error.message : 'Failed to delete event';

      // Check if it's a foreign key constraint error (event has attendance records)
      if (errorMessage.includes('REFERENCE constraint') ||
          errorMessage.includes('FK__Event_Att') ||
          errorMessage.includes('Event_Attendance')) {
        setError('❌ Cannot delete this event because it has registered attendance records. Please delete all attendance records for this event first, or contact an administrator.');
      } else {
        setError(errorMessage);
      }
      setDeleteDialogOpen(false);
    },
  });

  // Add event mutation
  const addEventMutation = useMutation({
    mutationFn: (eventData: Partial<Event>) => adminApi.addEvent(eventData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminEvents'] });
      setEditDialogOpen(false);
      setSelectedEvent(null);
      setSuccess('Event added successfully!');
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to add event');
    },
  });

  const handleEditEvent = (event: Event) => {
    setSelectedEvent(event);
    setEditDialogOpen(true);
  };

  const handleDeleteEvent = (event: Event) => {
    setSelectedEvent(event);
    setDeleteDialogOpen(true);
  };

  const handleSaveEvent = (eventData: Partial<Event>) => {
    const eventId = selectedEvent ? ((selectedEvent as any).event_id || selectedEvent.id) : null;

    if (eventId) {
      updateEventMutation.mutate({ ...eventData, event_id: eventId });
    } else {
      addEventMutation.mutate(eventData);
    }
  };

  const handleConfirmDelete = () => {
    if (selectedEvent) {
      const eventId = (selectedEvent as any).event_id || selectedEvent.id;
      if (eventId) {
        deleteEventMutation.mutate(eventId);
      } else {
        setError('Cannot delete event: missing event ID');
        setDeleteDialogOpen(false);
      }
    }
  };

  const getEventTypeColor = (eventType: string) => {
    switch (eventType?.toLowerCase()) {
      case 'workshop': return 'primary';
      case 'seminar': return 'secondary';
      case 'conference': return 'success';
      case 'meeting': return 'info';
      default: return 'default';
    }
  };

  // Filter events by date range
  const filteredEvents = Array.isArray(events) ? events.filter((event: any) => {
    const eventDate = Array.isArray(event) ? event[1] : (event.event_date || event.Date || '');
    if (!startDate && !endDate) return true;
    if (startDate && !endDate) return eventDate >= startDate;
    if (!startDate && endDate) return eventDate <= endDate;
    return eventDate >= startDate && eventDate <= endDate;
  }) : [];

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography
          variant="h4"
          component="h1"
          sx={{
            background: 'linear-gradient(45deg, #1e3a5f, #2c5082)',
            backgroundClip: 'text',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            fontWeight: 700,
          }}
        >
          📅 Event Management
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => refetch()}
            disabled={isLoading}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => {
              setSelectedEvent({
                id: '',
                title: '',
                event_date: '',
                event_type: '',
              } as Event);
              setEditDialogOpen(true);
            }}
          >
            Add Event
          </Button>
        </Box>
      </Box>

      {/* Alerts */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess(null)}>
          {success}
        </Alert>
      )}

      {/* Date Range Filter */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              label="Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              label="End Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <Button
              variant="outlined"
              fullWidth
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
            >
              Clear Filters
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* Events Table */}
      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : !filteredEvents || filteredEvents.length === 0 ? (
        <Alert severity="info">
          No events found. Click "Add Event" to create a new event.
        </Alert>
      ) : (
        <Paper sx={{ height: 600, width: '100%' }}>
          <DataGrid
            rows={filteredEvents.map((event: any, index: number) => {
              // Handle both array and object formats
              let eventId, title, eventDate, eventTime, eventType, presenter, location, eventTypeId;
              if (Array.isArray(event)) {
                // Array format: [Event_ID, Date, EventTypeName, Title, Presenter, Time, EventLocation, EventTypeID]
                [eventId, eventDate, eventType, title, presenter, eventTime, location, eventTypeId] = event;
              } else {
                eventId = event.id || event.Event_ID || event.EventID || event.event_id;
                title = event.title || event.Title || event.event_name || event.EventName || 'Untitled Event';
                eventDate = event.event_date || event.Date || event.EventDate || 'N/A';
                eventTime = event.event_time || event.Time || event.EventTime || 'N/A';
                eventType = event.event_type || event.Type || event.EventType || 'N/A';
                eventTypeId = event.event_type_id || event.EventTypeID;
                presenter = event.presenter || event.Presenter || 'N/A';
                location = event.location || event.Location || 'N/A';
              }

              return {
                id: String(eventId || `temp-${index}`),
                event_id: eventId,
                event_type_id: eventTypeId,
                title,
                eventDate,
                eventTime,
                eventType,
                presenter,
                location,
                rawEvent: event,
              };
            })}
            columns={[
              { field: 'title', headerName: 'Title', width: 250, filterable: true },
              { field: 'eventDate', headerName: 'Date', width: 130, filterable: true },
              { field: 'eventTime', headerName: 'Time', width: 100, filterable: true },
              {
                field: 'eventType',
                headerName: 'Type',
                width: 130,
                filterable: true,
                renderCell: (params: GridRenderCellParams) => (
                  <Chip
                    label={params.value}
                    color={getEventTypeColor(params.value) as any}
                    size="small"
                  />
                ),
              },
              { field: 'presenter', headerName: 'Presenter', width: 180, filterable: true },
              { field: 'location', headerName: 'Location', width: 150, filterable: true },
              {
                field: 'actions',
                headerName: 'Actions',
                width: 120,
                sortable: false,
                filterable: false,
                renderCell: (params: GridRenderCellParams) => (
                  <Box>
                    <IconButton
                      size="small"
                      onClick={() => handleEditEvent(params.row)}
                      color="primary"
                    >
                      <EditIcon />
                    </IconButton>
                    <IconButton
                      size="small"
                      onClick={() => handleDeleteEvent(params.row)}
                      color="error"
                    >
                      <DeleteIcon />
                    </IconButton>
                  </Box>
                ),
              },
            ]}
            checkboxSelection
            pageSizeOptions={[10, 25, 50, 100]}
            initialState={{
              pagination: { paginationModel: { pageSize: 25 } },
            }}
            sx={{
              '& .MuiDataGrid-cell:focus': { outline: 'none' },
              '& .MuiDataGrid-row:hover': { backgroundColor: 'action.hover' },
            }}
          />
        </Paper>
      )}

      {/* Edit Event Dialog */}
      <Dialog open={editDialogOpen} onClose={() => setEditDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          {(selectedEvent && ((selectedEvent as any).event_id || selectedEvent.id)) ? 'Edit Event' : 'Add New Event'}
        </DialogTitle>
        <DialogContent>
          <EventEditForm
            event={selectedEvent}
            eventTypes={eventTypes}
            onSave={handleSaveEvent}
            onCancel={() => setEditDialogOpen(false)}
            loading={updateEventMutation.isPending || addEventMutation.isPending}
          />
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete event "{selectedEvent?.title}"? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleConfirmDelete}
            color="error"
            variant="contained"
            disabled={deleteEventMutation.isPending}
          >
            {deleteEventMutation.isPending ? <CircularProgress size={20} /> : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

// Event Edit Form Component
interface EventEditFormProps {
  event: Event | null;
  eventTypes: Record<string, string>;
  onSave: (eventData: Partial<Event>) => void;
  onCancel: () => void;
  loading: boolean;
}

function EventEditForm({ event, eventTypes, onSave, onCancel, loading }: EventEditFormProps) {
  const [formData, setFormData] = useState({
    title: event?.title || '',
    event_date: event?.event_date || '',
    event_type_id: (event as any)?.event_type_id || '',
    presenter: (event as any)?.presenter || '',
    event_time: (event as any)?.event_time || '',
    location: event?.location || '',
    description: event?.description || '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ pt: 1 }}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            label="Event Title"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            required
            disabled={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            label="Event Date"
            type="date"
            value={formData.event_date}
            onChange={(e) => setFormData({ ...formData, event_date: e.target.value })}
            required
            disabled={loading}
            InputLabelProps={{ shrink: true }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            select
            label="Event Type"
            value={formData.event_type_id}
            onChange={(e) => setFormData({ ...formData, event_type_id: e.target.value })}
            required
            disabled={loading}
          >
            <MenuItem value="">
              <em>Select Event Type</em>
            </MenuItem>
            {Object.entries(eventTypes).map(([id, name]) => (
              <MenuItem key={id} value={id}>
                {name}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            label="Presenter"
            value={formData.presenter}
            onChange={(e) => setFormData({ ...formData, presenter: e.target.value })}
            disabled={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            label="Event Time"
            type="time"
            value={formData.event_time}
            onChange={(e) => setFormData({ ...formData, event_time: e.target.value })}
            disabled={loading}
            InputLabelProps={{ shrink: true }}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            label="Location"
            value={formData.location}
            onChange={(e) => setFormData({ ...formData, location: e.target.value })}
            disabled={loading}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            label="Description"
            multiline
            rows={3}
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            disabled={loading}
          />
        </Grid>
      </Grid>
      <DialogActions sx={{ mt: 3 }}>
        <Button onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={loading || !formData.title || !formData.event_date || !formData.event_type_id}
        >
          {loading ? <CircularProgress size={20} /> : 'Save'}
        </Button>
      </DialogActions>
    </Box>
  );
}
