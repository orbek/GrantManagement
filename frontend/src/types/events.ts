// Events-related types

export interface Event {
  Event_ID: number;
  EventName: string;
  EventDescription?: string;
  EventType?: string;
  EventDate: string;
  EventTime?: string;
  Location?: string;
}

export interface AttendanceData {
  event_id: number;
  student_id: string;
}

export interface OutreachAttendanceData {
  event_id: number;
  student_name: string;
  phone: string;
  email: string;
  interested_major: string;
}

export interface AttendanceResponse {
  status: 'success' | 'error';
  message?: string;
  student_name?: string;
}

