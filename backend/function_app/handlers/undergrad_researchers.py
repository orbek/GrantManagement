import json
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id

import logging
import azure.functions as func
import datetime as dt
import pytz

EST = pytz.timezone('America/New_York')


def add_undergrad_research(payload, cursor, conn):
    """Add a new undergraduate research record."""
    try:
        # Extract required fields
        term = payload.get("term")
        modality = payload.get("modality")
        project_title = payload.get("project_title")
        status = payload.get("status")
        assignment = payload.get("assignment", "")
        location = payload.get("location")
        mentor_faculty = payload.get("mentor_faculty")
        student_id = payload.get("student_id")
        conference_attendance = payload.get("conference_attendance", [])
        created_by = payload.get("created_by", "system@mdc.edu")

        # Validate required fields
        required_fields = ["term", "modality", "project_title", "status", "location", "mentor_faculty", "student_id"]
        missing_fields = [field for field in required_fields if not payload.get(field)]
        
        if missing_fields:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": f"Missing required fields: {', '.join(missing_fields)}"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate student ID format
        if not str(student_id).isdigit() or len(str(student_id)) != 10:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Student ID must be exactly 10 digits"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Convert conference attendance list to comma-separated string
        conference_attendance_str = ", ".join(conference_attendance) if isinstance(conference_attendance, list) else str(conference_attendance)

        # Insert record
        cursor.execute("""
            INSERT INTO Undergraduate_Research (
                Term, Modality, ProjectTitle, Status, Assignment, Location, 
                MentorFaculty, StudentID, ConferenceAttendance, CreatedBy, CreatedAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, GETUTCDATE())
        """, (
            term, modality, project_title, status, assignment, location,
            mentor_faculty, student_id, conference_attendance_str, created_by
        ))
        
        conn.commit()
        
        logging.info(f"Added undergraduate research record for student {student_id}")
        
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Undergraduate research record added successfully"}),
            mimetype="application/json",
            status_code=201,
            headers=get_cors_headers()
        )

    except Exception as e:
        logging.error(f"Error adding undergraduate research record: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def update_undergrad_research(payload, cursor, conn):
    """Update an existing undergraduate research record."""
    try:
        research_id = payload.get("research_id")
        term = payload.get("term")
        modality = payload.get("modality")
        project_title = payload.get("project_title")
        status = payload.get("status")
        assignment = payload.get("assignment", "")
        location = payload.get("location")
        mentor_faculty = payload.get("mentor_faculty")
        student_id = payload.get("student_id")
        conference_attendance = payload.get("conference_attendance", [])
        updated_by = payload.get("updated_by", "system@mdc.edu")

        if not research_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Research ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate required fields
        required_fields = ["term", "modality", "project_title", "status", "location", "mentor_faculty", "student_id"]
        missing_fields = [field for field in required_fields if not payload.get(field)]
        
        if missing_fields:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": f"Missing required fields: {', '.join(missing_fields)}"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Convert conference attendance list to comma-separated string
        conference_attendance_str = ", ".join(conference_attendance) if isinstance(conference_attendance, list) else str(conference_attendance)

        # Update record
        cursor.execute("""
            UPDATE Undergraduate_Research SET
                Term = ?, Modality = ?, ProjectTitle = ?, Status = ?, Assignment = ?,
                Location = ?, MentorFaculty = ?, StudentID = ?, ConferenceAttendance = ?,
                UpdatedBy = ?, UpdatedAt = GETUTCDATE()
            WHERE ResearchID = ?
        """, (
            term, modality, project_title, status, assignment, location,
            mentor_faculty, student_id, conference_attendance_str, updated_by, research_id
        ))

        if cursor.rowcount > 0:
            conn.commit()
            logging.info(f"Updated undergraduate research record {research_id}")
            return func.HttpResponse(
                json.dumps({"status": "success", "message": "Undergraduate research record updated successfully"}),
                mimetype="application/json",
                status_code=200,
                headers=get_cors_headers()
            )
        else:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Research record not found"}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )

    except Exception as e:
        logging.error(f"Error updating undergraduate research record: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def delete_undergrad_research(payload, cursor, conn):
    """Delete an undergraduate research record."""
    try:
        research_id = payload.get("research_id")
        
        if not research_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Research ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        cursor.execute("DELETE FROM Undergraduate_Research WHERE ResearchID = ?", (research_id,))
        
        if cursor.rowcount > 0:
            conn.commit()
            logging.info(f"Deleted undergraduate research record {research_id}")
            return func.HttpResponse(
                json.dumps({"status": "success", "message": "Undergraduate research record deleted successfully"}),
                mimetype="application/json",
                status_code=200,
                headers=get_cors_headers()
            )
        else:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Research record not found"}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )

    except Exception as e:
        logging.error(f"Error deleting undergraduate research record: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def get_undergrad_research_by_date(payload, cursor, conn):
    """Get undergraduate research records filtered by date range with student details."""
    try:
        start_date = payload.get("start_date")
        end_date = payload.get("end_date")
        term_filter = payload.get("term_filter")  # Updated parameter name for consistency
        status_filter = payload.get("status_filter")  # Updated parameter name for consistency

        # Base query with joins to get student information - using correct column names
        base_query = """
            SELECT 
                ur.ResearchID,
                ur.Term,
                ur.Modality,
                ur.ProjectTitle,
                ur.Status,
                ur.Assignment,
                ur.Location,
                ur.MentorFaculty,
                ur.StudentID,
                ur.ConferenceAttendance,
                ur.CreatedBy,
                ur.CreatedAt,
                ur.UpdatedBy,
                ur.UpdatedAt,
                ur.DateAssigned,  -- Add DateAssigned to SELECT
                -- Student Demographics (correct column names)
                sd.STUDENT_NAME,
                sd.ETHNICITY,
                sd.GENDER,
                sd.STUDENT_PHONE,
                sd.STUDENT_CAMP_EMAIL,
                -- Academic Plan (most recent record per student)
                ap.ACAD_PLAN_DESCR,
                ap.HOME_CAMPUS,
                ap.CUM_GPA,
                ap.academic_field
            FROM Undergraduate_Research ur
            LEFT JOIN Students_Demographics sd ON ur.StudentID = sd.EMPLID
            LEFT JOIN (
                SELECT 
                    EMPLID,
                    ACAD_PLAN_DESCR,
                    HOME_CAMPUS,
                    CUM_GPA,
                    academic_field,
                    ROW_NUMBER() OVER (PARTITION BY EMPLID ORDER BY STRM DESC) as rn
                FROM academic_plan
            ) ap ON ur.StudentID = ap.EMPLID AND ap.rn = 1
        """

        # Build WHERE clause
        where_conditions = []
        params = []

        # FIXED: Use DateAssigned instead of CreatedAt for date filtering
        if start_date and end_date:
            where_conditions.append("ur.DateAssigned >= ? AND ur.DateAssigned <= ?")
            params.extend([start_date, end_date])

        if term_filter and term_filter != "All Terms":
            where_conditions.append("ur.Term = ?")
            params.append(term_filter)

        if status_filter and status_filter != "All Statuses":
            where_conditions.append("ur.Status = ?")
            params.append(status_filter)

        # Complete query
        if where_conditions:
            query = base_query + " WHERE " + " AND ".join(where_conditions)
        else:
            query = base_query

        # Order by DateAssigned first, then CreatedAt
        query += " ORDER BY ur.DateAssigned DESC, ur.CreatedAt DESC"

        logging.info(f"Executing query with params: start_date={start_date}, end_date={end_date}, term_filter={term_filter}, status_filter={status_filter}")
        
        cursor.execute(query, params)
        
        records = []
        for row in cursor.fetchall():
            record = {
                "ResearchID": row[0],
                "Term": row[1],
                "Modality": row[2],
                "ProjectTitle": row[3],
                "Status": row[4],
                "Assignment": row[5],
                "Location": row[6],
                "MentorFaculty": row[7],
                "StudentID": row[8],
                "ConferenceAttendance": row[9],
                "CreatedBy": row[10],
                "CreatedAt": row[11].isoformat() if row[11] else None,
                "UpdatedBy": row[12],
                "UpdatedAt": row[13].isoformat() if row[13] else None,
                "DateAssigned": row[14].isoformat() if row[14] else None,  # Add DateAssigned to response
                # Student Demographics
                "StudentName": row[15],  # Updated indices due to added DateAssigned
                "Ethnicity": row[16],
                "Gender": row[17],
                "StudentPhone": row[18],
                "StudentEmail": row[19],
                # Academic Plan
                "AcademicPlan": row[20],
                "HomeCampus": row[21],
                "CumGPA": float(row[22]) if row[22] is not None else None,
                "AcademicField": row[23]
            }
            records.append(record)

        logging.info(f"Found {len(records)} research records matching criteria")

        # Generate summary statistics
        summary = generate_research_summary(records)

        return func.HttpResponse(
            json.dumps({"status": "success", "data": records, "summary": summary}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )

    except Exception as e:
        logging.error(f"Error getting undergraduate research records by date: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def get_undergrad_research_by_term(payload, cursor, conn):
    """Get undergraduate research records filtered by term with student details."""
    try:
        term = payload.get("term")
        
        # Query with joins to get student information
        base_query = """
            SELECT 
                ur.ResearchID,
                ur.Term,
                ur.Modality,
                ur.ProjectTitle,
                ur.Status,
                ur.Assignment,
                ur.Location,
                ur.MentorFaculty,
                ur.StudentID,
                ur.ConferenceAttendance,
                ur.CreatedBy,
                ur.CreatedAt,
                ur.UpdatedBy,
                ur.UpdatedAt,
                -- Student Demographics
                sd.STUDENT_NAME,
                sd.ETHNICITY,
                sd.GENDER,
                sd.STUDENT_PHONE,
                sd.STUDENT_CAMP_EMAIL,
                -- Academic Plan (using most recent record per student)
                ap.ACAD_PLAN_DESCR,
                ap.HOME_CAMPUS,
                ap.CUM_GPA,
                ap.academic_field
            FROM Undergraduate_Research ur
            LEFT JOIN Students_Demographics sd ON ur.StudentID = sd.EMPLID
            LEFT JOIN (
                SELECT 
                    EMPLID,
                    ACAD_PLAN_DESCR,
                    HOME_CAMPUS,
                    CUM_GPA,
                    academic_field,
                    ROW_NUMBER() OVER (PARTITION BY EMPLID ORDER BY STRM DESC) as rn
                FROM academic_plan
            ) ap ON ur.StudentID = ap.EMPLID AND ap.rn = 1
        """
        
        if term and term != "All Terms":
            query = base_query + " WHERE ur.Term = ? ORDER BY ur.CreatedAt DESC"
            cursor.execute(query, (term,))
        else:
            query = base_query + " ORDER BY ur.CreatedAt DESC"
            cursor.execute(query)

        records = []
        for row in cursor.fetchall():
            record = {
                "ResearchID": row[0],
                "Term": row[1],
                "Modality": row[2],
                "ProjectTitle": row[3],
                "Status": row[4],
                "Assignment": row[5],
                "Location": row[6],
                "MentorFaculty": row[7],
                "StudentID": row[8],
                "ConferenceAttendance": row[9],
                "CreatedBy": row[10],
                "CreatedAt": row[11].isoformat() if row[11] else None,
                "UpdatedBy": row[12],
                "UpdatedAt": row[13].isoformat() if row[13] else None,
                # Student Demographics
                "StudentName": row[14],
                "Ethnicity": row[15],
                "Gender": row[16],
                "StudentPhone": row[17],
                "StudentEmail": row[18],
                # Academic Plan
                "AcademicPlan": row[19],
                "HomeCampus": row[20],
                "CumGPA": float(row[21]) if row[21] is not None else None,
                "AcademicField": row[22]
            }
            records.append(record)

        return func.HttpResponse(
            json.dumps({"status": "success", "data": records}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )

    except Exception as e:
        logging.error(f"Error getting undergraduate research records: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def get_all_undergrad_research(payload, cursor, conn):
    """Get all undergraduate research records with student details."""
    try:
        query = """
            SELECT 
                ur.ResearchID,
                ur.Term,
                ur.Modality,
                ur.ProjectTitle,
                ur.Status,
                ur.Assignment,
                ur.Location,
                ur.MentorFaculty,
                ur.StudentID,
                ur.ConferenceAttendance,
                ur.CreatedBy,
                ur.CreatedAt,
                ur.UpdatedBy,
                ur.UpdatedAt,
                -- Student Demographics
                sd.STUDENT_NAME,
                sd.ETHNICITY,
                sd.GENDER,
                sd.STUDENT_PHONE,
                sd.STUDENT_CAMP_EMAIL,
                -- Academic Plan (using most recent record per student)
                ap.ACAD_PLAN_DESCR,
                ap.HOME_CAMPUS,
                ap.CUM_GPA,
                ap.academic_field
            FROM Undergraduate_Research ur
            LEFT JOIN Students_Demographics sd ON ur.StudentID = sd.EMPLID
            LEFT JOIN (
                SELECT 
                    EMPLID,
                    ACAD_PLAN_DESCR,
                    HOME_CAMPUS,
                    CUM_GPA,
                    academic_field,
                    ROW_NUMBER() OVER (PARTITION BY EMPLID ORDER BY STRM DESC) as rn
                FROM academic_plan
            ) ap ON ur.StudentID = ap.EMPLID AND ap.rn = 1
            ORDER BY ur.CreatedAt DESC
        """
        
        cursor.execute(query)
        
        records = []
        for row in cursor.fetchall():
            record = {
                "ResearchID": row[0],
                "Term": row[1],
                "Modality": row[2],
                "ProjectTitle": row[3],
                "Status": row[4],
                "Assignment": row[5],
                "Location": row[6],
                "MentorFaculty": row[7],
                "StudentID": row[8],
                "ConferenceAttendance": row[9],
                "CreatedBy": row[10],
                "CreatedAt": row[11].isoformat() if row[11] else None,
                "UpdatedBy": row[12],
                "UpdatedAt": row[13].isoformat() if row[13] else None,
                # Student Demographics
                "StudentName": row[14],
                "Ethnicity": row[15],
                "Gender": row[16],
                "StudentPhone": row[17],
                "StudentEmail": row[18],
                # Academic Plan
                "AcademicPlan": row[19],
                "HomeCampus": row[20],
                "CumGPA": float(row[21]) if row[21] is not None else None,
                "AcademicField": row[22]
            }
            records.append(record)

        return func.HttpResponse(
            json.dumps({"status": "success", "data": records}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )

    except Exception as e:
        logging.error(f"Error getting all undergraduate research records: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def generate_research_summary(records):
    """Generate summary statistics for undergraduate research records."""
    if not records:
        return {}
    
    total_records = len(records)
    
    # Status distribution
    status_counts = {}
    for record in records:
        status = record.get("Status", "Unknown")
        status_counts[status] = status_counts.get(status, 0) + 1
    
    # Modality distribution
    modality_counts = {}
    for record in records:
        modality = record.get("Modality", "Unknown")
        modality_counts[modality] = modality_counts.get(modality, 0) + 1
    
    # Location distribution
    location_counts = {}
    for record in records:
        location = record.get("Location", "Unknown")
        location_counts[location] = location_counts.get(location, 0) + 1
    
    # Campus distribution
    campus_counts = {}
    for record in records:
        campus = record.get("HomeCampus", "Unknown")
        campus_counts[campus] = campus_counts.get(campus, 0) + 1
    
    # Academic field distribution
    field_counts = {}
    for record in records:
        field = record.get("AcademicField", "Unknown")
        field_counts[field] = field_counts.get(field, 0) + 1
    
    # GPA statistics
    gpas = [record.get("CumGPA") for record in records if record.get("CumGPA") is not None]
    gpa_stats = {}
    if gpas:
        gpa_stats = {
            "average": round(sum(gpas) / len(gpas), 2),
            "min": round(min(gpas), 2),
            "max": round(max(gpas), 2),
            "count": len(gpas)
        }
    
    return {
        "total_records": total_records,
        "status_distribution": status_counts,
        "modality_distribution": modality_counts,
        "location_distribution": location_counts,
        "campus_distribution": campus_counts,
        "academic_field_distribution": field_counts,
        "gpa_statistics": gpa_stats
    }