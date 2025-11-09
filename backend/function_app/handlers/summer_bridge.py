"""
Summer Bridge Program Management Handler for Azure Functions

This module handles all Summer Bridge Program related operations following
the same pattern as other working handlers.
"""

import logging
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id

import json
import azure.functions as func
from datetime import datetime, date, timedelta
from typing import Dict, List, Any, Optional, Union

# Configure logging
logger = logging.getLogger(__name__)

def get_summer_bridge_students(payload, cursor, conn):
    """Get Summer Bridge Program students."""
    try:
        # Build dynamic query based on filters - now including placement test columns
        # Join with Students_Demographics to get student names
        base_query = """
            SELECT 
                sb.RecordID, sb.Year, sb.GrantYear, sb.StudentID, 
                ISNULL(sd.STUDENT_NAME, 'Student ' + sb.StudentID) as StudentName,
                sb.MathPreTestScore, sb.MathPostTestScore, sb.ChemistryPreTestScore, sb.ChemistryPostTestScore,
                sb.CARTScore, sb.CARTStatus, sb.MathACCScore, sb.MathACCStatus, 
                sb.MathPERTScore, sb.MathPERTStatus, sb.FCLEStatus,
                sb.DateCreated, sb.DateModified, sb.CreatedBy, sb.ModifiedBy, sb.Notes, sb.IsActive
            FROM Summer_Bridge_Program sb
            LEFT JOIN Students_Demographics sd ON sb.StudentID = sd.EMPLID
            WHERE sb.IsActive = 1
        """
        
        params = []
        conditions = []
        
        # Add filters if provided
        if payload.get('year'):
            conditions.append("sb.Year = ?")
            params.append(payload['year'])
            
        if payload.get('grant_year'):
            conditions.append("sb.GrantYear = ?")
            params.append(payload['grant_year'])
            
        if payload.get('student_id'):
            conditions.append("sb.StudentID = ?")
            params.append(payload['student_id'])
            
        if payload.get('student_name'):
            conditions.append("sd.STUDENT_NAME LIKE ?")
            params.append(f"%{payload['student_name']}%")
        
        # Add conditions to query
        if conditions:
            base_query += " AND " + " AND ".join(conditions)
        
        base_query += " ORDER BY sb.Year DESC, sd.STUDENT_NAME ASC"
        
        cursor.execute(base_query, params)
        rows = cursor.fetchall()
        
        students = []
        for row in rows:
            try:
                # Handle potential missing or malformed data
                def safe_float(value):
                    """Safely convert value to float, handling Decimal and None."""
                    if value is None:
                        return None
                    try:
                        return float(value)
                    except (ValueError, TypeError):
                        return None
                
                student_data = {
                    'RecordID': row[0] if len(row) > 0 else None,
                    'Year': row[1] if len(row) > 1 else None,
                    'GrantYear': row[2] if len(row) > 2 else None,
                    'StudentID': row[3] if len(row) > 3 else None,
                    'StudentName': row[4] if len(row) > 4 and row[4] and row[4] != 'nan' else f"Student {row[3] if len(row) > 3 else 'Unknown'}",
                    'MathPreTestScore': safe_float(row[5]) if len(row) > 5 else None,
                    'MathPostTestScore': safe_float(row[6]) if len(row) > 6 else None,
                    'ChemistryPreTestScore': safe_float(row[7]) if len(row) > 7 else None,
                    'ChemistryPostTestScore': safe_float(row[8]) if len(row) > 8 else None,
                    'CARTScore': safe_float(row[9]) if len(row) > 9 else None,
                    'CARTStatus': row[10] if len(row) > 10 else 'Did Not Take',
                    'MathACCScore': safe_float(row[11]) if len(row) > 11 else None,
                    'MathACCStatus': row[12] if len(row) > 12 else 'Did Not Take',
                    'MathPERTScore': safe_float(row[13]) if len(row) > 13 else None,
                    'MathPERTStatus': row[14] if len(row) > 14 else 'Did Not Take',
                    'FCLEStatus': row[15] if len(row) > 15 else 'Did Not Take',
                    'DateCreated': row[16].isoformat() if len(row) > 16 and row[16] else None,
                    'DateModified': row[17].isoformat() if len(row) > 17 and row[17] else None,
                    'CreatedBy': row[18] if len(row) > 18 else 'Unknown',
                    'ModifiedBy': row[19] if len(row) > 19 else None,
                    'Notes': row[20] if len(row) > 20 and row[20] and row[20] != 'nan' else None,
                    'IsActive': row[21] if len(row) > 21 else True
                }
                students.append(student_data)
            except Exception as e:
                logging.error(f"Error processing student row: {sanitize_error_message(str(e))}, Row data: {row}")
                # Create a minimal student record to avoid complete failure
                students.append({
                    'RecordID': row[0] if len(row) > 0 else None,
                    'Year': row[1] if len(row) > 1 else None,
                    'GrantYear': row[2] if len(row) > 2 else None,
                    'StudentID': row[3] if len(row) > 3 else None,
                    'StudentName': f"Student {row[3] if len(row) > 3 else 'Unknown'}",
                    'MathPreTestScore': None, 'MathPostTestScore': None,
                    'ChemistryPreTestScore': None, 'ChemistryPostTestScore': None,
                    'CARTScore': None, 'CARTStatus': 'Did Not Take',
                    'MathACCScore': None, 'MathACCStatus': 'Did Not Take',
                    'MathPERTScore': None, 'MathPERTStatus': 'Did Not Take',
                    'FCLEStatus': 'Did Not Take',
                    'DateCreated': None, 'DateModified': None,
                    'CreatedBy': 'Unknown', 'ModifiedBy': None,
                    'Notes': None, 'IsActive': True
                })
        
        result = {"students": students, "total_count": len(students), "status": 200}
        
        return func.HttpResponse(
            json.dumps(result),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in get_summer_bridge_students: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"error": f"Failed to retrieve students: {str(e)}", "status": 500}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def add_summer_bridge_student(payload, cursor, conn):
    """Add a new Summer Bridge Program student."""
    try:
        # Validate required fields - removed student_name as it comes from Students_Demographics
        required_fields = ['year', 'student_id']
        for field in required_fields:
            if not payload.get(field):
                return func.HttpResponse(
                    json.dumps({"error": f"Missing required field: {field}", "status": 400}),
                    mimetype="application/json",
                    status_code=400,
                    headers=get_cors_headers()
                )
        
        # Auto-calculate Grant Year based on Year
        year = payload['year']
        grant_year_mapping = {
            2022: 1,
            2023: 2,
            2024: 3,
            2025: 4,
            2026: 6  # Assuming this was a typo and 2026 is 6, not 2025
        }
        
        grant_year = payload.get('grant_year')
        if not grant_year:
            grant_year = grant_year_mapping.get(year)
            if not grant_year:
                return func.HttpResponse(
                    json.dumps({"error": f"Unable to determine Grant Year for Year {year}. Please provide grant_year manually.", "status": 400}),
                    mimetype="application/json",
                    status_code=400,
                    headers=get_cors_headers()
                )
        
        # Check for existing student
        check_sql = """
            SELECT RecordID FROM Summer_Bridge_Program 
            WHERE Year = ? AND StudentID = ? AND IsActive = 1
        """
        cursor.execute(check_sql, (year, payload['student_id']))
        existing = cursor.fetchone()
        
        if existing:
            return func.HttpResponse(
                json.dumps({"error": "Student already exists for this year", "status": 409}),
                mimetype="application/json",
                status_code=409,
                headers=get_cors_headers()
            )
        
        # Insert new student - removed StudentName column
        insert_sql = """
            INSERT INTO Summer_Bridge_Program (
                Year, GrantYear, StudentID,
                MathPreTestScore, MathPostTestScore, ChemistryPreTestScore, ChemistryPostTestScore,
                CARTScore, CARTStatus, MathACCScore, MathACCStatus, 
                MathPERTScore, MathPERTStatus, FCLEStatus,
                DateCreated, CreatedBy, Notes, IsActive
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """
        
        params = (
            year,
            grant_year,
            payload['student_id'],
            payload.get('math_pre_test_score'),
            payload.get('math_post_test_score'),
            payload.get('chemistry_pre_test_score'),
            payload.get('chemistry_post_test_score'),
            payload.get('cart_score'),
            payload.get('cart_status'),
            payload.get('math_acc_score'),
            payload.get('math_acc_status'),
            payload.get('math_pert_score'),
            payload.get('math_pert_status'),
            payload.get('fcle_status'),
            datetime.now(),
            payload.get('created_by', 'System'),
            payload.get('notes'),
            1
        )
        
        cursor.execute(insert_sql, params)
        conn.commit()
        
        return func.HttpResponse(
            json.dumps({"message": f"Student added successfully with Grant Year {grant_year}", "status": 201}),
            mimetype="application/json",
            status_code=201,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in add_summer_bridge_student: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"error": f"Failed to add student: {str(e)}", "status": 500}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def update_summer_bridge_student(payload, cursor, conn):
    """Update an existing Summer Bridge Program student."""
    try:
        record_id = payload.get('record_id')
        if not record_id:
            return func.HttpResponse(
                json.dumps({"error": "Missing record_id", "status": 400}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Check if record exists
        check_sql = "SELECT RecordID FROM Summer_Bridge_Program WHERE RecordID = ? AND IsActive = 1"
        cursor.execute(check_sql, (record_id,))
        if not cursor.fetchone():
            return func.HttpResponse(
                json.dumps({"error": "Student record not found", "status": 404}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )
        
        # Grant Year mapping
        grant_year_mapping = {
            2022: 1,
            2023: 2,
            2024: 3,
            2025: 4,
            2026: 6  # Assuming this was a typo and 2026 is 6, not 2025
        }
        
        # Build update query
        update_fields = []
        params = []
        
        field_mapping = {
            'year': 'Year',
            'grant_year': 'GrantYear',
            'student_id': 'StudentID',
            'math_pre_test_score': 'MathPreTestScore',
            'math_post_test_score': 'MathPostTestScore',
            'chemistry_pre_test_score': 'ChemistryPreTestScore',
            'chemistry_post_test_score': 'ChemistryPostTestScore',
            'cart_score': 'CARTScore',
            'cart_status': 'CARTStatus',
            'math_acc_score': 'MathACCScore',
            'math_acc_status': 'MathACCStatus',
            'math_pert_score': 'MathPERTScore',
            'math_pert_status': 'MathPERTStatus',
            'fcle_status': 'FCLEStatus',
            'notes': 'Notes',
            'modified_by': 'ModifiedBy'
        }
        
        for field, column in field_mapping.items():
            if field in payload:
                # Auto-calculate Grant Year if Year is being updated
                if field == 'year':
                    year = payload[field]
                    grant_year = grant_year_mapping.get(year)
                    if grant_year:
                        # Update both Year and GrantYear
                        update_fields.append(f"{column} = ?")
                        params.append(year)
                        update_fields.append("GrantYear = ?")
                        params.append(grant_year)
                    else:
                        return func.HttpResponse(
                            json.dumps({"error": f"Unable to determine Grant Year for Year {year}. Valid years are: {list(grant_year_mapping.keys())}", "status": 400}),
                            mimetype="application/json",
                            status_code=400,
                            headers=get_cors_headers()
                        )
                elif field != 'grant_year':  # Skip grant_year since it's auto-calculated
                    update_fields.append(f"{column} = ?")
                    params.append(payload[field])
        
        if not update_fields:
            return func.HttpResponse(
                json.dumps({"error": "No fields to update", "status": 400}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Add DateModified
        update_fields.append("DateModified = ?")
        params.append(datetime.now())
        params.append(record_id)
        
        update_sql = f"UPDATE Summer_Bridge_Program SET {', '.join(update_fields)} WHERE RecordID = ?"
        cursor.execute(update_sql, params)
        conn.commit()
        
        return func.HttpResponse(
            json.dumps({"message": "Student updated successfully", "status": 200}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in update_summer_bridge_student: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"error": f"Failed to update student: {str(e)}", "status": 500}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def delete_summer_bridge_student(payload, cursor, conn):
    """Soft delete a Summer Bridge Program student."""
    try:
        record_id = payload.get('record_id')
        if not record_id:
            return func.HttpResponse(
                json.dumps({"error": "Missing record_id", "status": 400}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Check if record exists
        check_sql = "SELECT RecordID FROM Summer_Bridge_Program WHERE RecordID = ? AND IsActive = 1"
        cursor.execute(check_sql, (record_id,))
        if not cursor.fetchone():
            return func.HttpResponse(
                json.dumps({"error": "Student record not found", "status": 404}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )
        
        # Soft delete
        delete_sql = """
            UPDATE Summer_Bridge_Program 
            SET IsActive = 0, DateModified = ?, ModifiedBy = ?
            WHERE RecordID = ?
        """
        cursor.execute(delete_sql, (datetime.now(), payload.get('modified_by', 'System'), record_id))
        conn.commit()
        
        return func.HttpResponse(
            json.dumps({"message": "Student deleted successfully", "status": 200}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in delete_summer_bridge_student: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"error": f"Failed to delete student: {str(e)}", "status": 500}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def bulk_import_summer_bridge_students(payload, cursor, conn):
    """Bulk import Summer Bridge Program students."""
    try:
        students_data = payload.get('students')
        if not students_data:
            return func.HttpResponse(
                json.dumps({"error": "No students data provided", "status": 400}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Grant Year mapping
        grant_year_mapping = {
            2022: 1,
            2023: 2,
            2024: 3,
            2025: 4,
            2026: 6  # Assuming this was a typo and 2026 is 6, not 2025
        }
        
        import_results = {
            "total_processed": 0,
            "successful_imports": 0,
            "failed_imports": 0,
            "errors": []
        }
        
        for student in students_data:
            try:
                import_results["total_processed"] += 1
                
                # Validate required fields - removed student_name, grant_year is now auto-calculated
                if not all([student.get('year'), student.get('student_id')]):
                    error_msg = f"Missing required fields for student {student.get('student_id', 'Unknown')}"
                    import_results["errors"].append(error_msg)
                    import_results["failed_imports"] += 1
                    continue
                
                # Auto-calculate Grant Year if not provided
                year = student['year']
                grant_year = student.get('grant_year')
                if not grant_year:
                    grant_year = grant_year_mapping.get(year)
                    if not grant_year:
                        error_msg = f"Unable to determine Grant Year for Year {year} for student {student['student_id']}"
                        import_results["errors"].append(error_msg)
                        import_results["failed_imports"] += 1
                        continue
                
                # Check for existing student
                check_sql = """
                    SELECT RecordID FROM Summer_Bridge_Program 
                    WHERE Year = ? AND StudentID = ? AND IsActive = 1
                """
                cursor.execute(check_sql, (year, student['student_id']))
                if cursor.fetchone():
                    error_msg = f"Student {student['student_id']} already exists for year {year}"
                    import_results["errors"].append(error_msg)
                    import_results["failed_imports"] += 1
                    continue
                
                # Insert student - removed StudentName column
                insert_sql = """
                    INSERT INTO Summer_Bridge_Program (
                        Year, GrantYear, StudentID,
                        MathPreTestScore, MathPostTestScore, ChemistryPreTestScore, ChemistryPostTestScore,
                        CARTScore, CARTStatus, MathACCScore, MathACCStatus, 
                        MathPERTScore, MathPERTStatus, FCLEStatus,
                        DateCreated, CreatedBy, Notes, IsActive
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """
                
                params = (
                    year,
                    grant_year,
                    student['student_id'],
                    student.get('math_pre_test_score'),
                    student.get('math_post_test_score'),
                    student.get('chemistry_pre_test_score'),
                    student.get('chemistry_post_test_score'),
                    student.get('cart_score'),
                    student.get('cart_status'),
                    student.get('math_acc_score'),
                    student.get('math_acc_status'),
                    student.get('math_pert_score'),
                    student.get('math_pert_status'),
                    student.get('fcle_status'),
                    datetime.now(),
                    payload.get('created_by', 'System'),
                    student.get('notes'),
                    1
                )
                
                # Debug logging
                logging.info(f"Attempting to insert student ID: {student['student_id']} for year {year} with Grant Year {grant_year}")
                logging.info(f"SQL: {insert_sql}")
                logging.info(f"Params: {params}")
                
                cursor.execute(insert_sql, params)
                import_results["successful_imports"] += 1
                logging.info(f"Successfully imported student ID: {student['student_id']}")
                
            except Exception as e:
                error_msg = f"Error importing student {student.get('student_id', 'Unknown')}: {str(e)}"
                import_results["errors"].append(error_msg)
                import_results["failed_imports"] += 1
                logging.error(f"SQL Error details: {error_msg}")
                logging.error(f"Student data: {student}")
                # Continue with next student instead of failing completely
        
        # Commit the transaction
        conn.commit()
        logging.info(f"Bulk import transaction committed. Successful: {import_results['successful_imports']}, Failed: {import_results['failed_imports']}")
        
        # Verify data was actually inserted by counting records
        verification_sql = """
            SELECT COUNT(*) FROM Summer_Bridge_Program 
            WHERE CreatedBy = ? AND DateCreated >= ?
        """
        verification_time = datetime.now() - timedelta(minutes=1)  # Check for records created in last minute
        cursor.execute(verification_sql, (payload.get('created_by', 'System'), verification_time))
        actual_inserted_count = cursor.fetchone()[0]
        
        # Prepare detailed response message
        success_msg = "Bulk import completed successfully!"
        details = [
            f"Total processed: {import_results['total_processed']}",
            f"Successfully imported: {import_results['successful_imports']} students",
            f"Failed imports: {import_results['failed_imports']} students",
            f"Database verification: {actual_inserted_count} records found in database"
        ]
        
        if import_results['errors']:
            details.append("Errors encountered:")
            details.extend([f"  - {error}" for error in import_results['errors'][:5]])  # Limit to first 5 errors
            if len(import_results['errors']) > 5:
                details.append(f"  ... and {len(import_results['errors']) - 5} more errors")
        
        return func.HttpResponse(
            json.dumps({
                "message": success_msg,
                "details": details,
                "results": import_results,
                "status": 200,
                "confirmation": f"Successfully added {import_results['successful_imports']} students to Summer Bridge Program database."
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in bulk_import_summer_bridge_students: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"error": f"Failed to import students: {str(e)}", "status": 500}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def get_summer_bridge_years(payload, cursor, conn):
    """Get available years for Summer Bridge Program."""
    try:
        query = """
            SELECT DISTINCT Year 
            FROM Summer_Bridge_Program 
            WHERE IsActive = 1 
            ORDER BY Year DESC
        """
        
        cursor.execute(query)
        rows = cursor.fetchall()
        
        years = [row[0] for row in rows]
        
        result = {"years": years, "status": 200}
        
        return func.HttpResponse(
            json.dumps(result),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in get_summer_bridge_years: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"error": f"Failed to retrieve years: {str(e)}", "status": 500}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )

def get_summer_bridge_analytics(payload, cursor, conn):
    """Get analytics data for Summer Bridge Program dashboard."""
    try:
        year = payload.get('year')
        
        # Base analytics query - now including placement test statistics
        base_query = """
            SELECT 
                Year,
                COUNT(*) as TotalStudents,
                AVG(CAST(MathPreTestScore AS FLOAT)) as AvgMathPreScore,
                AVG(CAST(MathPostTestScore AS FLOAT)) as AvgMathPostScore,
                AVG(CAST(ChemistryPreTestScore AS FLOAT)) as AvgChemPreScore,
                AVG(CAST(ChemistryPostTestScore AS FLOAT)) as AvgChemPostScore,
                SUM(CASE WHEN CARTStatus = 'Pass' THEN 1 ELSE 0 END) as CARTPassed,
                SUM(CASE WHEN MathACCStatus = 'Pass' THEN 1 ELSE 0 END) as MathACCPassed,
                SUM(CASE WHEN MathPERTStatus = 'Pass' THEN 1 ELSE 0 END) as MathPERTPassed,
                SUM(CASE WHEN FCLEStatus = 'Pass' THEN 1 ELSE 0 END) as FCLEPassed
            FROM Summer_Bridge_Program 
            WHERE IsActive = 1
        """
        
        params = []
        if year:
            base_query += " AND Year = ?"
            params.append(year)
        
        base_query += " GROUP BY Year ORDER BY Year DESC"
        
        cursor.execute(base_query, params)
        analytics_rows = cursor.fetchall()
        
        year_summary = []
        total_students_all_years = 0
        all_math_improvements = []
        all_chem_improvements = []
        
        for row in analytics_rows:
            try:
                year_data = {
                    'year': row[0] if len(row) > 0 else 0,
                    'total_students': row[1] if len(row) > 1 else 0,
                    'avg_math_pre_score': round(row[2], 2) if len(row) > 2 and row[2] is not None else 0,
                    'avg_math_post_score': round(row[3], 2) if len(row) > 3 and row[3] is not None else 0,
                    'avg_chem_pre_score': round(row[4], 2) if len(row) > 4 and row[4] is not None else 0,
                    'avg_chem_post_score': round(row[5], 2) if len(row) > 5 and row[5] is not None else 0,
                    'cart_passed': row[6] if len(row) > 6 else 0,
                    'math_acc_passed': row[7] if len(row) > 7 else 0,
                    'math_pert_passed': row[8] if len(row) > 8 else 0,
                    'fcle_passed': row[9] if len(row) > 9 else 0
                }
                
                # Calculate improvements
                if year_data['avg_math_pre_score'] > 0 and year_data['avg_math_post_score'] > 0:
                    math_improvement = year_data['avg_math_post_score'] - year_data['avg_math_pre_score']
                    year_data['math_improvement'] = round(math_improvement, 2)
                    all_math_improvements.append(math_improvement)
                else:
                    year_data['math_improvement'] = 0
                
                if year_data['avg_chem_pre_score'] > 0 and year_data['avg_chem_post_score'] > 0:
                    chem_improvement = year_data['avg_chem_post_score'] - year_data['avg_chem_pre_score']
                    year_data['chem_improvement'] = round(chem_improvement, 2)
                    all_chem_improvements.append(chem_improvement)
                else:
                    year_data['chem_improvement'] = 0
                
                year_summary.append(year_data)
                total_students_all_years += year_data['total_students']
                
            except Exception as e:
                logging.error(f"Error processing analytics row: {sanitize_error_message(str(e))}, Row: {row}")
                # Add a default analytics record
                year_summary.append({
                    'year': row[0] if len(row) > 0 else 0,
                    'total_students': row[1] if len(row) > 1 else 0,
                    'avg_math_pre_score': 0, 'avg_math_post_score': 0,
                    'avg_chem_pre_score': 0, 'avg_chem_post_score': 0,
                    'cart_passed': 0, 'math_acc_passed': 0, 'math_pert_passed': 0, 'fcle_passed': 0,
                    'math_improvement': 0, 'chem_improvement': 0
                })
        
        # Get student data for the dashboard
        student_query = """
            SELECT 
                sb.RecordID, sb.Year, sb.GrantYear, sb.StudentID, 
                ISNULL(sd.STUDENT_NAME, 'Student ' + sb.StudentID) as StudentName,
                sb.MathPreTestScore, sb.MathPostTestScore, sb.ChemistryPreTestScore, sb.ChemistryPostTestScore,
                sb.CARTScore, sb.CARTStatus, sb.MathACCScore, sb.MathACCStatus, 
                sb.MathPERTScore, sb.MathPERTStatus, sb.FCLEStatus
            FROM Summer_Bridge_Program sb
            LEFT JOIN Students_Demographics sd ON sb.StudentID = sd.EMPLID
            WHERE sb.IsActive = 1
        """
        
        if year:
            student_query += " AND sb.Year = ?"
        
        student_query += " ORDER BY sb.Year DESC, sd.STUDENT_NAME ASC"
        
        cursor.execute(student_query, params)
        student_rows = cursor.fetchall()
        
        student_data = []
        for row in student_rows:
            def safe_float(value):
                """Safely convert value to float, handling Decimal and None."""
                if value is None:
                    return None
                try:
                    return float(value)
                except (ValueError, TypeError):
                    return None
            
            student_record = {
                'record_id': row[0],
                'year': row[1],
                'grant_year': row[2],
                'student_id': row[3],
                'student_name': row[4] if row[4] and row[4] != 'nan' else f"Student {row[3]}",
                'math_pre_test_score': safe_float(row[5]),
                'math_post_test_score': safe_float(row[6]),
                'chemistry_pre_test_score': safe_float(row[7]),
                'chemistry_post_test_score': safe_float(row[8]),
                'cart_score': safe_float(row[9]),
                'cart_status': row[10] if row[10] else 'Did Not Take',
                'math_acc_score': safe_float(row[11]),
                'math_acc_status': row[12] if row[12] else 'Did Not Take',
                'math_pert_score': safe_float(row[13]),
                'math_pert_status': row[14] if row[14] else 'Did Not Take',
                'fcle_status': row[15] if row[15] else 'Did Not Take'
            }
            student_data.append(student_record)
        
        # Calculate overall statistics
        overall_stats = {
            'years_active': len(year_summary),
            'total_students': total_students_all_years,
            'overall_math_improvement': round(sum(all_math_improvements) / len(all_math_improvements), 2) if all_math_improvements else None,
            'overall_chem_improvement': round(sum(all_chem_improvements) / len(all_chem_improvements), 2) if all_chem_improvements else None
        }
        
        result = {
            "year_summary": year_summary,
            "student_data": student_data,
            "overall_stats": overall_stats,
            "status": 200,
            "message": "Analytics retrieved successfully with frontend-compatible format"
        }
        
        return func.HttpResponse(
            json.dumps(result),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in get_summer_bridge_analytics: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"error": f"Failed to retrieve analytics: {str(e)}", "status": 500}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )
