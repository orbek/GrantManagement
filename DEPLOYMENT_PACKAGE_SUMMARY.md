# Grant Tracking System - Complete Deployment Package Summary

**Generated:** November 9, 2025  
**Current Environment:** /home/user/Tutors_track/database/migrations

---

## 1. DATABASE SCHEMA INVENTORY

### Total Tables in System: 55 Tables

Complete list of all database tables:

```
1. acad_plan                           28. password_reset_tokens
2. acad_plan_code                      29. role_page_permissions
3. academic_plan                       30. REEFS_Attendance
4. Activities_previous_years           31. SharkPALS
5. advisement                          32. SMART_cohort
6. Advisement_previous_years           33. SoS_Cohort
7. Awareness_Campaigns                 34. SoS_course
8. BSRequirements                      35. spalstutor
9. ClassCodes                          36. StemFeedback
10. Cohort_Analysis_Results             37. Student_Advisor_Interactions
11. consolidated_graduated_students     38. student_grade
12. content                             39. Student_ID_Log
13. CurrentTerm                         40. Students_Demographics
14. dim_Date                            41. StudentsAttendance
15. dim_eventstype                      42. Summer_Bridge_Program
16. dim_InteractionService              43. TutorAvailability
17. enrollment                          44. TutorLogins
18. Event_Attendance                    45. TutorPasswordResets
19. Events                              46. Tutors
20. FTIC                                47. TutorSessionBookings
21. graduated_student_list              48. TutorSessionSettings
22. laptop_usage_log                    49. Undergraduate_Research
23. laptops                             50. user_role_assignments
24. NSC                                 51. user_roles
25. PACTS_cohort                        52. UserActivityLogs
26. page_permissions                    53. users
27. password_reset_tokens               54. WeeklyReportConfig
   (plus 1 additional: UserSessions)
   (plus 1 additional: StudentRecordAccessLog)
   (plus 3 rate limiting tables)
```

**Additional Tables Created by Migrations:**
- UserSessions (security/session management)
- StudentRecordAccessLog (FERPA compliance)
- RateLimitTracking (rate limiting)
- FailedLoginAttempts (security monitoring)
- BlockedIPs (IP blocking)

---

## 2. EXISTING SQL SCHEMA FILES

Location: `/home/user/Tutors_track/database/migrations/`

### Migration Files Present:

| File | Purpose | Status |
|------|---------|--------|
| `002_security_improvements_fixed.sql` | Session management & password migration | Ready |
| `003_rate_limiting.sql` | Rate limiting & brute-force protection | Ready |
| `003b_hybrid_rate_limiting.sql` | Enhanced IP + Email rate limiting | Ready |
| `003c_grant_rate_limit_permissions.sql` | Grant-specific rate limits | Ready |
| `booking_report_queries.sql` | Reporting queries | Ready |

### Key Tables Created by Migrations:

**002_security_improvements_fixed.sql creates:**
- UserSessions (session management)
- StudentRecordAccessLog (FERPA compliance)
- CleanupExpiredSessions (stored procedure)
- EnforceSessionLimit (stored procedure)

**003_rate_limiting.sql creates:**
- RateLimitTracking (IP/endpoint attempt tracking)
- FailedLoginAttempts (login failure logging)
- BlockedIPs (IP blocking list)
- CheckRateLimit (stored procedure)
- RecordRateLimitAttempt (stored procedure)
- RecordFailedLogin (stored procedure)
- CleanupRateLimits (stored procedure)
- GetRateLimitStatus (stored procedure)

---

## 3. CORE/ESSENTIAL TABLES FOR GRANT TRACKING SYSTEM

### A. AUTHENTICATION & USER MANAGEMENT (Required)

```
1. users
   - user_id (int, PK)
   - email (nvarchar, unique)
   - password_hash (nvarchar)
   - full_name (nvarchar)
   - is_temporary_password (bit)
   - is_active (bit)
   - created_at (datetime2)
   - updated_at (datetime2)
   - created_by (nvarchar)
   - last_login (datetime2)

2. user_roles
   - role_id (int, PK)
   - role_name (nvarchar)
   - description (nvarchar, nullable)
   - created_at (datetime2)

3. user_role_assignments
   - assignment_id (int, PK)
   - user_id (int, FK)
   - role_id (int, FK)
   - assigned_at (datetime2)
   - assigned_by (nvarchar)

4. page_permissions
   - permission_id (int, PK)
   - page_name (nvarchar)
   - page_title (nvarchar)
   - description (nvarchar)
   - created_at (datetime2)

5. role_page_permissions
   - id (int, PK)
   - role_id (int, FK)
   - permission_id (int, FK)
   - granted_at (datetime2)

6. password_reset_tokens
   - token_id (int, PK)
   - user_id (int, FK)
   - token (nvarchar)
   - expires_at (datetime2)
   - used (bit)
   - created_at (datetime2)

7. TutorLogins
   - TutorLoginID (int, PK)
   - EMPLID (nvarchar)
   - Email (nvarchar)
   - PasswordHash (nvarchar)
   - IsTemporaryPassword (bit)
   - IsActive (bit)
   - LastLogin (datetime)
   - CreatedAt (datetime)
   - UpdatedAt (datetime)
   - CreatedBy (nvarchar)

8. TutorPasswordResets
   - ResetID (int, PK)
   - TutorLoginID (int, FK)
   - Token (nvarchar)
   - ExpiresAt (datetime)
   - Used (bit)
   - CreatedAt (datetime)
```

### B. TUTORING OPERATIONS (Required)

```
9. Tutors
   - TutorID (int, PK)
   - TutorName (nvarchar)
   - Status (nvarchar)

10. TutorAvailability
    - AvailabilityID (int, PK)
    - EMPLID (varchar)
    - Term (varchar)
    - DayOfWeek (int)
    - StartTime (time)
    - EndTime (time)
    - IsActive (bit)
    - CreatedDate (datetime2)
    - CreatedBy (varchar)
    - ModifiedDate (datetime2)
    - ModifiedBy (varchar)

11. TutorSessionBookings
    - BookingID (int, PK)
    - TutorEMPLID (varchar)
    - StudentEMPLID (varchar)
    - Term (varchar)
    - SessionDate (date)
    - StartTime (time)
    - EndTime (time)
    - Duration (int)
    - Subject (varchar)
    - Topic (varchar)
    - Status (varchar)
    - StudentNotes (text)
    - TutorNotes (text)
    - BookingDate (datetime2)
    - CancelledDate (datetime2)
    - CancelledBy (varchar)
    - CancelReason (varchar)

12. Tutoring_Interactions
    - InteractionID (int, PK)
    - TutorID (nvarchar)
    - TutorName (nvarchar)
    - ClassCode (nvarchar)
    - SessionTopic (nvarchar)
    - StudentID (nvarchar)
    - LogTime (datetime)
    - Notes (nvarchar)
    - Modality (nvarchar)

13. TutorSessionSettings
    - SettingID (int, PK)
    - SettingKey (varchar)
    - SettingValue (varchar)
    - Description (varchar)
    - ModifiedDate (datetime2)
    - ModifiedBy (varchar)
```

### C. STUDENT/DEMOGRAPHICS DATA (Required)

```
14. Students_Demographics
    - EMPLID (bigint, PK)
    - STUDENT_NAME (nvarchar)
    - ETHNICITY (nvarchar)
    - GENDER (nvarchar)
    - STATE (nvarchar)
    - POSTAL (nvarchar)
    - STUDENT_PHONE (nvarchar)
    - STUDENT_CAMP_EMAIL (nvarchar)
    - STUDENT_PERSONAL_EMAIL (nvarchar)
    - AGE (int)

15. SharkPALS
    - PALS_ID (int, PK)
    - EMPLID (nvarchar)
    - Term (nvarchar)
    - Category (nvarchar)
    - CourseCode (varchar)
    - ClassReference (nvarchar)
    - DateAssigned (date)
    - CreatedDate (datetime2)
    - CreatedBy (nvarchar)
    - FacultyName (nvarchar)
```

### D. EVENTS & ENGAGEMENT (Required)

```
16. Events
    - Event_ID (int, PK)
    - Date (date)
    - EventTypeID (int, FK)
    - Title (varchar)
    - Presenter (varchar)
    - Time (time)
    - EventLocation (varchar)
    - EventFormat (nvarchar)

17. Event_Attendance
    - AttendanceID (int, PK)
    - EventID (int, FK)
    - StudentID (varchar)
    - StudentName (varchar)
    - Phone (varchar)
    - Email (varchar)
    - InterestedMajor (varchar)
    - LogTime (datetime)

18. dim_eventstype
    - EventTypeID (int, PK)
    - EventTypeName (varchar)
```

### E. GRANT TRACKING & REPORTING (Required for Grant Compliance)

```
19. Awareness_Campaigns
    - CampaignID (int, PK)
    - CampaignDate (date)
    - Description (nvarchar)
    - CampaignSize (int)
    - Method (nvarchar)
    - GrantYear (int)
    - Notes (nvarchar)
    - CreatedBy (nvarchar)
    - CreatedDate (datetime2)
    - ModifiedBy (nvarchar)
    - ModifiedDate (datetime2)
    - IsActive (bit)

20. dim_Date
    - Date (date, PK)
    - Grant_Year (nvarchar)
    - Term (nvarchar)
    - Month (tinyint)
    - Day (tinyint)
    - Term_Order (tinyint)
    - Academic_Year (nvarchar)
    - Term_Desc_Long (nvarchar)
    - Term_Desc (nvarchar)
    - End_of_Term (date)
    - Term_Code (smallint)

21. Summer_Bridge_Program
    - RecordID (int, PK)
    - Year (int)
    - GrantYear (int)
    - StudentID (nvarchar)
    - MathPreTestScore (decimal)
    - MathPostTestScore (decimal)
    - ChemistryPreTestScore (decimal)
    - ChemistryPostTestScore (decimal)
    - DateCreated (datetime2)
    - DateModified (datetime2)
    - CreatedBy (nvarchar)
    - ModifiedBy (nvarchar)
    - Notes (nvarchar)
    - IsActive (bit)
    - CARTScore (decimal)
    - CARTStatus (nvarchar)

22. Cohort_Analysis_Results
    - ID (int, PK)
    - StudentID (varchar)
    - FirstParticipationDate (date)
    - FirstParticipationTerm (varchar)
    - EnrollmentStatus (varchar)
    - TotalTermsEnrolled (int)
    - Ethnicity (varchar)
    - Gender (varchar)
    - Acad_Plan_Descr (varchar)
    - GraduationStatus (varchar)
    - Degree (varchar)
    - Completion_Term (varchar)
    - Confer_Dt (date)
    - TransferStatus (varchar)
    - Institution_Name (varchar)
    - Transfer_Major (varchar)
    - Pathway (varchar)
    - Field (varchar)
    - FinalStatus (varchar)
    - LastUpdated (datetime2)
    - DataVersion (varchar)

23. WeeklyReportConfig
    - ConfigID (int, PK)
    - ConfigName (nvarchar)
    - ReportType (nvarchar)
    - IsActive (bit)
    - PeriodType (nvarchar)
    - CustomStartDate (date)
    - CustomEndDate (date)
    - AcademicYearStart (int)
    - Recipients (nvarchar)
    - ScheduleEnabled (bit)
    - CronExpression (nvarchar)
    - CreatedBy (nvarchar)
    - CreatedAt (datetime2)
    - ModifiedBy (nvarchar)
    - ModifiedAt (datetime2)
```

### F. ACADEMIC TRACKING (Required)

```
24. academic_plan
    - EMPLID (bigint, PK)
    - ACAD_PLAN_DESCR (nvarchar)
    - ACAD_PROG (nvarchar)
    - HOME_CAMPUS (nvarchar)
    - STRM (smallint)
    - PROGRESS_BENCHMARK (nvarchar)
    - CUM_GPA (float)
    - And other academic fields

25. FTIC
    - EMPLID (bigint, PK)
    - FIRST_TERM (smallint)
    - FIRST_COMPLETION_TERM (smallint)
    - HIGHEST_DEGREE (nvarchar)

26. student_grade
    - EMPLID (bigint, PK)
    - Course (nvarchar)
    - Course_Title (nvarchar)
    - Grade (nvarchar)
    - Term (smallint)
    - Cumulative_GPA (float)
```

### G. ACTIVITY LOGGING & SECURITY (Required)

```
27. UserActivityLogs
    - LogID (int, PK)
    - ActionType (nvarchar)
    - UserEmail (nvarchar)
    - Details (nvarchar)
    - Result (nvarchar)
    - ErrorMessage (nvarchar)
    - Timestamp (datetime2)
    - IPAddress (nvarchar)
    - UserAgent (nvarchar)
    - DeviceInfo (nvarchar)
    - SessionID (nvarchar)
    - RequestID (nvarchar)
    - Severity (nvarchar)
    - Tags (nvarchar)
    - CreatedDate (datetime2)

28. UserSessions
    - SessionID (uniqueidentifier, PK)
    - UserEmail (nvarchar)
    - SessionToken (nvarchar)
    - CreatedAt (datetime2)
    - ExpiresAt (datetime2)
    - LastActivity (datetime2)
    - IPAddress (nvarchar)
    - UserAgent (nvarchar)
    - DeviceInfo (nvarchar)
    - IsActive (bit)
    - RevokedAt (datetime2)
    - RevokedBy (nvarchar)

29. StudentRecordAccessLog
    - AccessLogID (int, PK)
    - StudentID (bigint)
    - AccessedBy (nvarchar)
    - AccessType (nvarchar)
    - ResourceAccessed (nvarchar)
    - FieldsAccessed (nvarchar)
    - Purpose (nvarchar)
    - IPAddress (nvarchar)
    - UserAgent (nvarchar)
    - SessionID (uniqueidentifier)
    - AccessTimestamp (datetime2)

30. RateLimitTracking
    - RateLimitID (int, PK)
    - IPAddress (nvarchar)
    - Endpoint (nvarchar)
    - AttemptCount (int)
    - WindowStartTime (datetime2)
    - LastAttemptTime (datetime2)
    - IsBlocked (bit)
    - BlockedUntil (datetime2)
    - CreatedAt (datetime2)

31. FailedLoginAttempts
    - AttemptID (int, PK)
    - Email (nvarchar)
    - IPAddress (nvarchar)
    - UserAgent (nvarchar)
    - AttemptTime (datetime2)
    - FailureReason (nvarchar)

32. BlockedIPs
    - BlockID (int, PK)
    - IPAddress (nvarchar)
    - Reason (nvarchar)
    - BlockedAt (datetime2)
    - BlockedUntil (datetime2)
    - BlockedBy (nvarchar)
    - IsActive (bit)
    - UnblockedAt (datetime2)
    - UnblockedBy (nvarchar)
```

### H. OPTIONAL/SUPPORTING TABLES

```
- content (information storage)
- ClassCodes (class code reference)
- REEFS_Attendance (center attendance tracking)
- StemFeedback (satisfaction surveys)
- Tutoring_Interactions_Backup (backup data)
- Student_Advisor_Interactions (advising sessions)
- Undergraduate_Research (research participation)
- laptop_usage_log (device tracking)
- laptops (laptop inventory)
- dim_InteractionService (service type reference)
- And historical/analytical tables
```

---

## 4. DEPLOYMENT PRIORITIES

### Phase 1 - CRITICAL (Foundation)
Required for basic system operation:

1. **users** - Admin user management
2. **user_roles** - Role definitions
3. **user_role_assignments** - User-role mappings
4. **page_permissions** - Permission definitions
5. **role_page_permissions** - Role-permission mappings
6. **password_reset_tokens** - Password reset functionality

### Phase 2 - ESSENTIAL (Grant Tracking)
Required for grant compliance:

7. **Awareness_Campaigns** - Track COI engagement
8. **dim_Date** - Date dimensioning with grant year
9. **Summer_Bridge_Program** - Program participation
10. **Cohort_Analysis_Results** - Student outcome tracking
11. **WeeklyReportConfig** - Reporting configuration

### Phase 3 - OPERATIONAL (Daily Use)
Required for tutoring operations:

12. **Tutors** - Tutor registry
13. **TutorLogins** - Tutor authentication
14. **TutorSessionBookings** - Booking management
15. **Students_Demographics** - Student info
16. **SharkPALS** - Class assignments
17. **TutorAvailability** - Schedule management
18. **Tutoring_Interactions** - Session logging

### Phase 4 - SECURITY & MONITORING
Required for system security:

19. **UserActivityLogs** - Audit trail
20. **UserSessions** - Session management
21. **StudentRecordAccessLog** - FERPA compliance
22. **RateLimitTracking** - Rate limiting
23. **FailedLoginAttempts** - Login monitoring
24. **BlockedIPs** - IP blocking

### Phase 5 - ANALYTICS (Optional)
Supporting analytics and reporting:

25. **Events** - Event tracking
26. **Event_Attendance** - Attendance logging
27. **Cohort_Analysis_Results** - Cohort analysis
28. **student_grade** - Grade tracking
29. **FTIC** - First-time cohort tracking

---

## 5. DEPLOYMENT CHECKLIST

### Pre-Deployment
- [ ] Database server prepared and accessible
- [ ] SQL Server Management Studio available
- [ ] Backup of existing database (if upgrading)
- [ ] All migration files reviewed for accuracy

### Deployment Steps
- [ ] Run 001_initial_schema.sql (if exists)
- [ ] Run 002_security_improvements_fixed.sql
- [ ] Run 003_rate_limiting.sql
- [ ] Run 003b_hybrid_rate_limiting.sql
- [ ] Run 003c_grant_rate_limit_permissions.sql
- [ ] Verify all tables created successfully
- [ ] Verify all indexes created
- [ ] Verify all stored procedures created
- [ ] Run booking_report_queries.sql (if needed)

### Post-Deployment
- [ ] Test user authentication
- [ ] Test tutor authentication
- [ ] Test rate limiting functionality
- [ ] Verify FERPA compliance logging
- [ ] Test session management
- [ ] Review activity logs for successful deployment
- [ ] Set up scheduled maintenance jobs
  - [ ] CleanupExpiredSessions (daily)
  - [ ] CleanupRateLimits (daily)
- [ ] Configure email settings for password resets
- [ ] Run initial data load/migration

---

## 6. KEY STATISTICS

| Metric | Count |
|--------|-------|
| Total Tables (Schema) | 55 |
| Total Tables (with migrations) | 60 |
| Migration Files | 5 |
| Stored Procedures | 8+ |
| Core Tables (Phase 1-2) | 16 |
| Authentication Tables | 8 |
| Tutoring Tables | 5 |
| Reporting Tables | 4 |
| Security Tables | 5 |

---

## 7. DATABASE CONNECTION REQUIREMENTS

### SQL Server Configuration
- **Version:** SQL Server 2016+ recommended
- **Edition:** Standard or Enterprise
- **Authentication:** SQL Server Authentication
- **Network:** TLS/SSL encryption enabled

### ODBC Driver Fallback
1. ODBC Driver 18 for SQL Server (preferred)
2. ODBC Driver 17 for SQL Server
3. SQL Server Native Client 11.0
4. SQL Server (legacy)

### Connection String Parameters
```
Server=<server_address>
Database=<database_name>
Uid=<username>
Pwd=<password>
Encrypt=yes
TrustServerCertificate=yes
Connection Timeout=30
Command Timeout=30
```

---

## 8. MIGRATION FILE LOCATIONS

All files located in: `/home/user/Tutors_track/database/migrations/`

```
002_security_improvements_fixed.sql      ← Start here
003_rate_limiting.sql
003b_hybrid_rate_limiting.sql
003c_grant_rate_limit_permissions.sql
booking_report_queries.sql
```

---

## 9. DOCUMENTATION REFERENCES

Associated documentation files:
- `/home/user/Tutors_track/docs/schema.csv` - Complete column definitions
- `/home/user/Tutors_track/docs/TECHNICAL_STRUCTURE.md` - System architecture
- `/home/user/Tutors_track/docs/GRANT_METRICS_DOCUMENTATION.md` - Grant tracking details
- `/home/user/Tutors_track/docs/SECURITY_IMPLEMENTATION_STATUS.md` - Security details

---

## 10. SUPPORT & MAINTENANCE

### Regular Maintenance Tasks
- Run CleanupExpiredSessions weekly
- Run CleanupRateLimits weekly
- Archive old activity logs monthly
- Review blocked IPs for false positives
- Monitor failed login attempts
- Backup database daily

### Performance Optimization
- Monitor table sizes
- Review index usage
- Update statistics monthly
- Archive historical data annually

### Security Updates
- Review access logs monthly
- Audit user permissions quarterly
- Update rate limiting rules as needed
- Review and rotate tokens regularly

---

**Document Version:** 1.0  
**Last Updated:** November 9, 2025  
**Status:** Ready for Deployment
