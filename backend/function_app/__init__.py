import azure.functions as func
import logging
import json
import os
import pyodbc
import smtplib
import pytz
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import datetime as dt
import pytz
from .utils.term_utils import get_current_term, calculate_term_date

# ------------------------------------------------------------
from .handlers import (
    user_management,
    tutor_management,
    class_codes,
    event_management,
    attendance,
    interactions,
    laptop_management,
    tutor_auth,
    bs_requirements,
    undergrad_researchers,
    weekly_report,
    summer_bridge,
    external_data_reporting,
    tutor_scheduling,
    academic_data,
    grant_metrics,
    awareness_campaigns,
    session_management,
)

EST = pytz.timezone('America/New_York')

# ------------------------------------------------------------
# Database Connection Helper
# ------------------------------------------------------------

def get_db_connection():
    """
    Get database connection with Python 3.12 compatible driver fallback.
    Tries multiple ODBC drivers to ensure compatibility across different environments.
    """
    try:
        # Get environment variables
        server = os.environ["AZURE_SQL_SERVER"]
        database = os.environ["AZURE_SQL_DATABASE"]
        username = os.environ["AZURE_SQL_USERNAME"]
        password = os.environ["AZURE_SQL_PASSWORD"]
        
        # List of drivers to try in order of preference
        # ODBC Driver 18 is newer and more compatible with Python 3.12
        drivers_to_try = [
            "ODBC Driver 18 for SQL Server",
            "ODBC Driver 17 for SQL Server",
            "SQL Server Native Client 11.0",
            "SQL Server"
        ]
        
        connection = None
        last_error = None
        
        for driver in drivers_to_try:
            try:
                # Build connection string with additional parameters for Python 3.12 compatibility
                connection_string = (
                    f'DRIVER={{{driver}}};'
                    f'SERVER={server};'
                    f'DATABASE={database};'
                    f'UID={username};'
                    f'PWD={password};'
                    f'Encrypt=yes;'
                    f'TrustServerCertificate=yes;'
                    f'Connection Timeout=30;'
                    f'Command Timeout=30;'
                )
                
                connection = pyodbc.connect(connection_string)
                logging.info(f"Database connection established successfully using {driver}")
                return connection
                
            except pyodbc.Error as e:
                last_error = e
                logging.warning(f"Failed to connect with {driver}: {str(e)}")
                continue
            except Exception as e:
                last_error = e
                logging.warning(f"Unexpected error with {driver}: {str(e)}")
                continue
        
        # If we get here, all drivers failed
        raise Exception(f"Could not establish database connection with any available driver. Last error: {str(last_error)}")
        
    except KeyError as e:
        logging.error(f"Missing required environment variable: {e}")
        raise Exception(f"Database configuration error: Missing environment variable {e}")
    except Exception as e:
        logging.error(f"Database connection failed: {e}")
        raise

# ------------------------------------------------------------
# Email Sender Helper
# ------------------------------------------------------------

def send_email(to_address, subject, body, html=False):
    try:
        smtp_server = os.getenv("SMTP_SERVER") or "smtp.gmail.com"
        smtp_port = int(os.getenv("SMTP_PORT") or 587)
        smtp_user = os.getenv("GMAIL_ADDRESS")      # <-- UPPERCASE
        smtp_password = os.getenv("GMAIL_PASSWORD") # <-- UPPERCASE
        from_address = smtp_user

        if not smtp_user or not smtp_password:
            raise Exception("Missing email credentials (GMAIL_ADDRESS or GMAIL_PASSWORD).")

        msg = MIMEMultipart()
        msg['From'] = from_address
        msg['To'] = to_address
        msg['Subject'] = subject
        content_type = 'html' if html else 'plain'
        msg.attach(MIMEText(body, content_type))

        with smtplib.SMTP(smtp_server, smtp_port) as server:
            server.starttls()
            server.login(smtp_user, smtp_password)
            server.sendmail(from_address, to_address, msg.as_string())
        logging.info(f"Email sent to {to_address}")

    except Exception as e:
        logging.error(f"Failed to send email: {e}")


# ------------------------------------------------------------
# Event Attendance Email Helper
# ------------------------------------------------------------

def event_attendance_email(student_name, event_details):
    return f"""Dear {student_name},

We have confirmed your attendance for the following event:

{event_details}

Best regards,

STEM PACTS Team
"""


# ------------------------------------------------------------
# Utility Helpers
# ------------------------------------------------------------

def safe_float(value):
    """Convert a value to float, returning None if conversion fails."""
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


# ------------------------------------------------------------
# Term Date Calculation Helper
# ------------------------------------------------------------

# Note: calculate_term_date() and get_current_term() have been moved to utils.term_utils
# for consistency and are imported at the top of this file
    
# ------------------------------------------------------------
# Main Function
# ------------------------------------------------------------
ACTION_HANDLERS = {
    "login": user_management.login,
    "create_user": user_management.create_user,
    "change_password": user_management.change_password,
    "password_reset_request": user_management.password_reset_request,
    "password_reset_confirm": user_management.password_reset_confirm,
    "get_all_users": user_management.get_all_users,
    "get_all_roles": user_management.get_all_roles,
    "update_user_roles": user_management.update_user_roles,
    "deactivate_user": user_management.deactivate_user,
    "activate_user": user_management.activate_user,
    "reset_user_password": user_management.reset_user_password,
    "get_user_permissions": user_management.get_user_permissions,
    "list_tutors": tutor_management.list_tutors,
    "add_tutor": tutor_management.add_tutor,
    "update_tutor_status": tutor_management.update_tutor_status,
    "delete_tutor": tutor_management.delete_tutor,
    "tutor_login": tutor_auth.tutor_login,
    "create_tutor_login": tutor_auth.create_tutor_login,
    "tutor_password_reset_request": tutor_auth.tutor_password_reset_request,
    "tutor_password_reset_confirm": tutor_auth.tutor_password_reset_confirm,
    "tutor_change_password": tutor_auth.tutor_change_password,
    "list_class_codes": class_codes.list_class_codes,
    "add_class_code": class_codes.add_class_code,
    "delete_class_code": class_codes.delete_class_code,
    "list_events": event_management.list_events,
    "get_event_types": event_management.get_event_types,
    "add_event": event_management.add_event,
    "edit_event": event_management.edit_event,
    "delete_event": event_management.delete_event,
    "get_events_by_date": event_management.get_events_by_date,
    "register_event_attendance": attendance.register_event_attendance,
    "register_outreach_attendance": attendance.register_outreach_attendance,
    "get_event_attendance": attendance.get_event_attendance,
    "fetch_student_email": interactions.fetch_student_email,
    "fetch_student_name": interactions.fetch_student_name,
    "get_student_name": interactions.get_student_name,
    "get_interactions_by_student": interactions.get_interactions_by_student,
    "add_interaction": interactions.add_interaction,
    "delete_interaction": interactions.delete_interaction,
    "update_interaction": interactions.update_interaction,
    "get_available_advisors": interactions.get_available_advisors,
    "get_tutoring_sessions": interactions.get_tutoring_sessions,
    "log_user_action": tutor_auth.log_user_action,
    "get_activity_logs": tutor_auth.get_activity_logs,
    "get_activity_summary": tutor_auth.get_activity_summary,
    "get_user_activity_stats": tutor_auth.get_user_activity_stats,
    "get_tutor_class_codes": tutor_management.get_tutor_class_codes,
    "log_tutoring_interaction": tutor_management.log_tutoring_interaction,
    "check_bs_requirements": bs_requirements.check_bs_requirements,
    "create_missing_tutor_logins": tutor_auth.create_missing_tutor_logins,
    "add_shark_pals": tutor_management.add_shark_pals,
    "get_shark_pals_by_term": tutor_management.get_shark_pals_by_term,
    "get_all_shark_pals": tutor_management.get_all_shark_pals,
    "delete_shark_pals": tutor_management.delete_shark_pals,
    "get_current_term_tutors": tutor_management.get_current_term_tutors,
    "get_advisement_interaction_report": interactions.get_advisement_interaction_report,
    "submit_feedback": interactions.submit_feedback,
    "get_feedback_stats": interactions.get_feedback_stats,
    "get_feedback_details": interactions.get_feedback_details,
    "get_feedback_summary": interactions.get_feedback_summary,
    "submit_attendance": interactions.submit_attendance,
    "get_reefs_attendance": attendance.get_reefs_attendance,
    "get_reefs_attendance_summary": attendance.get_reefs_attendance_summary,
    "get_reefs_visit_reasons": attendance.get_reefs_visit_reasons,
    "debug_reefs_table": attendance.debug_reefs_table,
    "add_undergrad_research": undergrad_researchers.add_undergrad_research,
    "update_undergrad_research": undergrad_researchers.update_undergrad_research,
    "delete_undergrad_research": undergrad_researchers.delete_undergrad_research,
    "get_undergrad_research_by_term": undergrad_researchers.get_undergrad_research_by_term,
    "get_undergrad_research_by_date": undergrad_researchers.get_undergrad_research_by_date,
    "get_all_undergrad_research": undergrad_researchers.get_all_undergrad_research,
    "get_weekly_report_config": weekly_report.get_weekly_report_config,
    "save_weekly_report_config": weekly_report.save_weekly_report_config,
    "list_weekly_report_configs": weekly_report.list_weekly_report_configs,
    "manage_weekly_report_config": weekly_report.manage_weekly_report_config,
    "generate_weekly_report": weekly_report.generate_weekly_report,
    "send_generic_email": weekly_report.send_generic_email,
    
    # Summer Bridge Program
    "get_summer_bridge_students": summer_bridge.get_summer_bridge_students,
    "add_summer_bridge_student": summer_bridge.add_summer_bridge_student,
    "update_summer_bridge_student": summer_bridge.update_summer_bridge_student,
    "delete_summer_bridge_student": summer_bridge.delete_summer_bridge_student,
    "get_summer_bridge_analytics": summer_bridge.get_summer_bridge_analytics,
    "get_summer_bridge_years": summer_bridge.get_summer_bridge_years,
    "bulk_import_summer_bridge_students": summer_bridge.bulk_import_summer_bridge_students,
    
    # External Data Reporting
    "generate_external_data_reports": external_data_reporting.generate_external_data_reports,
    "get_available_external_reports": external_data_reporting.get_available_external_reports,
    "download_external_report": external_data_reporting.download_external_report,
    
    # Cohort Management
    "update_cohort_data": external_data_reporting.update_cohort_data,
    "get_cohort_data_status": external_data_reporting.get_cohort_data_status,
    "diagnose_cohort_table": external_data_reporting.diagnose_cohort_table,
    "test_cohort_connection": external_data_reporting.test_cohort_connection,
    "test_simple_response": external_data_reporting.test_simple_response,
    
    # Tutor Session Scheduling
    "get_tutor_availability": tutor_scheduling.get_tutor_availability,
    "add_tutor_availability": tutor_scheduling.add_tutor_availability,
    "update_tutor_availability": tutor_scheduling.update_tutor_availability,
    "delete_tutor_availability": tutor_scheduling.delete_tutor_availability,
    "get_available_time_slots": tutor_scheduling.get_available_time_slots,
    "book_tutor_session": tutor_scheduling.book_tutor_session,
    "get_student_bookings": tutor_scheduling.get_student_bookings,
    "cancel_tutor_session": tutor_scheduling.cancel_tutor_session,
    "get_all_tutors_with_availability": tutor_scheduling.get_all_tutors_with_availability,
    "get_tutor_bookings": tutor_scheduling.get_tutor_bookings,
    "update_session_status": tutor_scheduling.update_session_status,
    "send_booking_confirmation_email": tutor_scheduling.send_booking_confirmation_email,
    "send_session_emails": tutor_scheduling.send_session_emails,
    "get_all_sessions": tutor_scheduling.get_all_sessions,
    "admin_update_session": tutor_scheduling.admin_update_session,
    "get_session_statistics": tutor_scheduling.get_session_statistics,
    "get_booking_report": tutor_scheduling.get_booking_report,
    "debug_availability": tutor_scheduling.debug_availability,
    "debug_specific_query": tutor_scheduling.debug_specific_query,
    "purge_inactive_availability": tutor_scheduling.purge_inactive_availability,
    
    # Laptop Management
    "get_laptops": laptop_management.get_all_laptops,  # Alias for frontend compatibility
    "get_all_laptops": laptop_management.get_all_laptops,
    "add_laptop": laptop_management.add_laptop,
    "update_laptop": laptop_management.update_laptop,
    "delete_laptop": laptop_management.delete_laptop,
    "checkout_laptop": laptop_management.checkout_laptop,
    "return_laptop": laptop_management.return_laptop,
    "get_laptop_statistics": laptop_management.get_laptop_statistics,
    "get_laptop_usage_log": laptop_management.get_laptop_usage_log,  # Frontend spec version
    "get_usage_log": laptop_management.get_usage_log,  # Admin version with more filters
    "validate_student_id": laptop_management.validate_student_id,
    "get_student_acad_plan": academic_data.get_student_acad_plan,
    "get_all_acad_plan_codes": academic_data.get_all_acad_plan_codes,

    # Grant Metrics
    "get_grant_metrics": grant_metrics.get_grant_metrics,
    "get_current_grant_year": grant_metrics.get_current_grant_year_handler,
    "get_all_grant_years_metrics": grant_metrics.get_all_grant_years_metrics,
    "get_metric_drill_down": grant_metrics.get_metric_drill_down,

    # Awareness Campaigns
    "list_awareness_campaigns": awareness_campaigns.list_campaigns,
    "get_awareness_campaign": awareness_campaigns.get_campaign,
    "create_awareness_campaign": awareness_campaigns.create_campaign,
    "update_awareness_campaign": awareness_campaigns.update_campaign,
    "delete_awareness_campaign": awareness_campaigns.delete_campaign,
    "get_awareness_campaigns_summary": awareness_campaigns.get_campaigns_summary,

    # Session Management
    "get_user_sessions": session_management.get_sessions,
    "validate_session": session_management.validate_session_token,
    "revoke_session": session_management.revoke_session_endpoint,
    "cleanup_sessions": session_management.cleanup_sessions,
}

def main(req: func.HttpRequest) -> func.HttpResponse:
    try:
        # Health check endpoint
        if req.method == "GET":
            if req.params.get("testdb") == "1":
                try:
                    conn = get_db_connection()
                    conn.close()
                    return func.HttpResponse(
                        json.dumps({"db": "ok"}),
                        mimetype="application/json",
                        status_code=200
                    )
                except Exception as e:
                    return func.HttpResponse(
                        json.dumps({"db": "fail", "error": str(e)}),
                        mimetype="application/json",
                        status_code=500
                    )
            return func.HttpResponse(
                json.dumps({"status": "ok"}),
                mimetype="application/json",
                status_code=200
            )

        # --- Require API key for POST requests ---
        if req.method == "POST":
            # Accept key from query param or header
            key_from_query = req.params.get("code")
            key_from_header = req.headers.get("x-functions-key")
            expected_key = os.getenv("AZURE_FUNCTION_KEY")

            if not expected_key:
                return func.HttpResponse("Server misconfiguration: missing AZURE_FUNCTION_KEY.", status_code=500)

            if key_from_query != expected_key and key_from_header != expected_key:
                return func.HttpResponse("Unauthorized: invalid or missing function key.", status_code=401)

        req_body = req.get_json()
        action = req_body.get("action")
        payload = req_body.get("payload", {})

        # Log incoming request details
        logging.info(f"[AZURE_FUNCTION] Received action: {action}")
        logging.info(f"[AZURE_FUNCTION] Payload keys: {list(payload.keys()) if isinstance(payload, dict) else 'N/A'}")
        logging.info(f"[AZURE_FUNCTION] Request method: {req.method}")
        logging.info(f"[AZURE_FUNCTION] Request URL: {req.url}")

        # Attempt database connection with detailed logging
        logging.info("[AZURE_FUNCTION] Attempting database connection...")
        conn = get_db_connection()
        logging.info("[AZURE_FUNCTION] Database connection established successfully")

        cursor = conn.cursor()
        handler = ACTION_HANDLERS.get(action)

        if handler:
            logging.info(f"[AZURE_FUNCTION] Executing handler for action: {action}")

            # Pass request object to login handlers for IP/User-Agent extraction
            if action in ('login', 'tutor_login'):
                result = handler(payload, cursor, conn, req)
            else:
                result = handler(payload, cursor, conn)

            logging.info(f"[AZURE_FUNCTION] Handler completed for action: {action}")
            return result
        else:
            logging.error(f"[AZURE_FUNCTION] Unknown action requested: {action}")
            return func.HttpResponse(f"Unknown action: {action}", status_code=400)


    except Exception as e:
        logging.error(f"[AZURE_FUNCTION_ERROR] Exception Type: {type(e).__name__}")
        logging.error(f"[AZURE_FUNCTION_ERROR] Exception Message: {str(e)}")
        logging.error(f"[AZURE_FUNCTION_ERROR] Request action: {action if 'action' in locals() else 'N/A'}")
        import traceback
        logging.error(f"[AZURE_FUNCTION_ERROR] Traceback: {traceback.format_exc()}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e), "type": type(e).__name__}),
            mimetype="application/json",
            status_code=500
        )

    finally:
        # Ensure database connection is properly closed
        if 'conn' in locals():
            try:
                conn.close()
                logging.info("[AZURE_FUNCTION] Database connection closed")
            except Exception as e:
                logging.error(f"[AZURE_FUNCTION_ERROR] Error closing database connection: {str(e)}")