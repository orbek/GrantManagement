import json
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id

import logging
import azure.functions as func
import pyodbc
from datetime import datetime, timezone
import pytz
import re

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

# ============= LAPTOP MANAGEMENT =============

def validate_student_id(payload, cursor, conn):
    """Validate that a student ID exists in the Students_Demographics table."""
    try:
        student_id = payload.get("student_id", "").strip()
        
        # Validate student ID format
        if not student_id:
            return func.HttpResponse(
                json.dumps({
                    "status": "success",
                    "valid": False,
                    "message": "Student ID is required"
                }),
                mimetype="application/json",
                status_code=200
            )
        
        # Check format: 10 digits starting with 1 or 4
        if not re.match(r'^[14]\d{9}$', student_id):
            return func.HttpResponse(
                json.dumps({
                    "status": "success",
                    "valid": False,
                    "message": "Student ID must be 10 digits starting with 1 or 4"
                }),
                mimetype="application/json",
                status_code=200
            )
        
        # Query database for student
        cursor.execute(
            "SELECT STUDENT_NAME FROM Students_Demographics WHERE EMPLID = ?",
            (student_id,)
        )
        
        result = cursor.fetchone()
        
        if result:
            student_name = result[0]
            return func.HttpResponse(
                json.dumps({
                    "status": "success",
                    "valid": True,
                    "student_name": convert_db_value(student_name, "str")
                }),
                mimetype="application/json",
                status_code=200
            )
        else:
            return func.HttpResponse(
                json.dumps({
                    "status": "success",
                    "valid": False,
                    "message": "Student ID not found"
                }),
                mimetype="application/json",
                status_code=200
            )
            
    except Exception as e:
        logging.error(f"Error validating student ID: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({
                "status": "error", 
                "message": f"Failed to validate student ID: {str(e)}"
            }),
            mimetype="application/json",
            status_code=500
        )

def get_all_laptops(payload, cursor, conn):
    """Get all laptops with current status information."""
    try:
        # Optional filters
        status_filter = payload.get("status", "")
        brand_filter = payload.get("brand", "")
        search_term = payload.get("search", "")
        
        # Use the current_laptop_status view which already includes student_name
        query = """
            SELECT 
                id,
                pc_number,
                brand,
                model,
                serial_number,
                status,
                condition_notes,
                date_added,
                last_updated,
                current_student_id,
                checkout_time,
                student_name
            FROM current_laptop_status
            WHERE 1=1
        """
        
        params = []
        
        # Apply filters
        if status_filter:
            query += " AND status = ?"
            params.append(status_filter)
        
        if brand_filter:
            query += " AND brand = ?"
            params.append(brand_filter)
        
        if search_term:
            query += " AND (pc_number LIKE ? OR brand LIKE ? OR model LIKE ?)"
            search_pattern = f"%{search_term}%"
            params.extend([search_pattern, search_pattern, search_pattern])
        
        query += " ORDER BY pc_number"
        
        cursor.execute(query, params)
        laptops = []
        
        for row in cursor.fetchall():
            laptop_id, pc_number, brand, model, serial_number, status, condition_notes, date_added, last_updated, current_student_id, checkout_time, student_name = row
            
            laptops.append({
                "id": convert_db_value(laptop_id, "str"),
                "pc_number": convert_db_value(pc_number, "str"),
                "status": convert_db_value(status, "str"),
                "brand": convert_db_value(brand, "str"),
                "model": convert_db_value(model, "str"),
                "serial_number": convert_db_value(serial_number, "str"),
                "condition_notes": convert_db_value(condition_notes, "str"),
                "date_added": convert_db_value(date_added, "str"),
                "last_updated": convert_db_value(last_updated, "str"),
                "student_id": convert_db_value(current_student_id, "str"),
                "student_name": convert_db_value(student_name, "str"),
                "checkout_time": convert_db_value(checkout_time, "str")
            })
        
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "laptops": laptops  # Frontend expects "laptops" key, not "data"
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error getting laptops: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get laptops: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def add_laptop(payload, cursor, conn):
    """Add a new laptop to the system."""
    try:
        pc_number = payload.get("pc_number", "").strip()
        brand = payload.get("brand", "").strip()
        model = payload.get("model", "").strip()
        serial_number = payload.get("serial_number", "").strip()
        condition_notes = payload.get("condition_notes", "").strip()
        
        # Validate required fields
        if not pc_number:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "PC Number is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Check for duplicate PC number
        cursor.execute("SELECT COUNT(*) FROM laptops WHERE pc_number = ? AND is_active = 1", (pc_number,))
        if cursor.fetchone()[0] > 0:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": f"PC Number '{pc_number}' already exists"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Check for duplicate serial number if provided
        if serial_number:
            cursor.execute("SELECT COUNT(*) FROM laptops WHERE serial_number = ? AND is_active = 1", (serial_number,))
            if cursor.fetchone()[0] > 0:
                return func.HttpResponse(
                    json.dumps({"status": "error", "message": f"Serial Number '{serial_number}' already exists"}),
                    mimetype="application/json",
                    status_code=400,
                    headers=get_cors_headers()
                )
        
        # Insert new laptop
        cursor.execute("""
            INSERT INTO laptops (pc_number, brand, model, serial_number, condition_notes, status)
            VALUES (?, ?, ?, ?, ?, 'available')
        """, (pc_number, brand, model, serial_number, condition_notes))
        
        conn.commit()
        
        logging.info(f"Added new laptop: {pc_number}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": "Laptop added successfully",
                "data": {
                    "pc_number": pc_number,
                    "brand": brand,
                    "model": model,
                    "status": "available"
                }
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except pyodbc.IntegrityError as e:
        logging.error(f"Database integrity error adding laptop: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Database constraint violation"}),
            mimetype="application/json",
            status_code=400,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Error adding laptop: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to add laptop: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def update_laptop(payload, cursor, conn):
    """Update laptop information."""
    try:
        laptop_id = payload.get("laptop_id")
        brand = payload.get("brand", "").strip()
        model = payload.get("model", "").strip()
        serial_number = payload.get("serial_number", "").strip()
        condition_notes = payload.get("condition_notes", "").strip()
        status = payload.get("status", "").strip()
        
        if not laptop_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Laptop ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Check if laptop exists
        cursor.execute("SELECT pc_number, status FROM laptops WHERE id = ? AND is_active = 1", (laptop_id,))
        laptop_row = cursor.fetchone()
        
        if not laptop_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Laptop not found"}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )
        
        pc_number, current_status = laptop_row
        
        # Validate status change rules
        if status and status != current_status:
            if status == "loaned":
                return func.HttpResponse(
                    json.dumps({"status": "error", "message": "Cannot manually set status to 'loaned'. Use checkout process instead."}),
                    mimetype="application/json",
                    status_code=400,
                    headers=get_cors_headers()
                )
            
            if current_status == "loaned" and status == "retired":
                return func.HttpResponse(
                    json.dumps({"status": "error", "message": "Cannot retire laptop while on loan"}),
                    mimetype="application/json",
                    status_code=400,
                    headers=get_cors_headers()
                )
        
        # Check for duplicate serial number if provided and changed
        if serial_number:
            cursor.execute("SELECT COUNT(*) FROM laptops WHERE serial_number = ? AND id != ? AND is_active = 1", (serial_number, laptop_id))
            if cursor.fetchone()[0] > 0:
                return func.HttpResponse(
                    json.dumps({"status": "error", "message": f"Serial Number '{serial_number}' already exists"}),
                    mimetype="application/json",
                    status_code=400,
                    headers=get_cors_headers()
                )
        
        # Build update query
        update_fields = []
        params = []
        
        if brand:
            update_fields.append("brand = ?")
            params.append(brand)
        
        if model:
            update_fields.append("model = ?")
            params.append(model)
        
        if serial_number:
            update_fields.append("serial_number = ?")
            params.append(serial_number)
        
        if condition_notes:
            update_fields.append("condition_notes = ?")
            params.append(condition_notes)
        
        if status and status != current_status:
            update_fields.append("status = ?")
            params.append(status)
        
        if update_fields:
            update_fields.append("last_updated = GETDATE()")
            params.append(laptop_id)
            
            query = f"UPDATE laptops SET {', '.join(update_fields)} WHERE id = ?"
            cursor.execute(query, params)
            conn.commit()
            
            logging.info(f"Updated laptop {pc_number}")
            
            return func.HttpResponse(
                json.dumps({
                    "status": "success",
                    "message": "Laptop updated successfully",
                    "data": {
                        "laptop_id": laptop_id,
                        "pc_number": pc_number
                    }
                }),
                mimetype="application/json",
                status_code=200,
                headers=get_cors_headers()
            )
        else:
            return func.HttpResponse(
                json.dumps({"status": "success", "message": "No changes to update"}),
                mimetype="application/json",
                status_code=200,
                headers=get_cors_headers()
            )
        
    except Exception as e:
        logging.error(f"Error updating laptop: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to update laptop: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def delete_laptop(payload, cursor, conn):
    """Soft delete a laptop (set is_active = 0)."""
    try:
        laptop_id = payload.get("laptop_id")
        
        if not laptop_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Laptop ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Check if laptop exists and current status
        cursor.execute("SELECT pc_number, status FROM laptops WHERE id = ? AND is_active = 1", (laptop_id,))
        laptop_row = cursor.fetchone()
        
        if not laptop_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Laptop not found"}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )
        
        pc_number, status = laptop_row
        
        # Cannot delete laptop that is currently on loan
        if status == "loaned":
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Cannot delete laptop that is currently on loan"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Soft delete
        cursor.execute("UPDATE laptops SET is_active = 0, last_updated = GETDATE() WHERE id = ?", (laptop_id,))
        conn.commit()
        
        logging.info(f"Deleted laptop {pc_number}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": "Laptop deleted successfully",
                "data": {
                    "laptop_id": laptop_id,
                    "pc_number": pc_number
                }
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error deleting laptop: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to delete laptop: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

# ============= LAPTOP USAGE OPERATIONS =============

def checkout_laptop(payload, cursor, conn):
    """Check out a laptop to a student."""
    try:
        laptop_id = payload.get("laptop_id")
        student_id = payload.get("student_id", "").strip()
        device_id = payload.get("device_id", "admin_system")
        location = payload.get("location", "STEM REEFS Center")
        notes = payload.get("notes", "").strip()
        staff_id = payload.get("staff_id", "").strip()
        
        # Validate required fields
        if not laptop_id or not student_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Laptop ID and Student ID are required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Validate student ID format (10 digits starting with 1 or 4)
        if len(student_id) != 10 or not student_id.isdigit() or not student_id.startswith(('1', '4')):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Student ID must be 10 digits starting with 1 or 4"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Check if laptop exists and is available
        cursor.execute("SELECT pc_number, status FROM laptops WHERE id = ? AND is_active = 1", (laptop_id,))
        laptop_row = cursor.fetchone()
        
        if not laptop_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Laptop not found"}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )
        
        pc_number, status = laptop_row
        
        if status != "available":
            return func.HttpResponse(
                json.dumps({"status": "error", "message": f"Laptop {pc_number} is not available (status: {status})"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Log the checkout
        cursor.execute("""
            INSERT INTO laptop_usage_log (laptop_id, student_id, action_type, device_id, location, notes, staff_id)
            VALUES (?, ?, 'checkout', ?, ?, ?, ?)
        """, (laptop_id, student_id, device_id, location, notes, staff_id if staff_id else None))
        
        # Update laptop status to loaned
        cursor.execute("UPDATE laptops SET status = 'loaned', last_updated = GETDATE() WHERE id = ?", (laptop_id,))
        
        conn.commit()
        
        logging.info(f"Checked out laptop {pc_number} to student {student_id}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": "Laptop checked out successfully"
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error checking out laptop: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to check out laptop: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def return_laptop(payload, cursor, conn):
    """Return a laptop from a student."""
    try:
        laptop_id = payload.get("laptop_id")
        device_id = payload.get("device_id", "admin_system")
        location = payload.get("location", "STEM REEFS Center")
        notes = payload.get("notes", "").strip()
        staff_id = payload.get("staff_id", "").strip()
        
        if not laptop_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Laptop ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Check if laptop exists and is currently on loan
        cursor.execute("SELECT pc_number, status FROM laptops WHERE id = ? AND is_active = 1", (laptop_id,))
        laptop_row = cursor.fetchone()
        
        if not laptop_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Laptop not found"}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )
        
        pc_number, status = laptop_row
        
        if status != "loaned":
            return func.HttpResponse(
                json.dumps({"status": "error", "message": f"Laptop {pc_number} is not currently on loan (status: {status})"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Get the student ID from the most recent checkout
        cursor.execute("""
            SELECT TOP 1 student_id 
            FROM laptop_usage_log 
            WHERE laptop_id = ? AND action_type = 'checkout'
            ORDER BY action_timestamp DESC
        """, (laptop_id,))
        
        student_row = cursor.fetchone()
        if not student_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "No checkout record found for this laptop"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        student_id = student_row[0]
        
        # Log the return
        cursor.execute("""
            INSERT INTO laptop_usage_log (laptop_id, student_id, action_type, device_id, location, notes, staff_id)
            VALUES (?, ?, 'return', ?, ?, ?, ?)
        """, (laptop_id, student_id, device_id, location, notes, staff_id if staff_id else None))
        
        # Update laptop status to available
        cursor.execute("UPDATE laptops SET status = 'available', last_updated = GETDATE() WHERE id = ?", (laptop_id,))
        
        conn.commit()
        
        logging.info(f"Returned laptop {pc_number} from student {student_id}")
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": "Laptop returned successfully"
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error returning laptop: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to return laptop: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

# ============= REPORTING AND ANALYTICS =============

def get_laptop_statistics(payload, cursor, conn):
    """Get laptop usage statistics and analytics."""
    try:
        date_from = payload.get("date_from", "")
        date_to = payload.get("date_to", "")
        
        # Get current status counts
        cursor.execute("""
            SELECT status, COUNT(*) as count
            FROM laptops
            WHERE is_active = 1
            GROUP BY status
        """)
        
        status_counts = {}
        total_laptops = 0
        for row in cursor.fetchall():
            status, count = row
            status_counts[status] = int(count)
            total_laptops += int(count)
        
        # Get usage statistics for date range
        usage_query = """
            SELECT 
                COUNT(CASE WHEN action_type = 'checkout' THEN 1 END) as total_checkouts,
                COUNT(CASE WHEN action_type = 'return' THEN 1 END) as total_returns,
                COUNT(DISTINCT student_id) as unique_students,
                COUNT(DISTINCT laptop_id) as laptops_used
            FROM laptop_usage_log
            WHERE 1=1
        """
        
        params = []
        if date_from:
            usage_query += " AND action_timestamp >= ?"
            params.append(date_from)
        
        if date_to:
            usage_query += " AND action_timestamp <= ?"
            params.append(date_to)
        
        cursor.execute(usage_query, params)
        usage_row = cursor.fetchone()
        total_checkouts, total_returns, unique_students, laptops_used = usage_row
        
        # Get most popular laptops
        popular_query = """
            SELECT TOP 10 
                l.pc_number,
                l.brand,
                l.model,
                COUNT(*) as checkout_count
            FROM laptop_usage_log log
            INNER JOIN laptops l ON log.laptop_id = l.id
            WHERE log.action_type = 'checkout'
        """
        
        if date_from:
            popular_query += " AND log.action_timestamp >= ?"
        if date_to:
            popular_query += " AND log.action_timestamp <= ?"
        
        popular_query += """
            GROUP BY l.pc_number, l.brand, l.model
            ORDER BY checkout_count DESC
        """
        
        cursor.execute(popular_query, params)
        popular_laptops = []
        
        for row in cursor.fetchall():
            pc_number, brand, model, checkout_count = row
            popular_laptops.append({
                "pc_number": convert_db_value(pc_number, "str"),
                "brand": convert_db_value(brand, "str"),
                "model": convert_db_value(model, "str"),
                "checkout_count": convert_db_value(checkout_count, "int")
            })
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": {
                    "overview": {
                        "total_laptops": total_laptops,
                        "available": status_counts.get("available", 0),
                        "loaned": status_counts.get("loaned", 0),
                        "maintenance": status_counts.get("maintenance", 0),
                        "retired": status_counts.get("retired", 0)
                    },
                    "usage_stats": {
                        "total_checkouts": convert_db_value(total_checkouts, "int"),
                        "total_returns": convert_db_value(total_returns, "int"),
                        "unique_students": convert_db_value(unique_students, "int"),
                        "laptops_used": convert_db_value(laptops_used, "int"),
                        "date_range": {
                            "from": date_from,
                            "to": date_to
                        }
                    },
                    "popular_laptops": popular_laptops
                }
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error getting laptop statistics: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get statistics: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def get_laptop_usage_log(payload, cursor, conn):
    """Get laptop usage history with optional date filtering - matches frontend spec."""
    try:
        start_date = payload.get("start_date", "")
        end_date = payload.get("end_date", "")
        
        # Build query to match frontend specification
        query = """
            SELECT 
                log.id,
                log.laptop_id,
                l.pc_number,
                log.student_id,
                log.action_type,
                log.action_timestamp,
                log.device_id,
                log.location,
                log.notes
            FROM laptop_usage_log log
            INNER JOIN laptops l ON log.laptop_id = l.id
            WHERE 1=1
        """
        
        params = []
        
        if start_date:
            query += " AND log.action_timestamp >= ?"
            params.append(start_date)
        
        if end_date:
            query += " AND log.action_timestamp <= ?"
            params.append(end_date)
        
        query += " ORDER BY log.action_timestamp DESC"
        
        cursor.execute(query, params)
        usage_log = []
        
        for row in cursor.fetchall():
            log_id, laptop_id, pc_number, student_id, action_type, action_timestamp, device_id, location, notes = row
            
            usage_log.append({
                "id": convert_db_value(log_id, "str"),
                "laptop_id": convert_db_value(laptop_id, "str"),
                "pc_number": convert_db_value(pc_number, "str"),
                "student_id": convert_db_value(student_id, "str"),
                "action_type": convert_db_value(action_type, "str"),
                "action_timestamp": convert_db_value(action_timestamp, "str"),
                "device_id": convert_db_value(device_id, "str"),
                "location": convert_db_value(location, "str"),
                "notes": convert_db_value(notes, "str")
            })
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "usage_log": usage_log  # Frontend expects "usage_log" key
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error getting laptop usage log: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get usage log: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def get_usage_log(payload, cursor, conn):
    """Get laptop usage log with filtering options."""
    try:
        laptop_id = payload.get("laptop_id", "")
        student_id = payload.get("student_id", "")
        action_type = payload.get("action_type", "")
        date_from = payload.get("date_from", "")
        date_to = payload.get("date_to", "")
        limit = payload.get("limit", 100)
        
        # Build query
        query = """
            SELECT 
                log.id,
                log.laptop_id,
                l.pc_number,
                log.student_id,
                log.action_type,
                log.action_timestamp,
                log.device_id,
                log.location,
                log.notes,
                log.staff_id
            FROM laptop_usage_log log
            INNER JOIN laptops l ON log.laptop_id = l.id
            WHERE 1=1
        """
        
        params = []
        
        if laptop_id:
            query += " AND log.laptop_id = ?"
            params.append(laptop_id)
        
        if student_id:
            query += " AND log.student_id = ?"
            params.append(student_id)
        
        if action_type:
            query += " AND log.action_type = ?"
            params.append(action_type)
        
        if date_from:
            query += " AND log.action_timestamp >= ?"
            params.append(date_from)
        
        if date_to:
            query += " AND log.action_timestamp <= ?"
            params.append(date_to)
        
        query += f" ORDER BY log.action_timestamp DESC"
        
        if limit:
            try:
                validated_limit = int(limit)
                if validated_limit < 1 or validated_limit > 1000:
                    raise ValueError("Limit must be between 1 and 1000")
            except (ValueError, TypeError):
                return func.HttpResponse(
                    json.dumps({"status": "error", "message": "Invalid limit parameter"}),
                    mimetype="application/json",
                    status_code=400,
                    headers=get_cors_headers()
                )
            query = f"SELECT TOP {validated_limit} * FROM ({query}) AS limited_results"
        
        cursor.execute(query, params)
        usage_logs = []
        
        for row in cursor.fetchall():
            log_id, laptop_id, pc_number, student_id, action_type, action_timestamp, device_id, location, notes, staff_id = row
            
            usage_logs.append({
                "id": convert_db_value(log_id, "str"),
                "laptop_id": convert_db_value(laptop_id, "str"),
                "pc_number": convert_db_value(pc_number, "str"),
                "student_id": convert_db_value(student_id, "str"),
                "action_type": convert_db_value(action_type, "str"),
                "action_timestamp": convert_db_value(action_timestamp, "str"),
                "device_id": convert_db_value(device_id, "str"),
                "location": convert_db_value(location, "str"),
                "notes": convert_db_value(notes, "str"),
                "staff_id": convert_db_value(staff_id, "str")
            })
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "data": usage_logs,
                "total_logs": len(usage_logs),
                "filters_applied": {
                    "laptop_id": laptop_id,
                    "student_id": student_id,
                    "action_type": action_type,
                    "date_from": date_from,
                    "date_to": date_to,
                    "limit": limit
                }
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error getting usage log: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to get usage log: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )
