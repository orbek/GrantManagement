-- =============================================
-- Hybrid Rate Limiting Enhancement
-- Migration Script: 003b_hybrid_rate_limiting.sql
-- Description: Updates rate limiting to use hybrid IP + Email approach
-- Author: Claude Code
-- Date: 2025-01-09
-- =============================================

-- This script updates the rate limiting system to address shared IP scenarios
-- (schools, offices, home networks)

-- Rate Limits:
-- - Per-IP: 20 attempts per 15 minutes (accommodates shared networks)
-- - Per-Email: 7 attempts per 15 minutes (prevents account takeover)
-- - Per-Email-IP combo: 5 attempts per 15 minutes (catches targeted attacks)

USE [your_database_name];
GO

-- =============================================
-- 1. Update CheckRateLimit to include Email-based checking
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'CheckRateLimit')
BEGIN
    DROP PROCEDURE CheckRateLimit;
    PRINT 'Dropped existing procedure: CheckRateLimit';
END
GO

CREATE PROCEDURE CheckRateLimit
    @IPAddress NVARCHAR(90),
    @Email NVARCHAR(255) = NULL,
    @Endpoint NVARCHAR(255),
    @WindowMinutes INT = 15,
    @MaxAttemptsIP INT = 20,           -- Per-IP limit (higher for shared networks)
    @MaxAttemptsEmail INT = 7,         -- Per-Email limit (account protection)
    @MaxAttemptsCombo INT = 5,         -- Per-Email-IP combo (targeted attack detection)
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

    -- ========================================
    -- Check 1: Is IP permanently or temporarily blocked?
    -- ========================================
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
            SET @RetryAfterSeconds = 86400; -- 24 hours for permanent blocks
        ELSE
            SET @RetryAfterSeconds = DATEDIFF(SECOND, GETDATE(), @BlockedUntil);

        RETURN;
    END

    -- ========================================
    -- Check 2: IP-based rate limit (20 per 15 min)
    -- ========================================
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
        SET @BlockReason = 'IP rate limit exceeded (' + CAST(@MaxAttemptsIP AS NVARCHAR) + ' attempts per ' + CAST(@WindowMinutes AS NVARCHAR) + ' minutes)';

        -- Calculate retry after
        DECLARE @OldestIPAttempt DATETIME2;
        SELECT @OldestIPAttempt = WindowStartTime
        FROM RateLimitTracking
        WHERE IPAddress = @IPAddress AND Endpoint = @Endpoint;

        SET @RetryAfterSeconds = DATEDIFF(SECOND, GETDATE(), DATEADD(MINUTE, @WindowMinutes, @OldestIPAttempt));
        IF @RetryAfterSeconds < 0
            SET @RetryAfterSeconds = 0;

        RETURN;
    END

    -- ========================================
    -- Check 3: Email-based rate limit (7 per 15 min)
    -- ========================================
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
            SET @BlockReason = 'Account rate limit exceeded (' + CAST(@MaxAttemptsEmail AS NVARCHAR) + ' attempts per ' + CAST(@WindowMinutes AS NVARCHAR) + ' minutes)';

            -- Calculate retry after
            DECLARE @OldestEmailAttempt DATETIME2;
            SELECT @OldestEmailAttempt = MIN(AttemptTime)
            FROM FailedLoginAttempts
            WHERE Email = @Email AND AttemptTime > @WindowStart;

            SET @RetryAfterSeconds = DATEDIFF(SECOND, GETDATE(), DATEADD(MINUTE, @WindowMinutes, @OldestEmailAttempt));
            IF @RetryAfterSeconds < 0
                SET @RetryAfterSeconds = 0;

            RETURN;
        END

        -- ========================================
        -- Check 4: Email-IP combo limit (5 per 15 min) - Most restrictive
        -- ========================================
        SELECT @ComboCount = COUNT(*)
        FROM FailedLoginAttempts
        WHERE Email = @Email
            AND IPAddress = @IPAddress
            AND AttemptTime > @WindowStart;

        IF @ComboCount >= @MaxAttemptsCombo
        BEGIN
            SET @IsAllowed = 0;
            SET @RemainingAttempts = 0;
            SET @BlockReason = 'Targeted attack detected (' + CAST(@MaxAttemptsCombo AS NVARCHAR) + ' attempts from same IP to same account)';

            -- Calculate retry after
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

    -- ========================================
    -- All checks passed - calculate remaining attempts
    -- ========================================
    -- Return the most restrictive remaining count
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

PRINT 'Created hybrid CheckRateLimit procedure with IP + Email + Combo checking';
GO

-- =============================================
-- 2. Test the updated procedure
-- =============================================
PRINT '';
PRINT '==============================================';
PRINT 'Testing Hybrid Rate Limiting';
PRINT '==============================================';

DECLARE @IsAllowed BIT;
DECLARE @RemainingAttempts INT;
DECLARE @RetryAfterSeconds INT;
DECLARE @BlockReason NVARCHAR(500);

-- Test 1: Fresh IP + Email (should be allowed)
EXEC CheckRateLimit
    @IPAddress = '192.168.1.100',
    @Email = 'test@example.com',
    @Endpoint = 'admin_login',
    @IsAllowed = @IsAllowed OUTPUT,
    @RemainingAttempts = @RemainingAttempts OUTPUT,
    @RetryAfterSeconds = @RetryAfterSeconds OUTPUT,
    @BlockReason = @BlockReason OUTPUT;

PRINT 'Test 1 - Fresh request:';
PRINT '  IsAllowed: ' + CAST(@IsAllowed AS NVARCHAR);
PRINT '  RemainingAttempts: ' + CAST(@RemainingAttempts AS NVARCHAR);
PRINT '  RetryAfterSeconds: ' + CAST(@RetryAfterSeconds AS NVARCHAR);
PRINT '  BlockReason: ' + ISNULL(@BlockReason, 'NULL');
PRINT '';

-- =============================================
PRINT '==============================================';
PRINT 'Hybrid Rate Limiting Migration Complete!';
PRINT '==============================================';
PRINT '';
PRINT 'Rate Limit Configuration:';
PRINT '  - Per-IP: 20 attempts per 15 minutes';
PRINT '  - Per-Email: 7 attempts per 15 minutes';
PRINT '  - Per-Email-IP combo: 5 attempts per 15 minutes';
PRINT '';
PRINT 'This configuration:';
PRINT '  ✓ Allows multiple users from same IP (schools, offices)';
PRINT '  ✓ Prevents account-specific brute force attacks';
PRINT '  ✓ Detects and blocks targeted attacks quickly';
PRINT '  ✓ Maintains security without blocking legitimate users';
PRINT '';
GO
