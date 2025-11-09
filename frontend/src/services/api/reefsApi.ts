// REEFSCenter API Service - Wraps REEFSCenter Flask app functions
import { BaseApiService } from './baseApi';

export interface FeedbackSubmission {
  score: number;
  device_id?: string;
}

export interface FeedbackResponse {
  status: 'success' | 'error';
  rating?: {
    value: number;
    label: string;
    image: string;
  };
  message?: string;
}

export interface AttendanceSubmission {
  student_id: string;
  device_id?: string;
  visit_reasons: string[];
}

export interface AttendanceResponse {
  status: 'success' | 'error';
  message?: string;
  student_id?: string;
}

export interface Laptop {
  id: string;
  pc_number: string;
  status: 'available' | 'loaned';
  student_id?: string;
  student_name?: string;
  checkout_time?: string;
}

export interface LaptopsResponse {
  status: 'success' | 'error';
  laptops?: Laptop[];
  message?: string;
}

export interface LaptopCheckout {
  laptop_id: string;
  student_id: string;
  device_id?: string;
}

export interface LaptopReturn {
  laptop_id: string;
  device_id?: string;
  notes?: string;
}

export interface StudentValidation {
  status: 'success' | 'error';
  valid?: boolean;
  student_name?: string;
  message?: string;
}

export class ReefsApiService extends BaseApiService {
  constructor() {
    super();
  }

  // Feedback submission
  async submitFeedback(data: FeedbackSubmission): Promise<FeedbackResponse> {
    return this.callPythonService('submit_feedback', data);
  }

  // Attendance submission
  async submitAttendance(data: AttendanceSubmission): Promise<AttendanceResponse> {
    return this.callPythonService('submit_attendance', data);
  }

  // Get laptops
  async getLaptops(): Promise<LaptopsResponse> {
    return this.callPythonService('get_laptops', {});
  }

  // Checkout laptop
  async checkoutLaptop(data: LaptopCheckout): Promise<AttendanceResponse> {
    return this.callPythonService('checkout_laptop', data);
  }

  // Return laptop
  async returnLaptop(data: LaptopReturn): Promise<AttendanceResponse> {
    return this.callPythonService('return_laptop', data);
  }

  // Validate student ID
  async validateStudent(studentId: string): Promise<StudentValidation> {
    return this.callPythonService('validate_student_id', { student_id: studentId });
  }
}

export const reefsApi = new ReefsApiService();
