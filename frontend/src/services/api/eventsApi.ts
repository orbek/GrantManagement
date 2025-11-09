// Events API Service - Wraps admin_service.py event-related functions
import { BaseApiService } from './baseApi';
import type {
  Event,
  AttendanceData,
  OutreachAttendanceData,
  AttendanceResponse,
} from '@/types/events';

export class EventsApiService extends BaseApiService {
  /**
   * Get events by date - calls admin_service.py get_events_by_date()
   * Payload expects: { date: ISO string }
   */
  async getEventsByDate(date: Date): Promise<Event[]> {
    const dateStr = date.toISOString().split('T')[0]; // Format: YYYY-MM-DD
    const response = await this.callPythonService<any>('get_events_by_date', {
      date: dateStr,
    });
    return response.events || response || [];
  }

  /**
   * Register event attendance - calls admin_service.py register_event_attendance()
   */
  async registerAttendance(attendanceData: AttendanceData): Promise<AttendanceResponse> {
    return this.callPythonService<AttendanceResponse>('register_event_attendance', {
      event_id: attendanceData.event_id,
      student_id: attendanceData.student_id,
    });
  }

  /**
   * Register outreach attendance - for non-students
   */
  async registerOutreachAttendance(
    attendanceData: OutreachAttendanceData
  ): Promise<AttendanceResponse> {
    return this.callPythonService<AttendanceResponse>('register_outreach_attendance', {
      event_id: attendanceData.event_id,
      student_name: attendanceData.student_name,
      phone: attendanceData.phone,
      email: attendanceData.email,
      interested_major: attendanceData.interested_major,
    });
  }

  /**
   * Get event attendance list
   */
  async getEventAttendance(eventId: number): Promise<any[]> {
    const response = await this.callPythonService<any>('get_event_attendance', {
      event_id: eventId,
    });
    return response.attendance || response || [];
  }

  /**
   * Get all events
   */
  async getAllEvents(): Promise<Event[]> {
    const response = await this.callPythonService<any>('list_events', {});
    return response.events || response || [];
  }
}

export const eventsApi = new EventsApiService();

