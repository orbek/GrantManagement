import json
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id

import logging
import azure.functions as func


def get_student_acad_plan(payload, cursor, conn):  # pylint: disable=unused-argument
    """
    Fetch student academic plan information from academic_plan table.
    
    Args:
        payload: Dictionary containing student_id
        cursor: Database cursor
        conn: Database connection
        
    Returns:
        dict: Academic plan data including ACAD_PROG, ACAD_PLAN, ACAD_PLAN_DESCR
    """
    try:
        student_id = payload.get("student_id")
        if not student_id:
            return func.HttpResponse(
                json.dumps({
                    "status": "error",
                    "message": "Student ID is required"
                }),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Convert student_id to int if possible for proper database matching
        try:
            student_id_int = int(student_id)
        except (ValueError, TypeError):
            student_id_int = student_id

        # Query academic_plan table for the student
        cursor.execute(
            """
            SELECT 
                ap.EMPLID,
                ap.ACAD_PROG,
                ap.ACAD_PLAN,
                apc.ACAD_PLAN_DESCR,
                ap.HOME_CAMPUS,
                ap.STRM,
                ap.PROGRESS_BENCHMARK,
                ap.GRAD_AA,
                ap.GRAD_AS,
                ap.GRAD_BACH,
                ap.GRAD_CCC,
                ap.FTIC,
                ap.CUM_GPA,
                ap.STRM_GPA,
                ap.academic_field
            FROM 
                academic_plan ap
            LEFT JOIN 
                acad_plan_code apc ON ap.ACAD_PLAN = apc.ACAD_PLAN
            WHERE 
                ap.EMPLID = ?
            ORDER BY 
                ap.STRM DESC
            """,
            (student_id_int,)
        )
        
        results = cursor.fetchall()
        
        if not results:
            return func.HttpResponse(
                json.dumps({
                    "status": "error",
                    "message": "Student not found in academic plan records"
                }),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )

        # Convert results to list of dictionaries
        academic_plans = []
        for row in results:
            academic_plan = {
                "EMPLID": row[0],
                "ACAD_PROG": row[1] if row[1] else None,
                "ACAD_PLAN": row[2] if row[2] else None,
                "ACAD_PLAN_DESCR": row[3] if row[3] else None,
                "HOME_CAMPUS": row[4] if row[4] else None,
                "STRM": row[5] if row[5] else None,
                "PROGRESS_BENCHMARK": row[6] if row[6] else None,
                "GRAD_AA": bool(row[7]) if row[7] is not None else None,
                "GRAD_AS": bool(row[8]) if row[8] is not None else None,
                "GRAD_BACH": bool(row[9]) if row[9] is not None else None,
                "GRAD_CCC": bool(row[10]) if row[10] is not None else None,
                "FTIC": bool(row[11]) if row[11] is not None else None,
                "CUM_GPA": float(row[12]) if row[12] is not None else None,
                "STRM_GPA": float(row[13]) if row[13] is not None else None,
                "academic_field": row[14] if row[14] else None
            }
            academic_plans.append(academic_plan)

        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "student_id": student_id,
                "academic_plans": academic_plans,
                "count": len(academic_plans)
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )

    except Exception as e:  # pylint: disable=broad-except
        logging.error("Error in get_student_acad_plan: %s", sanitize_error_message(str(e)))
        return func.HttpResponse(
            json.dumps({
                "status": "error",
                "message": f"Database error: {str(e)}"
            }),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def get_all_acad_plan_codes(payload, cursor, conn):  # pylint: disable=unused-argument
    """
    Fetch all academic plan codes and descriptions from acad_plan_code table.
    
    Args:
        payload: Dictionary (no specific parameters required)
        cursor: Database cursor
        conn: Database connection
        
    Returns:
        dict: List of all academic plan codes and descriptions
    """
    try:
        # Query acad_plan_code table for all plan codes
        cursor.execute(
            """
            SELECT 
                ACAD_PLAN,
                ACAD_PLAN_DESCR
            FROM 
                acad_plan_code
            ORDER BY 
                ACAD_PLAN
            """
        )
        
        results = cursor.fetchall()
        
        # Convert results to list of dictionaries
        plan_codes = []
        for row in results:
            plan_code = {
                "ACAD_PLAN": row[0] if row[0] else None,
                "ACAD_PLAN_DESCR": row[1] if row[1] else None
            }
            plan_codes.append(plan_code)

        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "plan_codes": plan_codes,
                "count": len(plan_codes)
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )

    except Exception as e:  # pylint: disable=broad-except
        logging.error("Error in get_all_acad_plan_codes: %s", sanitize_error_message(str(e)))
        return func.HttpResponse(
            json.dumps({
                "status": "error",
                "message": f"Database error: {str(e)}"
            }),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )