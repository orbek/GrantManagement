-- =============================================
-- Stored Procedures for Grant Tracking System
-- Version: 1.0
-- Date: 2025-11-09
-- Description: Creates all stored procedures for the system
-- =============================================

USE [your_database_name];
GO

PRINT '========================================';
PRINT 'Creating Stored Procedures';
PRINT '========================================';
PRINT '';

-- =============================================
-- SESSION MANAGEMENT PROCEDURES
-- =============================================
PRINT 'Creating Session Management Procedures...';

-- Cleanup Expired Sessions
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'CleanupExpiredSessions')
BEGIN
    DROP PROCEDURE CleanupExpiredSessions;
END
GO

CREATE PROCEDURE CleanupExpiredSessions
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DeletedCount INT;

    -- Mark expired sessions as inactive
    UPDATE UserSessions
    SET IsActive = 0,
        RevokedAt = GETDATE(),
        RevokedBy = 'SYSTEM',
        RevokeReason = 'Session expired'
    WHERE IsActive = 1
      AND ExpiresAt < GETDATE();

    SET @DeletedCount = @@ROWCOUNT;

    -- Delete sessions older than 90 days
    DELETE FROM UserSessions
    WHERE CreatedAt < DATEADD(DAY, -90, GETDATE());

    PRINT CONCAT('Cleaned up ', @DeletedCount, ' expired sessions');
END
GO

PRINT '✓ Created CleanupExpiredSessions';

-- Enforce Session Limit
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'EnforceSessionLimit')
BEGIN
    DROP PROCEDURE EnforceSessionLimit;
END
GO

CREATE PROCEDURE EnforceSessionLimit
    @UserEmail NVARCHAR(255),
    @MaxSessions INT = 3
AS
BEGIN
    SET NOCOUNT ON;

    -- Revoke oldest sessions if user has more than MaxSessions active sessions
    WITH RankedSessions AS (
        SELECT
            SessionID,
            ROW_NUMBER() OVER (ORDER BY LastActivity DESC) AS RowNum
        FROM UserSessions
        WHERE UserEmail = @UserEmail
          AND IsActive = 1
          AND ExpiresAt > GETDATE()
    )
    UPDATE UserSessions
    SET IsActive = 0,
        RevokedAt = GETDATE(),
        RevokedBy = 'SYSTEM',
        RevokeReason = 'Maximum concurrent sessions exceeded'
    WHERE SessionID IN (
        SELECT SessionID
        FROM RankedSessions
        WHERE RowNum > @MaxSessions
    );

    PRINT CONCAT('Enforced session limit of ', @MaxSessions, ' for user ', @UserEmail);
END
GO

PRINT '✓ Created EnforceSessionLimit';

-- =============================================
-- RATE LIMITING PROCEDURES
-- =============================================
PRINT '';
PRINT 'Creating Rate Limiting Procedures...';

-- Check Rate Limit (Hybrid IP + Email)
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'CheckRateLimit')
BEGIN
    DROP PROCEDURE CheckRateLimit;
END
GO

CREATE PROCEDURE CheckRateLimit
    @IPAddress NVARCHAR(90),
    @Email NVARCHAR(255) = NULL,
    @Endpoint NVARCHAR(255),
    @WindowMinutes INT = 15,
    @MaxAttemptsIP INT = 20,
    @MaxAttemptsEmail INT = 7,
    @MaxAttemptsCombo INT = 5,
    @IsAllowed BIT OUTPUT,
    @RemainingAttempts INT OUTPUT,
    @RetryAfterSeconds INT OUTPUT,
    @BlockReason NVARCHAR(500) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @WindowStart DATETIME2 = DATEADD(MINUTE, -@WindowMinutes, GETDATE());
    DECLARE @IPCount INT = 0;
    DECLARE @EmailCount INT = 0;
    DECLARE @ComboCount INT = 0;
    DECLARE @BlockedUntil DATETIME2;

    -- Initialize outputs
    SET @IsAllowed = 1;
    SET @RemainingAttempts = @MaxAttemptsIP;
    SET @RetryAfterSeconds = 0;
    SET @BlockReason = NULL;

    -- Check if IP is permanently or temporarily blocked
    SELECT @BlockedUntil = BlockedUntil, @BlockReason = Reason
    FROM BlockedIPs
    WHERE IPAddress = @IPAddress
        AND IsActive = 1
        AND (BlockedUntil IS NULL OR BlockedUntil > GETDATE());

    IF @BlockedUntil IS NOT NULL OR @BlockReason IS NOT NULL
    BEGIN
        SET @IsAllowed = 0;
        SET @RemainingAttempts = 0;

        IF @BlockedUntil IS NULL
            SET @RetryAfterSeconds = 86400;
        ELSE
            SET @RetryAfterSeconds = DATEDIFF(SECOND, GETDATE(), @BlockedUntil);

        RETURN;
    END

    -- Check IP-based rate limit
    SELECT @IPCount = AttemptCount
    FROM RateLimitTracking
    WHERE IPAddress = @IPAddress
        AND Endpoint = @Endpoint
        AND WindowStartTime > @WindowStart;

    IF @IPCount IS NULL
        SET @IPCount = 0;

    IF @IPCount >= @MaxAttemptsIP
    BEGIN
        SET @IsAllowed = 0;
        SET @RemainingAttempts = 0;
        SET @BlockReason = 'IP rate limit exceeded';

        DECLARE @OldestIPAttempt DATETIME2;
        SELECT @OldestIPAttempt = WindowStartTime
        FROM RateLimitTracking
        WHERE IPAddress = @IPAddress AND Endpoint = @Endpoint;

        SET @RetryAfterSeconds = DATEDIFF(SECOND, GETDATE(), DATEADD(MINUTE, @WindowMinutes, @OldestIPAttempt));
        IF @RetryAfterSeconds < 0
            SET @RetryAfterSeconds = 0;

        RETURN;
    END

    -- Check email-based rate limit
    IF @Email IS NOT NULL
    BEGIN
        SELECT @EmailCount = COUNT(*)
        FROM FailedLoginAttempts
        WHERE Email = @Email
            AND AttemptTime > @WindowStart;

        IF @EmailCount >= @MaxAttemptsEmail
        BEGIN
            SET @IsAllowed = 0;
            SET @RemainingAttempts = 0;
            SET @BlockReason = 'Account rate limit exceeded';

            DECLARE @OldestEmailAttempt DATETIME2;
            SELECT @OldestEmailAttempt = MIN(AttemptTime)
            FROM FailedLoginAttempts
            WHERE Email = @Email AND AttemptTime > @WindowStart;

            SET @RetryAfterSeconds = DATEDIFF(SECOND, GETDATE(), DATEADD(MINUTE, @WindowMinutes, @OldestEmailAttempt));
            IF @RetryAfterSeconds < 0
                SET @RetryAfterSeconds = 0;

            RETURN;
        END

        -- Check email-IP combo limit
        SELECT @ComboCount = COUNT(*)
        FROM FailedLoginAttempts
        WHERE Email = @Email
            AND IPAddress = @IPAddress
            AND AttemptTime > @WindowStart;

        IF @ComboCount >= @MaxAttemptsCombo
        BEGIN
            SET @IsAllowed = 0;
            SET @RemainingAttempts = 0;
            SET @BlockReason = 'Targeted attack detected';

            DECLARE @OldestComboAttempt DATETIME2;
            SELECT @OldestComboAttempt = MIN(AttemptTime)
            FROM FailedLoginAttempts
            WHERE Email = @Email AND IPAddress = @IPAddress AND AttemptTime > @WindowStart;

            SET @RetryAfterSeconds = DATEDIFF(SECOND, GETDATE(), DATEADD(MINUTE, @WindowMinutes, @OldestComboAttempt));
            IF @RetryAfterSeconds < 0
                SET @RetryAfterSeconds = 0;

            RETURN;
        END
    END

    -- Calculate remaining attempts
    DECLARE @RemainingIP INT = @MaxAttemptsIP - @IPCount;
    DECLARE @RemainingEmail INT = @MaxAttemptsEmail - @EmailCount;
    DECLARE @RemainingCombo INT = @MaxAttemptsCombo - @ComboCount;

    IF @Email IS NOT NULL
        SET @RemainingAttempts = CASE
            WHEN @RemainingCombo < @RemainingEmail AND @RemainingCombo < @RemainingIP THEN @RemainingCombo
            WHEN @RemainingEmail < @RemainingIP THEN @RemainingEmail
            ELSE @RemainingIP
        END;
    ELSE
        SET @RemainingAttempts = @RemainingIP;

    SET @IsAllowed = 1;
    SET @RetryAfterSeconds = 0;
END
GO

PRINT '✓ Created CheckRateLimit';

-- Record Rate Limit Attempt
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'RecordRateLimitAttempt')
BEGIN
    DROP PROCEDURE RecordRateLimitAttempt;
END
GO

CREATE PROCEDURE RecordRateLimitAttempt
    @IPAddress NVARCHAR(90),
    @Endpoint NVARCHAR(255),
    @WindowMinutes INT = 15,
    @MaxAttempts INT = 20,
    @BlockDurationMinutes INT = 60
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @WindowStart DATETIME2 = DATEADD(MINUTE, -@WindowMinutes, GETDATE());
    DECLARE @CurrentCount INT;
    DECLARE @RateLimitID INT;

    BEGIN TRANSACTION;

    SELECT @RateLimitID = RateLimitID, @CurrentCount = AttemptCount
    FROM RateLimitTracking WITH (UPDLOCK, ROWLOCK)
    WHERE IPAddress = @IPAddress
        AND Endpoint = @Endpoint
        AND WindowStartTime > @WindowStart;

    IF @RateLimitID IS NOT NULL
    BEGIN
        UPDATE RateLimitTracking
        SET AttemptCount = AttemptCount + 1,
            LastAttemptTime = GETDATE(),
            IsBlocked = CASE WHEN AttemptCount + 1 >= @MaxAttempts THEN 1 ELSE 0 END,
            BlockedUntil = CASE WHEN AttemptCount + 1 >= @MaxAttempts THEN DATEADD(MINUTE, @BlockDurationMinutes, GETDATE()) ELSE NULL END
        WHERE RateLimitID = @RateLimitID;

        IF @CurrentCount + 1 >= @MaxAttempts
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM BlockedIPs WHERE IPAddress = @IPAddress AND IsActive = 1)
            BEGIN
                INSERT INTO BlockedIPs (IPAddress, Reason, BlockedUntil, BlockedBy)
                VALUES (@IPAddress, 'Automatic: Exceeded rate limit', DATEADD(MINUTE, @BlockDurationMinutes, GETDATE()), NULL);
            END
        END
    END
    ELSE
    BEGIN
        INSERT INTO RateLimitTracking (IPAddress, Endpoint, AttemptCount, WindowStartTime, LastAttemptTime)
        VALUES (@IPAddress, @Endpoint, 1, GETDATE(), GETDATE());
    END

    COMMIT TRANSACTION;
END
GO

PRINT '✓ Created RecordRateLimitAttempt';

-- Record Failed Login
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'RecordFailedLogin')
BEGIN
    DROP PROCEDURE RecordFailedLogin;
END
GO

CREATE PROCEDURE RecordFailedLogin
    @Email NVARCHAR(255),
    @IPAddress NVARCHAR(90),
    @UserAgent NVARCHAR(1000) = NULL,
    @FailureReason NVARCHAR(500) = 'Invalid credentials'
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO FailedLoginAttempts (Email, IPAddress, UserAgent, FailureReason)
    VALUES (@Email, @IPAddress, @UserAgent, @FailureReason);

    DECLARE @RecentFailures INT;
    SELECT @RecentFailures = COUNT(*)
    FROM FailedLoginAttempts
    WHERE Email = @Email
        AND AttemptTime > DATEADD(HOUR, -1, GETDATE());

    SELECT @RecentFailures AS FailureCount;
END
GO

PRINT '✓ Created RecordFailedLogin';

-- Cleanup Rate Limits
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'CleanupRateLimits')
BEGIN
    DROP PROCEDURE CleanupRateLimits;
END
GO

CREATE PROCEDURE CleanupRateLimits
    @RetentionHours INT = 24
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @CutoffTime DATETIME2 = DATEADD(HOUR, -@RetentionHours, GETDATE());
    DECLARE @DeletedRateLimits INT;
    DECLARE @DeletedFailedLogins INT;
    DECLARE @UnblockedIPs INT;

    DELETE FROM RateLimitTracking
    WHERE LastAttemptTime < @CutoffTime
        AND IsBlocked = 0;

    SET @DeletedRateLimits = @@ROWCOUNT;

    DELETE FROM FailedLoginAttempts
    WHERE AttemptTime < DATEADD(DAY, -30, GETDATE());

    SET @DeletedFailedLogins = @@ROWCOUNT;

    UPDATE BlockedIPs
    SET IsActive = 0,
        UnblockedAt = GETDATE(),
        UnblockedBy = 'System (automatic expiration)'
    WHERE IsActive = 1
        AND BlockedUntil IS NOT NULL
        AND BlockedUntil < GETDATE();

    SET @UnblockedIPs = @@ROWCOUNT;

    SELECT
        @DeletedRateLimits AS DeletedRateLimits,
        @DeletedFailedLogins AS DeletedFailedLogins,
        @UnblockedIPs AS UnblockedIPs;

    PRINT 'Cleanup completed';
    PRINT '  - Deleted ' + CAST(@DeletedRateLimits AS NVARCHAR) + ' old rate limit records';
    PRINT '  - Deleted ' + CAST(@DeletedFailedLogins AS NVARCHAR) + ' old failed login attempts';
    PRINT '  - Unblocked ' + CAST(@UnblockedIPs AS NVARCHAR) + ' expired IP blocks';
END
GO

PRINT '✓ Created CleanupRateLimits';

-- Get Rate Limit Status
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'GetRateLimitStatus')
BEGIN
    DROP PROCEDURE GetRateLimitStatus;
END
GO

CREATE PROCEDURE GetRateLimitStatus
    @IPAddress NVARCHAR(90) = NULL,
    @Email NVARCHAR(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @IPAddress IS NOT NULL
    BEGIN
        SELECT
            IPAddress,
            Endpoint,
            AttemptCount,
            WindowStartTime,
            LastAttemptTime,
            IsBlocked,
            BlockedUntil,
            CASE
                WHEN IsBlocked = 1 AND BlockedUntil > GETDATE()
                THEN DATEDIFF(SECOND, GETDATE(), BlockedUntil)
                ELSE 0
            END AS SecondsUntilUnblock
        FROM RateLimitTracking
        WHERE IPAddress = @IPAddress
            AND WindowStartTime > DATEADD(HOUR, -1, GETDATE())
        ORDER BY LastAttemptTime DESC;

        SELECT *
        FROM BlockedIPs
        WHERE IPAddress = @IPAddress
            AND IsActive = 1;
    END

    IF @Email IS NOT NULL
    BEGIN
        SELECT
            COUNT(*) AS FailedAttempts,
            MAX(AttemptTime) AS LastFailure
        FROM FailedLoginAttempts
        WHERE Email = @Email
            AND AttemptTime > DATEADD(HOUR, -1, GETDATE());

        SELECT TOP 10
            AttemptTime,
            IPAddress,
            FailureReason
        FROM FailedLoginAttempts
        WHERE Email = @Email
        ORDER BY AttemptTime DESC;
    END
END
GO

PRINT '✓ Created GetRateLimitStatus';

-- =============================================
-- COMPLETION MESSAGE
-- =============================================
PRINT '';
PRINT '========================================';
PRINT 'Stored Procedures Creation Complete!';
PRINT '========================================';
PRINT '';
PRINT 'Created Procedures:';
PRINT '  Session Management:';
PRINT '    - CleanupExpiredSessions';
PRINT '    - EnforceSessionLimit';
PRINT '  Rate Limiting:';
PRINT '    - CheckRateLimit';
PRINT '    - RecordRateLimitAttempt';
PRINT '    - RecordFailedLogin';
PRINT '    - CleanupRateLimits';
PRINT '    - GetRateLimitStatus';
PRINT '';
PRINT 'Next Steps:';
PRINT '  1. Run 003_initial_data.sql to populate reference data';
PRINT '  2. Grant EXECUTE permissions to application user';
PRINT '  3. Schedule daily cleanup jobs';
PRINT '========================================';
GO
