import azure.functions as func
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id
from ..utils.term_utils import get_term_date_range

import logging
import json
import os
import datetime as dt
import pytz
from .email_utils import send_email

EST = pytz.timezone('America/New_York')


def get_weekly_report_config(payload, cursor, conn):
    """Return the most recent active weekly report configuration."""
    try:
        cursor.execute(
            """
            SELECT TOP 1 ConfigID, ConfigName, ReportType, IsActive, PeriodType,
                   CustomStartDate, CustomEndDate, AcademicYearStart,
                   AcademicYearStartDay, AcademicYearEnd, AcademicYearEndDay,
                   Recipients, EmailSubjectTemplate, IncludeAIInsights,
                   EmailFormat, ScheduleEnabled, CronExpression, TimezoneOffset
            FROM WeeklyReportConfig
            WHERE IsActive = 1
            ORDER BY CreatedAt DESC
            """
        )
        row = cursor.fetchone()
        if row:
            config = {
                "ConfigID": row[0],
                "ConfigName": row[1],
                "ReportType": row[2],
                "IsActive": bool(row[3]),
                "PeriodType": row[4],
                "CustomStartDate": row[5].isoformat() if row[5] else None,
                "CustomEndDate": row[6].isoformat() if row[6] else None,
                "AcademicYearStart": row[7],
                "AcademicYearStartDay": row[8],
                "AcademicYearEnd": row[9],
                "AcademicYearEndDay": row[10],
                "Recipients": row[11],
                "EmailSubjectTemplate": row[12],
                "IncludeAIInsights": bool(row[13]),
                "EmailFormat": row[14],
                "ScheduleEnabled": bool(row[15]),
                "CronExpression": row[16],
                "TimezoneOffset": row[17],
            }
        else:
            config = None
        return func.HttpResponse(
            json.dumps({"status": "success", "config": config}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error fetching weekly report config: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def save_weekly_report_config(payload, cursor, conn):
    """Insert or update weekly report configuration."""
    try:
        config_id = payload.get("config_id")
        recipients = payload.get("recipients")
        period_type = payload.get("period_type")
        custom_start = payload.get("custom_start_date")
        custom_end = payload.get("custom_end_date")
        email_subject = payload.get("email_subject_template", "Weekly Report")
        include_ai = int(payload.get("include_ai_insights", 1))
        created_by = payload.get("created_by", "system")

        # Auto-generate cron expression from schedule parameters
        cron_expression = None
        timezone_offset = -4  # EST is UTC-4 (EDT is UTC-4, EST standard is UTC-5, but typically using EDT)

        schedule_frequency = payload.get("schedule_frequency")
        schedule_time = payload.get("schedule_time")  # Format: "HH:MM" in EST
        schedule_day_of_week = payload.get("schedule_day_of_week")  # e.g., "Monday"
        schedule_day_of_month = payload.get("schedule_day_of_month")  # e.g., 1-31

        if schedule_frequency and schedule_time:
            # Parse time (expected in EST, e.g., "08:00")
            try:
                time_parts = schedule_time.split(":")
                hour_est = int(time_parts[0])
                minute = int(time_parts[1]) if len(time_parts) > 1 else 0

                # Store cron in EST time - the should_run() function will handle timezone conversion
                hour = hour_est

                if schedule_frequency == "weekly" and schedule_day_of_week:
                    # Map day names to cron day numbers (0=Sunday, 1=Monday, etc.)
                    day_map = {
                        "Sunday": 0, "Monday": 1, "Tuesday": 2, "Wednesday": 3,
                        "Thursday": 4, "Friday": 5, "Saturday": 6
                    }
                    day_num = day_map.get(schedule_day_of_week, 1)
                    # Cron format: second minute hour day month day_of_week (in EST)
                    cron_expression = f"0 {minute} {hour} * * {day_num}"

                elif schedule_frequency == "monthly" and schedule_day_of_month:
                    # Monthly on specific day
                    cron_expression = f"0 {minute} {hour} {schedule_day_of_month} * *"

                logging.info(f"Generated cron expression: {cron_expression} (EST time: {schedule_time})")
            except (ValueError, IndexError) as e:
                logging.warning(f"Failed to parse schedule time '{schedule_time}': {e}")

        if config_id:
            cursor.execute(
                """
                UPDATE WeeklyReportConfig
                SET Recipients=?, PeriodType=?, CustomStartDate=?,
                    CustomEndDate=?, EmailSubjectTemplate=?,
                    IncludeAIInsights=?, CronExpression=?, TimezoneOffset=?,
                    ModifiedBy=?, ModifiedAt=GETDATE()
                WHERE ConfigID=?
                """,
                (
                    recipients,
                    period_type,
                    custom_start,
                    custom_end,
                    email_subject,
                    include_ai,
                    cron_expression,
                    timezone_offset,
                    created_by,
                    config_id,
                ),
            )
        else:
            cursor.execute(
                """
                INSERT INTO WeeklyReportConfig
                    (ConfigName, ReportType, IsActive, PeriodType,
                     CustomStartDate, CustomEndDate, Recipients,
                     EmailSubjectTemplate, IncludeAIInsights,
                     CronExpression, TimezoneOffset,
                     ScheduleEnabled, CreatedBy, CreatedAt)
                VALUES (?, 'Weekly', 1, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, GETDATE())
                """,
                (
                    payload.get("config_name", "Default"),
                    period_type,
                    custom_start,
                    custom_end,
                    recipients,
                    email_subject,
                    include_ai,
                    cron_expression,
                    timezone_offset,
                    created_by,
                ),
            )
            cursor.execute("SELECT @@IDENTITY")
            config_id = cursor.fetchone()[0]
        conn.commit()
        return func.HttpResponse(
            json.dumps({"status": "success", "config_id": int(config_id)}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error saving weekly report config: {e}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def list_weekly_report_configs(payload, cursor, conn):
    """Return all active weekly report configurations."""
    try:
        cursor.execute(
            """
            SELECT ConfigID, ConfigName, ReportType, IsActive, PeriodType,
                   CustomStartDate, CustomEndDate, Recipients,
                   EmailSubjectTemplate, IncludeAIInsights, EmailFormat,
                   ScheduleEnabled, CronExpression, TimezoneOffset,
                   CreatedBy, CreatedAt, ModifiedBy, ModifiedAt
            FROM WeeklyReportConfig
            WHERE IsActive = 1
            ORDER BY CreatedAt DESC
            """
        )
        configs = []
        for row in cursor.fetchall():
            configs.append({
                "ConfigID": row[0],
                "ConfigName": row[1],
                "ReportType": row[2],
                "IsActive": bool(row[3]),
                "PeriodType": row[4],
                "CustomStartDate": row[5].isoformat() if row[5] else None,
                "CustomEndDate": row[6].isoformat() if row[6] else None,
                "Recipients": row[7],
                "EmailSubjectTemplate": row[8],
                "IncludeAIInsights": bool(row[9]),
                "EmailFormat": row[10],
                "ScheduleEnabled": bool(row[11]),
                "CronExpression": row[12],
                "TimezoneOffset": row[13],
                "CreatedBy": row[14],
                "CreatedAt": row[15].isoformat() if row[15] else None,
                "ModifiedBy": row[16],
                "ModifiedAt": row[17].isoformat() if row[17] else None,
            })
        return func.HttpResponse(
            json.dumps({"status": "success", "configs": configs}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error listing weekly report configs: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def delete_weekly_report_config(payload, cursor, conn):
    """Delete a weekly report configuration."""
    try:
        config_id = payload.get("config_id")

        if not config_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "config_id is required"}),
                mimetype="application/json",
                status_code=400,
            )

        # Soft delete by setting IsActive to 0
        cursor.execute(
            """
            UPDATE WeeklyReportConfig
            SET IsActive = 0, ScheduleEnabled = 0, ModifiedAt = GETDATE()
            WHERE ConfigID = ?
            """,
            (config_id,)
        )

        if cursor.rowcount == 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Configuration not found"}),
                mimetype="application/json",
                status_code=404,
            )

        conn.commit()
        logging.info(f"Configuration {config_id} deleted successfully")

        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": "Configuration deleted successfully",
                "config_id": config_id
            }),
            mimetype="application/json",
            status_code=200,
        )

    except Exception as e:
        logging.error(f"Error deleting weekly report config: {e}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def manage_weekly_report_config(payload, cursor, conn):
    """Dispatcher for weekly report configuration actions."""
    action = payload.get("action")
    if action == "get_active":
        return get_weekly_report_config(payload, cursor, conn)
    if action == "list":
        return list_weekly_report_configs(payload, cursor, conn)
    if action == "save":
        config_payload = payload.get("config_data", {})
        if "user_email" in payload:
            config_payload.setdefault("created_by", payload["user_email"])
        return save_weekly_report_config(config_payload, cursor, conn)
    if action == "toggle_schedule":
        toggle_payload = payload.get("toggle_data", {})
        if "user_email" in payload:
            toggle_payload.setdefault("updated_by", payload["user_email"])
        return toggle_schedule_status(toggle_payload, cursor, conn)
    if action == "delete":
        delete_payload = payload.get("delete_data", {})
        return delete_weekly_report_config(delete_payload, cursor, conn)
    return func.HttpResponse(
        json.dumps({"status": "error", "message": f"Unknown action {action}"}),
        mimetype="application/json",
        status_code=400,
    )


def _query_single(cursor, query, params):
    cursor.execute(query, params)
    row = cursor.fetchone()
    return row[0] if row and row[0] is not None else 0


# Note: get_term_date_range() has been moved to utils.term_utils for consistency
# and is imported at the top of this file


def _query_undergrad_research(cursor, start_date, end_date):
    """
    Query undergraduate research records that fall within the date range.
    Includes records where:
    1. DateAssigned is between start_date and end_date, OR
    2. DateAssigned is NULL and the term overlaps with the date range
    """
    try:
        # Parse dates if they're strings
        if isinstance(start_date, str):
            start_date_obj = dt.datetime.strptime(start_date, "%Y-%m-%d").date()
        else:
            start_date_obj = start_date
        
        if isinstance(end_date, str):
            end_date_obj = dt.datetime.strptime(end_date, "%Y-%m-%d").date()
        else:
            end_date_obj = end_date
        
        # First, get count of records with DateAssigned in range
        count_with_date = _query_single(
            cursor,
            "SELECT COUNT(*) FROM Undergraduate_Research WHERE DateAssigned IS NOT NULL AND DateAssigned BETWEEN ? AND ?",
            (start_date_obj, end_date_obj),
        )
        
        # Then, get records with NULL DateAssigned and check if term overlaps
        cursor.execute(
            "SELECT Term FROM Undergraduate_Research WHERE DateAssigned IS NULL AND Term IS NOT NULL",
        )
        
        rows = cursor.fetchall()
        # Log warning if processing large number of records
        if len(rows) > 1000:
            logging.warning(f"Processing {len(rows)} undergraduate research records with NULL DateAssigned")
        
        count_by_term = 0
        for row in rows:
            term = row[0]
            if term:
                term_start, term_end = get_term_date_range(term)
                if term_start and term_end:
                    # Check if term date range overlaps with query date range
                    if term_start <= end_date_obj and term_end >= start_date_obj:
                        count_by_term += 1
        
        return count_with_date + count_by_term
        
    except Exception as e:
        logging.error(f"Error querying undergraduate research: {e}")
        # Fallback to simple DateAssigned query
        try:
            return _query_single(
                cursor,
                "SELECT COUNT(*) FROM Undergraduate_Research WHERE DateAssigned BETWEEN ? AND ?",
                (start_date_obj, end_date_obj),
            )
        except Exception:
            return 0


def generate_weekly_report(payload, cursor, conn):
    """Generate metrics for the given period and optional year-to-date."""
    try:
        start_date = payload.get("start_date")
        end_date = payload.get("end_date")
        ytd_start = payload.get("ytd_start")
        include_ai = bool(payload.get("include_ai", True))
        if not start_date or not end_date:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "start_date and end_date required"}),
                mimetype="application/json",
                status_code=400,
            )

        week = {
            "tutoring_sessions": _query_single(
                cursor,
                "SELECT COUNT(*) FROM Tutoring_Interactions WHERE CONVERT(date, LogTime) BETWEEN ? AND ?",
                (start_date, end_date),
            ),
            "event_attendance": _query_single(
                cursor,
                "SELECT COUNT(*) FROM Event_Attendance ea JOIN Events e ON ea.EventID = e.Event_ID WHERE CAST(e.Date AS DATE) BETWEEN ? AND ?",
                (start_date, end_date),
            ),
            "reefs_attendance": _query_single(
                cursor,
                "SELECT COUNT(*) FROM REEFS_Attendance WHERE CAST(LogTime AS DATE) BETWEEN ? AND ?",
                (start_date, end_date),
            ),
            "advisement_interactions": _query_single(
                cursor,
                "SELECT COUNT(*) FROM Student_Advisor_Interactions WHERE CAST(InteractionDate AS DATE) BETWEEN ? AND ?",
                (start_date, end_date),
            ),
            "undergrad_research": _query_undergrad_research(
                cursor,
                start_date,
                end_date,
            ),
        }
        row = _query_single(
            cursor,
            "SELECT COUNT(*), AVG(CAST(score AS FLOAT)) FROM StemFeedback WHERE CAST(ts_utc AS DATE) BETWEEN ? AND ?",
            (start_date, end_date),
        )
        cursor.execute(
            "SELECT COUNT(*), AVG(CAST(score AS FLOAT)) FROM StemFeedback WHERE CAST(ts_utc AS DATE) BETWEEN ? AND ?",
            (start_date, end_date),
        )
        r = cursor.fetchone()
        week["feedback_responses"] = r[0] or 0
        week["avg_feedback_score"] = round(float(r[1]), 2) if r[1] is not None else 0

        # Additional breakdowns
        cursor.execute(
            """
            SELECT TutorName, COUNT(*)
            FROM Tutoring_Interactions
            WHERE CONVERT(date, LogTime) BETWEEN ? AND ?
            GROUP BY TutorName
            """,
            (start_date, end_date),
        )
        week["tutoring_by_tutor"] = {row[0]: row[1] for row in cursor.fetchall()}        # Get event attendance by type (summary)
        cursor.execute(
            """
            SELECT det.EventTypeName, COUNT(*)
            FROM Event_Attendance ea
            JOIN Events e ON ea.EventID = e.Event_ID
            JOIN dim_eventstype det ON e.EventTypeID = det.EventTypeID
            WHERE CAST(e.Date AS DATE) BETWEEN ? AND ?
            GROUP BY det.EventTypeName
            ORDER BY COUNT(*) DESC
            """,
            (start_date, end_date),
        )
        week["event_by_type"] = {row[0]: row[1] for row in cursor.fetchall()}

        # Get detailed event attendance by type and title
        cursor.execute(
            """
            SELECT det.EventTypeName, e.Title, COUNT(*)
            FROM Event_Attendance ea
            JOIN Events e ON ea.EventID = e.Event_ID
            JOIN dim_eventstype det ON e.EventTypeID = det.EventTypeID
            WHERE CAST(e.Date AS DATE) BETWEEN ? AND ?
            GROUP BY det.EventTypeName, e.Title
            ORDER BY det.EventTypeName, COUNT(*) DESC
            """,
            (start_date, end_date),
        )
        
        # Organize events by type with detailed breakdown
        week["event_details_by_type"] = {}
        for event_type, event_title, count in cursor.fetchall():
            if event_type not in week["event_details_by_type"]:
                week["event_details_by_type"][event_type] = {}
            week["event_details_by_type"][event_type][event_title] = count

        cursor.execute(
            """
            SELECT reason, COUNT(*) FROM (
                SELECT LTRIM(RTRIM(value)) AS reason
                FROM REEFS_Attendance
                CROSS APPLY STRING_SPLIT(ISNULL(VisitReasons, ''), ',')
                WHERE CAST(LogTime AS DATE) BETWEEN ? AND ?
            ) r
            WHERE reason <> ''
            GROUP BY reason
            """,
            (start_date, end_date),
        )
        week["reefs_by_reason"] = {row[0]: row[1] for row in cursor.fetchall()}

        cursor.execute(
            """
            SELECT
                SUM(CASE WHEN DATEPART(hour, LogTime) < 12 THEN 1 ELSE 0 END),
                SUM(CASE WHEN DATEPART(hour, LogTime) BETWEEN 12 AND 16 THEN 1 ELSE 0 END),
                SUM(CASE WHEN DATEPART(hour, LogTime) >= 17 THEN 1 ELSE 0 END)
            FROM REEFS_Attendance
            WHERE CAST(LogTime AS DATE) BETWEEN ? AND ?
            """,
            (start_date, end_date),
        )
        row = cursor.fetchone()
        week["reefs_by_shift"] = {
            "morning": row[0] or 0,
            "afternoon": row[1] or 0,
            "evening": row[2] or 0,
        }

        cursor.execute(
            """
            SELECT AdvisorUsername, Modality, COUNT(*)
            FROM Student_Advisor_Interactions
            WHERE CAST(InteractionDate AS DATE) BETWEEN ? AND ?
            GROUP BY AdvisorUsername, Modality
            """,
            (start_date, end_date),
        )
        advisor_data = {}
        for advisor, modality, cnt in cursor.fetchall():
            advisor_data.setdefault(advisor, {})[modality] = cnt
        week["advisement_by_advisor"] = advisor_data

        if ytd_start:
            ytd = {
                "tutoring_sessions": _query_single(
                    cursor,
                    "SELECT COUNT(*) FROM Tutoring_Interactions WHERE CONVERT(date, LogTime) BETWEEN ? AND ?",
                    (ytd_start, end_date),
                ),
                "event_attendance": _query_single(
                    cursor,
                    "SELECT COUNT(*) FROM Event_Attendance ea JOIN Events e ON ea.EventID = e.Event_ID WHERE CAST(e.Date AS DATE) BETWEEN ? AND ?",
                    (ytd_start, end_date),
                ),
                "reefs_attendance": _query_single(
                    cursor,
                    "SELECT COUNT(*) FROM REEFS_Attendance WHERE CAST(LogTime AS DATE) BETWEEN ? AND ?",
                    (ytd_start, end_date),
                ),
                "advisement_interactions": _query_single(
                    cursor,
                    "SELECT COUNT(*) FROM Student_Advisor_Interactions WHERE CAST(InteractionDate AS DATE) BETWEEN ? AND ?",
                    (ytd_start, end_date),
                ),
                "undergrad_research": _query_undergrad_research(
                    cursor,
                    ytd_start,
                    end_date,
                ),
            }
            cursor.execute(
                "SELECT COUNT(*), AVG(CAST(score AS FLOAT)) FROM StemFeedback WHERE CAST(ts_utc AS DATE) BETWEEN ? AND ?",
                (ytd_start, end_date),
            )
            r = cursor.fetchone()
            ytd["feedback_responses"] = r[0] or 0
            ytd["avg_feedback_score"] = round(float(r[1]), 2) if r[1] is not None else 0

            # Additional breakdowns for YTD
            cursor.execute(
                """
                SELECT TutorName, COUNT(*)
                FROM Tutoring_Interactions
                WHERE CONVERT(date, LogTime) BETWEEN ? AND ?
                GROUP BY TutorName
                """,
                (ytd_start, end_date),
            )
            ytd["tutoring_by_tutor"] = {row[0]: row[1] for row in cursor.fetchall()}            # Get YTD event attendance by type (summary)
            cursor.execute(
                """
                SELECT det.EventTypeName, COUNT(*)
                FROM Event_Attendance ea
                JOIN Events e ON ea.EventID = e.Event_ID
                JOIN dim_eventstype det ON e.EventTypeID = det.EventTypeID
                WHERE CAST(e.Date AS DATE) BETWEEN ? AND ?
                GROUP BY det.EventTypeName
                ORDER BY COUNT(*) DESC
                """,
                (ytd_start, end_date),
            )
            ytd["event_by_type"] = {row[0]: row[1] for row in cursor.fetchall()}

            # Get detailed YTD event attendance by type and title
            cursor.execute(
                """
                SELECT det.EventTypeName, e.Title, COUNT(*)
                FROM Event_Attendance ea
                JOIN Events e ON ea.EventID = e.Event_ID
                JOIN dim_eventstype det ON e.EventTypeID = det.EventTypeID
                WHERE CAST(e.Date AS DATE) BETWEEN ? AND ?
                GROUP BY det.EventTypeName, e.Title
                ORDER BY det.EventTypeName, COUNT(*) DESC
                """,
                (ytd_start, end_date),
            )
            
            # Organize YTD events by type with detailed breakdown
            ytd["event_details_by_type"] = {}
            for event_type, event_title, count in cursor.fetchall():
                if event_type not in ytd["event_details_by_type"]:
                    ytd["event_details_by_type"][event_type] = {}
                ytd["event_details_by_type"][event_type][event_title] = count

            cursor.execute(
                """
                SELECT reason, COUNT(*) FROM (
                    SELECT LTRIM(RTRIM(value)) AS reason
                    FROM REEFS_Attendance
                    CROSS APPLY STRING_SPLIT(ISNULL(VisitReasons, ''), ',')
                    WHERE CAST(LogTime AS DATE) BETWEEN ? AND ?
                ) r
                WHERE reason <> ''
                GROUP BY reason
                """,
                (ytd_start, end_date),
            )
            ytd["reefs_by_reason"] = {row[0]: row[1] for row in cursor.fetchall()}

            cursor.execute(
                """
                SELECT
                    SUM(CASE WHEN DATEPART(hour, LogTime) < 12 THEN 1 ELSE 0 END),
                    SUM(CASE WHEN DATEPART(hour, LogTime) BETWEEN 12 AND 16 THEN 1 ELSE 0 END),
                    SUM(CASE WHEN DATEPART(hour, LogTime) >= 17 THEN 1 ELSE 0 END)
                FROM REEFS_Attendance
                WHERE CAST(LogTime AS DATE) BETWEEN ? AND ?
                """,
                (ytd_start, end_date),
            )
            row = cursor.fetchone()
            ytd["reefs_by_shift"] = {
                "morning": row[0] or 0,
                "afternoon": row[1] or 0,
                "evening": row[2] or 0,
            }

            cursor.execute(
                """
                SELECT AdvisorUsername, Modality, COUNT(*)
                FROM Student_Advisor_Interactions
                WHERE CAST(InteractionDate AS DATE) BETWEEN ? AND ?
                GROUP BY AdvisorUsername, Modality
                """,
                (ytd_start, end_date),
            )
            advisor_data = {}
            for advisor, modality, cnt in cursor.fetchall():
                advisor_data.setdefault(advisor, {})[modality] = cnt
            ytd["advisement_by_advisor"] = advisor_data

            # Summer Bridge participants (YTD): count distinct students for the program year matching YTD start year
            try:
                ytd_year = dt.date.fromisoformat(str(ytd_start)[:10]).year
                ytd["summer_bridge_participants"] = _query_single(
                    cursor,
                    """
                    SELECT COUNT(DISTINCT StudentID)
                    FROM Summer_Bridge_Program
                    WHERE IsActive = 1 AND Year = ?
                    """,
                    (ytd_year,),
                )
            except Exception as e:
                logging.error(f"Error counting Summer Bridge YTD participants: {e}")
                ytd["summer_bridge_participants"] = 0
        else:
            ytd = {}

        ai_text = ""
        if include_ai:
            try:
                from google import genai
                api_key = os.getenv("GEMINI_API_KEY")
                if api_key:
                    client = genai.Client(api_key=api_key)
                    prompt = (
                        "Generate a concise, professional paragraph summary of these STEM PACTS metrics. "
                        "Write in a narrative style highlighting key trends, achievements, and notable patterns. "
                        "For emphasis, use HTML bold tags like <b>187</b> for numbers, NOT markdown asterisks. "
                        "Output clean HTML text with <b> and </b> tags around important numbers. "
                        "Do not use bullet points, lists, or markdown formatting like **text**. "
                        "Keep it to 3-4 sentences that flow together as a cohesive paragraph. "
                        f"Weekly metrics: {week}. Year-to-date metrics: {ytd}."                    )
                    resp = client.models.generate_content(
                        model="gemma-3-27b-it",
                        contents=prompt,
                    )
                    ai_text = resp.text
                    
                    # Convert any remaining markdown bold to HTML bold as fallback
                    import re
                    ai_text = re.sub(r'\*\*(.*?)\*\*', r'<b>\1</b>', ai_text)
                    
                    # Remove markdown code block backticks (```html and ``` at start/end)
                    ai_text = re.sub(r'^```html\s*', '', ai_text, flags=re.IGNORECASE)
                    ai_text = re.sub(r'\s*```$', '', ai_text)
                    ai_text = ai_text.strip()
                else:
                    ai_text = "GEMINI_API_KEY not configured"
            except Exception as e:
                logging.error(f"AI generation failed: {e}")
                ai_text = "AI insights unavailable"

        return func.HttpResponse(
            json.dumps({"status": "success", "weekly": week, "ytd": ytd, "ai_summary": ai_text}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error generating weekly report: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def send_generic_email(payload, cursor, conn):
    """Send an email using configured Gmail account."""
    to_addr = payload.get("to")
    subject = payload.get("subject", "Weekly Report")
    body = payload.get("body", "")
    html = bool(payload.get("html"))
    try:
        send_email(to_addr, subject, body, html=html)
        return func.HttpResponse(
            json.dumps({"status": "success"}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Failed to send email: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def toggle_schedule_status(payload, cursor, conn):
    """Toggle the ScheduleEnabled status for a weekly report configuration."""
    try:
        config_id = payload.get("config_id")
        enabled = payload.get("enabled")  # True or False
        updated_by = payload.get("updated_by", "system")
        
        if config_id is None or enabled is None:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "config_id and enabled are required"}),
                mimetype="application/json",
                status_code=400,
            )
        
        # Update the ScheduleEnabled status
        cursor.execute(
            """
            UPDATE WeeklyReportConfig 
            SET ScheduleEnabled = ?, ModifiedBy = ?, ModifiedAt = GETDATE()
            WHERE ConfigID = ? AND IsActive = 1
            """,
            (int(enabled), updated_by, config_id)
        )
        
        if cursor.rowcount == 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Configuration not found or not active"}),
                mimetype="application/json",
                status_code=404,
            )
        
        conn.commit()
        
        status_text = "enabled" if enabled else "disabled"
        logging.info(f"Schedule {status_text} for config {config_id} by {updated_by}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success", 
                "message": f"Schedule {status_text} successfully",
                "config_id": config_id,
                "enabled": enabled
            }),
            mimetype="application/json",
            status_code=200,
        )
        
    except Exception as e:
        logging.error(f"Error toggling schedule status: {e}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )
