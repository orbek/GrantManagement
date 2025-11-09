import json
import logging
import azure.functions as func
import pytz
import pyodbc
import datetime as dt
from datetime import datetime, timedelta, time, date
from ..utils.term_utils import get_current_term

EST = pytz.timezone('America/New_York')
def convert_db_value(value, target_type="str"):
    """
    Helper function to convert database values to JSON-serializable types.
    
    Args:
        value: The database value to convert
        target_type: The target type ("str", "int", "float")
    
    Returns:
        Converted value or appropriate default
    """
    if value is None:
        return "" if target_type == "str" else (0 if target_type in ["int", "float"] else value)
    
    if target_type == "str":
        return str(value)
    elif target_type == "int":
        return int(value)
    elif target_type == "float":
        return float(value)
    else:
        return value

# Note: get_current_term() has been moved to utils.term_utils for consistency
# and is imported at the top of this file

def validate_time_format(time_str):
    """Validate time format HH:MM"""
    try:
        dt.datetime.strptime(time_str, '%H:%M')
        return True
    except ValueError:
        return False

def time_to_minutes(time_str):
    """Convert HH:MM or HH:MM:SS to minutes since midnight"""
    time_parts = time_str.split(':')
    hours = int(time_parts[0])
    minutes = int(time_parts[1])
    # Ignore seconds if present
    return hours * 60 + minutes

def minutes_to_time(minutes):
    """Convert minutes since midnight to HH:MM"""
    hours = minutes // 60
    mins = minutes % 60
    return f"{hours:02d}:{mins:02d}"

# ============= TUTOR AVAILABILITY MANAGEMENT =============

def get_tutor_availability(payload, cursor, conn):
    """Get availability for a specific tutor and term."""
    try:
        emplid = payload.get("emplid")
        term = payload.get("term")
        
        if not emplid:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "EMPLID is required"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        if not term:
            term = get_current_term()
        
        # Verify tutor exists in SharkPALS
        cursor.execute("""
            SELECT COUNT(*) FROM SharkPALS 
            WHERE EMPLID = ? AND Category = 'Tutor' AND Term = ?
        """, (emplid, term))
        
        if cursor.fetchone()[0] == 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor not found or not active for this term"}),
                mimetype="application/json",
                status_code=404,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Get tutor availability
        cursor.execute("""
            SELECT AvailabilityID, DayOfWeek, StartTime, EndTime, IsActive
            FROM TutorAvailability
            WHERE EMPLID = ? AND Term = ? AND IsActive = 1
            ORDER BY DayOfWeek, StartTime
        """, (emplid, term))
        
        availability = []
        for row in cursor.fetchall():
            availability.append({
                "availability_id": row[0],
                "day_of_week": row[1],
                "day_name": ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][row[1]],
                "start_time": str(row[2]),
                "end_time": str(row[3]),
                "is_active": bool(row[4])
            })
        
        logging.info(f"Retrieved {len(availability)} availability slots for tutor {emplid} in term {term}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": availability,
                "emplid": emplid,
                "term": term,
                "total_count": len(availability)
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error getting tutor availability: {str(e)}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get availability: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def add_tutor_availability(payload, cursor, conn):
    """Add availability slot for a tutor."""
    try:
        emplid = payload.get("emplid")
        term = payload.get("term")
        day_of_week = payload.get("day_of_week")
        start_time = payload.get("start_time")
        end_time = payload.get("end_time")
        created_by = payload.get("created_by", "admin@mdc.edu")
        
        # Validate required fields
        if not all([emplid, term, day_of_week is not None, start_time, end_time]):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Missing required fields"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Validate day_of_week
        if not (0 <= day_of_week <= 6):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Day of week must be between 0-6"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Validate time formats
        if not validate_time_format(start_time) or not validate_time_format(end_time):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid time format. Use HH:MM"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Validate time order
        if time_to_minutes(start_time) >= time_to_minutes(end_time):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Start time must be before end time"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Verify tutor exists in SharkPALS
        cursor.execute("""
            SELECT COUNT(*) FROM SharkPALS 
            WHERE EMPLID = ? AND Category = 'Tutor' AND Term = ?
        """, (emplid, term))
        
        if cursor.fetchone()[0] == 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor not found or not active for this term"}),
                mimetype="application/json",
                status_code=404,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Check for exact duplicate first (only active records)
        cursor.execute("""
            SELECT COUNT(*) FROM TutorAvailability
            WHERE EMPLID = ? AND Term = ? AND DayOfWeek = ? AND StartTime = ? AND EndTime = ? AND IsActive = 1
        """, (emplid, term, day_of_week, start_time, end_time))
        
        if cursor.fetchone()[0] > 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": f"Exact same availability already exists for this day and time. Please delete the existing one first or choose different times."}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Check for overlapping availability
        cursor.execute("""
            SELECT StartTime, EndTime FROM TutorAvailability
            WHERE EMPLID = ? AND Term = ? AND DayOfWeek = ? AND IsActive = 1
            AND (
                (StartTime <= ? AND EndTime > ?) OR
                (StartTime < ? AND EndTime >= ?) OR
                (StartTime >= ? AND EndTime <= ?)
            )
        """, (emplid, term, day_of_week, start_time, start_time, end_time, end_time, start_time, end_time))
        
        overlapping_slots = cursor.fetchall()
        if overlapping_slots:
            overlap_details = [f"{row[0]}-{row[1]}" for row in overlapping_slots]
            return func.HttpResponse(
                json.dumps({"status": "error", "message": f"New availability {start_time}-{end_time} overlaps with existing slots: {', '.join(overlap_details)}. Please choose non-overlapping times."}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Insert availability
        cursor.execute("""
            INSERT INTO TutorAvailability (EMPLID, Term, DayOfWeek, StartTime, EndTime, CreatedBy, ModifiedBy)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (emplid, term, day_of_week, start_time, end_time, created_by, created_by))
        
        conn.commit()
        
        logging.info(f"Added availability for tutor {emplid}: {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day_of_week]} {start_time}-{end_time}")
        
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Availability added successfully"}),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except pyodbc.IntegrityError as e:
        error_msg = str(e).lower()
        logging.error(f"Database integrity error adding availability: {str(e)}")
        conn.rollback()
        
        # Provide specific error messages based on constraint type
        if "uq_tutoravailability_slot" in error_msg or "unique" in error_msg:
            user_message = f"This exact availability slot already exists. You already have availability set for this day and time. Please delete the existing slot first or choose different times."
        elif "ck_tutoravailability_dayofweek" in error_msg:
            user_message = "Invalid day of week. Please select a valid day (Sunday-Saturday)."
        elif "ck_tutoravailability_times" in error_msg:
            user_message = "Start time must be before end time. Please check your time selection."
        else:
            user_message = f"Database constraint violation: {str(e)}"
        
        return func.HttpResponse(
            json.dumps({"status": "error", "message": user_message}),
            mimetype="application/json",
            status_code=400,
            headers={"Access-Control-Allow-Origin": "*"}
        )
    except Exception as e:
        logging.error(f"Error adding tutor availability: {str(e)}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to add availability: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def update_tutor_availability(payload, cursor, conn):
    """Update an existing availability slot."""
    try:
        availability_id = payload.get("availability_id")
        start_time = payload.get("start_time")
        end_time = payload.get("end_time")
        is_active = payload.get("is_active", True)
        modified_by = payload.get("modified_by", "admin@mdc.edu")
        
        if not availability_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Availability ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Build update query dynamically based on provided fields
        update_fields = []
        params = []
        
        if start_time:
            if not validate_time_format(start_time):
                return func.HttpResponse(
                    json.dumps({"status": "error", "message": "Invalid start time format. Use HH:MM"}),
                    mimetype="application/json",
                    status_code=400,
                    headers={"Access-Control-Allow-Origin": "*"}
                )
            update_fields.append("StartTime = ?")
            params.append(start_time)
        
        if end_time:
            if not validate_time_format(end_time):
                return func.HttpResponse(
                    json.dumps({"status": "error", "message": "Invalid end time format. Use HH:MM"}),
                    mimetype="application/json",
                    status_code=400,
                    headers={"Access-Control-Allow-Origin": "*"}
                )
            update_fields.append("EndTime = ?")
            params.append(end_time)
        
        if start_time and end_time and time_to_minutes(start_time) >= time_to_minutes(end_time):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Start time must be before end time"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        update_fields.append("IsActive = ?")
        params.append(is_active)
        
        update_fields.append("ModifiedDate = GETDATE()")
        update_fields.append("ModifiedBy = ?")
        params.append(modified_by)
        
        params.append(availability_id)
        
        cursor.execute(f"""
            UPDATE TutorAvailability 
            SET {', '.join(update_fields)}
            WHERE AvailabilityID = ?
        """, params)
        
        if cursor.rowcount == 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Availability slot not found"}),
                mimetype="application/json",
                status_code=404,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        conn.commit()
        
        logging.info(f"Updated availability slot {availability_id}")
        
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Availability updated successfully"}),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error updating tutor availability: {str(e)}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to update availability: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def delete_tutor_availability(payload, cursor, conn):
    """Delete (deactivate) an availability slot."""
    try:
        availability_id = payload.get("availability_id")
        modified_by = payload.get("modified_by", "admin@mdc.edu")
        
        if not availability_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Availability ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Soft delete by setting IsActive to 0
        cursor.execute("""
            UPDATE TutorAvailability 
            SET IsActive = 0, ModifiedDate = GETDATE(), ModifiedBy = ?
            WHERE AvailabilityID = ?
        """, (modified_by, availability_id))
        
        if cursor.rowcount == 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Availability slot not found"}),
                mimetype="application/json",
                status_code=404,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        conn.commit()
        
        logging.info(f"Deleted (deactivated) availability slot {availability_id}")
        
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Availability deleted successfully"}),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error deleting tutor availability: {str(e)}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to delete availability: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

# ============= STUDENT BOOKING MANAGEMENT =============

def get_available_time_slots(payload, cursor, conn):
    """Get available time slots for booking sessions."""
    try:
        tutor_emplid = payload.get("tutor_emplid")
        session_date = payload.get("session_date")  # YYYY-MM-DD format
        duration = payload.get("duration", 60)  # Default 60 minutes
        term = payload.get("term")
        
        if not all([tutor_emplid, session_date]):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor EMPLID and session date are required"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        if not term:
            term = get_current_term()
        
        # Validate duration
        if duration not in [30, 60]:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Duration must be 30 or 60 minutes"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Parse session date and get day of week
        try:
            session_date_obj = datetime.strptime(session_date, '%Y-%m-%d').date()
            day_of_week = session_date_obj.weekday() + 1  # Convert to 1-7 (Monday-Sunday)
            if day_of_week == 7:
                day_of_week = 0  # Sunday = 0
            
            # Add detailed logging
            day_names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
            logging.info(f"Processing session date {session_date}: Python weekday={session_date_obj.weekday()}, calculated day_of_week={day_of_week}, day_name={day_names[day_of_week]}")
            
        except ValueError:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid date format. Use YYYY-MM-DD"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Check if date is in the past
        today = datetime.now(EST).date()
        if session_date_obj < today:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Cannot book sessions in the past"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Get tutor availability for that day
        try:
            logging.info(f"Querying availability for tutor {tutor_emplid}, term {term}, day_of_week {day_of_week}")
            
            cursor.execute("""
                SELECT StartTime, EndTime
                FROM TutorAvailability
                WHERE EMPLID = ? AND Term = ? AND DayOfWeek = ? AND IsActive = 1
                ORDER BY StartTime
            """, (tutor_emplid, term, day_of_week))
            
            availability_slots = cursor.fetchall()
            logging.info(f"Found {len(availability_slots)} availability slots: {availability_slots}")
            
            # Debug: Show all availability for this tutor
            cursor.execute("""
                SELECT DayOfWeek, StartTime, EndTime, IsActive
                FROM TutorAvailability
                WHERE EMPLID = ? AND Term = ?
                ORDER BY DayOfWeek, StartTime
            """, (tutor_emplid, term))
            
            all_availability = cursor.fetchall()
            logging.info(f"All availability for tutor {tutor_emplid} in term {term}: {all_availability}")
        except Exception as db_error:
            logging.error(f"Database error getting availability: {str(db_error)}")
            # Check if table exists
            try:
                cursor.execute("SELECT COUNT(*) FROM TutorAvailability")
            except:
                return func.HttpResponse(
                    json.dumps({"status": "error", "message": "TutorAvailability table not found. Please run the database setup scripts first."}),
                    mimetype="application/json",
                    status_code=500,
                    headers={"Access-Control-Allow-Origin": "*"}
                )
            raise db_error
        
        if not availability_slots:
            return func.HttpResponse(
                json.dumps({
                    "status": "success",
                    "data": [],
                    "message": "Tutor has no availability on this day"
                }),
                mimetype="application/json",
                status_code=200,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Get existing bookings for that day
        try:
            cursor.execute("""
                SELECT StartTime, EndTime
                FROM TutorSessionBookings
                WHERE TutorEMPLID = ? AND SessionDate = ? AND Status IN ('Scheduled')
                ORDER BY StartTime
            """, (tutor_emplid, session_date))
            
            existing_bookings = cursor.fetchall()
        except Exception as booking_error:
            logging.warning(f"Could not check existing bookings (table may not exist): {str(booking_error)}")
            # If bookings table doesn't exist, assume no existing bookings
            existing_bookings = []
        
        # Generate available time slots
        available_slots = []
        
        for availability_row in availability_slots:
            try:
                # Handle different possible return formats from database
                if len(availability_row) != 2:
                    logging.error(f"Unexpected availability row format: {availability_row}")
                    continue
                    
                start_time, end_time = availability_row
                logging.debug(f"Processing availability slot: {start_time} - {end_time}")
                
                # Convert to minutes for easier calculation
                slot_start = time_to_minutes(str(start_time))
                slot_end = time_to_minutes(str(end_time))
                logging.info(f"Availability window: {start_time} ({slot_start} mins) to {end_time} ({slot_end} mins), duration needed: {duration} mins")
            except Exception as slot_error:
                logging.error(f"Error processing availability slot {availability_row}: {str(slot_error)}")
                continue
            
            # Generate potential booking slots within this availability window
            current_time = slot_start
            slots_generated = 0
            logging.info(f"Starting slot generation from {current_time} mins, checking condition: {current_time} + {duration} <= {slot_end}")
            while current_time + duration <= slot_end:
                slot_start_time = minutes_to_time(current_time)
                slot_end_time = minutes_to_time(current_time + duration)
                
                # Check if this slot conflicts with existing bookings
                is_available = True
                for booking_row in existing_bookings:
                    try:
                        if len(booking_row) != 2:
                            logging.warning(f"Unexpected booking row format: {booking_row}")
                            continue
                            
                        booking_start, booking_end = booking_row
                        booking_start_mins = time_to_minutes(str(booking_start))
                        booking_end_mins = time_to_minutes(str(booking_end))
                        
                        # Check for overlap
                        if (current_time < booking_end_mins and current_time + duration > booking_start_mins):
                            is_available = False
                            break
                    except Exception as booking_check_error:
                        logging.warning(f"Error checking booking conflict {booking_row}: {str(booking_check_error)}")
                        continue
                
                if is_available:
                    available_slots.append({
                        "start_time": slot_start_time,
                        "end_time": slot_end_time,
                        "duration": duration
                    })
                    slots_generated += 1
                    logging.info(f"Generated slot #{slots_generated}: {slot_start_time} - {slot_end_time}")
                
                # Move to next 30-minute slot
                current_time += 30
            
            logging.info(f"Finished processing availability window. Generated {slots_generated} slots.")
        
        logging.info(f"Found {len(available_slots)} available slots for tutor {tutor_emplid} on {session_date}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": available_slots,
                "tutor_emplid": tutor_emplid,
                "session_date": session_date,
                "duration": duration,
                "total_count": len(available_slots)
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error getting available time slots: {str(e)}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get available slots: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def book_tutor_session(payload, cursor, conn):
    """Book a session with a tutor."""
    try:
        tutor_emplid = payload.get("tutor_emplid")
        student_emplid = payload.get("student_emplid")
        term = payload.get("term")
        session_date = payload.get("session_date")
        start_time = payload.get("start_time")
        duration = payload.get("duration", 60)
        subject = payload.get("subject", "")
        topic = payload.get("topic", "")
        student_notes = payload.get("student_notes", "")
        
        # Validate required fields
        if not all([tutor_emplid, student_emplid, session_date, start_time]):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Missing required fields"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        if not term:
            term = get_current_term()
        
        # Validate duration
        if duration not in [30, 60]:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Duration must be 30 or 60 minutes"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Validate time format
        if not validate_time_format(start_time):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid time format. Use HH:MM"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Calculate end time
        start_minutes = time_to_minutes(start_time)
        end_time = minutes_to_time(start_minutes + duration)
        
        # Validate session date
        try:
            session_date_obj = datetime.strptime(session_date, '%Y-%m-%d').date()
        except ValueError:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid date format. Use YYYY-MM-DD"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Check if date is in the past
        today = datetime.now(EST).date()
        if session_date_obj < today:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Cannot book sessions in the past"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Verify student exists
        cursor.execute("SELECT STUDENT_NAME FROM Students_Demographics WHERE EMPLID = ?", (student_emplid,))
        student_row = cursor.fetchone()
        if not student_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Student not found"}),
                mimetype="application/json",
                status_code=404,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        student_name = student_row[0]
        
        # Verify tutor exists and is active
        cursor.execute("""
            SELECT COUNT(*) FROM SharkPALS 
            WHERE EMPLID = ? AND Category = 'Tutor' AND Term = ?
        """, (tutor_emplid, term))
        
        if cursor.fetchone()[0] == 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor not found or not active for this term"}),
                mimetype="application/json",
                status_code=404,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Check if tutor is available at this time
        day_of_week = session_date_obj.weekday() + 1
        if day_of_week == 7:
            day_of_week = 0
        
        cursor.execute("""
            SELECT COUNT(*) FROM TutorAvailability
            WHERE EMPLID = ? AND Term = ? AND DayOfWeek = ? AND IsActive = 1
            AND StartTime <= ? AND EndTime >= ?
        """, (tutor_emplid, term, day_of_week, start_time, end_time))
        
        if cursor.fetchone()[0] == 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor is not available at this time"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Check for existing bookings (tutor conflict)
        cursor.execute("""
            SELECT COUNT(*) FROM TutorSessionBookings
            WHERE TutorEMPLID = ? AND SessionDate = ? AND Status = 'Scheduled'
            AND (
                (StartTime <= ? AND EndTime > ?) OR
                (StartTime < ? AND EndTime >= ?) OR
                (StartTime >= ? AND EndTime <= ?)
            )
        """, (tutor_emplid, session_date, start_time, start_time, end_time, end_time, start_time, end_time))
        
        if cursor.fetchone()[0] > 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Time slot is already booked"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Check for student conflicts
        cursor.execute("""
            SELECT COUNT(*) FROM TutorSessionBookings
            WHERE StudentEMPLID = ? AND SessionDate = ? AND Status = 'Scheduled'
            AND (
                (StartTime <= ? AND EndTime > ?) OR
                (StartTime < ? AND EndTime >= ?) OR
                (StartTime >= ? AND EndTime <= ?)
            )
        """, (student_emplid, session_date, start_time, start_time, end_time, end_time, start_time, end_time))
        
        if cursor.fetchone()[0] > 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "You already have a session booked at this time"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Create the booking
        cursor.execute("""
            INSERT INTO TutorSessionBookings 
            (TutorEMPLID, StudentEMPLID, Term, SessionDate, StartTime, EndTime, Duration, Subject, Topic, StudentNotes, Status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled')
        """, (tutor_emplid, student_emplid, term, session_date, start_time, end_time, duration, subject, topic, student_notes))
        
        # Get the booking ID of the newly created booking
        cursor.execute("SELECT @@IDENTITY")
        booking_id = int(cursor.fetchone()[0])  # Convert Decimal to int for JSON serialization
        
        conn.commit()
        
        logging.info(f"Booked session: Student {student_emplid} with Tutor {tutor_emplid} on {session_date} {start_time}-{end_time}")
        
        # Send email notifications to both student and tutor
        try:
            email_payload = {
                "booking_id": booking_id,
                "email_type": "booking"
            }
            email_result = send_session_emails(email_payload, cursor, conn)
            email_success = True
            logging.info(f"Email notifications sent for booking {booking_id}")
        except Exception as e:
            logging.error(f"Failed to send email notifications for booking {booking_id}: {str(e)}")
            email_success = False
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": "Session booked successfully",
                "data": {
                    "booking_id": booking_id,
                    "student_name": student_name,
                    "session_date": session_date,
                    "start_time": start_time,
                    "end_time": end_time,
                    "duration": duration,
                    "subject": subject,
                    "topic": topic,
                    "emails_sent": email_success
                }
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except pyodbc.IntegrityError as e:
        logging.error(f"Database integrity error booking session: {str(e)}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Booking conflict detected"}),
            mimetype="application/json",
            status_code=400,
            headers={"Access-Control-Allow-Origin": "*"}
        )
    except Exception as e:
        logging.error(f"Error booking tutor session: {str(e)}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to book session: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def get_student_bookings(payload, cursor, conn):
    """Get all bookings for a student."""
    try:
        student_emplid = payload.get("student_emplid")
        term = payload.get("term")
        status_filter = payload.get("status", "all")  # all, scheduled, completed, cancelled
        
        if not student_emplid:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Student EMPLID is required"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        if not term:
            term = get_current_term()
        
        # Build query based on status filter
        where_conditions = ["tsb.StudentEMPLID = ?", "tsb.Term = ?"]
        params = [student_emplid, term]
        
        if status_filter != "all":
            where_conditions.append("tsb.Status = ?")
            params.append(status_filter.title())
        
        cursor.execute(f"""
            SELECT tsb.BookingID, tsb.TutorEMPLID, tutor.STUDENT_NAME as TutorName,
                   CONVERT(varchar, tsb.SessionDate, 23) as SessionDate,
                   tsb.StartTime, tsb.EndTime, tsb.Duration,
                   tsb.Subject, tsb.Topic, tsb.Status, tsb.StudentNotes, tsb.TutorNotes,
                   tsb.BookingDate, tsb.CancelledDate, tsb.CancelReason
            FROM TutorSessionBookings tsb
            INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
            WHERE {' AND '.join(where_conditions)}
            ORDER BY tsb.SessionDate DESC, tsb.StartTime DESC
        """, params)

        bookings = []
        for row in cursor.fetchall():
            bookings.append({
                "booking_id": row[0],
                "tutor_emplid": row[1],
                "tutor_name": row[2],
                "session_date": row[3],  # Already a string from CONVERT
                "start_time": str(row[4]),
                "end_time": str(row[5]),
                "duration": row[6],
                "subject": row[7],
                "topic": row[8],
                "status": row[9],
                "student_notes": row[10],
                "tutor_notes": row[11],
                "booking_date": row[12].isoformat() if row[12] else None,
                "cancelled_date": row[13].isoformat() if row[13] else None,
                "cancel_reason": row[14]
            })
        
        logging.info(f"Retrieved {len(bookings)} bookings for student {student_emplid} in term {term}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": bookings,
                "student_emplid": student_emplid,
                "term": term,
                "status_filter": status_filter,
                "total_count": len(bookings)
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error getting student bookings: {str(e)}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get bookings: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def cancel_tutor_session(payload, cursor, conn):
    """Cancel a booked session."""
    try:
        booking_id = payload.get("booking_id")
        cancelled_by = payload.get("cancelled_by")
        cancel_reason = payload.get("cancel_reason", "")
        
        if not booking_id or not cancelled_by:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Booking ID and cancelled_by are required"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Check if booking exists and is cancellable
        cursor.execute("""
            SELECT Status, SessionDate, StartTime FROM TutorSessionBookings
            WHERE BookingID = ?
        """, (booking_id,))
        
        booking_row = cursor.fetchone()
        if not booking_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Booking not found"}),
                mimetype="application/json",
                status_code=404,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        current_status, session_date, start_time = booking_row
        
        if current_status != 'Scheduled':
            return func.HttpResponse(
                json.dumps({"status": "error", "message": f"Cannot cancel booking with status: {current_status}"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Check if session is in the past
        session_datetime = datetime.combine(session_date, start_time)
        current_datetime = datetime.now(EST).replace(tzinfo=None)
        
        if session_datetime <= current_datetime:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Cannot cancel past sessions"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Update booking status
        cursor.execute("""
            UPDATE TutorSessionBookings
            SET Status = 'Cancelled', CancelledDate = GETDATE(), CancelledBy = ?, CancelReason = ?
            WHERE BookingID = ?
        """, (cancelled_by, cancel_reason, booking_id))
        
        conn.commit()
        
        logging.info(f"Cancelled booking {booking_id} by {cancelled_by}")
        
        # Send email notifications to both student and tutor
        try:
            email_payload = {
                "booking_id": booking_id,
                "email_type": "cancellation",
                "cancelled_by": cancelled_by,
                "cancel_reason": cancel_reason
            }
            email_result = send_session_emails(email_payload, cursor, conn)
            email_success = True
            logging.info(f"Cancellation email notifications sent for booking {booking_id}")
        except Exception as e:
            logging.error(f"Failed to send cancellation email notifications for booking {booking_id}: {str(e)}")
            email_success = False
        
        return func.HttpResponse(
            json.dumps({
                "status": "success", 
                "message": "Session cancelled successfully",
                "emails_sent": email_success
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error cancelling session: {str(e)}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to cancel session: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def get_all_tutors_with_availability(payload, cursor, conn):
    """Get all tutors who have availability set up."""
    try:
        term = payload.get("term")
        if not term:
            term = get_current_term()
        
        # Check if TutorAvailability table exists
        try:
            cursor.execute("SELECT COUNT(*) FROM TutorAvailability")
        except Exception as table_check:
            logging.warning(f"TutorAvailability table not found, falling back to all tutors: {str(table_check)}")
            # Return all tutors from SharkPALS if availability table doesn't exist
            try:
                cursor.execute("""
                    SELECT DISTINCT sp.EMPLID, sd.STUDENT_NAME as TutorName, sd.STUDENT_CAMP_EMAIL as Email,
                           sp.CourseCode, sp.FacultyName
                    FROM SharkPALS sp
                    INNER JOIN Students_Demographics sd ON sp.EMPLID = sd.EMPLID
                    WHERE sp.Category = 'Tutor' AND sp.Term = ?
                    ORDER BY sd.STUDENT_NAME
                """, (term,))
                
                tutors = []
                for row in cursor.fetchall():
                    tutors.append({
                        "emplid": row[0],
                        "name": row[1] or "Unknown Tutor",
                        "email": row[2],
                        "course_codes": row[3],
                        "faculty_name": row[4]
                    })
                
                return func.HttpResponse(
                    json.dumps({
                        "status": "success",
                        "data": tutors,
                        "term": term,
                        "total_count": len(tutors),
                        "message": "Showing all tutors (availability table not yet created)"
                    }),
                    mimetype="application/json",
                    status_code=200,
                    headers={"Access-Control-Allow-Origin": "*"}
                )
            except Exception as fallback_error:
                logging.error(f"Error getting tutors from SharkPALS: {str(fallback_error)}")
                return func.HttpResponse(
                    json.dumps({"status": "error", "message": f"Database error: {str(fallback_error)}"}),
                    mimetype="application/json",
                    status_code=500,
                    headers={"Access-Control-Allow-Origin": "*"}
                )
        
        cursor.execute("""
            SELECT DISTINCT sp.EMPLID, sd.STUDENT_NAME as TutorName, sd.STUDENT_CAMP_EMAIL as Email,
                   sp.CourseCode, sp.FacultyName
            FROM SharkPALS sp
            INNER JOIN Students_Demographics sd ON sp.EMPLID = sd.EMPLID
            INNER JOIN TutorAvailability ta ON sp.EMPLID = ta.EMPLID AND sp.Term = ta.Term
            WHERE sp.Category = 'Tutor' AND sp.Term = ? AND ta.IsActive = 1
            ORDER BY sd.STUDENT_NAME
        """, (term,))
        
        tutors = []
        for row in cursor.fetchall():
            tutors.append({
                "emplid": row[0],
                "name": row[1],
                "email": row[2],
                "course_codes": row[3],
                "faculty_name": row[4]
            })
        
        logging.info(f"Retrieved {len(tutors)} tutors with availability for term {term}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": tutors,
                "term": term,
                "total_count": len(tutors)
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error getting tutors with availability: {str(e)}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get tutors: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def get_tutor_bookings(payload, cursor, conn):
    """Get all bookings for a specific tutor."""
    try:
        tutor_emplid = payload.get("tutor_emplid")
        term = payload.get("term")
        status_filter = payload.get("status", "all")  # all, scheduled, completed, cancelled
        
        if not tutor_emplid:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor EMPLID is required"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        if not term:
            term = get_current_term()
        
        # Build query based on status filter
        where_conditions = ["tsb.TutorEMPLID = ?", "tsb.Term = ?"]
        params = [tutor_emplid, term]
        
        if status_filter != "all":
            where_conditions.append("tsb.Status = ?")
            params.append(status_filter.title())
        
        cursor.execute(f"""
            SELECT tsb.BookingID, tsb.StudentEMPLID, student.STUDENT_NAME as StudentName,
                   student.STUDENT_CAMP_EMAIL as StudentEmail, student.STUDENT_PHONE as StudentPhone,
                   CONVERT(varchar, tsb.SessionDate, 23) as SessionDate,
                   tsb.StartTime, tsb.EndTime, tsb.Duration,
                   tsb.Subject, tsb.Topic, tsb.Status, tsb.StudentNotes, tsb.TutorNotes,
                   tsb.BookingDate, tsb.CancelledDate, tsb.CancelReason
            FROM TutorSessionBookings tsb
            INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
            WHERE {' AND '.join(where_conditions)}
            ORDER BY tsb.SessionDate DESC, tsb.StartTime DESC
        """, params)

        bookings = []
        for row in cursor.fetchall():
            bookings.append({
                "booking_id": row[0],
                "student_emplid": row[1],
                "student_name": row[2],
                "student_email": row[3],
                "student_phone": row[4],
                "session_date": row[5],  # Already a string from CONVERT
                "start_time": str(row[6]),
                "end_time": str(row[7]),
                "duration": row[8],
                "subject": row[9],
                "topic": row[10],
                "status": row[11],
                "student_notes": row[12],
                "tutor_notes": row[13],
                "booking_date": row[14].isoformat() if row[14] else None,
                "cancelled_date": row[15].isoformat() if row[15] else None,
                "cancel_reason": row[16]
            })
        
        logging.info(f"Retrieved {len(bookings)} bookings for tutor {tutor_emplid} in term {term}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": bookings,
                "tutor_emplid": tutor_emplid,
                "term": term,
                "status_filter": status_filter,
                "total_count": len(bookings)
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error getting tutor bookings: {str(e)}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get bookings: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def update_session_status(payload, cursor, conn):
    """Update session status and add tutor notes."""
    try:
        booking_id = payload.get("booking_id")
        status = payload.get("status")
        tutor_notes = payload.get("tutor_notes", "")
        modified_by = payload.get("modified_by", "system")
        
        if not booking_id or not status:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Booking ID and status are required"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Validate status
        valid_statuses = ['Scheduled', 'Completed', 'Cancelled', 'NoShow']
        if status not in valid_statuses:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": f"Invalid status. Must be one of: {', '.join(valid_statuses)}"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Update the booking
        cursor.execute("""
            UPDATE TutorSessionBookings
            SET Status = ?, TutorNotes = ?
            WHERE BookingID = ?
        """, (status, tutor_notes, booking_id))
        
        if cursor.rowcount == 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Booking not found"}),
                mimetype="application/json",
                status_code=404,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        conn.commit()
        
        logging.info(f"Updated booking {booking_id} status to {status}")
        
        return func.HttpResponse(
            json.dumps({"status": "success", "message": f"Session status updated to {status}"}),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error updating session status: {str(e)}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to update status: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def send_session_emails(payload, cursor, conn):
    """Send email notifications for session booking or cancellation to both student and tutor."""
    try:
        booking_id = payload.get("booking_id")
        email_type = payload.get("email_type", "booking")  # "booking" or "cancellation"
        cancelled_by = payload.get("cancelled_by", "")
        cancel_reason = payload.get("cancel_reason", "")
        
        if not booking_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Booking ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Get booking details with student and tutor info
        cursor.execute("""
            SELECT tsb.BookingID, tsb.SessionDate, tsb.StartTime, tsb.EndTime, tsb.Duration,
                   tsb.Subject, tsb.Topic, tsb.StudentNotes, tsb.Status,
                   student.STUDENT_NAME as StudentName, student.STUDENT_CAMP_EMAIL as StudentEmail,
                   tutor.STUDENT_NAME as TutorName, tutor.STUDENT_CAMP_EMAIL as TutorEmail
            FROM TutorSessionBookings tsb
            INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
            INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
            WHERE tsb.BookingID = ?
        """, (booking_id,))
        
        booking_row = cursor.fetchone()
        if not booking_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Booking not found"}),
                mimetype="application/json",
                status_code=404,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Extract booking details
        booking_id, session_date, start_time, end_time, duration, subject, topic, student_notes, status, student_name, student_email, tutor_name, tutor_email = booking_row
        
        # Convert Decimal types to JSON-serializable types
        booking_id = int(booking_id) if booking_id else 0
        duration = int(duration) if duration else 0
        
        # Format session details for both emails
        session_details = f"""
📅 SESSION DETAILS:
• Date: {session_date.strftime('%A, %B %d, %Y')}
• Time: {start_time} - {end_time} ({duration} minutes)
• Subject: {subject}
• Topic: {topic}
• Student: {student_name}
• Tutor: {tutor_name}
"""
        
        if email_type == "booking":
            # STUDENT CONFIRMATION EMAIL
            student_subject = f"Tutoring Session Confirmation - {subject}"
            student_body = f"""
Dear {student_name},

Your tutoring session has been successfully booked! 🎉

{session_details}

📝 Your Notes: {student_notes if student_notes else 'None'}

📍 IMPORTANT REMINDERS:
• Please arrive on time for your session
• Bring any relevant materials or questions
• You can cancel up to 24 hours in advance
• Contact your tutor if you have any questions: {tutor_email}

If you need to cancel or reschedule, please log into the Tutor Booking system.

Best regards,
STEM PACTS REEFS Center
"""
            
            # TUTOR NOTIFICATION EMAIL
            tutor_subject = f"New Tutoring Session Booked - {subject}"
            tutor_body = f"""
Dear {tutor_name},

A new tutoring session has been booked with you! 📚

{session_details}

📝 Student Notes: {student_notes if student_notes else 'None'}

📍 PREPARATION REMINDERS:
• Review the topic: {topic}
• Prepare relevant materials for {subject}
• Contact the student if needed: {student_email}
• Mark your calendar for this session

You can manage this session through the Tutor Session page in the system.

Best regards,
STEM PACTS Tutoring Center
"""
        
        elif email_type == "cancellation":
            # STUDENT CANCELLATION EMAIL
            student_subject = f"Tutoring Session Cancelled - {subject}"
            student_body = f"""
Dear {student_name},

Your tutoring session has been cancelled. 

{session_details}

📝 Cancellation Details:
• Cancelled by: {cancelled_by}
• Reason: {cancel_reason if cancel_reason else 'No reason provided'}
• Status: {status}

You can book a new session anytime through the Tutor Booking system.

Best regards,
STEM PACTS Tutoring Center
"""
            
            # TUTOR CANCELLATION NOTIFICATION
            tutor_subject = f"Tutoring Session Cancelled - {subject}"
            tutor_body = f"""
Dear {tutor_name},

A tutoring session with you has been cancelled.

{session_details}

📝 Cancellation Details:
• Cancelled by: {cancelled_by}
• Reason: {cancel_reason if cancel_reason else 'No reason provided'}
• Status: {status}

This time slot is now available for other bookings.

Best regards,
STEM PACTS Tutoring Center
"""
        
        # Send actual emails using the send_email helper function
        from .. import send_email
        
        email_results = {"student": False, "tutor": False}
        
        # Send student email
        try:
            send_email(student_email, student_subject, student_body)
            email_results["student"] = True
            logging.info(f"Student email sent successfully to {student_email}")
        except Exception as e:
            logging.error(f"Failed to send student email to {student_email}: {str(e)}")
        
        # Send tutor email  
        try:
            send_email(tutor_email, tutor_subject, tutor_body)
            email_results["tutor"] = True
            logging.info(f"Tutor email sent successfully to {tutor_email}")
        except Exception as e:
            logging.error(f"Failed to send tutor email to {tutor_email}: {str(e)}")
        
        # Determine overall success
        emails_sent_successfully = email_results["student"] and email_results["tutor"]
        
        return func.HttpResponse(
            json.dumps({
                "status": "success" if emails_sent_successfully else "partial_success", 
                "message": f"Email notifications processed for {email_type}",
                "emails_sent": {
                    "student": {
                        "to": student_email,
                        "subject": student_subject,
                        "name": student_name,
                        "sent": email_results["student"]
                    },
                    "tutor": {
                        "to": tutor_email,
                        "subject": tutor_subject,
                        "name": tutor_name,
                        "sent": email_results["tutor"]
                    }
                },
                "session_details": {
                    "booking_id": booking_id,
                    "session_date": str(session_date),
                    "session_time": f"{start_time} - {end_time}",
                    "subject": subject,
                    "email_type": email_type
                },
                "summary": {
                    "total_emails": 2,
                    "sent_successfully": sum(email_results.values()),
                    "failed": 2 - sum(email_results.values())
                }
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error sending session emails: {str(e)}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to send emails: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

# Legacy function for backward compatibility
def send_booking_confirmation_email(payload, cursor, conn):
    """Legacy function - redirects to send_session_emails for booking."""
    payload["email_type"] = "booking"
    return send_session_emails(payload, cursor, conn)

# ============= ADMIN SESSION MANAGEMENT =============

def get_all_sessions(payload, cursor, conn):
    """Get all tutoring sessions for admin management."""
    try:
        # Optional filters
        status_filter = payload.get("status", "")  # "", "Scheduled", "Completed", "Cancelled", "NoShow"
        tutor_filter = payload.get("tutor_emplid", "")
        student_filter = payload.get("student_emplid", "")
        date_from = payload.get("date_from", "")  # YYYY-MM-DD
        date_to = payload.get("date_to", "")  # YYYY-MM-DD
        term_filter = payload.get("term", "")
        
        # Build query with filters
        query = """
            SELECT tsb.BookingID, tsb.TutorEMPLID, tsb.StudentEMPLID, tsb.Term,
                   CONVERT(varchar, tsb.SessionDate, 23) as SessionDate,
                   tsb.StartTime, tsb.EndTime, tsb.Duration,
                   tsb.Subject, tsb.Topic, tsb.Status, tsb.StudentNotes, tsb.TutorNotes,
                   tsb.BookingDate, tsb.CancelledDate, tsb.CancelledBy, tsb.CancelReason,
                   student.STUDENT_NAME as StudentName, student.STUDENT_CAMP_EMAIL as StudentEmail,
                   tutor.STUDENT_NAME as TutorName, tutor.STUDENT_CAMP_EMAIL as TutorEmail,
                   sp.CourseCode as TutorCourses
            FROM TutorSessionBookings tsb
            INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
            INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
            LEFT JOIN SharkPALS sp ON tsb.TutorEMPLID = sp.EMPLID AND sp.Category = 'Tutor'
            WHERE 1=1
        """
        
        params = []
        
        if status_filter:
            query += " AND tsb.Status = ?"
            params.append(status_filter)
        
        if tutor_filter:
            query += " AND tsb.TutorEMPLID = ?"
            params.append(tutor_filter)
            
        if student_filter:
            query += " AND tsb.StudentEMPLID = ?"
            params.append(student_filter)
            
        if date_from:
            query += " AND tsb.SessionDate >= ?"
            params.append(date_from)
            
        if date_to:
            query += " AND tsb.SessionDate <= ?"
            params.append(date_to)
            
        if term_filter:
            query += " AND tsb.Term = ?"
            params.append(term_filter)
        
        query += " ORDER BY tsb.SessionDate DESC, tsb.StartTime DESC"
        
        cursor.execute(query, params)
        sessions = []
        
        for row in cursor.fetchall():
            booking_id, tutor_emplid, student_emplid, term, session_date, start_time, end_time, duration, subject, topic, status, student_notes, tutor_notes, booking_date, cancelled_date, cancelled_by, cancel_reason, student_name, student_email, tutor_name, tutor_email, tutor_courses = row
            
            sessions.append({
                "booking_id": convert_db_value(booking_id, "int"),
                "tutor_emplid": convert_db_value(tutor_emplid, "str"),
                "student_emplid": convert_db_value(student_emplid, "str"),
                "term": convert_db_value(term, "str"),
                "session_date": convert_db_value(session_date, "str"),
                "start_time": convert_db_value(start_time, "str"),
                "end_time": convert_db_value(end_time, "str"),
                "duration": convert_db_value(duration, "int"),
                "subject": convert_db_value(subject, "str"),
                "topic": convert_db_value(topic, "str"),
                "status": convert_db_value(status, "str"),
                "student_notes": convert_db_value(student_notes, "str"),
                "tutor_notes": convert_db_value(tutor_notes, "str"),
                "booking_date": convert_db_value(booking_date, "str"),
                "cancelled_date": convert_db_value(cancelled_date, "str"),
                "cancelled_by": convert_db_value(cancelled_by, "str"),
                "cancel_reason": convert_db_value(cancel_reason, "str"),
                "student_name": convert_db_value(student_name, "str"),
                "student_email": convert_db_value(student_email, "str"),
                "tutor_name": convert_db_value(tutor_name, "str"),
                "tutor_email": convert_db_value(tutor_email, "str"),
                "tutor_courses": convert_db_value(tutor_courses, "str")
            })
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": sessions,
                "total_sessions": len(sessions),
                "filters_applied": {
                    "status": status_filter,
                    "tutor_emplid": tutor_filter,
                    "student_emplid": student_filter,
                    "date_from": date_from,
                    "date_to": date_to,
                    "term": term_filter
                }
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error getting all sessions: {str(e)}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get sessions: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def admin_update_session(payload, cursor, conn):
    """Update a session as admin (can modify status, notes, etc.)."""
    try:
        booking_id = payload.get("booking_id")
        new_status = payload.get("status")
        admin_notes = payload.get("admin_notes", "")
        tutor_notes = payload.get("tutor_notes", "")
        updated_by = payload.get("updated_by", "Admin")
        
        if not booking_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Booking ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Check if booking exists
        cursor.execute("SELECT Status FROM TutorSessionBookings WHERE BookingID = ?", (booking_id,))
        booking_row = cursor.fetchone()
        
        if not booking_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Booking not found"}),
                mimetype="application/json",
                status_code=404,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        current_status = booking_row[0]
        
        # Build update query dynamically
        update_fields = []
        params = []
        
        if new_status and new_status != current_status:
            update_fields.append("Status = ?")
            params.append(new_status)
            
            # If cancelling, add cancellation details
            if new_status == 'Cancelled':
                update_fields.append("CancelledDate = GETDATE()")
                update_fields.append("CancelledBy = ?")
                params.append(updated_by)
                if admin_notes:
                    update_fields.append("CancelReason = ?")
                    params.append(admin_notes)
        
        if tutor_notes:
            update_fields.append("TutorNotes = ?")
            params.append(tutor_notes)
        
        if not update_fields:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "No updates specified"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Add booking ID for WHERE clause
        params.append(booking_id)
        
        # Execute update
        query = f"UPDATE TutorSessionBookings SET {', '.join(update_fields)} WHERE BookingID = ?"
        cursor.execute(query, params)
        conn.commit()
        
        logging.info(f"Admin updated booking {booking_id}: Status={new_status}, UpdatedBy={updated_by}")
        
        # Send emails if status changed to Cancelled
        email_sent = False
        if new_status == 'Cancelled':
            try:
                email_payload = {
                    "booking_id": booking_id,
                    "email_type": "cancellation",
                    "cancelled_by": f"{updated_by} (Admin)",
                    "cancel_reason": admin_notes or "Cancelled by administrator"
                }
                email_result = send_session_emails(email_payload, cursor, conn)
                email_sent = True
                logging.info(f"Admin cancellation emails sent for booking {booking_id}")
            except Exception as e:
                logging.error(f"Failed to send admin cancellation emails for booking {booking_id}: {str(e)}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": "Session updated successfully",
                "data": {
                    "booking_id": booking_id,
                    "previous_status": current_status,
                    "new_status": new_status or current_status,
                    "updated_by": updated_by,
                    "emails_sent": email_sent
                }
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error updating session as admin: {str(e)}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to update session: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def get_session_statistics(payload, cursor, conn):
    """Get statistics about tutoring sessions for admin dashboard."""
    try:
        term_filter = payload.get("term", get_current_term())
        
        # Get overall statistics
        cursor.execute("""
            SELECT 
                COUNT(*) as TotalSessions,
                SUM(CASE WHEN Status = 'Scheduled' THEN 1 ELSE 0 END) as ScheduledSessions,
                SUM(CASE WHEN Status = 'Completed' THEN 1 ELSE 0 END) as CompletedSessions,
                SUM(CASE WHEN Status = 'Cancelled' THEN 1 ELSE 0 END) as CancelledSessions,
                SUM(CASE WHEN Status = 'NoShow' THEN 1 ELSE 0 END) as NoShowSessions,
                AVG(Duration) as AvgDuration
            FROM TutorSessionBookings
            WHERE Term = ?
        """, (term_filter,))
        
        stats_row = cursor.fetchone()
        total, scheduled, completed, cancelled, noshow, avg_duration = stats_row
        
        # Convert Decimal types to JSON-serializable types using helper
        total = convert_db_value(total, "int")
        scheduled = convert_db_value(scheduled, "int")
        completed = convert_db_value(completed, "int")
        cancelled = convert_db_value(cancelled, "int")
        noshow = convert_db_value(noshow, "int")
        avg_duration = convert_db_value(avg_duration, "float")
        
        # Get sessions by subject
        cursor.execute("""
            SELECT Subject, COUNT(*) as SessionCount
            FROM TutorSessionBookings
            WHERE Term = ? AND Subject IS NOT NULL AND Subject != ''
            GROUP BY Subject
            ORDER BY SessionCount DESC
        """, (term_filter,))
        
        subjects = [{"subject": convert_db_value(row[0], "str"), "count": convert_db_value(row[1], "int")} for row in cursor.fetchall()]
        
        # Get top tutors by session count
        cursor.execute("""
            SELECT tsb.TutorEMPLID, sd.STUDENT_NAME, COUNT(*) as SessionCount,
                   AVG(CASE WHEN tsb.Status = 'Completed' THEN 1.0 ELSE 0.0 END) as CompletionRate
            FROM TutorSessionBookings tsb
            INNER JOIN Students_Demographics sd ON tsb.TutorEMPLID = sd.EMPLID
            WHERE tsb.Term = ?
            GROUP BY tsb.TutorEMPLID, sd.STUDENT_NAME
            ORDER BY SessionCount DESC
        """, (term_filter,))
        
        tutors = []
        for row in cursor.fetchall():
            tutor_emplid, tutor_name, session_count, completion_rate = row
            tutors.append({
                "tutor_emplid": convert_db_value(tutor_emplid, "str"),
                "tutor_name": convert_db_value(tutor_name, "str"),
                "session_count": convert_db_value(session_count, "int"),
                "completion_rate": round(convert_db_value(completion_rate, "float") * 100, 1)
            })
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": {
                    "term": term_filter,
                    "overview": {
                        "total_sessions": total or 0,
                        "scheduled_sessions": scheduled or 0,
                        "completed_sessions": completed or 0,
                        "cancelled_sessions": cancelled or 0,
                        "noshow_sessions": noshow or 0,
                        "avg_duration": round(float(avg_duration or 0), 1)
                    },
                    "subjects": subjects[:10],  # Top 10 subjects
                    "tutors": tutors[:10]  # Top 10 tutors
                }
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error getting session statistics: {str(e)}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get statistics: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def debug_availability(payload, cursor, conn):
    """Debug function to show all availability data."""
    try:
        # Get all availability data
        cursor.execute("""
            SELECT ta.EMPLID, sp.STUDENT_NAME, ta.Term, ta.DayOfWeek, ta.StartTime, ta.EndTime, ta.IsActive
            FROM TutorAvailability ta
            LEFT JOIN Students_Demographics sp ON ta.EMPLID = sp.EMPLID
            ORDER BY ta.EMPLID, ta.DayOfWeek, ta.StartTime
        """)
        
        all_availability = cursor.fetchall()
        day_names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
        
        availability_list = []
        for row in all_availability:
            availability_list.append({
                "emplid": row[0],
                "tutor_name": row[1] or "Unknown",
                "term": row[2],
                "day_of_week": row[3],
                "day_name": day_names[row[3]],
                "start_time": str(row[4]),
                "end_time": str(row[5]),
                "is_active": bool(row[6])
            })
        
        logging.info(f"DEBUG: Found {len(availability_list)} availability records")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": availability_list,
                "total_count": len(availability_list)
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error in debug_availability: {str(e)}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Debug failed: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def get_booking_report(payload, cursor, conn):
    """
    Generate a comprehensive booking report showing:
    - All sessions booked by students
    - Which tutor they booked with
    - When they booked (BookingDate timestamp)
    - Which day they booked for (SessionDate)
    - Helps investigate date mismatch issues
    """
    try:
        # Optional filters
        term_filter = payload.get("term", "")
        tutor_filter = payload.get("tutor_emplid", "")
        student_filter = payload.get("student_emplid", "")
        date_from = payload.get("date_from", "")  # Filter by SessionDate
        date_to = payload.get("date_to", "")  # Filter by SessionDate
        status_filter = payload.get("status", "")  # Scheduled, Completed, Cancelled, NoShow

        # Build comprehensive query
        query = """
            SELECT
                tsb.BookingID,
                tsb.StudentEMPLID,
                student.STUDENT_NAME as StudentName,
                student.STUDENT_CAMP_EMAIL as StudentEmail,
                tsb.TutorEMPLID,
                tutor.STUDENT_NAME as TutorName,
                tutor.STUDENT_CAMP_EMAIL as TutorEmail,
                tsb.Term,
                CONVERT(varchar, tsb.SessionDate, 23) as SessionScheduledFor,
                DATENAME(WEEKDAY, tsb.SessionDate) as SessionDayOfWeek,
                tsb.StartTime,
                tsb.EndTime,
                tsb.Duration,
                tsb.Subject,
                tsb.Topic,
                tsb.Status,
                tsb.BookingDate as BookedOn,
                DATEDIFF(day, tsb.BookingDate, tsb.SessionDate) as DaysInAdvance,
                tsb.StudentNotes,
                tsb.TutorNotes,
                tsb.CancelledDate,
                tsb.CancelledBy,
                tsb.CancelReason,
                CONVERT(varchar, tsb.BookingDate, 120) as BookingDateFormatted,
                CONVERT(varchar, tsb.SessionDate, 23) as SessionDateFormatted
            FROM TutorSessionBookings tsb
            INNER JOIN Students_Demographics student ON tsb.StudentEMPLID = student.EMPLID
            INNER JOIN Students_Demographics tutor ON tsb.TutorEMPLID = tutor.EMPLID
            WHERE 1=1
        """

        params = []

        if term_filter:
            query += " AND tsb.Term = ?"
            params.append(term_filter)

        if tutor_filter:
            query += " AND tsb.TutorEMPLID = ?"
            params.append(tutor_filter)

        if student_filter:
            query += " AND tsb.StudentEMPLID = ?"
            params.append(student_filter)

        if date_from:
            query += " AND tsb.SessionDate >= ?"
            params.append(date_from)

        if date_to:
            query += " AND tsb.SessionDate <= ?"
            params.append(date_to)

        if status_filter:
            query += " AND tsb.Status = ?"
            params.append(status_filter)

        query += " ORDER BY tsb.BookingDate DESC, tsb.SessionDate DESC"

        cursor.execute(query, params)

        bookings = []
        for row in cursor.fetchall():
            bookings.append({
                "booking_id": convert_db_value(row[0], "int"),
                "student_emplid": convert_db_value(row[1], "str"),
                "student_name": convert_db_value(row[2], "str"),
                "student_email": convert_db_value(row[3], "str"),
                "tutor_emplid": convert_db_value(row[4], "str"),
                "tutor_name": convert_db_value(row[5], "str"),
                "tutor_email": convert_db_value(row[6], "str"),
                "term": convert_db_value(row[7], "str"),
                "session_scheduled_for": convert_db_value(row[8], "str"),
                "session_day_of_week": convert_db_value(row[9], "str"),
                "start_time": convert_db_value(row[10], "str"),
                "end_time": convert_db_value(row[11], "str"),
                "duration": convert_db_value(row[12], "int"),
                "subject": convert_db_value(row[13], "str"),
                "topic": convert_db_value(row[14], "str"),
                "status": convert_db_value(row[15], "str"),
                "booked_on": convert_db_value(row[16], "str"),
                "days_in_advance": convert_db_value(row[17], "int"),
                "student_notes": convert_db_value(row[18], "str"),
                "tutor_notes": convert_db_value(row[19], "str"),
                "cancelled_date": convert_db_value(row[20], "str"),
                "cancelled_by": convert_db_value(row[21], "str"),
                "cancel_reason": convert_db_value(row[22], "str"),
                "booking_date_formatted": convert_db_value(row[23], "str"),
                "session_date_formatted": convert_db_value(row[24], "str")
            })

        logging.info(f"Generated booking report with {len(bookings)} records")

        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": bookings,
                "total_records": len(bookings),
                "filters_applied": {
                    "term": term_filter,
                    "tutor_emplid": tutor_filter,
                    "student_emplid": student_filter,
                    "date_from": date_from,
                    "date_to": date_to,
                    "status": status_filter
                },
                "report_info": {
                    "description": "Comprehensive booking report showing when bookings were made vs when sessions are scheduled",
                    "key_fields": {
                        "booked_on": "Timestamp when the student made the booking",
                        "session_scheduled_for": "Date the tutoring session is scheduled for",
                        "days_in_advance": "Number of days between booking and session",
                        "session_day_of_week": "Day of week for the session"
                    }
                }
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )

    except Exception as e:
        logging.error(f"Error generating booking report: {str(e)}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to generate booking report: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def debug_specific_query(payload, cursor, conn):
    """Debug the specific query used in get_available_time_slots."""
    try:
        tutor_emplid = payload.get("tutor_emplid", "4000209471")  # Default to Carlos
        session_date = payload.get("session_date", "2025-09-16")  # Default to Tuesday
        term = payload.get("term", "Fall 2025")

        # Parse session date and get day of week (same logic as main function)
        session_date_obj = datetime.strptime(session_date, '%Y-%m-%d').date()
        day_of_week = session_date_obj.weekday() + 1  # Convert to 1-7 (Monday-Sunday)
        if day_of_week == 7:
            day_of_week = 0  # Sunday = 0

        day_names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

        # Run the exact same query as in get_available_time_slots
        cursor.execute("""
            SELECT StartTime, EndTime
            FROM TutorAvailability
            WHERE EMPLID = ? AND Term = ? AND DayOfWeek = ? AND IsActive = 1
            ORDER BY StartTime
        """, (tutor_emplid, term, day_of_week))

        availability_slots = cursor.fetchall()

        # Also get all availability for this tutor for comparison
        cursor.execute("""
            SELECT DayOfWeek, StartTime, EndTime, IsActive
            FROM TutorAvailability
            WHERE EMPLID = ? AND Term = ?
            ORDER BY DayOfWeek, StartTime
        """, (tutor_emplid, term))

        all_availability = cursor.fetchall()

        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "query_params": {
                    "tutor_emplid": tutor_emplid,
                    "session_date": session_date,
                    "term": term,
                    "calculated_day_of_week": day_of_week,
                    "day_name": day_names[day_of_week]
                },
                "specific_query_results": [{"start_time": str(row[0]), "end_time": str(row[1])} for row in availability_slots],
                "all_availability": [{"day_of_week": row[0], "day_name": day_names[row[0]], "start_time": str(row[1]), "end_time": str(row[2]), "is_active": bool(row[3])} for row in all_availability],
                "specific_count": len(availability_slots),
                "total_count": len(all_availability)
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )

    except Exception as e:
        logging.error(f"Error in debug_specific_query: {str(e)}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Debug query failed: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )

def purge_inactive_availability(payload, cursor, conn):
    """Completely remove inactive availability records from database."""
    try:
        tutor_emplid = payload.get("tutor_emplid")
        term = payload.get("term")
        
        if not tutor_emplid:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor EMPLID is required"}),
                mimetype="application/json",
                status_code=400,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        if not term:
            term = get_current_term()
        
        # First, show what will be deleted
        cursor.execute("""
            SELECT AvailabilityID, DayOfWeek, StartTime, EndTime, IsActive
            FROM TutorAvailability
            WHERE EMPLID = ? AND Term = ? AND IsActive = 0
        """, (tutor_emplid, term))
        
        inactive_records = cursor.fetchall()
        
        if not inactive_records:
            return func.HttpResponse(
                json.dumps({
                    "status": "success",
                    "message": "No inactive availability records found to purge",
                    "deleted_count": 0
                }),
                mimetype="application/json",
                status_code=200,
                headers={"Access-Control-Allow-Origin": "*"}
            )
        
        # Delete the inactive records
        cursor.execute("""
            DELETE FROM TutorAvailability
            WHERE EMPLID = ? AND Term = ? AND IsActive = 0
        """, (tutor_emplid, term))
        
        deleted_count = cursor.rowcount
        conn.commit()
        
        logging.info(f"Purged {deleted_count} inactive availability records for tutor {tutor_emplid}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": f"Successfully purged {deleted_count} inactive availability records",
                "deleted_count": deleted_count,
                "deleted_records": [
                    {
                        "availability_id": row[0],
                        "day_of_week": row[1],
                        "start_time": str(row[2]),
                        "end_time": str(row[3]),
                        "was_active": bool(row[4])
                    } for row in inactive_records
                ]
            }),
            mimetype="application/json",
            status_code=200,
            headers={"Access-Control-Allow-Origin": "*"}
        )
        
    except Exception as e:
        logging.error(f"Error purging inactive availability: {str(e)}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to purge inactive records: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers={"Access-Control-Allow-Origin": "*"}
        )
