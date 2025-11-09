-- =============================================
-- Complete Database Schema for Grant Tracking System
-- Version: 1.0
-- Date: 2025-11-09
-- Description: Creates all tables needed for a new grant tracking deployment
-- =============================================

-- This script creates a complete grant tracking database from scratch
-- Run this on a new database to set up all required tables

USE [your_database_name];
GO

PRINT '========================================';
PRINT 'Starting Grant Tracking Database Setup';
PRINT '========================================';
PRINT '';

-- =============================================
-- SECTION 1: AUTHENTICATION & USER MANAGEMENT
-- =============================================
PRINT 'Creating Authentication & User Management tables...';

-- users table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'users')
BEGIN
    CREATE TABLE users (
        user_id INT IDENTITY(1,1) PRIMARY KEY,
        email NVARCHAR(255) NOT NULL UNIQUE,
        password_hash NVARCHAR(255) NOT NULL,
        full_name NVARCHAR(255) NOT NULL,
        is_active BIT NOT NULL DEFAULT 1,
        password_migration_required BIT NOT NULL DEFAULT 1,
        created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
        updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),
        last_login DATETIME2 NULL
    );
    PRINT '✓ Created users table';
END
GO

-- user_roles table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'user_roles')
BEGIN
    CREATE TABLE user_roles (
        role_id INT IDENTITY(1,1) PRIMARY KEY,
        role_name NVARCHAR(100) NOT NULL UNIQUE,
        description NVARCHAR(500) NULL,
        is_active BIT NOT NULL DEFAULT 1,
        created_at DATETIME2 NOT NULL DEFAULT GETDATE()
    );
    PRINT '✓ Created user_roles table';
END
GO

-- user_role_assignments table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'user_role_assignments')
BEGIN
    CREATE TABLE user_role_assignments (
        assignment_id INT IDENTITY(1,1) PRIMARY KEY,
        user_id INT NOT NULL,
        role_id INT NOT NULL,
        assigned_at DATETIME2 NOT NULL DEFAULT GETDATE(),
        assigned_by INT NULL,
        CONSTRAINT FK_UserRoleAssignment_User FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
        CONSTRAINT FK_UserRoleAssignment_Role FOREIGN KEY (role_id) REFERENCES user_roles(role_id) ON DELETE CASCADE
    );
    PRINT '✓ Created user_role_assignments table';
END
GO

-- password_reset_tokens table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'password_reset_tokens')
BEGIN
    CREATE TABLE password_reset_tokens (
        token_id INT IDENTITY(1,1) PRIMARY KEY,
        user_id INT NOT NULL,
        token NVARCHAR(255) NOT NULL UNIQUE,
        expires_at DATETIME2 NOT NULL,
        used BIT NOT NULL DEFAULT 0,
        created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_PasswordReset_User FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );
    PRINT '✓ Created password_reset_tokens table';
END
GO

-- =============================================
-- SECTION 2: SESSION MANAGEMENT & SECURITY
-- =============================================
PRINT '';
PRINT 'Creating Session Management & Security tables...';

-- UserSessions table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'UserSessions')
BEGIN
    CREATE TABLE UserSessions (
        SessionID UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        UserEmail NVARCHAR(255) NOT NULL,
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

    CREATE INDEX IX_UserSessions_UserEmail ON UserSessions(UserEmail);
    CREATE INDEX IX_UserSessions_SessionToken ON UserSessions(SessionToken);
    CREATE INDEX IX_UserSessions_ExpiresAt ON UserSessions(ExpiresAt);
    CREATE INDEX IX_UserSessions_IsActive ON UserSessions(IsActive);

    PRINT '✓ Created UserSessions table';
END
GO

-- StudentRecordAccessLog table (FERPA compliance)
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'StudentRecordAccessLog')
BEGIN
    CREATE TABLE StudentRecordAccessLog (
        AccessLogID INT IDENTITY(1,1) PRIMARY KEY,
        StudentID BIGINT NOT NULL,
        AccessedBy NVARCHAR(255) NOT NULL,
        AccessType NVARCHAR(100) NOT NULL,
        ResourceAccessed NVARCHAR(510) NULL,
        FieldsAccessed NVARCHAR(MAX) NULL,
        Purpose NVARCHAR(500) NULL,
        IPAddress NVARCHAR(90) NULL,
        UserAgent NVARCHAR(1000) NULL,
        SessionID UNIQUEIDENTIFIER NULL,
        AccessTimestamp DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
        CONSTRAINT FK_StudentRecordAccessLog_Sessions FOREIGN KEY (SessionID)
            REFERENCES UserSessions(SessionID) ON DELETE SET NULL
    );

    CREATE INDEX IX_StudentRecordAccessLog_StudentID ON StudentRecordAccessLog(StudentID);
    CREATE INDEX IX_StudentRecordAccessLog_AccessedBy ON StudentRecordAccessLog(AccessedBy);
    CREATE INDEX IX_StudentRecordAccessLog_AccessTimestamp ON StudentRecordAccessLog(AccessTimestamp);
    CREATE INDEX IX_StudentRecordAccessLog_AccessType ON StudentRecordAccessLog(AccessType);

    PRINT '✓ Created StudentRecordAccessLog table';
END
GO

-- RateLimitTracking table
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
        CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE()
    );

    CREATE INDEX IX_RateLimit_IP_Endpoint ON RateLimitTracking(IPAddress, Endpoint, WindowStartTime);
    CREATE INDEX IX_RateLimit_Blocked ON RateLimitTracking(IsBlocked, BlockedUntil);

    PRINT '✓ Created RateLimitTracking table';
END
GO

-- FailedLoginAttempts table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'FailedLoginAttempts')
BEGIN
    CREATE TABLE FailedLoginAttempts (
        AttemptID INT IDENTITY(1,1) PRIMARY KEY,
        Email NVARCHAR(255) NOT NULL,
        IPAddress NVARCHAR(90) NULL,
        UserAgent NVARCHAR(1000) NULL,
        AttemptTime DATETIME2 NOT NULL DEFAULT GETDATE(),
        FailureReason NVARCHAR(500) NULL
    );

    CREATE INDEX IX_FailedLogin_Email_Time ON FailedLoginAttempts(Email, AttemptTime);
    CREATE INDEX IX_FailedLogin_IP_Time ON FailedLoginAttempts(IPAddress, AttemptTime);
    CREATE INDEX IX_FailedLogin_Time ON FailedLoginAttempts(AttemptTime);

    PRINT '✓ Created FailedLoginAttempts table';
END
GO

-- BlockedIPs table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'BlockedIPs')
BEGIN
    CREATE TABLE BlockedIPs (
        BlockID INT IDENTITY(1,1) PRIMARY KEY,
        IPAddress NVARCHAR(90) NOT NULL UNIQUE,
        Reason NVARCHAR(1000) NOT NULL,
        BlockedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
        BlockedUntil DATETIME2 NULL,
        BlockedBy NVARCHAR(255) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        UnblockedAt DATETIME2 NULL,
        UnblockedBy NVARCHAR(255) NULL
    );

    CREATE INDEX IX_BlockedIP_Active ON BlockedIPs(IPAddress, IsActive);
    CREATE INDEX IX_BlockedIP_Until ON BlockedIPs(BlockedUntil);

    PRINT '✓ Created BlockedIPs table';
END
GO

-- =============================================
-- SECTION 3: TUTORING SYSTEM
-- =============================================
PRINT '';
PRINT 'Creating Tutoring System tables...';

-- Tutors table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Tutors')
BEGIN
    CREATE TABLE Tutors (
        TutorID INT IDENTITY(1,1) PRIMARY KEY,
        EMPLID BIGINT UNIQUE,
        FirstName NVARCHAR(100),
        LastName NVARCHAR(100),
        Email NVARCHAR(255) UNIQUE,
        Password NVARCHAR(255),
        IsActive BIT NOT NULL DEFAULT 1,
        CreatedAt DATETIME2 DEFAULT GETDATE(),
        UpdatedAt DATETIME2 DEFAULT GETDATE()
    );
    PRINT '✓ Created Tutors table';
END
GO

-- ClassCodes table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ClassCodes')
BEGIN
    CREATE TABLE ClassCodes (
        ClassCodeID TINYINT PRIMARY KEY,
        ClassCode NVARCHAR(100) NOT NULL
    );
    PRINT '✓ Created ClassCodes table';
END
GO

-- Tutoring_Interactions table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Tutoring_Interactions')
BEGIN
    CREATE TABLE Tutoring_Interactions (
        InteractionID INT IDENTITY(1,1) PRIMARY KEY,
        TutorEMPLID BIGINT,
        StudentEMPLID BIGINT,
        InteractionDate DATETIME2,
        ClassCode NVARCHAR(100),
        Topic NVARCHAR(500),
        Modality NVARCHAR(100),
        Duration INT,
        Notes NVARCHAR(MAX),
        CreatedAt DATETIME2 DEFAULT GETDATE()
    );

    CREATE INDEX IX_TutoringInteraction_Tutor ON Tutoring_Interactions(TutorEMPLID);
    CREATE INDEX IX_TutoringInteraction_Student ON Tutoring_Interactions(StudentEMPLID);
    CREATE INDEX IX_TutoringInteraction_Date ON Tutoring_Interactions(InteractionDate);

    PRINT '✓ Created Tutoring_Interactions table';
END
GO

-- TutorAvailability table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'TutorAvailability')
BEGIN
    CREATE TABLE TutorAvailability (
        AvailabilityID INT IDENTITY(1,1) PRIMARY KEY,
        TutorID INT NOT NULL,
        DayOfWeek TINYINT NOT NULL,
        StartTime TIME NOT NULL,
        EndTime TIME NOT NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        CONSTRAINT FK_TutorAvailability_Tutor FOREIGN KEY (TutorID) REFERENCES Tutors(TutorID)
    );
    PRINT '✓ Created TutorAvailability table';
END
GO

-- TutorSessionBookings table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'TutorSessionBookings')
BEGIN
    CREATE TABLE TutorSessionBookings (
        BookingID INT IDENTITY(1,1) PRIMARY KEY,
        StudentEMPLID BIGINT NOT NULL,
        TutorID INT NOT NULL,
        BookingDate DATETIME2 NOT NULL,
        StartTime TIME NOT NULL,
        EndTime TIME NOT NULL,
        Subject NVARCHAR(255),
        Status NVARCHAR(50) NOT NULL DEFAULT 'Scheduled',
        CreatedAt DATETIME2 DEFAULT GETDATE(),
        CONSTRAINT FK_TutorBooking_Tutor FOREIGN KEY (TutorID) REFERENCES Tutors(TutorID)
    );

    CREATE INDEX IX_TutorBooking_Student ON TutorSessionBookings(StudentEMPLID);
    CREATE INDEX IX_TutorBooking_Tutor ON TutorSessionBookings(TutorID);
    CREATE INDEX IX_TutorBooking_Date ON TutorSessionBookings(BookingDate);

    PRINT '✓ Created TutorSessionBookings table';
END
GO

-- =============================================
-- SECTION 4: EVENTS & ATTENDANCE
-- =============================================
PRINT '';
PRINT 'Creating Events & Attendance tables...';

-- Events table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Events')
BEGIN
    CREATE TABLE Events (
        EventID INT IDENTITY(1,1) PRIMARY KEY,
        EventName NVARCHAR(255) NOT NULL,
        EventDate DATE NOT NULL,
        EventTime TIME NULL,
        Location NVARCHAR(255),
        Description NVARCHAR(MAX),
        EventType NVARCHAR(100),
        Capacity INT,
        IsActive BIT NOT NULL DEFAULT 1,
        CreatedBy NVARCHAR(255),
        CreatedAt DATETIME2 DEFAULT GETDATE()
    );

    CREATE INDEX IX_Events_Date ON Events(EventDate);
    CREATE INDEX IX_Events_Type ON Events(EventType);

    PRINT '✓ Created Events table';
END
GO

-- Event_Attendance table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Event_Attendance')
BEGIN
    CREATE TABLE Event_Attendance (
        AttendanceID INT IDENTITY(1,1) PRIMARY KEY,
        EventID INT NOT NULL,
        StudentEMPLID BIGINT NOT NULL,
        CheckInTime DATETIME2 DEFAULT GETDATE(),
        CheckOutTime DATETIME2 NULL,
        Notes NVARCHAR(MAX),
        CONSTRAINT FK_EventAttendance_Event FOREIGN KEY (EventID) REFERENCES Events(EventID)
    );

    CREATE INDEX IX_EventAttendance_Event ON Event_Attendance(EventID);
    CREATE INDEX IX_EventAttendance_Student ON Event_Attendance(StudentEMPLID);

    PRINT '✓ Created Event_Attendance table';
END
GO

-- =============================================
-- SECTION 5: STUDENT DEMOGRAPHICS
-- =============================================
PRINT '';
PRINT 'Creating Student Demographics tables...';

-- Students_Demographics table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Students_Demographics')
BEGIN
    CREATE TABLE Students_Demographics (
        EMPLID BIGINT PRIMARY KEY,
        NAME_DISPLAY NVARCHAR(255),
        EMAIL_ADDR NVARCHAR(255),
        GENDER NVARCHAR(50),
        ETHNICITY NVARCHAR(100),
        HOME_CAMPUS NVARCHAR(100),
        ACAD_PROG NVARCHAR(100),
        CreatedAt DATETIME2 DEFAULT GETDATE(),
        UpdatedAt DATETIME2 DEFAULT GETDATE()
    );

    CREATE INDEX IX_StudentDemographics_Email ON Students_Demographics(EMAIL_ADDR);

    PRINT '✓ Created Students_Demographics table';
END
GO

-- =============================================
-- SECTION 6: ACADEMIC TRACKING
-- =============================================
PRINT '';
PRINT 'Creating Academic Tracking tables...';

-- academic_plan table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'academic_plan')
BEGIN
    CREATE TABLE academic_plan (
        EMPLID BIGINT NOT NULL,
        ACAD_PLAN_DESCR NVARCHAR(100),
        ACAD_PLAN NVARCHAR(100),
        ACAD_PROG NVARCHAR(100),
        HOME_CAMPUS NVARCHAR(100),
        STRM SMALLINT,
        PROGRESS_BENCHMARK NVARCHAR(100),
        GRAD_AA BIT,
        GRAD_AS BIT,
        GRAD_BACH BIT,
        GRAD_CCC BIT,
        CUM_GPA FLOAT,
        STRM_GPA_TOTCUM FLOAT
    );

    CREATE INDEX IX_AcademicPlan_EMPLID ON academic_plan(EMPLID);

    PRINT '✓ Created academic_plan table';
END
GO

-- =============================================
-- SECTION 7: GRANT CAMPAIGNS & AWARENESS
-- =============================================
PRINT '';
PRINT 'Creating Grant Campaigns tables...';

-- Awareness_Campaigns table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Awareness_Campaigns')
BEGIN
    CREATE TABLE Awareness_Campaigns (
        CampaignID INT IDENTITY(1,1) PRIMARY KEY,
        CampaignDate DATE NOT NULL,
        Description NVARCHAR(1000) NOT NULL,
        CampaignSize INT NOT NULL,
        Method NVARCHAR(400) NOT NULL,
        GrantYear INT NOT NULL,
        Notes NVARCHAR(MAX),
        CreatedBy NVARCHAR(400),
        CreatedDate DATETIME2 DEFAULT GETDATE(),
        ModifiedBy NVARCHAR(400),
        ModifiedDate DATETIME2 DEFAULT GETDATE(),
        IsActive BIT DEFAULT 1
    );

    CREATE INDEX IX_AwarenessCampaign_Date ON Awareness_Campaigns(CampaignDate);
    CREATE INDEX IX_AwarenessCampaign_Year ON Awareness_Campaigns(GrantYear);

    PRINT '✓ Created Awareness_Campaigns table';
END
GO

-- =============================================
-- SECTION 8: REPORTING & ANALYTICS
-- =============================================
PRINT '';
PRINT 'Creating Reporting & Analytics tables...';

-- dim_Date table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'dim_Date')
BEGIN
    CREATE TABLE dim_Date (
        DateKey INT PRIMARY KEY,
        FullDate DATE NOT NULL,
        DayOfWeek TINYINT,
        DayName NVARCHAR(10),
        DayOfMonth TINYINT,
        DayOfYear SMALLINT,
        WeekOfYear TINYINT,
        MonthName NVARCHAR(10),
        MonthOfYear TINYINT,
        Quarter TINYINT,
        Year SMALLINT,
        IsWeekend BIT,
        IsHoliday BIT
    );
    PRINT '✓ Created dim_Date table';
END
GO

-- WeeklyReportConfig table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'WeeklyReportConfig')
BEGIN
    CREATE TABLE WeeklyReportConfig (
        ConfigID INT IDENTITY(1,1) PRIMARY KEY,
        ReportName NVARCHAR(255) NOT NULL,
        Recipients NVARCHAR(MAX) NOT NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        DayOfWeek TINYINT NOT NULL,
        CreatedAt DATETIME2 DEFAULT GETDATE(),
        UpdatedAt DATETIME2 DEFAULT GETDATE()
    );
    PRINT '✓ Created WeeklyReportConfig table';
END
GO

-- =============================================
-- COMPLETION MESSAGE
-- =============================================
PRINT '';
PRINT '========================================';
PRINT 'Database Schema Creation Complete!';
PRINT '========================================';
PRINT '';
PRINT 'Created Tables:';
PRINT '  Authentication: users, user_roles, user_role_assignments, password_reset_tokens';
PRINT '  Security: UserSessions, StudentRecordAccessLog, RateLimitTracking, FailedLoginAttempts, BlockedIPs';
PRINT '  Tutoring: Tutors, ClassCodes, Tutoring_Interactions, TutorAvailability, TutorSessionBookings';
PRINT '  Events: Events, Event_Attendance';
PRINT '  Students: Students_Demographics';
PRINT '  Academic: academic_plan';
PRINT '  Campaigns: Awareness_Campaigns';
PRINT '  Reporting: dim_Date, WeeklyReportConfig';
PRINT '';
PRINT 'Next Steps:';
PRINT '  1. Run 002_stored_procedures.sql to create stored procedures';
PRINT '  2. Run 003_initial_data.sql to populate reference data';
PRINT '  3. Configure Azure Functions connection';
PRINT '  4. Deploy frontend application';
PRINT '========================================';
GO
