import json
import pytz
import datetime as dt
import logging
import azure.functions as func
from .email_utils import send_email, event_attendance_email
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id


def register_event_attendance(payload, cursor, conn):
    event_id = payload["event_id"]
    student_id = payload["student_id"]

    # Validate student ID format
    if student_id and not validate_numeric_id(student_id, min_length=10, max_length=10):
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Invalid Student ID format"}),
            mimetype="application/json",
            status_code=400,
            headers=get_cors_headers()
        )

    cursor.execute(
        "INSERT INTO Event_Attendance (EventID, StudentID, LogTime) VALUES (?, ?, ?)",
        (event_id, student_id, dt.datetime.now(pytz.timezone('America/New_York'))),
    )
    conn.commit()
    cursor.execute("SELECT STUDENT_NAME, STUDENT_CAMP_EMAIL FROM Students_Demographics WHERE EMPLID = ?", (student_id,))
    student_row = cursor.fetchone()
    cursor.execute("SELECT Title, Presenter, Time, EventTypeName FROM Events e JOIN dim_eventstype et ON e.EventTypeID = et.EventTypeID WHERE e.Event_ID = ?", (event_id,))
    event_row = cursor.fetchone()
    event_details = f"{event_row[0]} by {event_row[1]} at {event_row[2]} ({event_row[3]})" if event_row else "Event details unavailable"
    if student_row and student_row[1]:
        send_email(
            to_address=student_row[1],
            subject="Event Attendance Confirmation",
            body=event_attendance_email(student_row[0], event_details),
        )
    return func.HttpResponse(json.dumps({"student_name": student_row[0]}), mimetype="application/json", status_code=200)


def register_outreach_attendance(payload, cursor, conn):
    event_id = payload["event_id"]
    student_name = payload["student_name"]
    phone = payload.get("phone")
    email = payload.get("email")
    major = payload.get("interested_major")

    # Validate email format if provided
    if email and not validate_input_string(email, max_length=100, pattern=r'^[\w\.-]+@[\w\.-]+\.\w+$'):
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Invalid email format"}),
            mimetype="application/json",
            status_code=400,
            headers=get_cors_headers()
        )

    # Validate student name if provided
    if student_name and not validate_input_string(student_name, max_length=200):
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Invalid name format"}),
            mimetype="application/json",
            status_code=400,
            headers=get_cors_headers()
        )

    cursor.execute(
        """INSERT INTO Event_Attendance (EventID, StudentID, LogTime, Phone, Email, InterestedMajor)
                VALUES (?, ?, ?, ?, ?, ?)""",
        (event_id, None, dt.datetime.now(pytz.timezone('America/New_York')), phone, email, major),
    )
    conn.commit()
    if email:
        send_email(
            to_address=email,
            subject="Event Attendance Confirmation",
            body=event_attendance_email(student_name, f"Event ID: {event_id}"),
        )
    return func.HttpResponse("Outreach attendance recorded", status_code=200)


def get_event_attendance(payload, cursor, conn):
    """Return attendance records for a specific event."""
    event_id = payload.get("event_id")
    if not event_id:
        return func.HttpResponse(
            json.dumps({"error": "event_id parameter is required"}),
            mimetype="application/json",
            status_code=400,
        )

    try:
        cursor.execute(
            """
            SELECT AttendanceID, EventID, StudentID, LogTime, Phone, Email, InterestedMajor
            FROM Event_Attendance
            WHERE EventID = ?
            ORDER BY LogTime DESC
            """,
            (event_id,),
        )

        attendance = []
        for row in cursor.fetchall():
            attendance.append(
                {
                    "attendance_id": row[0],
                    "event_id": row[1],
                    "student_id": row[2],
                    "log_time": row[3].isoformat() if row[3] else None,
                    "phone": row[4],
                    "email": row[5],
                    "interested_major": row[6],
                }
            )

        return func.HttpResponse(
            json.dumps(attendance),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error getting event attendance: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def get_reefs_attendance(payload, cursor, conn):
    """Retrieve REEFS attendance records with optional filtering."""
    try:
        start_date = payload.get("start_date")
        end_date = payload.get("end_date")
        visit_reason_filter = payload.get("visit_reason_filter")

        logging.info(
            f"Getting REEFS attendance - Start: {start_date}, End: {end_date}, Reason: {visit_reason_filter}"
        )

        query = """
            SELECT ra.AttendanceID, ra.StudentID,
                   ISNULL(sd.STUDENT_NAME, 'Unknown') as StudentName,
                   ISNULL(sd.STUDENT_CAMP_EMAIL, 'No email') as StudentEmail,
                   ISNULL(sd.STUDENT_PHONE, 'No phone') as StudentPhone,
                   ISNULL(ra.DeviceID, 'Unknown') as DeviceID,
                   ISNULL(ra.Location, 'Unknown') as Location,
                   ISNULL(ra.VisitReasons, 'No reasons') as VisitReasons,
                   ra.LogTime, ra.CreatedAt
            FROM REEFS_Attendance ra
            LEFT JOIN Students_Demographics sd ON ra.StudentID = sd.EMPLID
        """

        params = []
        where_conditions = []
        if start_date and end_date:
            where_conditions.append("CAST(ra.LogTime AS DATE) BETWEEN ? AND ?")
            params.extend([start_date, end_date])
        elif start_date:
            where_conditions.append("CAST(ra.LogTime AS DATE) >= ?")
            params.append(start_date)
        elif end_date:
            where_conditions.append("CAST(ra.LogTime AS DATE) <= ?")
            params.append(end_date)

        if visit_reason_filter:
            if "|" in visit_reason_filter:
                reasons = visit_reason_filter.split("|")
                reason_conditions = []
                for reason in reasons:
                    reason_conditions.append("ra.VisitReasons LIKE ?")
                    params.append(f"%{reason.strip()}%")
                where_conditions.append(f"({' OR '.join(reason_conditions)})")
            else:
                where_conditions.append("ra.VisitReasons LIKE ?")
                params.append(f"%{visit_reason_filter}%")

        if where_conditions:
            query += " WHERE " + " AND ".join(where_conditions)

        query += " ORDER BY ra.LogTime DESC"

        logging.info(f"Executing attendance query: {query} with params: {params}")
        cursor.execute(query, params)
        rows = cursor.fetchall()

        results = []
        for row in rows:
            results.append(
                {
                    "AttendanceID": row[0],
                    "StudentID": row[1],
                    "StudentName": row[2],
                    "StudentEmail": row[3],
                    "StudentPhone": row[4],
                    "DeviceID": row[5],
                    "Location": row[6],
                    "VisitReasons": row[7],
                    "LogTime": row[8].isoformat() if row[8] else None,
                    "CreatedAt": row[9].isoformat() if row[9] else None,
                }
            )

        return func.HttpResponse(
            json.dumps(results),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error fetching REEFS attendance: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to fetch attendance data: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
        )


def get_reefs_attendance_summary(payload, cursor, conn):
    """Return summary statistics for REEFS attendance."""
    try:
        start_date = payload.get("start_date")
        end_date = payload.get("end_date")

        logging.info(f"Getting REEFS attendance summary - Start: {start_date}, End: {end_date}")

        query = """
            SELECT COUNT(*) as total_visits,
                   COUNT(DISTINCT ra.StudentID) as unique_students,
                   COUNT(DISTINCT ISNULL(ra.DeviceID, 'unknown')) as unique_devices,
                   COUNT(DISTINCT ISNULL(ra.Location, 'unknown')) as unique_locations,
                   MIN(ra.LogTime) as first_visit,
                   MAX(ra.LogTime) as last_visit
            FROM REEFS_Attendance ra
        """

        params = []
        where_conditions = []
        if start_date and end_date:
            where_conditions.append("CAST(ra.LogTime AS DATE) BETWEEN ? AND ?")
            params.extend([start_date, end_date])
        elif start_date:
            where_conditions.append("CAST(ra.LogTime AS DATE) >= ?")
            params.append(start_date)
        elif end_date:
            where_conditions.append("CAST(ra.LogTime AS DATE) <= ?")
            params.append(end_date)

        if where_conditions:
            query += " WHERE " + " AND ".join(where_conditions)

        logging.info(f"Executing summary query: {query} with params: {params}")
        cursor.execute(query, params)
        row = cursor.fetchone()

        if row:
            summary = {
                "total_visits": row[0] or 0,
                "unique_students": row[1] or 0,
                "unique_devices": row[2] or 0,
                "unique_locations": row[3] or 0,
                "first_visit": row[4].isoformat() if row[4] else None,
                "last_visit": row[5].isoformat() if row[5] else None,
            }
        else:
            summary = {
                "total_visits": 0,
                "unique_students": 0,
                "unique_devices": 0,
                "unique_locations": 0,
                "first_visit": None,
                "last_visit": None,
            }

        return func.HttpResponse(
            json.dumps(summary),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error fetching REEFS attendance summary: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to fetch summary: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
        )


def get_reefs_visit_reasons(payload, cursor, conn):
    """Return unique visit reasons from REEFS attendance records."""
    try:
        start_date = payload.get("start_date")
        end_date = payload.get("end_date")

        logging.info(f"Getting visit reasons - Start: {start_date}, End: {end_date}")

        query = """
            WITH SplitReasons AS (
                SELECT LTRIM(RTRIM(value)) as visit_reason
                FROM REEFS_Attendance ra
                CROSS APPLY STRING_SPLIT(ISNULL(ra.VisitReasons, ''), ',')
        """

        params = []
        where_conditions = []
        if start_date and end_date:
            where_conditions.append("CAST(ra.LogTime AS DATE) BETWEEN ? AND ?")
            params.extend([start_date, end_date])
        elif start_date:
            where_conditions.append("CAST(ra.LogTime AS DATE) >= ?")
            params.append(start_date)
        elif end_date:
            where_conditions.append("CAST(ra.LogTime AS DATE) <= ?")
            params.append(end_date)

        if where_conditions:
            query += " WHERE " + " AND ".join(where_conditions)

        query += """
            )
            SELECT DISTINCT visit_reason
            FROM SplitReasons
            WHERE visit_reason != '' AND visit_reason IS NOT NULL
            ORDER BY visit_reason
        """

        logging.info(f"Executing visit reasons query: {query} with params: {params}")
        cursor.execute(query, params)
        rows = cursor.fetchall()

        visit_reasons = [row[0] for row in rows if row[0] and row[0].strip()]

        return func.HttpResponse(
            json.dumps(visit_reasons),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error fetching visit reasons: {e}")
        try:
            logging.info("Attempting fallback query for visit reasons")
            fallback_query = "SELECT DISTINCT VisitReasons FROM REEFS_Attendance"
            params = []
            where_conditions = []
            if start_date and end_date:
                where_conditions.append("CAST(LogTime AS DATE) BETWEEN ? AND ?")
                params.extend([start_date, end_date])
            elif start_date:
                where_conditions.append("CAST(LogTime AS DATE) >= ?")
                params.append(start_date)
            elif end_date:
                where_conditions.append("CAST(LogTime AS DATE) <= ?")
                params.append(end_date)
            if where_conditions:
                fallback_query += " WHERE " + " AND ".join(where_conditions)
            fallback_query += " AND VisitReasons IS NOT NULL AND VisitReasons != ''"
            cursor.execute(fallback_query, params)
            rows = cursor.fetchall()
            visit_reasons = set()
            for row in rows:
                if row[0]:
                    reasons = [reason.strip() for reason in row[0].split(',')]
                    visit_reasons.update(reasons)
            visit_reasons = sorted([reason for reason in visit_reasons if reason])
            return func.HttpResponse(
                json.dumps(visit_reasons),
                mimetype="application/json",
                status_code=200,
            )
        except Exception as fallback_error:
            logging.error(f"Fallback method also failed: {fallback_error}")
            return func.HttpResponse(
                json.dumps({"status": "error", "message": f"Failed to fetch visit reasons: {str(e)}"}),
                mimetype="application/json",
                status_code=500,
            )


def debug_reefs_table(payload, cursor, conn):
    """Debug helper to inspect the REEFS_Attendance table."""
    try:
        cursor.execute(
            """
            SELECT TOP 5 AttendanceID, StudentID, DeviceID, Location, VisitReasons, LogTime, CreatedAt
            FROM REEFS_Attendance
            ORDER BY LogTime DESC
            """
        )
        rows = cursor.fetchall()
        results = []
        for row in rows:
            results.append({
                "AttendanceID": row[0],
                "StudentID": row[1],
                "DeviceID": row[2],
                "Location": row[3],
                "VisitReasons": row[4],
                "LogTime": row[5].isoformat() if row[5] else None,
                "CreatedAt": row[6].isoformat() if row[6] else None,
            })

        cursor.execute(
            """
            SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_NAME = 'REEFS_Attendance'
            ORDER BY ORDINAL_POSITION
            """
        )
        schema_rows = cursor.fetchall()
        schema = [
            {
                "column_name": row[0],
                "data_type": row[1],
                "is_nullable": row[2],
                "column_default": row[3],
            }
            for row in schema_rows
        ]

        return func.HttpResponse(
            json.dumps({
                "table_exists": True,
                "row_count": len(results),
                "sample_data": results,
                "table_schema": schema,
            }),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Debug error: {e}")
        return func.HttpResponse(
            json.dumps({"table_exists": False, "error": str(e), "error_type": type(e).__name__}),
            mimetype="application/json",
            status_code=200,
        )
