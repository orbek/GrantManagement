import json
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id
from ..utils.term_utils import get_current_term, calculate_term_date

import logging
import azure.functions as func
import pytz
import pyodbc
import datetime as dt
import hashlib
import secrets
import string

EST = pytz.timezone('America/New_York')

# Note: get_current_term() and calculate_term_date() have been moved to utils.term_utils
# for consistency and are imported at the top of this file

def list_tutors(payload, cursor, conn):
    try:
        cursor.execute(
            """
                SELECT TutorID, TutorName, Status
                FROM Tutors
                ORDER BY TutorName
            """
        )
        rows = cursor.fetchall()
        tutors = [
            {
                "tutor_id": row[0],
                "tutor_name": row[1] if row[1] else "Unknown Tutor",
                "status": row[2] if row[2] else "Active",
            }
            for row in rows
        ]
        logging.info(f"Successfully retrieved {len(tutors)} tutors")
        return func.HttpResponse(
            json.dumps({"status": "success", "data": tutors, "total_count": len(tutors)}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Error listing tutors: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to list tutors: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def add_tutor(payload, cursor, conn):
    try:
        tutor_name = payload.get("tutor_name")
        status = payload.get("status", "Active")
        if not tutor_name:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor name is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        cursor.execute(
            """INSERT INTO Tutors (TutorName, Status) VALUES (?, ?)""",
            (tutor_name, status)
        )
        conn.commit()
        logging.info(f"Successfully added tutor: {tutor_name}")
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Tutor added successfully"}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Error adding tutor: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to add tutor: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def update_tutor_status(payload, cursor, conn):
    try:
        tutor_id = payload.get("tutor_id")
        new_status = payload.get("status", "Active")
        if not tutor_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        cursor.execute(
            """UPDATE Tutors SET Status = ? WHERE TutorID = ?""",
            (new_status, tutor_id)
        )
        conn.commit()
        logging.info(f"Successfully updated tutor {tutor_id} status to {new_status}")
        return func.HttpResponse(
            json.dumps({"status": "success", "message": f"Tutor status updated to {new_status}"}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Error updating tutor status: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to update tutor status: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def delete_tutor(payload, cursor, conn):
    try:
        tutor_id = payload.get("tutor_id")
        if not tutor_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        cursor.execute(
            """UPDATE Tutors SET Status = 'Deleted' WHERE TutorID = ?""",
            (tutor_id,)
        )
        conn.commit()
        logging.info(f"Successfully deleted tutor {tutor_id}")
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Tutor deleted successfully"}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Error deleting tutor: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to delete tutor: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def get_tutor_class_codes(payload, cursor, conn):
    """Get class codes assigned to a specific tutor for a given term."""
    try:
        emplid = payload.get("emplid")
        term = payload.get("term")

        # If no term provided, get current term
        if not term:
            current_term = get_current_term()
            logging.info(f"No term provided, using current term: {current_term}")
        else:
            current_term = term

        if not emplid:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Missing emplid parameter"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate EMPLID format
        if not validate_numeric_id(emplid, min_length=10, max_length=10):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid Student ID format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        logging.info(f"Getting class codes for EMPLID: {emplid}, Term: {current_term}")
        
        # Get class codes assigned to this tutor - Split by comma if multiple codes
        cursor.execute("""
            SELECT PALS_ID, CourseCode
            FROM SharkPALS
            WHERE EMPLID = ? AND Term = ? AND Category = 'Tutor'
            ORDER BY CourseCode
        """, (emplid, current_term))
        
        class_codes = []
        for row in cursor.fetchall():
            pals_id = row[0]
            course_codes = row[1]  # This might contain multiple codes like "BSC2010,BSC2011"
            
            # Split course codes by comma and create individual entries
            if course_codes:
                individual_codes = [code.strip() for code in course_codes.split(',')]
                for code in individual_codes:
                    if code:  # Only add non-empty codes
                        class_codes.append({
                            "id": pals_id,
                            "code": code
                        })
        
        # Remove duplicates while preserving order
        seen_codes = set()
        unique_class_codes = []
        for item in class_codes:
            code = item["code"]
            if code not in seen_codes:
                seen_codes.add(code)
                unique_class_codes.append(item)
        
        logging.info(f"Retrieved {len(unique_class_codes)} unique class codes for tutor {emplid} in term {current_term}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": unique_class_codes,
                "term": current_term,  # Include the term in the response
                "emplid": emplid,
                "total_count": len(unique_class_codes)
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error getting tutor class codes: {sanitize_error_message(str(e))}")
        import traceback
        logging.error(f"Full traceback: {traceback.format_exc()}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get class codes: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )
    
# Add this function to your existing tutor_management.py file

def log_tutoring_interaction(payload, cursor, conn):
    """Log a tutoring interaction/session to the database."""
    try:
        # Extract data from payload
        student_id = payload.get("student_id")
        tutor_emplid = payload.get("emplid")  # This will go directly to TutorID column
        class_code = payload.get("class_code")
        session_topic = payload.get("session_topic", "")
        modality = payload.get("modality", "In-Person")
        notes = payload.get("notes", "")

        logging.info(f"Processing tutoring session: EMPLID={tutor_emplid}, Student={student_id}, Class={class_code}")

        # Validate required fields
        if not all([student_id, tutor_emplid, class_code, session_topic]):
            missing_fields = []
            if not student_id:
                missing_fields.append("student_id")
            if not tutor_emplid:
                missing_fields.append("emplid")
            if not class_code:
                missing_fields.append("class_code")
            if not session_topic:
                missing_fields.append("session_topic")

            return func.HttpResponse(
                json.dumps({
                    "status": "error",
                    "message": f"Missing required fields: {', '.join(missing_fields)}"
                }),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate student ID format
        if not validate_numeric_id(student_id, min_length=10, max_length=10):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid Student ID format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate tutor EMPLID format
        if not validate_numeric_id(tutor_emplid, min_length=10, max_length=10):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid Tutor EMPLID format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Get tutor name from Students_Demographics using EMPLID
        cursor.execute("""
            SELECT STUDENT_NAME 
            FROM Students_Demographics 
            WHERE EMPLID = ?
        """, (tutor_emplid,))
        
        tutor_row = cursor.fetchone()
        tutor_name = tutor_row[0] if tutor_row and tutor_row[0] else "Unknown Tutor"
        
        # Get student name for response
        cursor.execute("""
            SELECT STUDENT_NAME 
            FROM Students_Demographics 
            WHERE EMPLID = ?        """, (student_id,))
        
        student_row = cursor.fetchone()
        student_name = student_row[0] if student_row and student_row[0] else "Unknown Student"
        
        log_time = dt.datetime.now(tz=EST)
        
        # Check for duplicate sessions within the last 180 seconds (3 minutes) to prevent accidental double-logging
        # Only checking: TutorID, StudentID, ClassCode, and Modality (SessionTopic removed)
        duplicate_check_time = log_time - dt.timedelta(seconds=180)
        
        cursor.execute("""
            SELECT TOP 1 LogTime, TutorID, StudentID, ClassCode, Modality
            FROM Tutoring_Interactions 
            WHERE TutorID = ? 
              AND StudentID = ? 
              AND ClassCode = ? 
              AND Modality = ?
              AND LogTime >= ?
            ORDER BY LogTime DESC
        """, (tutor_emplid, student_id, class_code, modality, duplicate_check_time))
        
        duplicate_session = cursor.fetchone()
        
        if duplicate_session:
            # Calculate time difference
            existing_log_time = duplicate_session[0]
            time_diff = (log_time - existing_log_time).total_seconds()
            
            logging.warning("Duplicate session detected within %.2f seconds. Preventing duplicate entry (120-second window).", time_diff)
            
            # Return success with the existing session data to avoid error messages to user
            log_time_formatted = existing_log_time.strftime('%Y-%m-%d %H:%M:%S EST')
            
            return func.HttpResponse(
                json.dumps({
                    "status": "success", 
                    "message": "Session already logged (duplicate prevented)", 
                    "data": {
                        "student_name": student_name,
                        "tutor_name": tutor_name,
                        "class_code": class_code,
                        "session_topic": session_topic,
                        "modality": modality,
                        "log_time": existing_log_time.isoformat(),
                        "log_time_formatted": log_time_formatted,
                        "duplicate_prevented": True
                    }
                }),
                mimetype="application/json",
                status_code=200,
                headers=get_cors_headers()
            )
        
        # Insert into Tutoring_Interactions table
        # Using EMPLID directly as TutorID
        cursor.execute("""
            INSERT INTO Tutoring_Interactions 
            (TutorID, TutorName, ClassCode, SessionTopic, StudentID, LogTime, Notes, Modality)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (tutor_emplid, tutor_name, class_code, session_topic, student_id, log_time, notes, modality))
        
        conn.commit()
        
        # Format log time for display
        log_time_formatted = log_time.strftime('%Y-%m-%d %H:%M:%S EST')
        
        logging.info(f"Successfully logged tutoring session: {tutor_name} tutored {student_name} in {class_code}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success", 
                "message": "Tutoring session logged successfully", 
                "data": {
                    "student_name": student_name,
                    "tutor_name": tutor_name,
                    "class_code": class_code,
                    "session_topic": session_topic,
                    "modality": modality,
                    "log_time": log_time.isoformat(),
                    "log_time_formatted": log_time_formatted
                }
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    
    except pyodbc.IntegrityError as e:
        logging.error(f"Database integrity error in tutoring interaction: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({
                "status": "error", 
                "message": "Database constraint violation. Please check your input data."
            }),
            mimetype="application/json",
            status_code=400,
            headers=get_cors_headers()
        )
    
    except pyodbc.Error as e:
        logging.error(f"Database error in tutoring interaction: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({
                "status": "error", 
                "message": "Database operation failed. Please try again."
            }),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )
    
    except Exception as e:
        logging.error(f"Error logging tutoring interaction: {sanitize_error_message(str(e))}")
        import traceback
        logging.error(f"Full traceback: {traceback.format_exc()}")
        
        try:
            conn.rollback()
        except:
            pass
        
        return func.HttpResponse(
            json.dumps({
                "status": "error",
                "message": f"Failed to log session: {str(e)}"
            }),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def merge_course_codes(existing_codes, new_codes):
    """
    Helper function to merge and deduplicate course codes.
    
    Args:
        existing_codes (str): Comma-separated existing course codes
        new_codes (str): Comma-separated new course codes to add
    
    Returns:
        str: Merged and deduplicated course codes, sorted alphabetically
    """
    # Parse existing codes
    existing_set = set()
    if existing_codes:
        existing_set = set(code.strip() for code in existing_codes.split(',') if code.strip())
    
    # Parse new codes
    new_set = set()
    if new_codes:
        new_set = set(code.strip() for code in new_codes.split(',') if code.strip())
    
    # Merge and sort
    merged_codes = sorted(existing_set.union(new_set))
    return ','.join(merged_codes)

def add_shark_pals(payload, cursor, conn):
    """Add a Shark PALS assignment and optionally create a tutor login."""
    emplid = payload.get("emplid")
    term = payload.get("term")
    category = payload.get("category")
    course_code = payload.get("course_code")
    class_reference = payload.get("class_reference")
    faculty_name = payload.get("faculty_name")
    created_by = payload.get("created_by", "admin@mdc.edu")

    try:
        # Validate EMPLID format
        if emplid and not validate_numeric_id(emplid, min_length=10, max_length=10):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid Student ID format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        # Check for existing assignment with same EMPLID, Term, and Category
        cursor.execute(
            """
            SELECT PALS_ID, CourseCode FROM SharkPALS 
            WHERE EMPLID = ? AND Term = ? AND Category = ?
            """,
            (emplid, term, category)
        )
        existing_assignment = cursor.fetchone()
        
        if existing_assignment:
            existing_pals_id = existing_assignment[0]
            existing_course_codes = existing_assignment[1] or ""
            
            # Merge existing course codes with new ones using helper function
            combined_course_code = merge_course_codes(existing_course_codes, course_code)
            
            logging.info(f"Updating existing assignment {existing_pals_id} with merged course codes: {combined_course_code}")
            
            # Update existing record with merged course codes
            cursor.execute(
                """
                UPDATE SharkPALS 
                SET CourseCode = ?, ClassReference = ?, FacultyName = ?, CreatedBy = ?
                WHERE PALS_ID = ?
                """,
                (combined_course_code, class_reference, faculty_name, created_by, existing_pals_id)
            )
        else:
            # Create new assignment
            date_assigned = calculate_term_date(term)
            logging.info(f"Creating new Shark PALS assignment for {emplid} with course codes: {course_code}")
            cursor.execute(
                """
                INSERT INTO SharkPALS (EMPLID, Term, Category, CourseCode, ClassReference, FacultyName, DateAssigned, CreatedBy)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (emplid, term, category, course_code, class_reference, faculty_name, date_assigned, created_by),
            )

        tutor_login_created = False
        if category and category.strip().lower() == "tutor":
            cursor.execute("SELECT TutorLoginID FROM TutorLogins WHERE EMPLID = ?", (emplid,))
            if not cursor.fetchone():
                cursor.execute("SELECT STUDENT_CAMP_EMAIL FROM Students_Demographics WHERE EMPLID = ?", (emplid,))
                student_row = cursor.fetchone()
                if student_row and student_row[0]:
                    email = student_row[0]
                    alphabet = string.ascii_letters + string.digits
                    temp_password = ''.join(secrets.choice(alphabet) for _ in range(12))
                    password_hash = hashlib.sha256(temp_password.encode()).hexdigest()
                    try:
                        cursor.execute(
                            """
                            INSERT INTO TutorLogins (EMPLID, Email, PasswordHash, IsTemporaryPassword, CreatedBy)
                            VALUES (?, ?, ?, 1, ?)
                            """,
                            (emplid, email, password_hash, created_by),
                        )
                        tutor_login_created = True
                    except Exception as login_error:
                        logging.error(f"Error creating tutor login: {login_error}")
                else:
                    logging.warning(f"No email found for EMPLID {emplid} in Students_Demographics")

        conn.commit()
        
        # Determine the appropriate success message
        if existing_assignment:
            message = "Shark PALS assignment updated with additional course codes"
        else:
            message = "Shark PALS enrollment added successfully"
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": message,
                "tutor_login_created": tutor_login_created,
                "action": "updated" if existing_assignment else "created"
            }),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        error_msg = str(e)
        logging.error(f"Error adding Shark PALS enrollment: {e}")
        conn.rollback()
        
        # Provide more specific error messages based on common issues
        if "duplicate" in error_msg.lower() or "unique" in error_msg.lower():
            user_message = f"A similar assignment already exists for this student in {term}. Please check existing assignments or try updating instead."
        elif "foreign key" in error_msg.lower():
            user_message = "Student ID not found in the system. Please verify the EMPLID is correct."
        elif "string or binary data would be truncated" in error_msg.lower():
            user_message = "One of the fields is too long. Please check course codes, class reference, or faculty name length."
        else:
            user_message = f"Failed to add enrollment: {error_msg}"
        
        return func.HttpResponse(
            json.dumps({"status": "error", "message": user_message}),
            mimetype="application/json",
            status_code=500,
        )


def get_shark_pals_by_term(payload, cursor, conn):
    """Retrieve Shark PALS assignments for a specific term."""
    try:
        term = payload.get("term")
        if not term:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Term parameter is required"}),
                mimetype="application/json",
                status_code=400,
            )

        cursor.execute(
            """
            SELECT sp.PALS_ID, sp.EMPLID, sd.STUDENT_NAME, sp.Term, sp.Category,
                   sp.CourseCode, sp.ClassReference, sp.FacultyName, sp.DateAssigned, sp.CreatedDate, sp.CreatedBy
            FROM SharkPALS sp
            LEFT JOIN Students_Demographics sd ON sp.EMPLID = sd.EMPLID
            WHERE sp.Term = ?
            ORDER BY sp.Category, sd.STUDENT_NAME
            """,
            (term,),
        )

        results = []
        for row in cursor.fetchall():
            results.append({
                "PALS_ID": row[0],
                "EMPLID": row[1],
                "StudentName": row[2] or "Unknown",
                "Term": row[3],
                "Category": row[4],
                "CourseCode": row[5],
                "ClassReference": row[6],
                "FacultyName": row[7],
                "DateAssigned": row[8].isoformat() if row[8] else None,
                "CreatedDate": row[9].isoformat() if hasattr(row[9], 'isoformat') else str(row[9]),
                "CreatedBy": row[10],
            })

        return func.HttpResponse(
            json.dumps(results),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error fetching Shark PALS by term: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to fetch data: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
        )


def get_all_shark_pals(payload, cursor, conn):
    """Retrieve all Shark PALS assignments."""
    try:
        cursor.execute(
            """
            SELECT sp.PALS_ID, sp.EMPLID, sd.STUDENT_NAME, sp.Term, sp.Category,
                   sp.CourseCode, sp.ClassReference, sp.FacultyName, sp.DateAssigned, sp.CreatedDate, sp.CreatedBy
            FROM SharkPALS sp
            LEFT JOIN Students_Demographics sd ON sp.EMPLID = sd.EMPLID
            ORDER BY sp.Term DESC, sp.Category, sd.STUDENT_NAME
            """
        )

        results = []
        for row in cursor.fetchall():
            results.append({
                "PALS_ID": row[0],
                "EMPLID": row[1],
                "StudentName": row[2] or "Unknown",
                "Term": row[3],
                "Category": row[4],
                "CourseCode": row[5],
                "ClassReference": row[6],
                "FacultyName": row[7],
                "DateAssigned": row[8].isoformat() if row[8] else None,
                "CreatedDate": row[9].isoformat() if hasattr(row[9], 'isoformat') else str(row[9]),
                "CreatedBy": row[10],
            })

        return func.HttpResponse(
            json.dumps(results),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error fetching all Shark PALS: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to fetch data: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
        )


def delete_shark_pals(payload, cursor, conn):
    """Delete a Shark PALS assignment."""
    pals_id = payload.get("pals_id")
    try:
        cursor.execute("DELETE FROM SharkPALS WHERE PALS_ID = ?", (pals_id,))
        conn.commit()
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Shark PALS enrollment deleted successfully"}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error deleting Shark PALS enrollment: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to delete enrollment: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
        )


def get_current_term_tutors(payload, cursor, conn):
    """Return tutors for the specified or current term."""
    try:
        current_term = payload.get("term")
        if not current_term:
            current_term = get_current_term()

        cursor.execute(
            """
            SELECT DISTINCT sp.EMPLID, sd.STUDENT_NAME
            FROM SharkPALS sp
            JOIN Students_Demographics sd ON sp.EMPLID = sd.EMPLID
            WHERE sp.Term = ? AND sp.Category = 'Tutor'
            ORDER BY sd.STUDENT_NAME
            """,
            (current_term,),
        )

        tutors = [
            {"emplid": row[0], "name": row[1] if row[1] else "Unknown Tutor"}
            for row in cursor.fetchall()
        ]

        return func.HttpResponse(
            json.dumps({"status": "success", "data": tutors, "term": current_term}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Error getting current term tutors: {e}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to retrieve tutors: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
        )