-- =====================================================
-- TUTOR BOOKING REPORT QUERIES
-- Purpose: Investigate date mismatch issues in the tutor booking system
-- =====================================================

-- =====================================================
-- QUERY 1: COMPREHENSIVE BOOKING REPORT
-- Shows all bookings with student info, tutor info, booking date vs session date
-- =====================================================
SELECT
    tsb.BookingID,
    tsb.StudentEMPLID,
    student.STUDENT_NAME as StudentName,
    student.STUDENT_CAMP_EMAIL as StudentEmail,
    tsb.TutorEMPLID,
    tutor.STUDENT_NAME as TutorName,
    tutor.STUDENT_CAMP_EMAIL as TutorEmail,
    tsb.Term,

    -- Key date fields for investigation
    tsb.BookingDate as WhenStudentBooked,
    tsb.SessionDate as SessionScheduledFor,
    DATENAME(WEEKDAY, tsb.SessionDate) as SessionDayOfWeek,
    DATEDIFF(day, tsb.BookingDate, tsb.SessionDate) as DaysInAdvance,

    -- Time details
    tsb.StartTime,
    tsb.EndTime,
    tsb.Duration,

    -- Session details
    tsb.Subject,
    tsb.Topic,
    tsb.Status,
    tsb.StudentNotes,
    tsb.TutorNotes,

    -- Cancellation info (if applicable)
    tsb.CancelledDate,
    tsb.CancelledBy,
    tsb.CancelReason,

    -- Formatted dates for easy reading
    CONVERT(varchar, tsb.BookingDate, 120) as BookingDateFormatted,
    CONVERT(varchar, tsb.SessionDate, 120) as SessionDateFormatted
FROM TutorSessionBookings tsb
INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
ORDER BY tsb.BookingDate DESC, tsb.SessionDate DESC;


-- =====================================================
-- QUERY 2: FILTER BY SPECIFIC TUTOR
-- Replace '4000209471' with the tutor's EMPLID you want to investigate
-- =====================================================
SELECT
    tsb.BookingID,
    student.STUDENT_NAME as StudentName,
    tutor.STUDENT_NAME as TutorName,
    tsb.BookingDate as WhenBooked,
    tsb.SessionDate as SessionFor,
    DATENAME(WEEKDAY, tsb.SessionDate) as DayOfWeek,
    CONCAT(tsb.StartTime, ' - ', tsb.EndTime) as TimeSlot,
    tsb.Subject,
    tsb.Status,
    DATEDIFF(day, tsb.BookingDate, tsb.SessionDate) as DaysAhead
FROM TutorSessionBookings tsb
INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
WHERE tsb.TutorEMPLID = '4000209471'  -- Replace with actual tutor EMPLID
ORDER BY tsb.SessionDate DESC;


-- =====================================================
-- QUERY 3: FILTER BY DATE RANGE
-- Shows bookings for sessions scheduled within a specific date range
-- =====================================================
SELECT
    tsb.BookingID,
    student.STUDENT_NAME as StudentName,
    tutor.STUDENT_NAME as TutorName,
    tsb.BookingDate as WhenBooked,
    tsb.SessionDate as SessionFor,
    DATENAME(WEEKDAY, tsb.SessionDate) as DayOfWeek,
    CONCAT(tsb.StartTime, ' - ', tsb.EndTime) as TimeSlot,
    tsb.Subject,
    tsb.Status
FROM TutorSessionBookings tsb
INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
WHERE tsb.SessionDate BETWEEN '2025-11-01' AND '2025-11-30'  -- Adjust dates as needed
ORDER BY tsb.SessionDate, tsb.StartTime;


-- =====================================================
-- QUERY 4: FILTER BY CURRENT TERM
-- Shows all bookings for the current academic term
-- =====================================================
SELECT
    tsb.BookingID,
    tsb.Term,
    student.STUDENT_NAME as StudentName,
    tutor.STUDENT_NAME as TutorName,
    tsb.BookingDate as WhenBooked,
    tsb.SessionDate as SessionFor,
    DATENAME(WEEKDAY, tsb.SessionDate) as DayOfWeek,
    CONCAT(tsb.StartTime, ' - ', tsb.EndTime) as TimeSlot,
    tsb.Subject,
    tsb.Status
FROM TutorSessionBookings tsb
INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
WHERE tsb.Term = 'Fall 2025'  -- Adjust term as needed
ORDER BY tsb.SessionDate DESC;


-- =====================================================
-- QUERY 5: IDENTIFY POTENTIAL DATE MISMATCH ISSUES
-- Shows bookings where the day of week might not match tutor availability
-- =====================================================
SELECT
    tsb.BookingID,
    student.STUDENT_NAME as StudentName,
    tutor.STUDENT_NAME as TutorName,
    tsb.SessionDate,
    DATENAME(WEEKDAY, tsb.SessionDate) as SessionDayOfWeek,
    DATEPART(WEEKDAY, tsb.SessionDate) - 1 as DayOfWeekNumber,  -- 0=Sunday, 6=Saturday
    CONCAT(tsb.StartTime, ' - ', tsb.EndTime) as BookedTimeSlot,
    tsb.Status,

    -- Check if tutor has availability for this day
    (SELECT COUNT(*)
     FROM TutorAvailability ta
     WHERE ta.EMPLID = tsb.TutorEMPLID
     AND ta.Term = tsb.Term
     AND ta.DayOfWeek = CASE
         WHEN DATEPART(WEEKDAY, tsb.SessionDate) = 1 THEN 0  -- Sunday
         ELSE DATEPART(WEEKDAY, tsb.SessionDate) - 1
     END
     AND ta.IsActive = 1) as TutorHasAvailabilityThisDay
FROM TutorSessionBookings tsb
INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
WHERE tsb.Status = 'Scheduled'
ORDER BY tsb.SessionDate DESC;


-- =====================================================
-- QUERY 6: SUMMARY STATISTICS BY TUTOR
-- Shows booking statistics for each tutor
-- =====================================================
SELECT
    tsb.TutorEMPLID,
    tutor.STUDENT_NAME as TutorName,
    COUNT(*) as TotalBookings,
    SUM(CASE WHEN tsb.Status = 'Scheduled' THEN 1 ELSE 0 END) as ScheduledSessions,
    SUM(CASE WHEN tsb.Status = 'Completed' THEN 1 ELSE 0 END) as CompletedSessions,
    SUM(CASE WHEN tsb.Status = 'Cancelled' THEN 1 ELSE 0 END) as CancelledSessions,
    SUM(CASE WHEN tsb.Status = 'NoShow' THEN 1 ELSE 0 END) as NoShowSessions,
    AVG(DATEDIFF(day, tsb.BookingDate, tsb.SessionDate)) as AvgDaysInAdvance,
    MIN(tsb.SessionDate) as EarliestSession,
    MAX(tsb.SessionDate) as LatestSession
FROM TutorSessionBookings tsb
INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
GROUP BY tsb.TutorEMPLID, tutor.STUDENT_NAME
ORDER BY TotalBookings DESC;


-- =====================================================
-- QUERY 7: BOOKINGS WITH TIMEZONE INFO
-- Shows booking times with explicit timezone information
-- =====================================================
SELECT
    tsb.BookingID,
    student.STUDENT_NAME as StudentName,
    tutor.STUDENT_NAME as TutorName,

    -- Show full datetime stamps
    tsb.BookingDate AT TIME ZONE 'Eastern Standard Time' as BookingDateTimeEST,
    CONCAT(CONVERT(varchar, tsb.SessionDate, 107), ' ', tsb.StartTime) as SessionDateTime,

    tsb.SessionDate,
    DATENAME(WEEKDAY, tsb.SessionDate) as SessionDayOfWeek,
    CONCAT(tsb.StartTime, ' - ', tsb.EndTime) as TimeSlot,
    tsb.Subject,
    tsb.Status
FROM TutorSessionBookings tsb
INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
WHERE tsb.Status IN ('Scheduled', 'Completed')
ORDER BY tsb.BookingDate DESC;


-- =====================================================
-- QUERY 8: CHECK TUTOR AVAILABILITY
-- Shows what days/times a specific tutor is available
-- Replace EMPLID with the tutor you want to check
-- =====================================================
SELECT
    ta.EMPLID,
    sd.STUDENT_NAME as TutorName,
    ta.Term,
    ta.DayOfWeek,
    CASE ta.DayOfWeek
        WHEN 0 THEN 'Sunday'
        WHEN 1 THEN 'Monday'
        WHEN 2 THEN 'Tuesday'
        WHEN 3 THEN 'Wednesday'
        WHEN 4 THEN 'Thursday'
        WHEN 5 THEN 'Friday'
        WHEN 6 THEN 'Saturday'
    END as DayName,
    ta.StartTime,
    ta.EndTime,
    ta.IsActive,
    ta.CreatedDate,
    ta.ModifiedDate
FROM TutorAvailability ta
INNER JOIN Students_Demographics sd ON ta.EMPLID = sd.EMPLID
WHERE ta.EMPLID = '4000209471'  -- Replace with actual tutor EMPLID
AND ta.IsActive = 1
ORDER BY ta.DayOfWeek, ta.StartTime;


-- =====================================================
-- QUERY 9: RECENT BOOKINGS (LAST 30 DAYS)
-- Shows all bookings made in the last 30 days
-- =====================================================
SELECT
    tsb.BookingID,
    student.STUDENT_NAME as StudentName,
    tutor.STUDENT_NAME as TutorName,
    tsb.BookingDate as WhenBooked,
    DATEDIFF(day, tsb.BookingDate, GETDATE()) as DaysAgo,
    tsb.SessionDate as SessionFor,
    DATENAME(WEEKDAY, tsb.SessionDate) as DayOfWeek,
    CONCAT(tsb.StartTime, ' - ', tsb.EndTime) as TimeSlot,
    tsb.Subject,
    tsb.Status
FROM TutorSessionBookings tsb
INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
WHERE tsb.BookingDate >= DATEADD(day, -30, GETDATE())
ORDER BY tsb.BookingDate DESC;


-- =====================================================
-- QUERY 10: EXPORT-FRIENDLY FORMAT
-- Simple format suitable for exporting to Excel
-- =====================================================
SELECT
    tsb.BookingID as 'Booking ID',
    student.STUDENT_NAME as 'Student Name',
    student.STUDENT_CAMP_EMAIL as 'Student Email',
    tutor.STUDENT_NAME as 'Tutor Name',
    tutor.STUDENT_CAMP_EMAIL as 'Tutor Email',
    CONVERT(varchar, tsb.BookingDate, 101) as 'Date Booked (MM/DD/YYYY)',
    CONVERT(varchar, tsb.SessionDate, 101) as 'Session Date (MM/DD/YYYY)',
    DATENAME(WEEKDAY, tsb.SessionDate) as 'Day of Week',
    tsb.StartTime as 'Start Time',
    tsb.EndTime as 'End Time',
    tsb.Duration as 'Duration (min)',
    tsb.Subject,
    tsb.Topic,
    tsb.Status
FROM TutorSessionBookings tsb
INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
ORDER BY tsb.SessionDate DESC, tsb.StartTime;
