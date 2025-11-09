// Grant Metrics and Awareness Campaigns API Service
import { BaseApiService } from './baseApi';
import type {
  GrantMetricsResponse,
  AllGrantYearsResponse,
  CurrentGrantYearResponse,
  AwarenessCampaign,
  ListCampaignsResponse,
  GetCampaignResponse,
  CreateCampaignResponse,
  UpdateCampaignResponse,
  DeleteCampaignResponse,
  CampaignSummaryResponse,
  CampaignFilters,
  CampaignFormData,
  MetricDrillDownResponse,
  MetricDrillDownFilters,
} from '@/types/grant';

export class GrantApiService extends BaseApiService {
  // ========================================
  // Grant Metrics Methods
  // ========================================

  /**
   * Get current grant year
   */
  async getCurrentGrantYear(): Promise<CurrentGrantYearResponse> {
    return this.callPythonService<CurrentGrantYearResponse>('get_current_grant_year', {});
  }

  /**
   * Get grant metrics for a specific year or current year
   * @param grantYear - Optional grant year (1-5), defaults to current year
   */
  async getGrantMetrics(grantYear?: number): Promise<GrantMetricsResponse> {
    const payload = grantYear ? { grant_year: grantYear } : {};
    return this.callPythonService<GrantMetricsResponse>('get_grant_metrics', payload);
  }

  /**
   * Get metrics for all grant years (1-5)
   */
  async getAllGrantYearsMetrics(): Promise<AllGrantYearsResponse> {
    return this.callPythonService<AllGrantYearsResponse>('get_all_grant_years_metrics', {});
  }

  /**
   * Get detailed student list for a specific metric (drill-down)
   * @param filters - Metric name, grant year, and optional custom date range
   */
  async getMetricDrillDown(filters: MetricDrillDownFilters): Promise<MetricDrillDownResponse> {
    return this.callPythonService<MetricDrillDownResponse>('get_metric_drill_down', filters);
  }

  // ========================================
  // Awareness Campaigns Methods
  // ========================================

  /**
   * List all awareness campaigns with optional filters
   */
  async listCampaigns(filters?: CampaignFilters): Promise<ListCampaignsResponse> {
    return this.callPythonService<ListCampaignsResponse>('list_awareness_campaigns', filters || {});
  }

  /**
   * Get a specific campaign by ID
   */
  async getCampaign(campaignId: number): Promise<GetCampaignResponse> {
    return this.callPythonService<GetCampaignResponse>('get_awareness_campaign', {
      campaign_id: campaignId,
    });
  }

  /**
   * Create a new awareness campaign
   */
  async createCampaign(campaign: CampaignFormData): Promise<CreateCampaignResponse> {
    return this.callPythonService<CreateCampaignResponse>('create_awareness_campaign', {
      campaign_date: campaign.campaign_date,
      description: campaign.description,
      campaign_size: campaign.campaign_size,
      method: campaign.method,
      grant_year: campaign.grant_year,
      notes: campaign.notes,
      created_by: 'admin', // TODO: Get from auth context
    });
  }

  /**
   * Update an existing campaign
   */
  async updateCampaign(
    campaignId: number,
    updates: Partial<CampaignFormData>
  ): Promise<UpdateCampaignResponse> {
    return this.callPythonService<UpdateCampaignResponse>('update_awareness_campaign', {
      campaign_id: campaignId,
      ...updates,
      modified_by: 'admin', // TODO: Get from auth context
    });
  }

  /**
   * Delete a campaign (soft delete)
   */
  async deleteCampaign(campaignId: number): Promise<DeleteCampaignResponse> {
    return this.callPythonService<DeleteCampaignResponse>('delete_awareness_campaign', {
      campaign_id: campaignId,
      modified_by: 'admin', // TODO: Get from auth context
    });
  }

  /**
   * Get campaigns summary by grant year
   * @param grantYear - Optional grant year, if not provided returns summary for all years
   */
  async getCampaignsSummary(grantYear?: number): Promise<CampaignSummaryResponse> {
    const payload = grantYear ? { grant_year: grantYear } : {};
    return this.callPythonService<CampaignSummaryResponse>('get_awareness_campaigns_summary', payload);
  }
}

export const grantApi = new GrantApiService();
