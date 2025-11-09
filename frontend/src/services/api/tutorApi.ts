// Tutor API Service - Wraps tutor_service.py functions
import { BaseApiService } from './baseApi';
import type {
  TutorLoginData,
  TutorLoginResponse,
  TutoringSessionData,
  ClassCode,
  TutorBooking,
} from '@/types/tutor';

export class TutorApiService extends BaseApiService {
  /**
   * Tutor login - calls tutor_service.py login() → Azure Function action: 'tutor_login'
   */
  async login(credentials: TutorLoginData): Promise<TutorLoginResponse> {
    // Hash password to match Python service expectation for SHA-256 passwords
    const password_hash = await this.hashPassword(credentials.password);
    const response = await this.callPythonService<any>('tutor_login', {
      email: credentials.email,
      password_hash: password_hash,
      password: credentials.password, // Send plain password for bcrypt verification
    });

    // Flatten the response - tutor info is nested in a 'tutor' object
    if (response.status === 'success' && response.tutor) {
      return {
        status: response.status,
        message: response.message,
        tutor_name: response.tutor.name,
        tutor_email: response.tutor.email,
        tutor_emplid: response.tutor.emplid,
        tutor_id: response.tutor.tutor_id,
        current_term: response.current_term,
        is_temporary_password: response.tutor.is_temporary_password,
        password_migration_required: response.tutor.password_migration_required,
      };
    }

    // If response has an error status, throw an error with the message
    if (response.status === 'error') {
      throw new Error(response.message || 'Invalid login credentials. Please check your email and password.');
    }

    return response;
  }

  /**
   * Hash password using SHA-256 (matches Python tutor_service.py)
   */
  private async hashPassword(password: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
  }

  /**
   * Log tutoring session - calls tutor_service.py or admin_service.py log_tutoring_interaction()
   */
  async logSession(sessionData: TutoringSessionData): Promise<any> {
    return this.callPythonService('log_tutoring_interaction', {
      emplid: sessionData.emplid,
      student_id: sessionData.student_id,
      class_code: sessionData.class_code,
      session_topic: sessionData.session_topic,
      modality: sessionData.modality,
      notes: sessionData.notes || '',
    });
  }

  /**
   * Get tutor's assigned class codes - calls admin_service.py get_tutor_class_codes()
   * Payload expects: { emplid: string, term?: string }
   */
  async getTutorClassCodes(tutorEmplid: string): Promise<ClassCode[]> {
    console.log('🔍 Getting class codes for tutor:', tutorEmplid);
    const response = await this.callPythonService<any>('get_tutor_class_codes', {
      emplid: tutorEmplid,
    });
    console.log('📚 Class codes response:', response);
    
    // Response structure: { status: 'success', data: [{id, code}], term: string }
    if (response.status === 'success' && response.data) {
      console.log('✅ Returning class codes from response.data:', response.data);
      return response.data;
    }
    
    const fallback = response.class_codes || response.data || response || [];
    console.log('⚠️ Using fallback class codes:', fallback);
    return fallback;
  }

  /**
   * Get tutor's bookings - calls tutor_scheduling.py get_tutor_bookings()
   */
  async getTutorBookings(tutorEmplid: string, term?: string, statusFilter: string = 'all'): Promise<any[]> {
    const response = await this.callPythonService<any>('get_tutor_bookings', {
      tutor_emplid: tutorEmplid,
      term,
      status: statusFilter,
    });
    return response.data || response || [];
  }

  /**
   * Update session status and add tutor notes - calls tutor_scheduling.py update_session_status()
   */
  async updateSessionStatus(
    bookingId: string,
    status: string,
    tutorNotes: string = '',
    modifiedBy: string = 'Tutor'
  ): Promise<any> {
    return this.callPythonService('update_session_status', {
      booking_id: bookingId,
      status,
      tutor_notes: tutorNotes,
      modified_by: modifiedBy,
    });
  }

  /**
   * Change tutor password
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<any> {
    const current_password_hash = await this.hashPassword(currentPassword);

    return this.callPythonService('tutor_change_password', {
      tutor_login_id: userId,
      current_password_hash,
      current_password: currentPassword, // Send plain password for bcrypt verification
      new_password: newPassword, // Send plain text for backend validation
    });
  }

  /**
   * Request password reset - sends reset email
   */
  async passwordResetRequest(email: string): Promise<any> {
    // Generate token client-side (matches Streamlit implementation)
    const token = this.generateSecureToken(32);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    return this.callPythonService('tutor_password_reset_request', {
      email,
      token,
      expires_at: expiresAt,
    });
  }

  /**
   * Generate secure token (similar to Python's secrets.token_urlsafe)
   */
  private generateSecureToken(length: number): string {
    const array = new Uint8Array(length);
    crypto.getRandomValues(array);
    return btoa(String.fromCharCode(...array))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }

  /**
   * Confirm password reset with token
   */
  async passwordResetConfirm(token: string, newPassword: string): Promise<any> {
    const new_password_hash = await this.hashPassword(newPassword);
    return this.callPythonService('tutor_password_reset_confirm', {
      token,
      new_password_hash,
    });
  }
}

export const tutorApi = new TutorApiService();

