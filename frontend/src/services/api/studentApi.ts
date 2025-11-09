// Student API Service - Wraps admin_service.py student-related functions
import { BaseApiService } from './baseApi';
import type {
  StudentLoginData,
  StudentLoginResponse,
  BookingData,
} from '@/types/student';

export class StudentApiService extends BaseApiService {
  /**
   * Validate student credentials - calls admin_service.py fetch_student_email()
   * Payload expects: { student_id: string }
   */
  async validateStudent(studentId: string): Promise<StudentLoginResponse> {
    return this.callPythonService<StudentLoginResponse>('fetch_student_email', {
      student_id: studentId,
    });
  }

  /**
   * Get student name
   */
  async getStudentName(studentId: string): Promise<{ student_name: string }> {
    return this.callPythonService('fetch_student_name', {
      student_id: studentId,
    });
  }

  /**
   * Create a tutor booking
   */
  async createBooking(bookingData: BookingData): Promise<any> {
    return this.callPythonService('create_booking', bookingData);
  }

  /**
   * Get student's bookings
   */
  async getStudentBookings(studentEmplid: string, term?: string, statusFilter: string = 'all'): Promise<any[]> {
    const response = await this.callPythonService<any>('get_student_bookings', {
      student_emplid: studentEmplid,
      term,
      status: statusFilter,
    });
    return response.data || response || [];
  }

  /**
   * Cancel a tutor session - calls tutor_scheduling.py cancel_tutor_session()
   */
  async cancelBooking(bookingId: string, cancelledBy: string, cancelReason?: string): Promise<any> {
    return this.callPythonService('cancel_tutor_session', {
      booking_id: bookingId,
      cancelled_by: cancelledBy,
      cancel_reason: cancelReason || '',
    });
  }

  /**
   * Get available tutors with availability - calls admin_service.py get_all_tutors_with_availability()
   */
  async getAvailableTutors(term?: string): Promise<any[]> {
    const response = await this.callPythonService<any>('get_all_tutors_with_availability', { 
      term 
    });
    return response.data || response || [];
  }

  /**
   * Get available time slots for a tutor - calls admin_service.py get_available_time_slots()
   */
  async getAvailableTimeSlots(
    tutorEmplid: string,
    sessionDate: string,
    duration: number = 60,
    term?: string
  ): Promise<any[]> {
    const response = await this.callPythonService<any>('get_available_time_slots', {
      tutor_emplid: tutorEmplid,
      session_date: sessionDate,
      duration,
      term,
    });
    
    console.log('🕐 Time slots response:', response);
    const slots = response.data || response || [];
    console.log('🕐 Extracted slots:', slots);
    return slots;
  }

  /**
   * Book a tutor session - calls admin_service.py book_tutor_session()
   */
  async bookSession(bookingData: BookingData): Promise<any> {
    return this.callPythonService('book_tutor_session', bookingData);
  }
}

export const studentApi = new StudentApiService();

