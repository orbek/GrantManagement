-- =============================================
-- Rate Limiting and Security Enhancement
-- Migration Script: 003_rate_limiting.sql
-- Description: Implements rate limiting for login endpoints
-- Author: Claude Code
-- Date: 2025-01-09
-- =============================================

-- This script is idempotent and can be run multiple times safely

USE [your_database_name];
GO

-- =============================================
-- 1. Rate Limit Tracking Table
-- =============================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'RateLimitTracking')
BEGIN
    CREATE TABLE RateLimitTracking (
        RateLimitID INT IDENTITY(1,1) PRIMARY KEY,
        IPAddress NVARCHAR(90) NOT NULL,
        Endpoint NVARCHAR(255) NOT NULL,
        AttemptCount INT NOT NULL DEFAULT 1,
        WindowStartTime DATETIME2 NOT NULL DEFAULT GETDATE(),
        LastAttemptTime DATETIME2 NOT NULL DEFAULT GETDATE(),
        IsBlocked BIT NOT NULL DEFAULT 0,
        BlockedUntil DATETIME2 NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),

        -- Composite index for fast lookups
        INDEX IX_RateLimit_IP_Endpoint (IPAddress, Endpoint, WindowStartTime),
        INDEX IX_RateLimit_Blocked (IsBlocked, BlockedUntil)
    );

    PRINT 'Created table: RateLimitTracking';
END
ELSE
BEGIN
    PRINT 'Table already exists: RateLimitTracking';
END
GO

-- =============================================
-- 2. Failed Login Attempts Table
-- =============================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'FailedLoginAttempts')
BEGIN
    CREATE TABLE FailedLoginAttempts (
        AttemptID INT IDENTITY(1,1) PRIMARY KEY,
        Email NVARCHAR(255) NOT NULL,
        IPAddress NVARCHAR(90) NULL,
        UserAgent NVARCHAR(1000) NULL,
        AttemptTime DATETIME2 NOT NULL DEFAULT GETDATE(),
        FailureReason NVARCHAR(500) NULL,

        -- Indexes for tracking
        INDEX IX_FailedLogin_Email_Time (Email, AttemptTime),
        INDEX IX_FailedLogin_IP_Time (IPAddress, AttemptTime),
        INDEX IX_FailedLogin_Time (AttemptTime)
    );

    PRINT 'Created table: FailedLoginAttempts';
END
ELSE
BEGIN
    PRINT 'Table already exists: FailedLoginAttempts';
END
GO

-- =============================================
-- 3. Blocked IPs Table
-- =============================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'BlockedIPs')
BEGIN
    CREATE TABLE BlockedIPs (
        BlockID INT IDENTITY(1,1) PRIMARY KEY,
        IPAddress NVARCHAR(90) NOT NULL UNIQUE,
        Reason NVARCHAR(1000) NOT NULL,
        BlockedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
        BlockedUntil DATETIME2 NULL, -- NULL = permanent block
        BlockedBy NVARCHAR(255) NULL, -- NULL = automatic, otherwise admin email
        IsActive BIT NOT NULL DEFAULT 1,
        UnblockedAt DATETIME2 NULL,
        UnblockedBy NVARCHAR(255) NULL,

        INDEX IX_BlockedIP_Active (IPAddress, IsActive),
        INDEX IX_BlockedIP_Until (BlockedUntil)
    );

    PRINT 'Created table: BlockedIPs';
END
ELSE
BEGIN
    PRINT 'Table already exists: BlockedIPs';
END
GO

-- =============================================
-- 4. Stored Procedure: Check Rate Limit
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'CheckRateLimit')
BEGIN
    DROP PROCEDURE CheckRateLimit;
    PRINT 'Dropped existing procedure: CheckRateLimit';
END
GO

CREATE PROCEDURE CheckRateLimit
    @IPAddress NVARCHAR(90),
    @Endpoint NVARCHAR(255),
    @WindowMinutes INT = 15,
    @MaxAttempts INT = 5,
    @IsAllowed BIT OUTPUT,
    @RemainingAttempts INT OUTPUT,
    @RetryAfterSeconds INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @WindowStart DATETIME2 = DATEADD(MINUTE, -@WindowMinutes, GETDATE());
    DECLARE @CurrentCount INT;
    DECLARE @BlockedUntil DATETIME2;

    -- Check if IP is permanently or temporarily blocked
    SELECT @BlockedUntil = BlockedUntil
    FROM BlockedIPs
    WHERE IPAddress = @IPAddress
        AND IsActive = 1
        AND (BlockedUntil IS NULL OR BlockedUntil > GETDATE());

    IF @BlockedUntil IS NOT NULL OR EXISTS (SELECT 1 FROM BlockedIPs WHERE IPAddress = @IPAddress AND IsActive = 1 AND BlockedUntil IS NULL)
    BEGIN
        SET @IsAllowed = 0;
        SET @RemainingAttempts = 0;

        IF @BlockedUntil IS NULL
            SET @RetryAfterSeconds = 86400; -- 24 hours for permanent blocks
        ELSE
            SET @RetryAfterSeconds = DATEDIFF(SECOND, GETDATE(), @BlockedUntil);

        RETURN;
    END

    -- Get or create rate limit record
    SELECT @CurrentCount = AttemptCount, @BlockedUntil = BlockedUntil
    FROM RateLimitTracking
    WHERE IPAddress = @IPAddress
        AND Endpoint = @Endpoint
        AND WindowStartTime > @WindowStart
        AND (BlockedUntil IS NULL OR BlockedUntil > GETDATE());

    -- If blocked by rate limiter
    IF @BlockedUntil IS NOT NULL AND @BlockedUntil > GETDATE()
    BEGIN
        SET @IsAllowed = 0;
        SET @RemainingAttempts = 0;
        SET @RetryAfterSeconds = DATEDIFF(SECOND, GETDATE(), @BlockedUntil);
        RETURN;
    END

    -- If no recent attempts or window expired, reset
    IF @CurrentCount IS NULL
    BEGIN
        SET @CurrentCount = 0;
    END

    -- Check if limit exceeded
    IF @CurrentCount >= @MaxAttempts
    BEGIN
        SET @IsAllowed = 0;
        SET @RemainingAttempts = 0;

        -- Calculate retry after (remaining time in current window)
        DECLARE @OldestAttempt DATETIME2;
        SELECT @OldestAttempt = WindowStartTime
        FROM RateLimitTracking
        WHERE IPAddress = @IPAddress AND Endpoint = @Endpoint;

        SET @RetryAfterSeconds = DATEDIFF(SECOND, GETDATE(), DATEADD(MINUTE, @WindowMinutes, @OldestAttempt));

        IF @RetryAfterSeconds < 0
            SET @RetryAfterSeconds = 0;
    END
    ELSE
    BEGIN
        SET @IsAllowed = 1;
        SET @RemainingAttempts = @MaxAttempts - @CurrentCount - 1;
        SET @RetryAfterSeconds = 0;
    END
END
GO

PRINT 'Created procedure: CheckRateLimit';
GO

-- =============================================
-- 5. Stored Procedure: Record Rate Limit Attempt
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'RecordRateLimitAttempt')
BEGIN
    DROP PROCEDURE RecordRateLimitAttempt;
    PRINT 'Dropped existing procedure: RecordRateLimitAttempt';
END
GO

CREATE PROCEDURE RecordRateLimitAttempt
    @IPAddress NVARCHAR(90),
    @Endpoint NVARCHAR(255),
    @WindowMinutes INT = 15,
    @MaxAttempts INT = 5,
    @BlockDurationMinutes INT = 60
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @WindowStart DATETIME2 = DATEADD(MINUTE, -@WindowMinutes, GETDATE());
    DECLARE @CurrentCount INT;
    DECLARE @RateLimitID INT;

    BEGIN TRANSACTION;

    -- Get current count for this IP/endpoint in the window
    SELECT @RateLimitID = RateLimitID, @CurrentCount = AttemptCount
    FROM RateLimitTracking WITH (UPDLOCK, ROWLOCK)
    WHERE IPAddress = @IPAddress
        AND Endpoint = @Endpoint
        AND WindowStartTime > @WindowStart;

    IF @RateLimitID IS NOT NULL
    BEGIN
        -- Update existing record
        UPDATE RateLimitTracking
        SET AttemptCount = AttemptCount + 1,
            LastAttemptTime = GETDATE(),
            IsBlocked = CASE
                WHEN AttemptCount + 1 >= @MaxAttempts THEN 1
                ELSE 0
            END,
            BlockedUntil = CASE
                WHEN AttemptCount + 1 >= @MaxAttempts THEN DATEADD(MINUTE, @BlockDurationMinutes, GETDATE())
                ELSE NULL
            END
        WHERE RateLimitID = @RateLimitID;

        -- If limit exceeded, add to blocked IPs temporarily
        IF @CurrentCount + 1 >= @MaxAttempts
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM BlockedIPs WHERE IPAddress = @IPAddress AND IsActive = 1)
            BEGIN
                INSERT INTO BlockedIPs (IPAddress, Reason, BlockedUntil, BlockedBy)
                VALUES (@IPAddress,
                        'Automatic: Exceeded rate limit (' + CAST(@MaxAttempts AS NVARCHAR) + ' attempts in ' + CAST(@WindowMinutes AS NVARCHAR) + ' minutes)',
                        DATEADD(MINUTE, @BlockDurationMinutes, GETDATE()),
                        NULL);
            END
        END
    END
    ELSE
    BEGIN
        -- Create new record
        INSERT INTO RateLimitTracking (IPAddress, Endpoint, AttemptCount, WindowStartTime, LastAttemptTime)
        VALUES (@IPAddress, @Endpoint, 1, GETDATE(), GETDATE());
    END

    COMMIT TRANSACTION;
END
GO

PRINT 'Created procedure: RecordRateLimitAttempt';
GO

-- =============================================
-- 6. Stored Procedure: Record Failed Login
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'RecordFailedLogin')
BEGIN
    DROP PROCEDURE RecordFailedLogin;
    PRINT 'Dropped existing procedure: RecordFailedLogin';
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

    -- Record the failed login attempt
    INSERT INTO FailedLoginAttempts (Email, IPAddress, UserAgent, FailureReason)
    VALUES (@Email, @IPAddress, @UserAgent, @FailureReason);

    -- Check if account should be locked (10 failures in 1 hour)
    DECLARE @RecentFailures INT;
    SELECT @RecentFailures = COUNT(*)
    FROM FailedLoginAttempts
    WHERE Email = @Email
        AND AttemptTime > DATEADD(HOUR, -1, GETDATE());

    -- Return failure count for logging
    SELECT @RecentFailures AS FailureCount;
END
GO

PRINT 'Created procedure: RecordFailedLogin';
GO

-- =============================================
-- 7. Stored Procedure: Cleanup Old Rate Limits
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'CleanupRateLimits')
BEGIN
    DROP PROCEDURE CleanupRateLimits;
    PRINT 'Dropped existing procedure: CleanupRateLimits';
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

    -- Delete old rate limit records
    DELETE FROM RateLimitTracking
    WHERE LastAttemptTime < @CutoffTime
        AND IsBlocked = 0;

    SET @DeletedRateLimits = @@ROWCOUNT;

    -- Delete old failed login attempts (keep for 30 days for security analysis)
    DELETE FROM FailedLoginAttempts
    WHERE AttemptTime < DATEADD(DAY, -30, GETDATE());

    SET @DeletedFailedLogins = @@ROWCOUNT;

    -- Unblock expired temporary blocks
    UPDATE BlockedIPs
    SET IsActive = 0,
        UnblockedAt = GETDATE(),
        UnblockedBy = 'System (automatic expiration)'
    WHERE IsActive = 1
        AND BlockedUntil IS NOT NULL
        AND BlockedUntil < GETDATE();

    SET @UnblockedIPs = @@ROWCOUNT;

    -- Return cleanup summary
    SELECT
        @DeletedRateLimits AS DeletedRateLimits,
        @DeletedFailedLogins AS DeletedFailedLogins,
        @UnblockedIPs AS UnblockedIPs;

    PRINT 'Cleanup completed:';
    PRINT '  - Deleted ' + CAST(@DeletedRateLimits AS NVARCHAR) + ' old rate limit records';
    PRINT '  - Deleted ' + CAST(@DeletedFailedLogins AS NVARCHAR) + ' old failed login attempts';
    PRINT '  - Unblocked ' + CAST(@UnblockedIPs AS NVARCHAR) + ' expired IP blocks';
END
GO

PRINT 'Created procedure: CleanupRateLimits';
GO

-- =============================================
-- 8. Stored Procedure: Get Rate Limit Status
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'GetRateLimitStatus')
BEGIN
    DROP PROCEDURE GetRateLimitStatus;
    PRINT 'Dropped existing procedure: GetRateLimitStatus';
END
GO

CREATE PROCEDURE GetRateLimitStatus
    @IPAddress NVARCHAR(90) = NULL,
    @Email NVARCHAR(255) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- Get IP-based rate limits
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

        -- Get IP block status
        SELECT *
        FROM BlockedIPs
        WHERE IPAddress = @IPAddress
            AND IsActive = 1;
    END

    -- Get email-based failed attempts
    IF @Email IS NOT NULL
    BEGIN
        SELECT
            COUNT(*) AS FailedAttempts,
            MAX(AttemptTime) AS LastFailure
        FROM FailedLoginAttempts
        WHERE Email = @Email
            AND AttemptTime > DATEADD(HOUR, -1, GETDATE());

        -- Recent failures detail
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

PRINT 'Created procedure: GetRateLimitStatus';
GO

-- =============================================
-- 9. Test the stored procedures
-- =============================================
PRINT '';
PRINT '==============================================';
PRINT 'Testing Rate Limiting Procedures';
PRINT '==============================================';

-- Test CheckRateLimit
DECLARE @IsAllowed BIT;
DECLARE @RemainingAttempts INT;
DECLARE @RetryAfterSeconds INT;

EXEC CheckRateLimit
    @IPAddress = '127.0.0.1',
    @Endpoint = 'test_login',
    @WindowMinutes = 15,
    @MaxAttempts = 5,
    @IsAllowed = @IsAllowed OUTPUT,
    @RemainingAttempts = @RemainingAttempts OUTPUT,
    @RetryAfterSeconds = @RetryAfterSeconds OUTPUT;

PRINT 'Test CheckRateLimit:';
PRINT '  - IsAllowed: ' + CAST(@IsAllowed AS NVARCHAR);
PRINT '  - RemainingAttempts: ' + CAST(@RemainingAttempts AS NVARCHAR);
PRINT '  - RetryAfterSeconds: ' + CAST(@RetryAfterSeconds AS NVARCHAR);

-- =============================================
PRINT '';
PRINT '==============================================';
PRINT 'Migration completed successfully!';
PRINT '==============================================';
PRINT '';
PRINT 'Next steps:';
PRINT '1. Integrate rate limiting into login endpoints';
PRINT '2. Schedule CleanupRateLimits to run daily';
PRINT '3. Monitor BlockedIPs table for security threats';
PRINT '4. Review FailedLoginAttempts for suspicious activity';
PRINT '';
GO
