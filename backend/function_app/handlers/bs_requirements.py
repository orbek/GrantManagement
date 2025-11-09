import json
import logging
import azure.functions as func
import re
from ..utils.security import get_cors_headers, validate_numeric_id, sanitize_error_message


def safe_float(value):
    """Convert a value to float, returning None if conversion fails."""
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def validate_emplid(emplid):
    """Validate that EMPLID is a numeric string."""
    return validate_numeric_id(emplid, min_length=6, max_length=10)


def validate_grade(grade):
    """Validate that grade is a valid academic grade."""
    if not isinstance(grade, str):
        return False
    # Valid grades: A, B, C, D, F, plus variations like A+, A-, B+, etc.
    valid_grades = {'A', 'B', 'C', 'D', 'F', 'A+', 'A-', 'B+', 'B-', 'C+', 'C-', 'D+', 'D-', 'P', 'W', 'I', 'S', 'U'}
    return grade.upper() in valid_grades


def check_bs_requirements(payload, cursor, conn):
    emplid_list = payload.get("emplid_list", [])
    requirements = payload.get("requirements", {})
    
    # Input validation for emplid_list
    if not isinstance(emplid_list, list):
        return func.HttpResponse(
            json.dumps({
                "status": "error",
                "message": "emplid_list must be a list",
                "error_type": "input_validation_error"
            }),
            mimetype="application/json",
            status_code=400,
            headers=get_cors_headers(),
        )
    
    # Validate each EMPLID
    validated_emplids = []
    for emplid in emplid_list:
        if validate_emplid(emplid):
            validated_emplids.append(str(emplid))
        else:
            logging.warning(f"Invalid EMPLID format: {emplid}")
    
    if not validated_emplids:
        return func.HttpResponse(
            json.dumps({
                "status": "error",
                "message": "No valid EMPLIDs provided",
                "error_type": "input_validation_error"
            }),
            mimetype="application/json",
            status_code=400,
            headers=get_cors_headers(),
        )

    required_all = set(
        requirements.get(
            "required_all",
            [
                "BSC2010",
                "BSC2010L",
                "BSC2011",
                "BSC2011L",
                "CHM1045",
                "CHM1045L",
                "CHM1046",
                "CHM1046L",
                "CHM2210",
                "CHM2210L",
                "CHM2211",
                "CHM2211L",
                "MAC1105",
                "MAC2311",
            ],
        )
    )

    either_group_1 = [set(group) for group in requirements.get("either_group_1", [["MAC1114", "MAC1140"], ["MAC1147"]])]
    either_group_2 = [set(group) for group in requirements.get("either_group_2", [["MAC2312"], ["STA2023"]])]

    # Validate and filter grades
    input_grades = requirements.get("valid_grades", ["A", "B", "C"])
    valid_grades = set()
    for grade in input_grades:
        if validate_grade(grade):
            valid_grades.add(grade.upper())
        else:
            logging.warning(f"Invalid grade ignored: {grade}")
    
    # Ensure we have at least some valid grades
    if not valid_grades:
        valid_grades = {"A", "B", "C"}  # Default to passing grades

    try:
        results = []
        for emplid in validated_emplids:
            cursor.execute(
                """
                        SELECT 
                            sd.EMPLID,
                            sd.STUDENT_NAME,
                            ap.ACAD_PLAN_DESCR,
                            ap.CUM_GPA,
                            ap.GRAD_AA,
                            ap.GRAD_AS,
                            ap.GRAD_BACH,
                            ap.GRAD_CCC,
                            sd.ETHNICITY,
                            sd.GENDER,
                            ap.HOME_CAMPUS,
                            ap.FTIC,
                            ap.ACAD_PLAN,
                            ap.ACAD_PROG,
                            ap.STRM,
                            ap.academic_field
                        FROM 
                            Students_Demographics sd
                        LEFT JOIN 
                            academic_plan ap ON sd.EMPLID = ap.EMPLID
                        WHERE 
                            sd.EMPLID = ?
                    """,
                (emplid,),
            )
            student_data = cursor.fetchone()

            if student_data:
                (
                    emplid_val,
                    student_name,
                    academic_plan_desc,
                    gpa_raw,
                    aa_grad_flag,
                    as_grad_flag,
                    bachelors_grad_flag,
                    ccc_grad_flag,
                    ethnicity,
                    gender,
                    home_campus,
                    ftic_flag,
                    acad_plan,
                    acad_prog,
                    strm,
                    academic_field,
                ) = student_data

                gpa = safe_float(gpa_raw)
                aa_grad = "Yes" if aa_grad_flag == 1 else "No" if aa_grad_flag is not None else "Unknown"
                as_grad = "Yes" if as_grad_flag == 1 else "No" if as_grad_flag is not None else "Unknown"
                bachelors_grad = "Yes" if bachelors_grad_flag == 1 else "No" if bachelors_grad_flag is not None else "Unknown"
                ccc_grad = "Yes" if ccc_grad_flag == 1 else "No" if ccc_grad_flag is not None else "Unknown"
                ftic = "Yes" if ftic_flag == 1 else "No" if ftic_flag is not None else "Unknown"

                placeholders = ", ".join(["?"] * len(valid_grades))
                query = f"SELECT CRSNAME FROM BSrequirements WHERE EMPLID = ? AND CRSE_GRADE_OFF IN ({placeholders})"
                params = [emplid] + list(valid_grades)
                cursor.execute(query, params)
                rows = cursor.fetchall()
                completed_courses = set(row[0] for row in rows if row[0])

                missing_courses = required_all - completed_courses
                if not any(group.issubset(completed_courses) for group in either_group_1):
                    missing_courses.add("MAC1147 or both MAC1114 & MAC1140")
                if not any(len(group & completed_courses) > 0 for group in either_group_2):
                    missing_courses.add("MAC2312 or STA2023")

                status = "Requirements Met" if not missing_courses else "Missing: " + ", ".join(sorted(missing_courses))

                results.append(
                    {
                        "EMPLID": emplid_val,
                        "Student Name": student_name if student_name else "Unknown",
                        "Academic Plan Description": academic_plan_desc if academic_plan_desc else "Not specified",
                        "Academic Plan": acad_plan if acad_plan else "Unknown",
                        "Academic Program": acad_prog if acad_prog else "Unknown",
                        "Academic Field": academic_field if academic_field else "Unknown",
                        "Term": strm if strm else "Unknown",
                        "GPA": round(gpa, 2) if gpa is not None else None,
                        "AA Grad": aa_grad,
                        "AS Grad": as_grad,
                        "Bachelor's Grad": bachelors_grad,
                        "CCC Grad": ccc_grad,
                        "Ethnicity": ethnicity if ethnicity else "Not specified",
                        "Gender": gender if gender else "Not specified",
                        "Home Campus": home_campus if home_campus else "Not specified",
                        "FTIC": ftic,
                        "Requirements Status": status,
                        "Completed Courses": len(completed_courses),
                        "Missing Courses Count": len(missing_courses),
                    }
                )
                logging.info(f"Processed student {emplid}: {student_name}, Status: {status}")
            else:
                results.append(
                    {
                        "EMPLID": emplid,
                        "Student Name": "Not found",
                        "Academic Plan Description": "Unknown",
                        "Academic Plan": "Unknown",
                        "Academic Program": "Unknown",
                        "Academic Field": "Unknown",
                        "Term": "Unknown",
                        "GPA": None,
                        "AA Grad": "Unknown",
                        "AS Grad": "Unknown",
                        "Bachelor's Grad": "Unknown",
                        "CCC Grad": "Unknown",
                        "Ethnicity": "Unknown",
                        "Gender": "Unknown",
                        "Home Campus": "Unknown",
                        "FTIC": "Unknown",
                        "Requirements Status": "Student not found in database",
                        "Completed Courses": 0,
                        "Missing Courses Count": 0,
                    }
                )
                logging.warning(f"Student not found: {emplid}")

        logging.info(f"Successfully processed BS requirements check for {len(results)} students")

        requirements_met = len([r for r in results if r["Requirements Status"] == "Requirements Met"])
        requirements_missing = len(
            [r for r in results if r["Requirements Status"] != "Requirements Met" and "not found" not in r["Requirements Status"]]
        )
        students_not_found = len([r for r in results if "not found" in r["Requirements Status"]])

        return func.HttpResponse(
            json.dumps(
                {
                    "status": "success",
                    "data": results,
                    "summary": {
                        "total_students": len(results),
                        "requirements_met": requirements_met,
                        "requirements_missing": requirements_missing,
                        "students_not_found": students_not_found,
                        "success_rate": round((requirements_met / len(results) * 100), 1) if results else 0,
                    },
                    "requirements_used": {
                        "required_all": list(required_all),
                        "either_group_1": [list(group) for group in either_group_1],
                        "either_group_2": [list(group) for group in either_group_2],
                        "valid_grades": list(valid_grades),
                    },
                }
            ),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers(),
        )

    except Exception as e:
        logging.error(f"Error checking BS requirements: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps(
                {
                    "status": "error",
                    "message": "Failed to check requirements. Please try again.",
                    "error_type": "database_query_error",
                }
            ),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers(),
        )
