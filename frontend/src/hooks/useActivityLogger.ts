/**
 * React Hook for Activity Logging
 * Provides easy-to-use logging functions in React components
 */

import { useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { activityLogger, LogMetadata } from '@/services/activityLogger';

export function useActivityLogger(userEmail?: string) {
  const pathname = usePathname();

  // Set user email when component mounts or email changes
  useEffect(() => {
    if (userEmail) {
      activityLogger.setUserEmail(userEmail);
    }
  }, [userEmail]);

  // Log page access automatically when pathname changes
  useEffect(() => {
    if (pathname && userEmail) {
      const pageName = getPageNameFromPath(pathname);
      activityLogger.logPageAccess(pageName, pathname);
    }
  }, [pathname, userEmail]);

  const logPageAccess = useCallback((pageName: string, metadata?: LogMetadata) => {
    activityLogger.logPageAccess(pageName, pathname || '', metadata);
  }, [pathname]);

  const logFormSubmission = useCallback((
    formName: string,
    formData: Record<string, any>,
    result: 'success' | 'error' = 'success',
    errorMessage?: string
  ) => {
    activityLogger.logFormSubmission(formName, formData, result, errorMessage);
  }, []);

  const logDataExport = useCallback((
    exportType: string,
    recordCount: number,
    fileName: string,
    metadata?: LogMetadata
  ) => {
    activityLogger.logDataExport(exportType, recordCount, fileName, metadata);
  }, []);

  const logDatabaseAction = useCallback((
    action: 'create' | 'update' | 'delete',
    tableName: string,
    recordId?: string | number,
    changes?: Record<string, any>
  ) => {
    activityLogger.logDatabaseAction(action, tableName, recordId, changes);
  }, []);

  const logUserManagement = useCallback((
    action: string,
    targetUserId?: string | number,
    targetUserEmail?: string,
    metadata?: LogMetadata
  ) => {
    activityLogger.logUserManagement(action, targetUserId, targetUserEmail, metadata);
  }, []);

  const logAuth = useCallback((
    action: 'login' | 'logout' | 'password_change' | 'password_reset',
    metadata?: LogMetadata
  ) => {
    activityLogger.logAuth(action, metadata);
  }, []);

  const logReportGeneration = useCallback((
    reportType: string,
    filters: Record<string, any>,
    recordCount: number,
    metadata?: LogMetadata
  ) => {
    activityLogger.logReportGeneration(reportType, filters, recordCount, metadata);
  }, []);

  const logSearch = useCallback((
    searchType: string,
    filters: Record<string, any>,
    resultCount: number
  ) => {
    activityLogger.logSearch(searchType, filters, resultCount);
  }, []);

  const logError = useCallback((
    errorType: string,
    errorMessage: string,
    context?: LogMetadata
  ) => {
    activityLogger.logError(errorType, errorMessage, context);
  }, []);

  const logCustomAction = useCallback((
    actionType: string,
    actionName: string,
    metadata?: LogMetadata,
    result: 'success' | 'error' = 'success',
    errorMessage?: string
  ) => {
    activityLogger.logCustomAction(actionType, actionName, metadata, result, errorMessage);
  }, []);

  return {
    logPageAccess,
    logFormSubmission,
    logDataExport,
    logDatabaseAction,
    logUserManagement,
    logAuth,
    logReportGeneration,
    logSearch,
    logError,
    logCustomAction,
  };
}

/**
 * Extract human-readable page name from pathname
 */
function getPageNameFromPath(pathname: string): string {
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) return 'Home';

  // Convert kebab-case to Title Case
  const lastSegment = segments[segments.length - 1];
  return lastSegment
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
