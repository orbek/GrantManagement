// Admin-related types

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'Super Admin' | 'Admin' | 'Tutor Manager' | 'Event Manager' | 'Report Viewer' | 'Basic User' | 'Advisor';
  permissions: Permission[];
  last_login?: string;
  status: 'active' | 'inactive';
  created_at?: string;
}

export interface Permission {
  id: string;
  name: string;
  resource: string;
  action: string;
}

export interface AdminDashboard {
  totalUsers: number;
  totalTutors: number;
  totalSessions: number;
  totalEvents: number;
  recentActivity: Activity[];
  systemStats: SystemStats;
}

export interface Activity {
  id: string;
  action_type: string;
  user_email: string;
  details: string;
  result: string;
  timestamp: string;
  error_message?: string;
}

export interface SystemStats {
  totalSessions: number;
  activeTutors: number;
  upcomingEvents: number;
  systemUptime: string;
  lastBackup: string;
}

export interface AdminFeature {
  id: string;
  title: string;
  description: string;
  category: 'reports' | 'management' | 'programs' | 'technology' | 'student-services';
  icon: string;
  path: string;
  permissions: string[];
  status: 'active' | 'maintenance' | 'coming_soon';
}

export interface ReportData {
  id: string;
  title: string;
  description: string;
  data: any[];
  filters: ReportFilters;
  generated_at: string;
  generated_by: string;
}

export interface ReportFilters {
  start_date?: string;
  end_date?: string;
  term?: string;
  tutor_emplid?: string;
  student_emplid?: string;
  event_id?: string;
  status?: string;
  facility_filter?: string;
  student_type_filter?: string;
  advisor_filter?: string;
  score_filter?: string;
}

export interface DataTableColumn {
  id: string;
  label: string;
  minWidth?: number;
  align?: 'right' | 'left' | 'center';
  format?: (value: any) => string;
}

export interface ExportOptions {
  format: 'csv' | 'excel' | 'pdf';
  filename: string;
  includeFilters: boolean;
  includeMetadata: boolean;
}
