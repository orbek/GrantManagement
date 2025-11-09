-- =============================================
-- Grant Permissions for Rate Limiting Stored Procedures
-- Migration Script: 003c_grant_rate_limit_permissions.sql
-- Description: Grant EXECUTE permissions on rate limiting stored procedures
-- Author: Claude Code
-- Date: 2025-01-09
-- =============================================

USE [your_database_name];
GO

PRINT '=============================================='
PRINT 'Granting Rate Limiting Stored Procedure Permissions'
PRINT '=============================================='
PRINT ''

-- =============================================
-- 1. Grant EXECUTE permission on CheckRateLimit
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'CheckRateLimit')
BEGIN
    GRANT EXECUTE ON OBJECT::dbo.CheckRateLimit TO [your_database_user];
    PRINT '✓ Granted EXECUTE permission on CheckRateLimit'
END
ELSE
BEGIN
    PRINT '⚠ CheckRateLimit procedure not found - run migration 003_rate_limiting.sql first'
END
GO

-- =============================================
-- 2. Grant EXECUTE permission on RecordRateLimitAttempt
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'RecordRateLimitAttempt')
BEGIN
    GRANT EXECUTE ON OBJECT::dbo.RecordRateLimitAttempt TO [your_database_user];
    PRINT '✓ Granted EXECUTE permission on RecordRateLimitAttempt'
END
ELSE
BEGIN
    PRINT '⚠ RecordRateLimitAttempt procedure not found'
END
GO

-- =============================================
-- 3. Grant EXECUTE permission on RecordFailedLogin
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'RecordFailedLogin')
BEGIN
    GRANT EXECUTE ON OBJECT::dbo.RecordFailedLogin TO [your_database_user];
    PRINT '✓ Granted EXECUTE permission on RecordFailedLogin'
END
ELSE
BEGIN
    PRINT '⚠ RecordFailedLogin procedure not found'
END
GO

-- =============================================
-- 4. Grant EXECUTE permission on CleanupRateLimits
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'CleanupRateLimits')
BEGIN
    GRANT EXECUTE ON OBJECT::dbo.CleanupRateLimits TO [your_database_user];
    PRINT '✓ Granted EXECUTE permission on CleanupRateLimits'
END
ELSE
BEGIN
    PRINT '⚠ CleanupRateLimits procedure not found'
END
GO

-- =============================================
-- 5. Grant EXECUTE permission on GetRateLimitStatus
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'GetRateLimitStatus')
BEGIN
    GRANT EXECUTE ON OBJECT::dbo.GetRateLimitStatus TO [your_database_user];
    PRINT '✓ Granted EXECUTE permission on GetRateLimitStatus'
END
ELSE
BEGIN
    PRINT '⚠ GetRateLimitStatus procedure not found'
END
GO

-- =============================================
-- 6. Verify permissions were granted
-- =============================================
PRINT ''
PRINT 'Verifying permissions...'
PRINT ''

SELECT
    OBJECT_NAME(major_id) AS ProcedureName,
    USER_NAME(grantee_principal_id) AS GrantedTo,
    permission_name AS Permission
FROM sys.database_permissions
WHERE major_id IN (
    OBJECT_ID('CheckRateLimit'),
    OBJECT_ID('RecordRateLimitAttempt'),
    OBJECT_ID('RecordFailedLogin'),
    OBJECT_ID('CleanupRateLimits'),
    OBJECT_ID('GetRateLimitStatus')
)
AND permission_name = 'EXECUTE'
ORDER BY ProcedureName;

PRINT ''
PRINT '=============================================='
PRINT 'Rate Limiting Permissions Granted Successfully'
PRINT '=============================================='
PRINT ''
PRINT 'Instructions for Use:'
PRINT '1. Replace [your_database_name] with actual database name (e.g., SoS_Students_DB)'
PRINT '2. Replace [your_database_user] with actual database user (check Azure Functions connection string)'
PRINT '3. Run this script as a user with GRANT permissions (usually db_owner)'
PRINT ''
PRINT 'To find your database user, check the Azure Functions connection string:'
PRINT '  Server=...;Database=...;User Id=YOUR_USER_HERE;Password=...'
PRINT ''
GO
