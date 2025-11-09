// Student-related types

export interface StudentLoginData {
  student_id: string;
  email: string;
}

export interface StudentLoginResponse {
  status: 'success' | 'error';
  message?: string;
  student_name?: string;
  student_email?: string;
  student_emplid?: string;
}

export interface BookingData {
  tutor_emplid: string;
  student_emplid: string;
  session_date: string;
  start_time: string;
  duration: number;
  subject: string;
  topic: string;
  student_notes?: string;
  term: string;
}

