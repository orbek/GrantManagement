// Tutor-related types
// Updated: November 2024

export interface TutorLoginData {
  email: string;
  password: string;
}

export interface TutorLoginResponse {
  status: 'success' | 'error';
  message?: string;
  tutor_name?: string;
  tutor_email?: string;
  tutor_emplid?: string;
  tutor_id?: string;
  current_term?: string;
  is_temporary_password?: boolean;
  password_migration_required?: boolean;
  session_token?: string;
  session_expires_at?: string;
}

export interface TutoringSessionData {
  emplid: string;
  student_id: string;
  class_code: string;
  session_topic: string;
  modality: 'In-Person' | 'Virtual' | 'Hybrid';
  notes?: string;
}

export interface ClassCode {
  code: string;
  description?: string;
}

export interface TutorBooking {
  booking_id: string;
  student_id: string;
  student_name?: string;
  date: string;
  time: string;
  class_code: string;
  status: string;
}

