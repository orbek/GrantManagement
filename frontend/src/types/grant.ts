// Grant Objectives and Awareness Campaigns types

// Grant Metrics Types

export interface GrantYearPeriod {
  start: string; // ISO date
  end: string; // ISO date
}

export interface MetricValue {
  actual: number;
  target: number;
  percentage: number;
  status: 'exceeded' | 'on_track' | 'below_target';
  note?: string;
}

export interface Objective1Metrics {
  high_school_outreach: MetricValue;
  meta_major_orientations: MetricValue;
  overall_stem_enrollment: {
    note: string;
    target: string;
  };
}

export interface Objective2Metrics {
  summer_bridge_program: MetricValue;
  community_of_interest: MetricValue;
  stem_activities: MetricValue;
  retention_rate: MetricValue;
}

export interface Objective3Metrics {
  shark_pals: MetricValue;
  tutoring_services: MetricValue;
  stem_center_satisfaction: MetricValue & {
    satisfied_count?: number;
    avg_score?: number;
  };
  reefs_attendance: MetricValue;
}

export interface Objective4Metrics {
  career_transfer_advising: MetricValue;
  articulation_agreements: MetricValue;
  graduation_rate: MetricValue;
}

export interface Objective5Metrics {
  undergraduate_research: MetricValue;
  stem_continuation_rate: MetricValue;
}

export interface GrantObjective {
  objective: string;
  metrics: Objective1Metrics | Objective2Metrics | Objective3Metrics | Objective4Metrics | Objective5Metrics;
}

export interface OverallProgress {
  overall_percentage: number;
  metrics_on_track: number;
  total_metrics: number;
  status: 'excellent' | 'good' | 'needs_attention';
}

export interface GrantMetricsResponse {
  status: 'success' | 'error';
  message?: string;
  grant_year?: number;
  period?: GrantYearPeriod;
  objectives?: GrantObjective[];
  overall_progress?: OverallProgress;
}

export interface AllGrantYearsResponse {
  status: 'success' | 'error';
  message?: string;
  years?: GrantYearData[];
  current_year?: number;
}

export interface GrantYearData {
  grant_year: number;
  period: GrantYearPeriod;
  objectives: GrantObjective[];
  overall_progress: OverallProgress;
}

export interface CurrentGrantYearResponse {
  status: 'success' | 'error';
  message?: string;
  current_grant_year?: number;
  year_dates?: GrantYearPeriod;
}

// Awareness Campaigns Types

export interface AwarenessCampaign {
  campaign_id?: number;
  campaign_date: string; // ISO date
  description: string;
  campaign_size: number;
  method: string; // Email, Social Media, In-Person, Virtual Event, etc.
  grant_year: number; // 1-5
  notes?: string;
  created_by?: string;
  created_date?: string;
  modified_by?: string;
  modified_date?: string;
  is_active?: boolean;
}

export interface CampaignFormData {
  campaign_date: string;
  description: string;
  campaign_size: number;
  method: string;
  grant_year: number;
  notes?: string;
}

export interface ListCampaignsResponse {
  status: 'success' | 'error';
  message?: string;
  campaigns?: AwarenessCampaign[];
  count?: number;
}

export interface GetCampaignResponse {
  status: 'success' | 'error';
  message?: string;
  campaign?: AwarenessCampaign;
}

export interface CreateCampaignResponse {
  status: 'success' | 'error';
  message?: string;
  campaign_id?: number;
}

export interface UpdateCampaignResponse {
  status: 'success' | 'error';
  message?: string;
  rows_affected?: number;
}

export interface DeleteCampaignResponse {
  status: 'success' | 'error';
  message?: string;
}

export interface CampaignSummary {
  grant_year: number;
  total_campaigns: number;
  total_students_reached: number;
  earliest_campaign?: string;
  latest_campaign?: string;
  unique_methods?: number;
  target: number;
  percentage_of_target: number;
}

export interface CampaignSummaryResponse {
  status: 'success' | 'error';
  message?: string;
  summary?: CampaignSummary;
  summaries?: CampaignSummary[];
}

// Filter types

export interface CampaignFilters {
  grant_year?: number;
  include_inactive?: boolean;
}

export interface GrantMetricsFilters {
  grant_year?: number;
}

// Method options for campaign form
export const CAMPAIGN_METHODS = [
  'Email',
  'Social Media',
  'In-Person Event',
  'Virtual Event',
  'Flyer/Poster',
  'Website',
  'Navigate',
  'Other'
] as const;

export type CampaignMethod = typeof CAMPAIGN_METHODS[number];

// Grant year options (1-5)
export const GRANT_YEARS = [1, 2, 3, 4, 5] as const;
export type GrantYear = typeof GRANT_YEARS[number];

// Drill-Down Types

export interface StudentDrillDownRecord {
  student_id: string;
  first_name: string;
  last_name: string;
  email: string;
  participation_date?: string; // ISO date
  term?: string;
  program?: string;
  activity?: string;
  // Metric-specific fields
  first_session?: string; // ISO date (for tutoring)
  session_count?: number; // (for tutoring)
  visit_count?: number; // (for REEFS)
  first_visit?: string; // ISO date (for REEFS)
  last_visit?: string; // ISO date (for REEFS)
  participation_year?: number; // (for Summer Bridge)
}

export interface CampaignDrillDownRecord {
  campaign_date: string; // ISO date
  description: string;
  students_reached: number;
  method: string;
  notes?: string;
}

export interface MetricDrillDownResponse {
  status: 'success' | 'error';
  message?: string;
  metric_name?: string;
  date_range?: {
    start: string; // ISO date
    end: string; // ISO date
  };
  students?: StudentDrillDownRecord[];
  total_count?: number;
  // For COI awareness campaigns
  campaigns?: CampaignDrillDownRecord[];
  total_campaigns?: number;
  total_students_reached?: number;
}

export interface MetricDrillDownFilters {
  metric_name: string;
  grant_year?: number | 'current';
  start_date?: string; // YYYY-MM-DD
  end_date?: string; // YYYY-MM-DD
}
