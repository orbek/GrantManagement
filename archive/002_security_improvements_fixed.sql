-- =============================================
-- Security Improvements Migration (FIXED)
-- Version: 002_fixed
-- Date: 2025-11-09
-- Description: Adds session management and password migration support
-- Fixed: UserEmail column length to match users.email
-- =============================================

USE [your_database_name];
GO

-- =============================================
-- 1. Add password_migration_required column to users table
-- =============================================
IF NOT EXISTS (
    SELECT * FROM sys.columns
    WHERE object_id = OBJECT_ID(N'users')
    AND name = 'password_migration_required'
)
BEGIN
    ALTER TABLE users
    ADD password_migration_required BIT NOT NULL DEFAULT 1;

    PRINT 'Added password_migration_required column to users table';
END
ELSE
BEGIN
    PRINT 'password_migration_required column already exists in users table';
END
GO

-- Mark all existing users as requiring password migration
UPDATE users
SET password_migration_required = 1
WHERE password_migration_required = 0;

PRINT 'Marked existing users for password migration';
GO

-- =============================================
-- 2. Create UserSessions table for server-side session management
-- Note: UserEmail must match the exact length of users.email column
-- =============================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'UserSessions')
BEGIN
    CREATE TABLE UserSessions (
        SessionID UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        UserEmail NVARCHAR(255) NOT NULL,  -- Changed from 510 to 255 to match users.email
        SessionToken NVARCHAR(100) NOT NULL UNIQUE,
        CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
        ExpiresAt DATETIME2 NOT NULL,
        LastActivity DATETIME2 NOT NULL DEFAULT GETDATE(),
        IPAddress NVARCHAR(90) NULL,
        UserAgent NVARCHAR(1000) NULL,
        DeviceInfo NVARCHAR(510) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        RevokedAt DATETIME2 NULL,
        RevokedBy NVARCHAR(510) NULL,
        RevokeReason NVARCHAR(500) NULL,
        CONSTRAINT FK_UserSessions_Users FOREIGN KEY (UserEmail)
            REFERENCES users(email) ON DELETE CASCADE
    );

    -- Create indexes for performance
    CREATE INDEX IX_UserSessions_UserEmail ON UserSessions(UserEmail);
    CREATE INDEX IX_UserSessions_SessionToken ON UserSessions(SessionToken);
    CREATE INDEX IX_UserSessions_ExpiresAt ON UserSessions(ExpiresAt);
    CREATE INDEX IX_UserSessions_IsActive ON UserSessions(IsActive);

    PRINT 'Created UserSessions table with indexes';
END
ELSE
BEGIN
    PRINT 'UserSessions table already exists';
END
GO

-- =============================================
-- 3. Add StudentRecordAccessLog table for FERPA compliance
-- =============================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'StudentRecordAccessLog')
BEGIN
    CREATE TABLE StudentRecordAccessLog (
        AccessLogID INT IDENTITY(1,1) PRIMARY KEY,
        StudentID BIGINT NOT NULL,
        AccessedBy NVARCHAR(255) NOT NULL,  -- Changed from 510 to 255 to match users.email
        AccessType NVARCHAR(100) NOT NULL, -- 'view', 'edit', 'export', 'delete'
        ResourceAccessed NVARCHAR(510) NULL, -- Which page/endpoint
        FieldsAccessed NVARCHAR(MAX) NULL, -- JSON array of fields accessed
        Purpose NVARCHAR(500) NULL, -- Reason for access
        IPAddress NVARCHAR(90) NULL,
        UserAgent NVARCHAR(1000) NULL,
        SessionID UNIQUEIDENTIFIER NULL,
        AccessTimestamp DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
        CONSTRAINT FK_StudentRecordAccessLog_Sessions FOREIGN KEY (SessionID)
            REFERENCES UserSessions(SessionID) ON DELETE SET NULL
    );

    -- Create indexes for performance and compliance queries
    CREATE INDEX IX_StudentRecordAccessLog_StudentID ON StudentRecordAccessLog(StudentID);
    CREATE INDEX IX_StudentRecordAccessLog_AccessedBy ON StudentRecordAccessLog(AccessedBy);
    CREATE INDEX IX_StudentRecordAccessLog_AccessTimestamp ON StudentRecordAccessLog(AccessTimestamp);
    CREATE INDEX IX_StudentRecordAccessLog_AccessType ON StudentRecordAccessLog(AccessType);

    PRINT 'Created StudentRecordAccessLog table for FERPA compliance';
END
ELSE
BEGIN
    PRINT 'StudentRecordAccessLog table already exists';
END
GO

-- =============================================
-- 4. Create stored procedure for session cleanup
-- =============================================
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

PRINT 'Created CleanupExpiredSessions stored procedure';
GO

-- =============================================
-- 5. Create stored procedure for enforcing session limits
-- =============================================
IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'EnforceSessionLimit')
BEGIN
    DROP PROCEDURE EnforceSessionLimit;
END
GO

CREATE PROCEDURE EnforceSessionLimit
    @UserEmail NVARCHAR(255),  -- Changed from 510 to 255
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

PRINT 'Created EnforceSessionLimit stored procedure';
GO

-- =============================================
-- Migration Complete
-- =============================================
PRINT '========================================';
PRINT 'Security Improvements Migration Complete';
PRINT '========================================';
PRINT 'Changes applied:';
PRINT '  1. Added password_migration_required to users table';
PRINT '  2. Created UserSessions table for session management';
PRINT '  3. Created StudentRecordAccessLog for FERPA compliance';
PRINT '  4. Created CleanupExpiredSessions stored procedure';
PRINT '  5. Created EnforceSessionLimit stored procedure';
PRINT '';
PRINT 'Next steps:';
PRINT '  - Deploy updated Azure Functions with bcrypt support';
PRINT '  - Users will be prompted to change passwords on next login';
PRINT '  - Run CleanupExpiredSessions periodically (recommend daily)';
PRINT '========================================';
GO
