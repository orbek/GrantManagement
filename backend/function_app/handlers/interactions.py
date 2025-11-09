import json
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id

import logging
import azure.functions as func
import datetime as dt
import pytz

EST = pytz.timezone('America/New_York')


def get_student_name(payload, cursor, conn):
    student_id = payload["student_id"]
    try:
        student_id_int = int(student_id)
    except Exception:
        student_id_int = student_id
    cursor.execute("SELECT STUDENT_NAME FROM Students_Demographics WHERE EMPLID = ?", (student_id_int,))
    row = cursor.fetchone()
    name = row[0] if row else "Unknown"
    return func.HttpResponse(json.dumps({"student_name": name}), mimetype="application/json", status_code=200)


def fetch_student_name(payload, cursor, conn):
    """Return the student's name for the given EMPLID."""
    student_id = payload["student_id"]
    cursor.execute(
        "SELECT STUDENT_NAME FROM Students_Demographics WHERE EMPLID = ?",
        (student_id,),
    )
    result = cursor.fetchone()
    return func.HttpResponse(
        json.dumps({"student_name": result[0] if result else None}),
        mimetype="application/json",
        status_code=200,
    )


def fetch_student_email(payload, cursor, conn):
    """Return the campus email for the given student."""
    student_id = payload.get("student_id") or payload.get("emplid")  # Support both parameter names
    cursor.execute(
        "SELECT STUDENT_CAMP_EMAIL, STUDENT_NAME FROM Students_Demographics WHERE EMPLID = ?",
        (student_id,),
    )
    result = cursor.fetchone()
    if result:
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "student_email": result[0] if result[0] else None,
                "student_name": result[1] if result[1] else None
            }),
            mimetype="application/json",
            status_code=200,
        )
    else:
        return func.HttpResponse(
            json.dumps({
                "status": "error",
                "message": "Student not found",
                "student_email": None,
                "student_name": None
            }),
            mimetype="application/json",
            status_code=404,
        )


def get_interactions_by_student(payload, cursor, conn):
    try:
        student_id = payload.get("student_id")
        if not student_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Student ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        cursor.execute(
            """
                SELECT InteractionID, StudentID, AdvisorUsername, InteractionDate, Services, Modality, Notes, LoggedAtUTC
                FROM Student_Advisor_Interactions
                WHERE StudentID = ?
                ORDER BY InteractionDate DESC, LoggedAtUTC DESC
            """,
            (student_id,)
        )
        interactions = [
            {
                "InteractionID": row[0],
                "StudentID": row[1],
                "AdvisorUsername": row[2],
                "InteractionDate": row[3].isoformat() if row[3] else None,
                "Services": row[4],
                "Modality": row[5],
                "Notes": row[6],
                "LoggedAtUTC": row[7].isoformat() if row[7] else None,
            }
            for row in cursor.fetchall()
        ]
        return func.HttpResponse(
            json.dumps({"status": "success", "interactions": interactions}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Get interactions error: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def add_interaction(payload, cursor, conn):
    try:
        student_id = payload.get("student_id")
        interaction_date = payload.get("interaction_date")
        services = payload.get("services", [])
        modality = payload.get("modality")
        notes = payload.get("notes", "")
        advisor_username = payload.get("advisor_username")
        if not all([student_id, interaction_date, services, modality, advisor_username]):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "All required fields must be provided"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        services_csv = ', '.join(services) if isinstance(services, list) else str(services)
        cursor.execute(
            """INSERT INTO Student_Advisor_Interactions (
                        StudentID, AdvisorUsername, InteractionDate, Services, Modality, Notes, LoggedAtUTC)
                    VALUES (?, ?, ?, ?, ?, ?, GETUTCDATE())""",
            (student_id, advisor_username, interaction_date, services_csv, modality, notes)
        )
        conn.commit()
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Interaction logged successfully"}),
            mimetype="application/json",
            status_code=201,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Add interaction error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def delete_interaction(payload, cursor, conn):
    try:
        interaction_id = payload.get("interaction_id")
        if not interaction_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Interaction ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        cursor.execute("DELETE FROM Student_Advisor_Interactions WHERE InteractionID = ?", (interaction_id,))
        if cursor.rowcount > 0:
            conn.commit()
            return func.HttpResponse(
                json.dumps({"status": "success", "message": "Interaction deleted successfully"}),
                mimetype="application/json",
                status_code=200,
                headers=get_cors_headers()
            )
        else:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Interaction not found"}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )
    except Exception as e:
        logging.error(f"Delete interaction error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def update_interaction(payload, cursor, conn):
    try:
        interaction_id = payload.get("interaction_id")
        student_id = payload.get("student_id")
        interaction_date = payload.get("interaction_date")
        services = payload.get("services", [])
        modality = payload.get("modality")
        notes = payload.get("notes", "")
        advisor_username = payload.get("advisor_username")
        if not all([interaction_id, student_id, interaction_date, services, modality, advisor_username]):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "All required fields must be provided"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        services_csv = ', '.join(services) if isinstance(services, list) else str(services)
        cursor.execute(
            """UPDATE Student_Advisor_Interactions
                    SET StudentID = ?, AdvisorUsername = ?, InteractionDate = ?,
                        Services = ?, Modality = ?, Notes = ?
                    WHERE InteractionID = ?""",
            (student_id, advisor_username, interaction_date, services_csv, modality, notes, interaction_id)
        )
        if cursor.rowcount > 0:
            conn.commit()
            return func.HttpResponse(
                json.dumps({"status": "success", "message": "Interaction updated successfully"}),
                mimetype="application/json",
                status_code=200,
                headers=get_cors_headers()
            )
        else:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Interaction not found"}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )
    except Exception as e:
        logging.error(f"Update interaction error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def get_advisement_interaction_report(payload, cursor, conn):
    """Generate advisement interaction report with filtering options."""
    try:
        start_date = payload.get("start_date")
        end_date = payload.get("end_date")
        advisor_filter = payload.get("advisor_filter")
        
        logging.info(f"Generating advisement report - Start: {start_date}, End: {end_date}, Advisor: {advisor_filter}")
        
        # Base query with correct table name
        base_query = """
            SELECT 
                InteractionID,
                StudentID,
                AdvisorUsername,
                InteractionDate,
                Services,
                Modality,
                Notes,
                LoggedAtUTC
            FROM Student_Advisor_Interactions 
            WHERE 1=1
        """
        
        params = []
        
        # Add date filters if provided
        if start_date:
            base_query += " AND CAST(InteractionDate AS DATE) >= CAST(? AS DATE)"
            params.append(start_date)
            
        if end_date:
            base_query += " AND CAST(InteractionDate AS DATE) <= CAST(? AS DATE)"
            params.append(end_date)
            
        # Add advisor filter if provided
        if advisor_filter and advisor_filter != "All Advisors" and advisor_filter.strip():
            base_query += " AND AdvisorUsername = ?"
            params.append(advisor_filter)
        
        base_query += " ORDER BY InteractionDate DESC, LoggedAtUTC DESC"
        
        logging.info(f"Executing query with {len(params)} parameters")
        cursor.execute(base_query, params)
        
        interactions = []
        for row in cursor.fetchall():
            interactions.append({
                "InteractionID": row[0],
                "StudentID": row[1],
                "AdvisorUsername": row[2],
                "InteractionDate": row[3].isoformat() if row[3] else None,
                "Services": row[4],
                "Modality": row[5],
                "Notes": row[6],
                "LoggedAtUTC": row[7].isoformat() if row[7] else None
            })
        
        logging.info(f"Retrieved {len(interactions)} interactions for report")
        
        # Generate summary statistics
        total_interactions = len(interactions)
        unique_students = len(set(interaction["StudentID"] for interaction in interactions))
        unique_advisors = len(set(interaction["AdvisorUsername"] for interaction in interactions))
        
        # Count interactions by modality
        modality_counts = {}
        for interaction in interactions:
            modality = interaction["Modality"] or "Unknown"
            modality_counts[modality] = modality_counts.get(modality, 0) + 1
        
        # Count interactions by advisor
        advisor_counts = {}
        for interaction in interactions:
            advisor = interaction["AdvisorUsername"] or "Unknown"
            advisor_counts[advisor] = advisor_counts.get(advisor, 0) + 1
        
        summary = {
            "total_interactions": total_interactions,
            "unique_students": unique_students,
            "unique_advisors": unique_advisors,
            "modality_breakdown": modality_counts,
            "advisor_breakdown": advisor_counts,
            "date_range": {
                "start_date": start_date,
                "end_date": end_date
            },
            "filtered_by_advisor": advisor_filter if advisor_filter and advisor_filter != "All Advisors" else None
        }
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "interactions": interactions,
                "summary": summary
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Get advisement report error: {sanitize_error_message(str(e))}")
        import traceback
        logging.error(f"Full traceback: {traceback.format_exc()}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )
    

def submit_feedback(payload, cursor, conn):
    """Submit feedback to the StemFeedback table."""
    try:
        device_id = payload.get("device_id", "web_app")
        score = payload.get("score")
        # Change from UTC to Eastern Time
        ts_est = dt.datetime.now(EST)
        location = payload.get("location", "STEM REEFS Center")
        student_id = payload.get("student_id")
        comments = payload.get("comments", "")

        # Validate score
        if score is None or score < 1 or score > 4:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Score must be between 1 and 4"}),
                mimetype="application/json",
                status_code=400
            )

        cursor.execute("""
            INSERT INTO StemFeedback (device_id, score, ts_utc, location, student_id, comments)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (device_id, score, ts_est, location, student_id, comments))
        conn.commit()

        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Feedback submitted successfully"}),
            mimetype="application/json",
            status_code=200
        )

    except Exception as e:
        logging.error(f"Error submitting feedback: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to submit feedback: {str(e)}"}),
            mimetype="application/json",
            status_code=500
        )


def get_feedback_stats(payload, cursor, conn):
    """Get feedback statistics with optional date filtering."""
    try:
        start_date = payload.get("start_date")
        end_date = payload.get("end_date")
        
        logging.info(f"Getting feedback stats - Start: {start_date}, End: {end_date}")
        
        # Base query for feedback statistics
        base_query = """
            SELECT 
                score,
                COUNT(*) as count,
                CAST(ts_utc AS DATE) as feedback_date
            FROM StemFeedback 
        """
        
        params = []
        where_conditions = []
        
        # Handle date filtering with proper validation
        if start_date and end_date:
            where_conditions.append("CAST(ts_utc AS DATE) BETWEEN ? AND ?")
            params.extend([start_date, end_date])
        elif start_date:
            where_conditions.append("CAST(ts_utc AS DATE) >= ?")
            params.append(start_date)
        elif end_date:
            where_conditions.append("CAST(ts_utc AS DATE) <= ?")
            params.append(end_date)
        
        # If no date filters, get all data (remove the 30-day default limit)
        if where_conditions:
            base_query += " WHERE " + " AND ".join(where_conditions)
        
        base_query += """
            GROUP BY score, CAST(ts_utc AS DATE)
            ORDER BY feedback_date DESC, score
        """
        
        logging.info(f"Executing query: {base_query} with params: {params}")
        cursor.execute(base_query, params)
        
        stats = []
        for row in cursor.fetchall():
            stats.append({
                "score": row[0],
                "count": row[1],
                "date": row[2].isoformat() if row[2] else None
            })
        
        logging.info(f"Found {len(stats)} feedback statistics records")
        
        return func.HttpResponse(
            json.dumps(stats),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error getting feedback stats: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Database error: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def get_feedback_details(payload, cursor, conn):
    """Get detailed feedback records with filtering options."""
    try:
        start_date = payload.get("start_date")
        end_date = payload.get("end_date")
        score_filter = payload.get("score_filter")
        
        logging.info(f"Getting feedback details - Start: {start_date}, End: {end_date}, Score: {score_filter}")
        
        # Simplified query focusing on essential fields only
        base_query = """
            SELECT 
                FeedbackID,
                device_id,
                score,
                ts_utc,
                location,
                created_date
            FROM StemFeedback 
        """
        
        params = []
        where_conditions = []
        
        # Handle date filtering
        if start_date and end_date:
            where_conditions.append("CAST(ts_utc AS DATE) BETWEEN ? AND ?")
            params.extend([start_date, end_date])
        elif start_date:
            where_conditions.append("CAST(ts_utc AS DATE) >= ?")
            params.append(start_date)
        elif end_date:
            where_conditions.append("CAST(ts_utc AS DATE) <= ?")
            params.append(end_date)
        
        # Handle score filtering
        if score_filter and isinstance(score_filter, int) and 1 <= score_filter <= 4:
            where_conditions.append("score = ?")
            params.append(score_filter)
        
        if where_conditions:
            base_query += " WHERE " + " AND ".join(where_conditions)
        
        base_query += " ORDER BY ts_utc DESC"
        
        logging.info(f"Executing details query: {base_query} with params: {params}")
        cursor.execute(base_query, params)
        
        details = []
        for row in cursor.fetchall():
            details.append({
                "feedback_id": row[0],
                "device_id": row[1] or "unknown",
                "score": row[2],
                "timestamp": row[3].isoformat() if row[3] else None,
                "location": row[4] or "STEM REEFS Center",
                "created_date": row[5].isoformat() if row[5] else None
            })
        
        logging.info(f"Found {len(details)} detailed feedback records")
        
        return func.HttpResponse(
            json.dumps(details),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error getting feedback details: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Database error: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def get_feedback_summary(payload, cursor, conn):
    """Get feedback summary statistics."""
    try:
        logging.info("Getting feedback summary")
        
        # Simplified summary query
        cursor.execute("""
            SELECT 
                COUNT(*) as total_responses,
                AVG(CAST(score AS FLOAT)) as avg_score,
                MIN(ts_utc) as first_response,
                MAX(ts_utc) as last_response,
                COUNT(DISTINCT ISNULL(device_id, 'unknown')) as unique_devices,
                COUNT(CASE WHEN score >= 3 THEN 1 END) as satisfied_responses,
                COUNT(CASE WHEN score = 1 THEN 1 END) as very_unsatisfied,
                COUNT(CASE WHEN score = 2 THEN 1 END) as unsatisfied,
                COUNT(CASE WHEN score = 3 THEN 1 END) as satisfied,
                COUNT(CASE WHEN score = 4 THEN 1 END) as very_satisfied
            FROM StemFeedback
        """)
        
        row = cursor.fetchone()
        if row and row[0] > 0:  # Check if we have any responses
            summary = {
                "total_responses": row[0],
                "avg_score": round(float(row[1]), 2) if row[1] else 0,
                "first_response": row[2].isoformat() if row[2] else None,
                "last_response": row[3].isoformat() if row[3] else None,
                "unique_devices": row[4],
                "satisfied_responses": row[5],
                "satisfaction_rate": round((row[5] / row[0] * 100), 1) if row[0] > 0 else 0,
                "score_breakdown": {
                    "very_unsatisfied": row[6],
                    "unsatisfied": row[7],
                    "satisfied": row[8],
                    "very_satisfied": row[9]
                }
            }
        else:
            # Return empty summary if no data
            summary = {
                "total_responses": 0,
                "avg_score": 0,
                "first_response": None,
                "last_response": None,
                "unique_devices": 0,
                "satisfied_responses": 0,
                "satisfaction_rate": 0,
                "score_breakdown": {
                    "very_unsatisfied": 0,
                    "unsatisfied": 0,
                    "satisfied": 0,
                    "very_satisfied": 0
                }
            }
        
        logging.info(f"Summary: {summary['total_responses']} total responses")
        
        return func.HttpResponse(
            json.dumps(summary),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error getting feedback summary: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Database error: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def submit_attendance(payload, cursor, conn):
    """Submit attendance record to REEFS_Attendance table."""
    try:
        student_id = payload.get("student_id")
        device_id = payload.get("device_id", "web_app")
        location = payload.get("location", "STEM REEFS Center")
        visit_reasons = payload.get("visit_reasons", [])
    
        # Validate student ID (exactly 10 digits)
        if not student_id or not str(student_id).isdigit() or len(str(student_id)) != 10:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Student ID must be exactly 10 digits"}),
                mimetype="application/json",
                status_code=400
            )
        
        # Validate visit reasons
        if not visit_reasons:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Please select at least one reason for your visit"}),
                mimetype="application/json",
                status_code=400
            )
        
        # Convert visit reasons list to comma-separated string
        visit_reasons_str = ", ".join(visit_reasons)
        
        # Use Eastern Time
        
        timestamp = dt.datetime.now(EST)
        
        # Insert attendance record
        cursor.execute("""
            INSERT INTO REEFS_Attendance (StudentID, DeviceID, Location, VisitReasons, LogTime)
            VALUES (?, ?, ?, ?, ?)
        """, (student_id, device_id, location, visit_reasons_str, timestamp))
        
        conn.commit()
        
        logging.info(f"Attendance recorded for student {student_id} with reasons: {visit_reasons_str}")
        
        # Try to get student name for response
        cursor.execute("SELECT STUDENT_NAME FROM Students_Demographics WHERE EMPLID = ?", (int(student_id),))
        student_row = cursor.fetchone()
        student_name = student_row[0] if student_row else "Unknown"
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": f"Attendance recorded for {student_name}",
                "student_name": student_name,
                "timestamp": timestamp.strftime('%B %d, %Y at %I:%M %p')
            }),
            mimetype="application/json",
            status_code=200
        )
        
    except Exception as e:
        logging.error(f"Error recording attendance: {e}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to record attendance: {str(e)}"}),
            mimetype="application/json",
            status_code=500
        )


def get_available_advisors(payload, cursor, conn):
    """Return a list of advisors who logged interactions in a date range."""
    try:
        start_date = payload.get("start_date")
        end_date = payload.get("end_date")

        base_query = """
            SELECT DISTINCT AdvisorUsername
            FROM Student_Advisor_Interactions
            WHERE 1=1
        """
        params = []
        if start_date:
            base_query += " AND InteractionDate >= ?"
            params.append(start_date)
        if end_date:
            base_query += " AND InteractionDate <= ?"
            params.append(end_date)
        base_query += " ORDER BY AdvisorUsername"

        cursor.execute(base_query, params)
        advisors = [row[0] for row in cursor.fetchall() if row[0]]

        return func.HttpResponse(
            json.dumps({"status": "success", "advisors": advisors}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Get available advisors error: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def get_tutoring_sessions(payload, cursor, conn):
    """Retrieve tutoring interaction records for a date range."""
    start_date = payload.get("start_date")
    end_date = payload.get("end_date")

    if not start_date or not end_date:
        return func.HttpResponse(
            json.dumps({"error": "start_date and end_date parameters are required"}),
            mimetype="application/json",
            status_code=400,
        )

    try:
        cursor.execute(
            """
            SELECT InteractionID, TutorName, ClassCode, SessionTopic, StudentID, LogTime, Notes
            FROM Tutoring_Interactions
            WHERE CONVERT(date, LogTime) BETWEEN ? AND ?
            ORDER BY LogTime DESC
            """,
            (start_date, end_date),
        )

        results = []
        for row in cursor.fetchall():
            results.append(
                {
                    "InteractionID": row[0],
                    "TutorName": row[1],
                    "ClassCode": row[2],
                    "SessionTopic": row[3],
                    "StudentID": row[4],
                    "LogTime": row[5].isoformat() if hasattr(row[5], "isoformat") else str(row[5]),
                    "Notes": row[6],
                }
            )

        return func.HttpResponse(
            json.dumps(results),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error fetching tutoring sessions: {e}")
        return func.HttpResponse(
            json.dumps({"error": f"Failed to fetch tutoring data: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
        )