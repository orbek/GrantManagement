// Admin API Service - Wraps admin_service.py functions
import { BaseApiService } from './baseApi';

export interface AdminLoginData {
  email: string;
  password: string;
}

export interface AdminLoginResponse {
  status: 'success' | 'error';
  message?: string;
  user_id?: string;
  email?: string;
  full_name?: string;
  is_temporary_password?: boolean;
  password_migration_required?: boolean;
  session_token?: string;
  session_expires_at?: string;
  permissions?: Array<{
    role_name: string;
    page_name: string;
    page_title: string;
    description: string;
  }>;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role?: string; // Legacy field for compatibility
  roles?: Role[]; // Array of roles from database
  status: 'active' | 'inactive';
  last_login?: string;
  created_at?: string;
}

export interface Role {
  role_id: number;
  role_name: string;
  description?: string;
  created_at?: string;
}

export interface PagePermission {
  permission_id: number;
  page_name: string;
  page_title: string;
  description?: string;
  created_at?: string;
}

export interface Tutor {
  id: string;
  emplid: string;
  name: string;
  email: string;
  status: 'active' | 'inactive';
  term?: string;
  class_codes?: string[];
}

export interface Event {
  id: string;
  event_id?: string;
  title: string;
  description?: string;
  event_date: string;
  event_type: string;
  location?: string;
  max_attendance?: number;
  current_attendance?: number;
}

export interface ClassCode {
  id: string;
  code: string;
  description?: string;
  term?: string;
  is_active: boolean;
}

export interface ReportFilters {
  start_date?: string;
  end_date?: string;
  term?: string;
  tutor_emplid?: string;
  student_emplid?: string;
  event_id?: string;
  status?: string;
}

export interface TutoringSession {
  id: string;
  tutor_emplid: string;
  tutor_name: string;
  student_emplid: string;
  student_name: string;
  session_date: string;
  start_time: string;
  duration: number;
  subject: string;
  topic: string;
  status: string;
  student_notes?: string;
  tutor_notes?: string;
  booking_date: string;
}

export interface EventAttendance {
  id: string;
  event_id: string;
  event_title: string;
  student_id: string;
  student_name: string;
  attendance_date: string;
  check_in_time: string;
}

export interface REEFSAttendance {
  id: string;
  student_id: string;
  student_name: string;
  visit_date: string;
  visit_reasons: string[];
  location: string;
  device_id: string;
}

export interface SharkPALS {
  PALS_ID?: number;
  id?: string;
  EMPLID: string;
  Term: string;
  Category: string;
  CourseCode?: string;
  ClassReference?: string;
  FacultyName?: string;
  DateAssigned?: string;
  CreatedBy?: string;
  StudentName?: string;
}

export interface UndergraduateResearch {
  research_id?: number;
  student_id: string;
  student_name?: string;
  term: string;
  modality: string;
  project_title: string;
  status: string;
  assignment?: string;
  location: string;
  mentor_faculty: string;
  conference_attendance?: string[];
  date_assigned?: string;
  created_by?: string;
  updated_by?: string;
}

export interface SummerBridgeStudent {
  RecordID?: number;
  Year: number;
  GrantYear: number;
  StudentID: string;
  StudentName?: string;
  MathPreTestScore?: number;
  MathPostTestScore?: number;
  ChemistryPreTestScore?: number;
  ChemistryPostTestScore?: number;
  CARTScore?: number;
  CARTStatus?: string;
  MathACCScore?: number;
  MathACCStatus?: string;
  MathPERTScore?: number;
  MathPERTStatus?: string;
  FCLEStatus?: string;
  DateCreated?: string;
  Notes?: string;
}

export interface SummerBridgeAnalytics {
  year_summary: Array<{
    year: number;
    student_count: number;
    avg_math_pre_score: number;
    avg_math_post_score: number;
    avg_chem_pre_score: number;
    avg_chem_post_score: number;
    math_improvement: number;
    chem_improvement: number;
  }>;
  student_data: Array<{
    year: number;
    student_id: string;
    math_pre_score: number;
    math_post_score: number;
    chem_pre_score: number;
    chem_post_score: number;
  }>;
  overall_stats: {
    years_active: number;
    total_students: number;
    overall_math_improvement: number;
    overall_chem_improvement: number;
  };
}

export interface REEFSLaptop {
  id: string;
  pc_number: string;
  brand: string;
  model: string;
  serial_number: string;
  status: 'available' | 'checked_out' | 'maintenance' | 'retired';
  condition_notes?: string;
  checked_out_to?: string;
  checkout_date?: string;
  return_date?: string;
}

export class AdminApiService extends BaseApiService {
  /**
   * Calculate grant year start date (October 1) based on a reference date.
   * Grant year runs from October 1 to September 30.
   *
   * Examples:
   * - If reference date is 2025-10-06 (October), grant year start is 2025-10-01
   * - If reference date is 2025-09-15 (September), grant year start is 2024-10-01
   */
  private getFiscalYearStart(referenceDate: Date): string {
    const month = referenceDate.getMonth(); // 0-11 (0=Jan, 9=Oct)
    const year = referenceDate.getFullYear();

    if (month >= 9) { // October (9) to December (11)
      return `${year}-10-01`;
    } else { // January (0) to September (8)
      return `${year - 1}-10-01`;
    }
  }

  // Authentication
  async adminLogin(credentials: AdminLoginData): Promise<AdminLoginResponse> {
    // Hash password to match Python service expectation for SHA-256 passwords
    const password_hash = await this.hashPassword(credentials.password);
    const response = await this.callPythonService<AdminLoginResponse>('login', {
      email: credentials.email,
      password_hash: password_hash,
      password: credentials.password, // Send plain password for bcrypt verification
    });

    // If response has an error status, throw an error with the message
    if (response.status === 'error') {
      throw new Error(response.message || 'Invalid login credentials. Please check your email and password.');
    }

    return response;
  }

  /**
   * Hash password using SHA-256 (matches Python user_management.py)
   */
  private async hashPassword(password: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
  }

  // User Management
  async getUsers(): Promise<User[]> {
    const response = await this.callPythonService<any>('get_all_users', {});
    return response.users || response.data || response || [];
  }

  async updateUser(userId: string, userData: Partial<User>): Promise<any> {
    return this.callPythonService('update_user', {
      user_id: userId,
      ...userData
    });
  }

  async deleteUser(userId: string): Promise<any> {
    return this.callPythonService('delete_user', { user_id: userId });
  }

  async getRoles(): Promise<any[]> {
    const response = await this.callPythonService<any>('get_all_roles', {});
    return response.roles || response.data || response || [];
  }

  async updateUserRoles(userId: string, roleIds: number[], updatedBy: string): Promise<any> {
    return this.callPythonService('update_user_roles', {
      user_id: userId,
      role_ids: roleIds,
      updated_by: updatedBy
    });
  }

  async getAllPermissions(): Promise<any[]> {
    const response = await this.callPythonService<any>('get_all_permissions', {});
    return response.permissions || response.data || response || [];
  }

  async getRolePermissions(roleId: number): Promise<any[]> {
    const response = await this.callPythonService<any>('get_role_permissions', {
      role_id: roleId
    });
    return response.permissions || response.data || response || [];
  }

  async updateRolePermissions(roleId: number, permissionIds: number[], updatedBy: string): Promise<any> {
    return this.callPythonService('update_role_permissions', {
      role_id: roleId,
      permission_ids: permissionIds,
      updated_by: updatedBy
    });
  }

  // Tutor Management
  async getTutors(): Promise<Tutor[]> {
    const response = await this.callPythonService<any>('get_all_tutors', {});
    return response.data || response || [];
  }

  async addTutor(tutorData: Partial<Tutor>): Promise<any> {
    return this.callPythonService('add_tutor', tutorData);
  }

  async updateTutorStatus(tutorId: string, status: string): Promise<any> {
    return this.callPythonService('update_tutor_status', {
      tutor_id: tutorId,
      status
    });
  }

  async deleteTutor(tutorId: string): Promise<any> {
    return this.callPythonService('delete_tutor', { tutor_id: tutorId });
  }

  // Class Code Management
  async getClassCodes(): Promise<ClassCode[]> {
    const response = await this.callPythonService<any>('list_class_codes', {});
    return response.data || response || [];
  }

  async addClassCode(codeData: Partial<ClassCode>): Promise<any> {
    return this.callPythonService('add_class_code', codeData);
  }

  async deleteClassCode(codeId: string): Promise<any> {
    return this.callPythonService('delete_class_code', { code_id: codeId });
  }

  // Event Management
  async getEvents(): Promise<Event[]> {
    const response = await this.callPythonService<any>('list_events', {});
    return response.data || response || [];
  }

  async getEventTypes(): Promise<Record<string, string>> {
    const response = await this.callPythonService<any>('get_event_types', {});
    return response || {};
  }

  async getEventsByDate(date: string): Promise<Event[]> {
    const response = await this.callPythonService<any>('get_events_by_date', {
      target_date: date
    });
    return response.events || response.data || response || [];
  }

  async addEvent(eventData: Partial<Event>): Promise<any> {
    return this.callPythonService('add_event', eventData);
  }

  async updateEvent(eventData: Partial<Event>): Promise<any> {
    return this.callPythonService('edit_event', eventData);
  }

  async deleteEvent(eventId: string): Promise<any> {
    return this.callPythonService('delete_event', { event_id: eventId });
  }

  // Reports - Tutoring Sessions
  async getTutoringSessionReport(filters: ReportFilters): Promise<any> {
    return this.callPythonService('get_tutoring_sessions', filters);
  }

  async getAllSessions(filters: ReportFilters): Promise<TutoringSession[]> {
    const response = await this.callPythonService<any>('get_all_sessions', filters);
    return response.data || response || [];
  }

  async getSessionStatistics(term?: string): Promise<any> {
    return this.callPythonService('get_session_statistics', { term });
  }

  // Reports - Event Attendance
  async getEventAttendanceReport(filters: ReportFilters): Promise<any> {
    return this.callPythonService('get_event_attendance', {
      event_id: filters.event_id
    });
  }

  // Fetch student information
  async fetchStudentName(studentId: string): Promise<any> {
    return this.callPythonService('fetch_student_name', {
      student_id: studentId
    });
  }

  async fetchStudentEmail(studentId: string): Promise<any> {
    return this.callPythonService('fetch_student_email', {
      student_id: studentId
    });
  }

  // Reports - REEFS Attendance
  async getREEFSAttendanceReport(filters: ReportFilters): Promise<REEFSAttendance[]> {
    const response = await this.callPythonService<any>('get_reefs_attendance', filters);
    return response.data || response || [];
  }

  async getREEFSAttendanceSummary(filters: ReportFilters): Promise<any> {
    return this.callPythonService('get_reefs_attendance_summary', filters);
  }

  // Reports - BS Requirements
  async checkBSRequirements(emplidList: string[], customRequirements?: any): Promise<any> {
    const payload: any = {
      emplid_list: emplidList
    };

    if (customRequirements) {
      payload.requirements = customRequirements;
    }

    return this.callPythonService('check_bs_requirements', payload);
  }

  // Reports - Advisement Interaction
  async getAdvisementInteractionReport(filters: ReportFilters): Promise<any> {
    return this.callPythonService('get_advisement_interaction_report', filters);
  }

  async addAdvisementInteraction(interactionData: any): Promise<any> {
    return this.callPythonService('add_interaction', interactionData);
  }

  async getInteractionsByStudent(studentId: string): Promise<any> {
    return this.callPythonService('get_interactions_by_student', {
      student_id: studentId
    });
  }

  async updateAdvisementInteraction(interactionData: any): Promise<any> {
    return this.callPythonService('update_interaction', interactionData);
  }

  async deleteAdvisementInteraction(interactionId: string): Promise<any> {
    return this.callPythonService('delete_interaction', {
      interaction_id: interactionId
    });
  }

  async getStudentAcadPlan(studentId: string): Promise<any> {
    return this.callPythonService('get_student_acad_plan', {
      student_id: studentId
    });
  }

  // Reports - Feedback Analytics
  async getFeedbackStats(filters: ReportFilters): Promise<any> {
    return this.callPythonService('get_feedback_stats', filters);
  }

  async getFeedbackDetails(filters: ReportFilters): Promise<any> {
    return this.callPythonService('get_feedback_details', filters);
  }

  // Reports - Weekly Reports
  async generateWeeklyReport(filters: ReportFilters): Promise<any> {
    return this.callPythonService('generate_weekly_report', filters);
  }

  async generateAndSendWeeklyReport(params: {
    start_date: string;
    end_date: string;
    include_ai: boolean;
    recipients: string;
  }): Promise<any> {
    // Calculate grant year start (October 1)
    const endDate = new Date(params.end_date);
    const fiscalYearStart = this.getFiscalYearStart(endDate);

    // First generate the report
    const report = await this.callPythonService('generate_weekly_report', {
      start_date: params.start_date,
      end_date: params.end_date,
      ytd_start: fiscalYearStart,
      include_ai: params.include_ai,
    });

    if ((report as any).status !== 'success') {
      throw new Error((report as any).message || 'Failed to generate weekly report');
    }

    // Then send the email with the report data
    // Parse dates as local dates to avoid timezone issues
    const parseLocalDate = (dateStr: string): Date => {
      if (!dateStr || typeof dateStr !== 'string') {
        throw new Error('Invalid date string');
      }
      // Check format: YYYY-MM-DD
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        throw new Error('Date must be in YYYY-MM-DD format');
      }
      const parts = dateStr.split('-');
      if (parts.length !== 3) {
        throw new Error('Date must be in YYYY-MM-DD format');
      }
      const [year, month, day] = parts.map(Number);
      if (isNaN(year) || isNaN(month) || isNaN(day)) {
        throw new Error('Date components must be numeric');
      }
      const date = new Date(year, month - 1, day);
      if (isNaN(date.getTime())) {
        throw new Error('Invalid date');
      }
      return date;
    };
    
    const startDateForFormat = parseLocalDate(params.start_date);
    const endDateForFormat = parseLocalDate(params.end_date);
    
    const startStr = startDateForFormat.toLocaleDateString('en-US', { 
      month: '2-digit', 
      day: '2-digit', 
      year: 'numeric' 
    });
    const endStr = endDateForFormat.toLocaleDateString('en-US', { 
      month: '2-digit', 
      day: '2-digit', 
      year: 'numeric' 
    });

    const subject = `Weekly Report ${startStr} - ${endStr}`;
    
    // Format the report data as HTML (similar to Admin.py)
    let body = '';
    
    if (params.include_ai && (report as any).ai_summary) {
      body += `<h3>AI Insights</h3><p style='margin: 10px 0; line-height: 1.5;'>${(report as any).ai_summary}</p>`;
    }

    const week = (report as any).weekly || {};
    const ytd = (report as any).ytd || {};

    // Helper function to create list items
    const dictList = (data: Record<string, any>) => 
      Object.entries(data).map(([k, v]) => `<li>${k}: ${v}</li>`).join('');

    // Weekly metrics
    body += `<h3>Weekly Metrics (${startStr} to ${endStr})</h3><ul>`;
    body += `<li style='margin-bottom:8px;'><b>Tutoring Sessions:</b> ${week.tutoring_sessions || 0}`;
    if (week.tutoring_by_tutor) {
      body += '<ul>' + dictList(week.tutoring_by_tutor) + '</ul>';
    }
    body += '</li>';

    body += `<li style='margin-bottom:8px;'><b>Event Attendance:</b> ${week.event_attendance || 0}`;
    if (week.event_by_type) {
      body += '<ul>' + dictList(week.event_by_type) + '</ul>';
    }
    body += '</li>';

    body += `<li style='margin-bottom:8px;'><b>REEFS Attendance:</b> ${week.reefs_attendance || 0}`;
    if (week.reefs_by_reason) {
      body += '<ul><li>By Reason:<ul>' + dictList(week.reefs_by_reason) + '</ul></li></ul>';
    }
    body += '</li>';

    body += `<li style='margin-bottom:8px;'><b>Advisement Interactions:</b> ${week.advisement_interactions || 0}</li>`;
    body += `<li style='margin-bottom:8px;'><b>Undergrad Research:</b> ${week.undergrad_research || 0}</li>`;
    body += `<li style='margin-bottom:8px;'><b>REEFS Feedback Responses:</b> ${week.feedback_responses || 0} (avg ${week.avg_feedback_score || 0})</li>`;
    body += '</ul>';

    // Grant Year-to-Date metrics
    body += '<h3>Grant Year-to-Date</h3><ul>';
    body += `<li style='margin-bottom:8px;'><b>Tutoring Sessions:</b> ${ytd.tutoring_sessions || 0}`;
    if (ytd.tutoring_by_tutor) {
      body += '<ul>' + dictList(ytd.tutoring_by_tutor) + '</ul>';
    }
    body += '</li>';

    body += `<li style='margin-bottom:8px;'><b>Event Attendance:</b> ${ytd.event_attendance || 0}`;
    if (ytd.event_by_type) {
      body += '<ul>' + dictList(ytd.event_by_type) + '</ul>';
    }
    body += '</li>';

    body += `<li style='margin-bottom:8px;'><b>REEFS Attendance:</b> ${ytd.reefs_attendance || 0}`;
    if (ytd.reefs_by_reason) {
      body += '<ul><li>By Reason:<ul>' + dictList(ytd.reefs_by_reason) + '</ul></li></ul>';
    }
    body += '</li>';

    body += `<li style='margin-bottom:8px;'><b>Advisement Interactions:</b> ${ytd.advisement_interactions || 0}</li>`;
    body += `<li style='margin-bottom:8px;'><b>Undergrad Research:</b> ${ytd.undergrad_research || 0}</li>`;
    body += `<li style='margin-bottom:8px;'><b>Summer Bridge Participants (YTD):</b> ${ytd.summer_bridge_participants || 0}</li>`;
    body += `<li style='margin-bottom:8px;'><b>REEFS Feedback Responses:</b> ${ytd.feedback_responses || 0} (avg ${ytd.avg_feedback_score || 0})</li>`;
    body += '</ul>';

    // Send the email
    return this.callPythonService('send_generic_email', {
      to: params.recipients,
      subject: subject,
      body: body,
      html: true,
    });
  }

  async getWeeklyReportConfig(): Promise<any> {
    return this.callPythonService('get_weekly_report_config', {});
  }

  async listWeeklyReportConfigs(): Promise<any> {
    return this.callPythonService('list_weekly_report_configs', {});
  }

  async saveWeeklyReportConfig(config: {
    config_name: string;
    recipients: string;
    period_type: 'weekly' | 'monthly' | 'custom';
    custom_start_date?: string;
    custom_end_date?: string;
    schedule_frequency?: 'weekly' | 'monthly';
    schedule_time?: string;
    schedule_day_of_week?: string;
    schedule_day_of_month?: number;
    include_ai_insights: boolean;
  }, createdBy: string): Promise<any> {
    return this.callPythonService('save_weekly_report_config', {
      ...config,
      include_ai_insights: config.include_ai_insights ? 1 : 0,
      created_by: createdBy,
    });
  }

  async toggleWeeklyReportSchedule(configId: string, enabled: boolean, userEmail: string): Promise<any> {
    return this.callPythonService('manage_weekly_report_config', {
      action: 'toggle_schedule',
      user_email: userEmail,
      toggle_data: {
        config_id: configId,
        enabled: enabled,
        updated_by: userEmail,
      }
    });
  }

  async deleteWeeklyReportConfig(configId: string): Promise<any> {
    return this.callPythonService('manage_weekly_report_config', {
      action: 'delete',
      delete_data: {
        config_id: configId,
      }
    });
  }

  // Reports - External Data
  async generateExternalDataReports(reportTypes: string[], filters?: ReportFilters): Promise<any> {
    return this.callPythonService('generate_external_data_reports', {
      report_types: reportTypes,
      ...filters
    });
  }

  async getAvailableExternalReports(): Promise<any> {
    return this.callPythonService('get_available_external_reports', {});
  }

  async getExternalReportStatus(reportId?: string): Promise<any> {
    return this.callPythonService('get_external_report_status', { report_id: reportId });
  }

  async downloadExternalReport(reportType: string, filters?: ReportFilters): Promise<any> {
    return this.callPythonService('download_external_report', {
      report_type: reportType,
      ...filters
    });
  }

  // Shark PALS Management
  async getAllSharkPALS(): Promise<SharkPALS[]> {
    const response = await this.callPythonService<any>('get_all_shark_pals', {});
    return response.data || response || [];
  }

  async getSharkPALSByTerm(term: string): Promise<SharkPALS[]> {
    const response = await this.callPythonService<any>('get_shark_pals_by_term', { term });
    return response.data || response || [];
  }

  async addSharkPALS(assignmentData: {
    emplid: string;
    term: string;
    category: string;
    course_code?: string;
    class_reference?: string;
    faculty_name?: string;
    created_by?: string;
  }): Promise<any> {
    return this.callPythonService('add_shark_pals', assignmentData);
  }

  async deleteSharkPALS(palsId: number): Promise<any> {
    return this.callPythonService('delete_shark_pals', { pals_id: palsId });
  }

  async createMissingTutorLogins(createdBy: string): Promise<{
    status: string;
    count: number;
    failed?: number;
    message?: string;
  }> {
    return this.callPythonService('create_missing_tutor_logins', { created_by: createdBy });
  }

  // Utility: Generate academic terms
  generateTerms(): string[] {
    const currentYear = new Date().getFullYear();
    const terms: string[] = [];

    // Generate terms for current and next year
    for (let year = currentYear; year <= currentYear + 1; year++) {
      terms.push(`Spring ${year}`, `Summer ${year}`, `Fall ${year}`);
    }

    return terms;
  }

  // Get list of class codes for dropdowns
  async listClassCodes(): Promise<any> {
    return this.callPythonService('list_class_codes', {});
  }

  // Undergraduate Research
  async getUndergraduateResearchByTerm(term?: string): Promise<{ status: string; data: UndergraduateResearch[]; message?: string }> {
    const payload = term ? { term } : {};
    return this.callPythonService('get_undergrad_research_by_term', payload);
  }

  async getAllUndergraduateResearch(): Promise<{ status: string; data: UndergraduateResearch[]; message?: string }> {
    return this.callPythonService('get_all_undergrad_research', {});
  }

  async addUndergraduateResearch(researchData: Partial<UndergraduateResearch>): Promise<any> {
    return this.callPythonService('add_undergrad_research', researchData);
  }

  async updateUndergraduateResearch(researchData: Partial<UndergraduateResearch>): Promise<any> {
    return this.callPythonService('update_undergrad_research', researchData);
  }

  async deleteUndergraduateResearch(researchId: number): Promise<any> {
    return this.callPythonService('delete_undergrad_research', { research_id: researchId });
  }

  async getUndergraduateResearchReport(startDate: string, endDate: string, termFilter?: string, statusFilter?: string): Promise<{
    status: string;
    data: UndergraduateResearch[];
    summary?: any;
    message?: string;
  }> {
    return this.callPythonService('get_undergrad_research_by_date', {
      start_date: startDate,
      end_date: endDate,
      term: termFilter,
      status: statusFilter,
    });
  }

  // Utility: Get options for undergraduate research forms
  getUndergraduateResearchOptions() {
    const currentYear = new Date().getFullYear();
    const terms: string[] = [];

    // Generate terms for current and next year
    for (let year = currentYear; year <= currentYear + 1; year++) {
      terms.push(`Spring ${year}`, `Summer ${year}`, `Fall ${year}`);
    }

    return {
      terms,
      modalities: ['Remote', 'In-Person'],
      statuses: ['Completed', 'Incompleted', 'Dropped'],
      locations: ['MDC', 'STU', 'FAU', 'NSU', 'UF'],
      conferences: ['FURC', 'FIU', 'LSSF', 'ASB'],
    };
  }

  // Summer Bridge Program
  async getSummerBridgeStudents(filters?: {
    year?: number;
    grant_year?: number;
    student_id?: string;
    student_name?: string;
  }): Promise<{ students: SummerBridgeStudent[]; error?: string }> {
    const response = await this.callPythonService<any>('get_summer_bridge_students', filters || {});
    return response;
  }

  async addSummerBridgeStudent(studentData: Partial<SummerBridgeStudent>): Promise<any> {
    return this.callPythonService('add_summer_bridge_student', studentData);
  }

  async updateSummerBridgeStudent(studentData: Partial<SummerBridgeStudent>): Promise<any> {
    return this.callPythonService('update_summer_bridge_student', studentData);
  }

  async deleteSummerBridgeStudent(recordId: number): Promise<any> {
    return this.callPythonService('delete_summer_bridge_student', { record_id: recordId });
  }

  async getSummerBridgeAnalytics(): Promise<SummerBridgeAnalytics & { error?: string }> {
    return this.callPythonService('get_summer_bridge_analytics', {});
  }

  async getSummerBridgeYears(): Promise<{ years: number[]; error?: string }> {
    return this.callPythonService('get_summer_bridge_years', {});
  }

  async bulkImportSummerBridgeStudents(students: Partial<SummerBridgeStudent>[], createdBy: string): Promise<{
    success_count: number;
    error_count: number;
    errors?: string[];
  }> {
    return this.callPythonService('bulk_import_summer_bridge_students', {
      students,
      created_by: createdBy,
    });
  }

  // REEFS Laptops
  async getREEFSLaptops(filters?: any): Promise<REEFSLaptop[]> {
    const response = await this.callPythonService<any>('get_all_laptops', filters);
    return response.data || response || [];
  }

  async addLaptop(laptopData: Partial<REEFSLaptop>): Promise<any> {
    return this.callPythonService('add_laptop', laptopData);
  }

  async updateLaptop(laptopId: string, laptopData: Partial<REEFSLaptop>): Promise<any> {
    return this.callPythonService('update_laptop', {
      laptop_id: laptopId,
      ...laptopData
    });
  }

  async deleteLaptop(laptopId: string): Promise<any> {
    return this.callPythonService('delete_laptop', { laptop_id: laptopId });
  }

  async checkoutLaptop(laptopId: string, studentId: string, notes?: string): Promise<any> {
    return this.callPythonService('checkout_laptop', {
      laptop_id: laptopId,
      student_id: studentId,
      notes
    });
  }

  async returnLaptop(laptopId: string, notes?: string): Promise<any> {
    return this.callPythonService('return_laptop', {
      laptop_id: laptopId,
      notes
    });
  }

  // Activity Logs
  async getActivityLogs(filters?: any): Promise<any[]> {
    const response = await this.callPythonService<any>('get_activity_logs', filters);
    return response.data || response || [];
  }

  async getActivitySummary(filters?: any): Promise<any> {
    return this.callPythonService('get_activity_summary', filters);
  }

  // System Functions
  async getCurrentTerm(): Promise<string> {
    const response = await this.callPythonService<any>('get_current_term', {});
    return response.term || response || '';
  }

  async logUserAction(actionType: string, userEmail: string, details: string, result: string = 'success', errorMessage?: string): Promise<any> {
    return this.callPythonService('log_user_action', {
      action_type: actionType,
      user_email: userEmail,
      details,
      result,
      error_message: errorMessage
    });
  }

  // Password Reset
  async passwordResetRequest(email: string): Promise<any> {
    // Generate token client-side (matches Streamlit implementation)
    const token = this.generateSecureToken(32);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    return this.callPythonService('password_reset_request', {
      email,
      token,
      expires_at: expiresAt,
    });
  }

  async passwordResetConfirm(token: string, newPassword: string): Promise<any> {
    const new_password_hash = await this.hashPassword(newPassword);
    return this.callPythonService('password_reset_confirm', {
      token,
      new_password_hash,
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

  // Tutor Availability Management
  async getTutorAvailability(tutorEmplid: string, term: string): Promise<any[]> {
    const response = await this.callPythonService<any>('get_tutor_availability', {
      emplid: tutorEmplid,
      term: term,
    });
    return response.data || response || [];
  }

  async addTutorAvailability(data: {
    tutor_emplid: string;
    term: string;
    day_of_week: string;
    start_time: string;
    end_time: string;
  }): Promise<any> {
    return this.callPythonService('add_tutor_availability', {
      emplid: data.tutor_emplid,
      term: data.term,
      day_of_week: data.day_of_week,
      start_time: data.start_time,
      end_time: data.end_time,
    });
  }

  async deleteTutorAvailability(availabilityId: number): Promise<any> {
    return this.callPythonService('delete_tutor_availability', {
      availability_id: availabilityId,
    });
  }

  /**
   * Change user password (with plain text password for backend validation)
   * Backend will validate password strength and hash with bcrypt
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<any> {
    const current_password_hash = await this.hashPassword(currentPassword);

    return this.callPythonService('change_password', {
      user_id: userId,
      current_password_hash,
      current_password: currentPassword, // Send plain password for bcrypt verification
      new_password: newPassword, // Send plain text for backend validation
    });
  }

  // Session Management
  async getUserSessions(userEmail: string, activeOnly: boolean = true): Promise<any> {
    return this.callPythonService('get_user_sessions', {
      user_email: userEmail,
      active_only: activeOnly,
    });
  }

  async validateSessionToken(sessionToken: string): Promise<any> {
    return this.callPythonService('validate_session', {
      session_token: sessionToken,
    });
  }

  async revokeSession(sessionToken: string, revokedBy: string, reason: string = 'Manual revocation'): Promise<any> {
    return this.callPythonService('revoke_session', {
      session_token: sessionToken,
      revoked_by: revokedBy,
      reason,
    });
  }

  async cleanupSessions(): Promise<any> {
    return this.callPythonService('cleanup_sessions', {});
  }
}

export const adminApi = new AdminApiService();
