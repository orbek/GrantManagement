/**
 * Enhanced Activity Logger Service
 * Provides structured logging with detailed metadata for user actions
 */

import { adminApi } from './api/adminApi';

export interface LogMetadata {
  page?: string;
  pagePath?: string;
  formName?: string;
  formFields?: string[];
  action?: string;
  targetId?: string | number;
  targetType?: string;
  changes?: Record<string, any>;
  filters?: Record<string, any>;
  exportType?: string;
  recordCount?: number;
  fileName?: string;
  duration?: number;
  [key: string]: any;
}

export interface ActivityLogEntry {
  action_type: string;
  user_email: string;
  details: string;
  result?: 'success' | 'error';
  error_message?: string;
  timestamp?: string;
}

class ActivityLogger {
  private userEmail: string = 'unknown@mdc.edu';

  /**
   * Set the current user's email for logging
   */
  setUserEmail(email: string) {
    this.userEmail = email;
  }

  /**
   * Get current user email
   */
  getUserEmail(): string {
    return this.userEmail;
  }

  /**
   * Format metadata into a readable JSON string
   */
  private formatDetails(action: string, metadata: LogMetadata = {}): string {
    const detailsObj = {
      action,
      timestamp: new Date().toISOString(),
      ...metadata
    };
    return JSON.stringify(detailsObj, null, 2);
  }

  /**
   * Log page access
   */
  async logPageAccess(pageName: string, pagePath: string, metadata: LogMetadata = {}) {
    try {
      const details = this.formatDetails('Page Access', {
        page: pageName,
        pagePath,
        ...metadata
      });

      await adminApi.logUserAction('page_access', this.userEmail, details, 'success');
    } catch (error) {
      console.error('Failed to log page access:', error);
    }
  }

  /**
   * Log form submission
   */
  async logFormSubmission(
    formName: string,
    formData: Record<string, any>,
    result: 'success' | 'error' = 'success',
    errorMessage?: string
  ) {
    try {
      // Sanitize sensitive fields
      const sanitized = this.sanitizeFormData(formData);

      const details = this.formatDetails('Form Submission', {
        formName,
        formFields: Object.keys(formData),
        formData: sanitized,
        fieldCount: Object.keys(formData).length
      });

      await adminApi.logUserAction('form_submission', this.userEmail, details, result, errorMessage);
    } catch (error) {
      console.error('Failed to log form submission:', error);
    }
  }

  /**
   * Log data export
   */
  async logDataExport(exportType: string, recordCount: number, fileName: string, metadata: LogMetadata = {}) {
    try {
      const details = this.formatDetails('Data Export', {
        exportType,
        recordCount,
        fileName,
        format: fileName.split('.').pop(),
        ...metadata
      });

      await adminApi.logUserAction('data_export', this.userEmail, details, 'success');
    } catch (error) {
      console.error('Failed to log data export:', error);
    }
  }

  /**
   * Log database action (Create, Update, Delete)
   */
  async logDatabaseAction(
    action: 'create' | 'update' | 'delete',
    tableName: string,
    recordId?: string | number,
    changes?: Record<string, any>
  ) {
    try {
      const details = this.formatDetails('Database Action', {
        action,
        tableName,
        recordId,
        changes: changes ? this.sanitizeFormData(changes) : undefined
      });

      await adminApi.logUserAction('database_action', this.userEmail, details, 'success');
    } catch (error) {
      console.error('Failed to log database action:', error);
    }
  }

  /**
   * Log user management action
   */
  async logUserManagement(
    action: string,
    targetUserId?: string | number,
    targetUserEmail?: string,
    metadata: LogMetadata = {}
  ) {
    try {
      const details = this.formatDetails('User Management', {
        action,
        targetUserId,
        targetUserEmail,
        ...metadata
      });

      await adminApi.logUserAction('user_management', this.userEmail, details, 'success');
    } catch (error) {
      console.error('Failed to log user management:', error);
    }
  }

  /**
   * Log authentication events
   */
  async logAuth(action: 'login' | 'logout' | 'password_change' | 'password_reset', metadata: LogMetadata = {}) {
    try {
      const details = this.formatDetails(`Auth: ${action}`, metadata);
      await adminApi.logUserAction(action, this.userEmail, details, 'success');
    } catch (error) {
      console.error('Failed to log auth action:', error);
    }
  }

  /**
   * Log report generation
   */
  async logReportGeneration(
    reportType: string,
    filters: Record<string, any>,
    recordCount: number,
    metadata: LogMetadata = {}
  ) {
    try {
      const details = this.formatDetails('Report Generation', {
        reportType,
        filters,
        recordCount,
        ...metadata
      });

      await adminApi.logUserAction('report_generation', this.userEmail, details, 'success');
    } catch (error) {
      console.error('Failed to log report generation:', error);
    }
  }

  /**
   * Log search/filter actions
   */
  async logSearch(searchType: string, filters: Record<string, any>, resultCount: number) {
    try {
      const details = this.formatDetails('Search/Filter', {
        searchType,
        filters,
        resultCount
      });

      await adminApi.logUserAction('search', this.userEmail, details, 'success');
    } catch (error) {
      console.error('Failed to log search:', error);
    }
  }

  /**
   * Log errors
   */
  async logError(
    errorType: string,
    errorMessage: string,
    context: LogMetadata = {}
  ) {
    try {
      const details = this.formatDetails('Error', {
        errorType,
        context
      });

      await adminApi.logUserAction('error', this.userEmail, details, 'error', errorMessage);
    } catch (error) {
      console.error('Failed to log error:', error);
    }
  }

  /**
   * Log custom action
   */
  async logCustomAction(
    actionType: string,
    actionName: string,
    metadata: LogMetadata = {},
    result: 'success' | 'error' = 'success',
    errorMessage?: string
  ) {
    try {
      const details = this.formatDetails(actionName, metadata);
      await adminApi.logUserAction(actionType, this.userEmail, details, result, errorMessage);
    } catch (error) {
      console.error('Failed to log custom action:', error);
    }
  }

  /**
   * Sanitize sensitive data from form data
   */
  private sanitizeFormData(data: Record<string, any>): Record<string, any> {
    const sanitized = { ...data };
    const sensitiveFields = [
      'password',
      'password_hash',
      'currentPassword',
      'newPassword',
      'confirmPassword',
      'temp_password',
      'secret',
      'token',
      'api_key',
      'private_key'
    ];

    for (const field of sensitiveFields) {
      if (field in sanitized) {
        sanitized[field] = '***REDACTED***';
      }
    }

    return sanitized;
  }
}

// Export singleton instance
export const activityLogger = new ActivityLogger();
