-- =============================================
-- Initial Data Population
-- Version: 1.0
-- Date: 2025-11-09
-- Description: Populates initial reference data
-- =============================================

USE [your_database_name];
GO

PRINT '========================================';
PRINT 'Populating Initial Reference Data';
PRINT '========================================';
PRINT '';

-- =============================================
-- USER ROLES
-- =============================================
PRINT 'Inserting default user roles...';

SET IDENTITY_INSERT user_roles ON;

MERGE INTO user_roles AS target
USING (VALUES
    (1, 'Administrator', 'Full system access'),
    (2, 'Grant Manager', 'Manage grant activities and reports'),
    (3, 'Tutor', 'Access tutoring features'),
    (4, 'Advisor', 'Access advisement features'),
    (5, 'Student', 'Student access only'),
    (6, 'Read Only', 'View-only access to reports')
) AS source (role_id, role_name, description)
ON target.role_id = source.role_id
WHEN NOT MATCHED THEN
    INSERT (role_id, role_name, description)
    VALUES (source.role_id, source.role_name, source.description);

SET IDENTITY_INSERT user_roles OFF;

PRINT '✓ Inserted 6 user roles';

-- =============================================
-- CLASS CODES
-- =============================================
PRINT '';
PRINT 'Inserting class codes...';

MERGE INTO ClassCodes AS target
USING (VALUES
    (1, 'MATH'),
    (2, 'SCIENCE'),
    (3, 'ENGLISH'),
    (4, 'PROGRAMMING'),
    (5, 'CHEMISTRY'),
    (6, 'PHYSICS'),
    (7, 'BIOLOGY'),
    (8, 'HISTORY'),
    (9, 'OTHER')
) AS source (ClassCodeID, ClassCode)
ON target.ClassCodeID = source.ClassCodeID
WHEN NOT MATCHED THEN
    INSERT (ClassCodeID, ClassCode)
    VALUES (source.ClassCodeID, source.ClassCode);

PRINT '✓ Inserted class codes';

-- =============================================
-- DEFAULT ADMIN USER
-- =============================================
PRINT '';
PRINT 'Creating default admin user...';
PRINT '  Email: admin@example.com';
PRINT '  Password: ChangeMe123!';
PRINT '  ** IMPORTANT: Change this password immediately after first login **';

-- Check if admin user exists
IF NOT EXISTS (SELECT 1 FROM users WHERE email = 'admin@example.com')
BEGIN
    INSERT INTO users (email, password_hash, full_name, is_active, password_migration_required)
    VALUES (
        'admin@example.com',
        -- This is bcrypt hash of 'ChangeMe123!' - MUST be changed!
        '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewY5GyYILhJ5lW8K',
        'System Administrator',
        1,
        1  -- Force password change on first login
    );

    DECLARE @AdminUserID INT = SCOPE_IDENTITY();

    -- Assign Administrator role
    INSERT INTO user_role_assignments (user_id, role_id)
    VALUES (@AdminUserID, 1);  -- Administrator role

    PRINT '✓ Created default admin user';
END
ELSE
BEGIN
    PRINT '  Admin user already exists';
END

-- =============================================
-- COMPLETION MESSAGE
-- =============================================
PRINT '';
PRINT '========================================';
PRINT 'Initial Data Population Complete!';
PRINT '========================================';
PRINT '';
PRINT 'Default Credentials:';
PRINT '  Email: admin@example.com';
PRINT '  Password: ChangeMe123!';
PRINT '';
PRINT '⚠ SECURITY WARNING:';
PRINT '  Change the default admin password immediately!';
PRINT '  The password_migration_required flag is set to force a password change.';
PRINT '';
PRINT 'Next Steps:';
PRINT '  1. Login with default credentials';
PRINT '  2. Change admin password';
PRINT '  3. Create additional user accounts';
PRINT '  4. Configure grant-specific settings';
PRINT '========================================';
GO
