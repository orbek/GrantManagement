'use client';

import { useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Alert,
  CircularProgress,
  Tooltip,
  Badge,
  styled,
} from '@mui/material';
import { Download as DownloadIcon } from '@mui/icons-material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { PickersDay, PickersDayProps } from '@mui/x-date-pickers/PickersDay';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';
import { isSameDay, parseISO } from 'date-fns';

interface EventDay {
  date: Date;
  events: Array<{
    id: string;
    title: string;
    type: string;
    time?: string;
    location?: string;
  }>;
}

const StyledBadge = styled(Badge)(({ theme }) => ({
  '& .MuiBadge-badge': {
    backgroundColor: '#f4c430',
    color: '#1e3a5f',
    fontWeight: 600,
    fontSize: '0.6rem',
    minWidth: '16px',
    height: '16px',
    padding: '0 4px',
  },
}));

export function EventAttendanceReport() {
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());

  // Get all events
  const { data: events = [], isLoading: eventsLoading } = useQuery({
    queryKey: ['adminEvents'],
    queryFn: () => adminApi.getEvents(),
  });

  // Get attendance for selected event
  const { data: attendanceData, isLoading: attendanceLoading } = useQuery({
    queryKey: ['eventAttendance', selectedEventId],
    queryFn: async () => {
      const rawAttendance = await adminApi.getEventAttendanceReport({ event_id: selectedEventId });

      if (!Array.isArray(rawAttendance) || rawAttendance.length === 0) {
        return rawAttendance;
      }

      // Enrich attendance data with student information
      const enrichedAttendance = await Promise.all(
        rawAttendance.map(async (record: any) => {
          const studentId = record.student_id || record.StudentID;

          if (!studentId) return record;

          try {
            // Fetch student name and email in parallel
            const [nameResponse, emailResponse] = await Promise.all([
              adminApi.fetchStudentName(studentId).catch(() => ({ student_name: null })),
              adminApi.fetchStudentEmail(studentId).catch(() => ({ student_email: null })),
            ]);

            return {
              ...record,
              student_name: nameResponse?.student_name || record.student_name || null,
              student_email: emailResponse?.student_email || record.student_email || null,
            };
          } catch (error) {
            console.error(`Error fetching info for student ${studentId}:`, error);
            return record;
          }
        })
      );

      return enrichedAttendance;
    },
    enabled: !!selectedEventId,
  });

  const attendance = Array.isArray(attendanceData) ? attendanceData : [];

  // Process events and group by date
  const eventsByDate: Map<string, EventDay> = new Map();

  events.forEach((event: any) => {
    let eventId, title, eventDate, eventType, eventTime, location;

    if (Array.isArray(event)) {
      [eventId, eventDate, eventType, title, , eventTime, location] = event;
    } else {
      eventId = event.Event_ID || event.EventID || event.event_id || event.id;
      title = event.title || event.Title || event.event_name || event.EventName || `Event ${eventId}`;
      eventDate = event.event_date || event.Date || event.EventDate;
      eventType = event.event_type || event.Type || event.EventType || 'Event';
      eventTime = event.event_time || event.Time || event.EventTime;
      location = event.location || event.Location;
    }

    if (eventDate && eventDate !== 'Unknown Date') {
      try {
        const date = parseISO(eventDate);
        const dateKey = date.toISOString().split('T')[0];

        if (!eventsByDate.has(dateKey)) {
          eventsByDate.set(dateKey, {
            date,
            events: [],
          });
        }

        eventsByDate.get(dateKey)!.events.push({
          id: String(eventId),
          title,
          type: eventType,
          time: eventTime,
          location,
        });
      } catch (e) {
        console.error('Error parsing date:', eventDate, e);
      }
    }
  });

  // Custom day component to highlight event dates
  function ServerDay(props: PickersDayProps & { eventDays?: EventDay[] }) {
    const { eventDays = [], day, outsideCurrentMonth, ...other } = props;

    const dayEvents = eventDays.find(eventDay => isSameDay(eventDay.date, day));
    const hasEvents = !!dayEvents && dayEvents.events.length > 0;

    if (hasEvents) {
      const tooltipContent = (
        <Box>
          {dayEvents.events.map((event, idx) => (
            <Box key={idx} sx={{ mb: idx < dayEvents.events.length - 1 ? 1 : 0 }}>
              <Typography variant="body2" fontWeight="bold">{event.title}</Typography>
              <Typography variant="caption">
                {event.type}
                {event.time && ` • ${event.time}`}
                {event.location && ` • ${event.location}`}
              </Typography>
            </Box>
          ))}
        </Box>
      );

      return (
        <Tooltip title={tooltipContent} arrow>
          <StyledBadge badgeContent={dayEvents.events.length} overlap="circular">
            <PickersDay
              {...other}
              outsideCurrentMonth={outsideCurrentMonth}
              day={day}
              sx={{
                backgroundColor: '#e3f2fd',
                fontWeight: 'bold',
                '&:hover': {
                  backgroundColor: '#bbdefb',
                },
                '&.Mui-selected': {
                  backgroundColor: '#1e3a5f !important',
                  color: '#fff',
                },
              }}
              onClick={() => {
                setSelectedDate(day);
                // If only one event on this day, auto-select it
                if (dayEvents.events.length === 1) {
                  setSelectedEventId(dayEvents.events[0].id);
                }
              }}
            />
          </StyledBadge>
        </Tooltip>
      );
    }

    return (
      <PickersDay
        {...other}
        outsideCurrentMonth={outsideCurrentMonth}
        day={day}
      />
    );
  }

  const eventDays = Array.from(eventsByDate.values());
  const selectedDateEvents = selectedDate
    ? eventsByDate.get(selectedDate.toISOString().split('T')[0])?.events || []
    : [];

  const columns: GridColDef[] = [
    {
      field: 'student_id',
      headerName: 'Student ID',
      width: 130,
    },
    {
      field: 'student_name',
      headerName: 'Student Name',
      width: 200,
      valueGetter: (value: any, row: any) => row.student_name || row.StudentName || 'N/A',
    },
    {
      field: 'student_email',
      headerName: 'Email',
      width: 250,
      valueGetter: (value: any, row: any) => row.student_email || row.email || row.StudentEmail || 'N/A',
    },
    {
      field: 'log_time',
      headerName: 'Check-in Time',
      width: 200,
      valueGetter: (value: any, row: any) => {
        const time = row.log_time || row.CheckInTime || row.check_in_time;
        if (!time) return 'N/A';
        try {
          return new Date(time).toLocaleString();
        } catch {
          return time;
        }
      },
    },
    {
      field: 'phone',
      headerName: 'Phone',
      width: 150,
      valueGetter: (value: any, row: any) => row.phone || 'N/A',
    },
    {
      field: 'attendance_id',
      headerName: 'Attendance ID',
      width: 130,
    },
  ];

  const handleDownloadCSV = () => {
    if (attendance.length === 0) return;

    const headers = columns.map(col => col.headerName).join(',');
    const rows = attendance.map((record: any) =>
      columns.map(col => {
        const value = record[col.field] || '';
        return typeof value === 'string' && value.includes(',') ? `"${value}"` : value;
      }).join(',')
    );

    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `event_attendance_${selectedEventId}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  return (
    <Box>
      <Typography
        variant="h4"
        component="h1"
        sx={{
          mb: 3,
          background: 'linear-gradient(45deg, #1e3a5f, #2c5082)',
          backgroundClip: 'text',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          fontWeight: 700,
        }}
      >
        🎉 Event Attendance Report
      </Typography>

      <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
        Select a date on the calendar to view events and their attendance records
      </Typography>

      {/* Calendar */}
      <Paper sx={{ p: 3, mb: 3 }}>
        {eventsLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6">📅 Event Calendar</Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Button
                  variant="outlined"
                  size="small"
                  onClick={() => setSelectedYear(selectedYear - 1)}
                >
                  ← {selectedYear - 1}
                </Button>
                <Typography variant="h6" sx={{ minWidth: 80, textAlign: 'center' }}>
                  {selectedYear}
                </Typography>
                <Button
                  variant="outlined"
                  size="small"
                  onClick={() => setSelectedYear(selectedYear + 1)}
                >
                  {selectedYear + 1} →
                </Button>
              </Box>
            </Box>
            <Alert severity="info" sx={{ mb: 2 }}>
              Dates with events are highlighted in blue with a badge showing the number of events.
              Hover over highlighted dates to see event details, click to view attendance.
            </Alert>
            <LocalizationProvider dateAdapter={AdapterDateFns} key={selectedYear}>
              <Box sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: 2,
                width: '100%',
              }}>
                {Array.from({ length: 12 }, (_, i) => {
                  const monthDate = new Date(selectedYear, i, 1);
                  return (
                    <Box key={`${selectedYear}-${i}`} sx={{
                      border: '1px solid #e0e0e0',
                      borderRadius: 2,
                      overflow: 'hidden',
                    }}>
                      <DateCalendar
                        key={`calendar-${selectedYear}-${i}`}
                        referenceDate={monthDate}
                        views={['day']}
                        readOnly
                        slots={{
                          day: ServerDay,
                        }}
                        slotProps={{
                          day: {
                            eventDays,
                          } as any,
                        }}
                        sx={{
                          width: '100%',
                          '& .MuiPickersCalendarHeader-root': {
                            paddingLeft: 1,
                            paddingRight: 1,
                          },
                          '& .MuiPickersCalendarHeader-switchViewButton': {
                            display: 'none',
                          },
                          '& .MuiPickersArrowSwitcher-root': {
                            display: 'none',
                          },
                          '& .MuiDayCalendar-header': {
                            justifyContent: 'space-around',
                          },
                          '& .MuiPickersDay-root': {
                            fontSize: '0.75rem',
                          },
                          '& .MuiPickersCalendarHeader-label': {
                            fontSize: '0.9rem',
                          },
                        }}
                        showDaysOutsideCurrentMonth={false}
                      />
                    </Box>
                  );
                })}
              </Box>
            </LocalizationProvider>
          </>
        )}
      </Paper>

      {/* Events on Selected Date */}
      {selectedDate && selectedDateEvents.length > 0 && (
        <Paper sx={{ p: 3, mb: 3 }}>
          <Typography variant="h6" gutterBottom>
            Events on {selectedDate.toLocaleDateString()}
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {selectedDateEvents.map((event) => (
              <Paper
                key={event.id}
                elevation={selectedEventId === event.id ? 8 : 2}
                sx={{
                  p: 2,
                  cursor: 'pointer',
                  border: selectedEventId === event.id ? '2px solid #1e3a5f' : '1px solid #e0e0e0',
                  transition: 'all 0.2s',
                  '&:hover': {
                    elevation: 4,
                    borderColor: '#1e3a5f',
                  },
                }}
                onClick={() => setSelectedEventId(event.id)}
              >
                <Typography variant="h6" color="primary">{event.title}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {event.type}
                  {event.time && ` • ${event.time}`}
                  {event.location && ` • ${event.location}`}
                </Typography>
                {selectedEventId === event.id && (
                  <Typography variant="caption" color="primary" sx={{ mt: 1, display: 'block' }}>
                    ✓ Selected - Viewing attendance below
                  </Typography>
                )}
              </Paper>
            ))}
          </Box>
        </Paper>
      )}

      {/* Loading State */}
      {attendanceLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      )}

      {/* Attendance Records */}
      {!attendanceLoading && selectedEventId && attendance.length > 0 && (
        <>
          {/* Summary */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Box>
                <Typography variant="h6" gutterBottom>📊 Attendance Summary</Typography>
                <Typography variant="h3" color="primary">
                  {attendance.length}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Total Attendees
                </Typography>
              </Box>
              <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                onClick={handleDownloadCSV}
              >
                📥 Download Report
              </Button>
            </Box>
          </Paper>

          {/* Attendance Records */}
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>📋 Attendance Records</Typography>
            <DataGrid
              rows={attendance.map((record: any, index: number) => ({
                id: record.AttendanceID || record.attendance_id || index,
                ...record,
              }))}
              columns={columns}
              pageSizeOptions={[10, 25, 50, 100]}
              initialState={{
                pagination: { paginationModel: { pageSize: 25 } },
              }}
              sx={{ height: 600 }}
            />
          </Paper>
        </>
      )}

      {!attendanceLoading && selectedEventId && attendance.length === 0 && (
        <Alert severity="warning">
          📝 No attendance records found for this event.
        </Alert>
      )}

      {!selectedDate && (
        <Alert severity="info">
          📅 Please select a date on the calendar to view events and their attendance records.
        </Alert>
      )}
    </Box>
  );
}
