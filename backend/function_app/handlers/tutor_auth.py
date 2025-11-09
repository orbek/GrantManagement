import json
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id
from ..utils.term_utils import get_current_term
from ..utils.password_utils import (
    hash_password_bcrypt,
    validate_password_strength,
    verify_password_bcrypt,
    is_bcrypt_hash
)
from ..utils.request_utils import get_request_metadata, parse_device_info
from ..utils.session_utils import (
    create_session,
    enforce_session_limit
)

import logging
import datetime as dt
import pytz
import azure.functions as func

# EST timezone constant
EST = pytz.timezone('America/New_York')

# Note: get_current_term() has been moved to utils.term_utils for consistency
# and is imported at the top of this file

def tutor_login(payload, cursor, conn, req: func.HttpRequest = None):
    """Authenticate a tutor login."""
    try:
        email = payload.get("email")
        password_hash = payload.get("password_hash")
        plain_password = payload.get("password")  # Plain password for bcrypt verification

        logging.info(f"Tutor login attempt for email: {email}")

        if not email or not password_hash:
            logging.warning("Missing email or password in tutor login request")
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Email and password are required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate email format
        if not validate_input_string(email, max_length=100, pattern=r'^[\w\.-]+@[\w\.-]+\.\w+$'):
            logging.warning(f"Invalid email format for tutor login: {email}")
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid email format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate @mymdc.net email
        if not email.lower().endswith("@mymdc.net"):
            logging.warning(f"Invalid email domain for tutor login: {email}")
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Please use a valid @mymdc.net email address"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        # Check tutor login credentials
        cursor.execute("""
            SELECT
                TutorLoginID,
                EMPLID,
                Email,
                PasswordHash,
                IsTemporaryPassword,
                IsActive,
                LastLogin,
                CreatedAt,
                CreatedBy
            FROM TutorLogins
            WHERE Email = ? AND IsActive = 1
        """, (email,))

        tutor_row = cursor.fetchone()

        if not tutor_row:
            logging.warning(f"Tutor login attempt failed - email not found: {email}")
            return func.HttpResponse(
                json.dumps({
                    "status": "error",
                    "message": "Invalid login credentials. Please check your email and password.",
                    "error_type": "invalid_credentials"
                }),
                mimetype="application/json",
                status_code=401,
                headers=get_cors_headers()
            )

        # Verify password - frontend sends both SHA-256 hash (legacy) and plain password (bcrypt)
        stored_password_hash = tutor_row[3]

        if is_bcrypt_hash(stored_password_hash):
            # Bcrypt verification requires plain password
            if plain_password:
                is_valid = verify_password_bcrypt(plain_password, stored_password_hash)
                needs_migration = False  # Already using bcrypt
                logging.info(f"bcrypt verification for tutor {email}: {'success' if is_valid else 'failed'}")
            else:
                # Frontend didn't send plain password (old version)
                logging.error(f"Tutor login attempt for bcrypt password without plain password: {email}")
                is_valid = False
                needs_migration = False
        else:
            # SHA-256 comparison: frontend hash vs stored hash
            is_valid = (password_hash == stored_password_hash)
            needs_migration = is_valid  # If valid SHA-256, needs migration to bcrypt

        if not is_valid:
            logging.warning(f"Tutor login attempt failed - invalid password for: {email}")
            return func.HttpResponse(
                json.dumps({
                    "status": "error",
                    "message": "Invalid login credentials. Please check your email and password.",
                    "error_type": "invalid_password"
                }),
                mimetype="application/json",
                status_code=401,
                headers=get_cors_headers()
            )
        
        tutor_emplid = tutor_row[1]
        
        if not tutor_emplid:
            logging.error(f"Tutor {email} has no EMPLID configured")
            return func.HttpResponse(
                json.dumps({
                    "status": "error", 
                    "message": "Your account is not properly configured. Please contact the administrator.",
                    "error_type": "configuration_error"
                }),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )
        
        # Get tutor information from Demographics
        cursor.execute("""
            SELECT 
                STUDENT_NAME,
                STUDENT_CAMP_EMAIL,
                STUDENT_PHONE
            FROM Students_Demographics
            WHERE EMPLID = ?
        """, (tutor_emplid,))
        
        demographics_row = cursor.fetchone()
        
        if demographics_row:
            tutor_name = demographics_row[0] if demographics_row[0] else "Unknown Tutor"
            tutor_camp_email = demographics_row[1]
            tutor_phone = demographics_row[2]
        else:
            logging.warning(f"No demographics data found for EMPLID: {tutor_emplid}")
            tutor_name = "Unknown Tutor"
            tutor_camp_email = None
            tutor_phone = None
        
        # Get current term
        current_term = get_current_term()
        logging.info(f"Current term determined as: {current_term}")
        
        # Get tutor's class assignments
        cursor.execute("""
            SELECT CourseCode, ClassReference, FacultyName
            FROM SharkPALS
            WHERE EMPLID = ? AND Term = ? AND Category = 'Tutor'
            ORDER BY CourseCode
        """, (tutor_emplid, current_term))
        
        class_assignments = []
        for assignment_row in cursor.fetchall():
            class_assignments.append({
                "course_code": assignment_row[0],
                "class_reference": assignment_row[1],
                "faculty_name": assignment_row[2]
            })
        
        # Update LastLogin with EST timezone
        current_time = dt.datetime.now(EST)
        cursor.execute("""
            UPDATE TutorLogins 
            SET LastLogin = ?
            WHERE TutorLoginID = ?
        """, (current_time, tutor_row[0]))
        conn.commit()
        
        logging.info(f"Successful tutor login: {email} (EMPLID: {tutor_emplid}, Name: {tutor_name}, Term: {current_term}, Classes: {len(class_assignments)})")

        # Complete response with class assignments
        tutor_info = {
            "tutor_id": tutor_row[0],
            "email": tutor_row[2],
            "name": tutor_name,
            "emplid": tutor_emplid,
            "is_temporary_password": bool(tutor_row[4]),
            "password_migration_required": needs_migration,
            "last_login": tutor_row[6].isoformat() if tutor_row[6] else None,
            "account_created": tutor_row[7].isoformat() if tutor_row[7] else None,
            "created_by": tutor_row[8],
            "campus_email": tutor_camp_email,
            "phone": tutor_phone,
            "class_assignments": class_assignments,
            "assignment_count": len(class_assignments)
        }

        # Extract IP address and User-Agent from request
        session_token, expires_at = None, None

        if req:
            ip_address, user_agent = get_request_metadata(req)
            device_info = parse_device_info(user_agent)
            logging.info(f"Tutor login from IP: {ip_address}, Device: {device_info}")

            # Create session and enforce session limit
            try:
                enforce_session_limit(cursor, conn, email, max_sessions=3)
                session_token, expires_at = create_session(
                    cursor, conn, email, ip_address, user_agent, device_info
                )
                logging.info(f"Tutor session created for {email}, expires: {expires_at}")
            except Exception as session_error:
                logging.error(f"Tutor session creation failed: {session_error}")
                # Continue with login even if session creation fails

        response_data = {
            "status": "success",
            "message": "Login successful",
            "tutor": tutor_info,
            "current_term": current_term,
            "login_time": current_time.isoformat(),
            "session_info": {
                "has_assignments": len(class_assignments) > 0,
                "requires_password_change": bool(tutor_row[4]) or needs_migration,
                "account_status": "active"
            }
        }

        # Include session token if created
        if session_token:
            response_data["session_token"] = session_token
            response_data["session_expires_at"] = expires_at.isoformat() if expires_at else None

        return func.HttpResponse(
            json.dumps(response_data),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in tutor login: {sanitize_error_message(str(e))}")
        import traceback
        logging.error(f"Full traceback: {traceback.format_exc()}")
        
        try:
            conn.rollback()
        except:
            pass
        
        return func.HttpResponse(
            json.dumps({
                "status": "error", 
                "message": "A system error occurred during login. Please try again or contact support.",
                "error_type": "system_error",
                "error_details": str(e) if logging.getLogger().isEnabledFor(logging.DEBUG) else None
            }),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def create_tutor_login(payload, cursor, conn):
    try:
        emplid = payload.get("emplid")
        email = payload.get("email")
        password_hash = payload.get("password_hash")
        created_by = payload.get("created_by")
        if not all([emplid, email, password_hash, created_by]):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "All required fields must be provided"}),
                mimetype="application/json",
                status_code=400,
            )

        # Validate EMPLID format
        if not validate_numeric_id(emplid, min_length=10, max_length=10):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid Student ID format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate email format
        if not validate_input_string(email, max_length=100, pattern=r'^[\w\.-]+@[\w\.-]+\.\w+$'):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid email format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        cursor.execute("SELECT TutorLoginID FROM TutorLogins WHERE EMPLID = ? OR Email = ?", (emplid, email))
        if cursor.fetchone():
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor login already exists for this EMPLID or email"}),
                mimetype="application/json",
                status_code=409,
            )

        cursor.execute("SELECT STUDENT_NAME FROM Students_Demographics WHERE EMPLID = ?", (emplid,))
        if not cursor.fetchone():
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Student not found in demographics table"}),
                mimetype="application/json",
                status_code=404,
            )

        cursor.execute(
            """INSERT INTO TutorLogins (EMPLID, Email, PasswordHash, IsTemporaryPassword, CreatedBy)
                VALUES (?, ?, ?, 1, ?)""",
            (emplid, email, password_hash, created_by),
        )
        conn.commit()
        logging.info(f"Created tutor login for EMPLID: {emplid}, email: {email}")
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Tutor login created successfully"}),
            mimetype="application/json",
            status_code=201,
        )
    except Exception as e:
        logging.error(f"Create tutor login error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def tutor_password_reset_request(payload, cursor, conn):
    try:
        email = payload.get("email")
        token = payload.get("token")
        expires_at = payload.get("expires_at")

        # Validate email format
        if email and not validate_input_string(email, max_length=100, pattern=r'^[\w\.-]+@[\w\.-]+\.\w+$'):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid email format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        cursor.execute("SELECT TutorLoginID FROM TutorLogins WHERE Email = ?", (email,))
        tutor = cursor.fetchone()
        if not tutor:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Email not registered in our system"}),
                mimetype="application/json",
                status_code=404,
            )
        tutor_login_id = tutor[0]

        if isinstance(expires_at, str):
            try:
                clean_date = expires_at.split('+')[0].split('Z')[0]
                formatted_date = dt.datetime.strptime(clean_date, '%Y-%m-%d %H:%M:%S').strftime('%Y-%m-%d %H:%M:%S')
            except Exception:
                formatted_date = (dt.datetime.now() + dt.timedelta(hours=24)).strftime('%Y-%m-%d %H:%M:%S')
        else:
            formatted_date = (dt.datetime.now() + dt.timedelta(hours=24)).strftime('%Y-%m-%d %H:%M:%S')

        cursor.execute(
            """INSERT INTO TutorPasswordResets (TutorLoginID, Token, ExpiresAt, CreatedAt, Used)
                VALUES (?, ?, ?, GETDATE(), 0)""",
            (tutor_login_id, token, formatted_date),
        )
        conn.commit()
        
        # Send email from backend where environment variables are available
        try:
            import os
            import smtplib
            from email.mime.text import MIMEText
            
            gmail_address = os.getenv("GMAIL_ADDRESS")
            gmail_password = os.getenv("GMAIL_PASSWORD")
            app_url = os.getenv("APP_URL", "https://mdcgrant.azurewebsites.net")
            
            if gmail_address and gmail_password and app_url:
                # Create reset URL pointing to new Next.js app
                reset_url = f"{app_url}/tutor/reset-password?token={token}"
                
                # Email content
                subject = "Tutor Password Reset - PACTS System"
                body = f"""
Hello,

You have requested a password reset for your tutor account in the PACTS system.

Click the link below to reset your password:
{reset_url}

This link will expire in 24 hours for security reasons.

If you did not request this password reset, please ignore this email.

Best regards,
STEM PACTS Team
                """
                
                # Send email
                msg = MIMEText(body)
                msg["Subject"] = subject
                msg["From"] = gmail_address
                msg["To"] = email
                
                server = smtplib.SMTP("smtp.gmail.com", 587)
                server.starttls()
                server.login(gmail_address, gmail_password)
                server.send_message(msg)
                server.quit()
                
                logging.info(f"Password reset email sent to tutor: {email}")
                return func.HttpResponse(
                    json.dumps({"status": "success", "message": "Password reset email sent successfully"}),
                    mimetype="application/json",
                    status_code=200,
                )
            else:
                logging.warning("Gmail credentials or APP_URL not configured in backend environment")
                return func.HttpResponse(
                    json.dumps({"status": "success", "message": "Reset token created but email service not configured"}),
                    mimetype="application/json",
                    status_code=200,
                )
                
        except Exception as email_error:
            logging.error(f"Failed to send password reset email: {email_error}")
            return func.HttpResponse(
                json.dumps({"status": "success", "message": "Reset token created but email sending failed"}),
                mimetype="application/json",
                status_code=200,
            )
            
    except Exception as e:
        logging.error(f"Error in tutor password reset request: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def tutor_password_reset_confirm(payload, cursor, conn):
    """Confirm password reset with bcrypt hashing and validation."""
    token = payload.get("token")
    new_password = payload.get("new_password")  # Plain text for validation
    new_password_hash = payload.get("new_password_hash")  # SHA-256 for legacy support

    try:
        # Validate inputs
        if not token:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Reset token is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        if not new_password and not new_password_hash:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "New password is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate token
        cursor.execute(
            """SELECT tpr.TutorLoginID FROM TutorPasswordResets tpr
               WHERE tpr.Token = ? AND tpr.ExpiresAt > GETDATE() AND tpr.Used = 0""",
            (token,),
        )
        token_row = cursor.fetchone()

        if not token_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid or expired reset token"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        tutor_login_id = token_row[0]

        # Validate new password strength if plain text provided
        if new_password:
            is_strong, error_message = validate_password_strength(new_password)
            if not is_strong:
                return func.HttpResponse(
                    json.dumps({"status": "error", "message": error_message}),
                    mimetype="application/json",
                    status_code=400,
                    headers=get_cors_headers()
                )
            # Hash with bcrypt
            final_password_hash = hash_password_bcrypt(new_password)
        else:
            # Legacy: Accept pre-hashed password
            final_password_hash = new_password_hash

        # Update password with bcrypt hash
        cursor.execute(
            """UPDATE TutorLogins SET PasswordHash = ?, IsTemporaryPassword = 0 WHERE TutorLoginID = ?""",
            (final_password_hash, tutor_login_id),
        )

        # Mark token as used
        cursor.execute(
            """UPDATE TutorPasswordResets SET Used = 1 WHERE Token = ?""",
            (token,),
        )

        conn.commit()

        logging.info(f"Password reset successfully for tutor ID: {tutor_login_id}")

        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Password reset successfully"}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Error in password reset confirm: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Failed to reset password. Please try again or request a new reset link."}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def tutor_change_password(payload, cursor, conn):
    """Change tutor password with validation and bcrypt hashing."""
    try:
        tutor_login_id = payload.get("tutor_login_id")
        current_password_hash = payload.get("current_password_hash")
        current_password = payload.get("current_password")  # Plain current password for bcrypt verification
        new_password = payload.get("new_password")  # Plain text password for validation
        new_password_hash = payload.get("new_password_hash")  # SHA-256 for legacy support

        if not all([tutor_login_id, current_password_hash]):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor ID and current password are required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Require either plain text password (for validation) or hash (for legacy)
        if not new_password and not new_password_hash:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "New password is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Get current password hash
        cursor.execute(
            """SELECT PasswordHash FROM TutorLogins WHERE TutorLoginID = ? AND IsActive = 1""",
            (tutor_login_id,),
        )
        tutor_row = cursor.fetchone()

        if not tutor_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Tutor account not found"}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )

        # Verify current password - frontend sends both SHA-256 hash (legacy) and plain password (bcrypt)
        stored_hash = tutor_row[0]

        if is_bcrypt_hash(stored_hash):
            # Bcrypt verification requires plain password
            if current_password:
                is_valid = verify_password_bcrypt(current_password, stored_hash)
                logging.info(f"bcrypt verification for tutor password change tutor_login_id={tutor_login_id}: {'success' if is_valid else 'failed'}")
            else:
                # Frontend didn't send plain password (old version)
                logging.error(f"Tutor password change attempt for bcrypt password without plain password: tutor_login_id={tutor_login_id}")
                is_valid = False
        else:
            # SHA-256 comparison: frontend hash vs stored hash
            is_valid = (current_password_hash == stored_hash)

        if not is_valid:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Current password is incorrect"}),
                mimetype="application/json",
                status_code=401,
                headers=get_cors_headers()
            )

        # Validate new password strength if plain text provided
        if new_password:
            is_strong, error_message = validate_password_strength(new_password)
            if not is_strong:
                return func.HttpResponse(
                    json.dumps({"status": "error", "message": error_message}),
                    mimetype="application/json",
                    status_code=400,
                    headers=get_cors_headers()
                )
            # Hash with bcrypt
            final_password_hash = hash_password_bcrypt(new_password)
        else:
            # Legacy: Accept pre-hashed password (will be migrated on next login)
            final_password_hash = new_password_hash

        # Update password with bcrypt hash
        cursor.execute(
            """UPDATE TutorLogins SET PasswordHash = ?, IsTemporaryPassword = 0, UpdatedAt = GETDATE() WHERE TutorLoginID = ?""",
            (final_password_hash, tutor_login_id),
        )
        conn.commit()

        logging.info(f"Password changed successfully for tutor ID: {tutor_login_id}")

        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Password changed successfully"}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Tutor change password error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Failed to change password. Please try again."}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def log_user_action(payload, cursor, conn):
    """Log user activity actions."""
    try:
        action_type = payload.get('action_type')
        user_email = payload.get('user_email')
        details = payload.get('details')
        result = payload.get('result', 'success')
        error_message = payload.get('error_message')
        timestamp = payload.get('timestamp')
        
        if not all([action_type, user_email, details]):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Missing required fields"}),
                status_code=400,
                mimetype="application/json",
                headers=get_cors_headers()
            )
        
        # Parse timestamp or use current EST time
        if timestamp:
            try:
                log_time = dt.datetime.fromisoformat(timestamp)
                if log_time.tzinfo is None:
                    log_time = EST.localize(log_time)
                else:
                    log_time = log_time.astimezone(EST)
            except ValueError:
                log_time = dt.datetime.now(EST)
        else:
            log_time = dt.datetime.now(EST)
        
        # Create table if it doesn't exist
        cursor.execute("""
            IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='UserActivityLogs' AND xtype='U')
            CREATE TABLE UserActivityLogs (
                LogID INT IDENTITY(1,1) PRIMARY KEY,
                ActionType NVARCHAR(100) NOT NULL,
                UserEmail NVARCHAR(255) NOT NULL,
                Details NVARCHAR(MAX) NOT NULL,
                Result NVARCHAR(50) NOT NULL DEFAULT 'success',
                ErrorMessage NVARCHAR(MAX) NULL,
                Timestamp DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
                IPAddress NVARCHAR(45) NULL,
                UserAgent NVARCHAR(500) NULL
            )
        """)
        
        # Insert log entry
        cursor.execute("""
            INSERT INTO UserActivityLogs (ActionType, UserEmail, Details, Result, ErrorMessage, Timestamp)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (action_type, user_email, details, result, error_message, log_time))
        
        conn.commit()
        
        logging.info(f"Activity logged: {action_type} by {user_email}")
        
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Action logged successfully"}),
            status_code=200,
            mimetype="application/json",
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in log_user_action: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            status_code=500,
            mimetype="application/json",
            headers=get_cors_headers()
        )


def create_missing_tutor_logins(payload, cursor, conn):
    """Create tutor logins for SharkPALS tutors missing accounts."""
    try:
        created_by = payload.get("created_by", "admin@mdc.edu")

        cursor.execute(
            """
            SELECT DISTINCT sp.EMPLID
            FROM SharkPALS sp
            LEFT JOIN TutorLogins tl ON sp.EMPLID = tl.EMPLID
            WHERE sp.Category = 'Tutor' AND tl.TutorLoginID IS NULL
            """
        )

        missing_tutors = cursor.fetchall()
        created_count = 0
        failed_count = 0

        for tutor_row in missing_tutors:
            emplid = tutor_row[0]

            cursor.execute(
                "SELECT STUDENT_CAMP_EMAIL FROM Students_Demographics WHERE EMPLID = ?",
                (emplid,),
            )
            student_row = cursor.fetchone()

            if student_row and student_row[0]:
                email = student_row[0]

                import secrets
                import string
                alphabet = string.ascii_letters + string.digits
                temp_password = ''.join(secrets.choice(alphabet) for _ in range(12))

                import hashlib
                password_hash = hashlib.sha256(temp_password.encode()).hexdigest()

                try:
                    cursor.execute(
                        """
                        INSERT INTO TutorLogins (EMPLID, Email, PasswordHash, IsTemporaryPassword, CreatedBy)
                        VALUES (?, ?, ?, 1, ?)
                        """,
                        (emplid, email, password_hash, created_by),
                    )
                    created_count += 1
                    logging.info(f"Created missing tutor login for EMPLID: {emplid}, email: {email}")
                except Exception as login_error:
                    failed_count += 1
                    logging.error(f"Error creating tutor login for {emplid}: {str(login_error)}")
            else:
                failed_count += 1
                logging.warning(f"No email found for EMPLID {emplid} in Students_Demographics")

        conn.commit()

        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": f"Created {created_count} missing tutor logins ({failed_count} failed)",
                "count": created_count,
                "failed": failed_count,
            }),
            mimetype="application/json",
            status_code=200,
        )

    except Exception as e:
        logging.error(f"Error creating missing tutor logins: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": f"Failed to create missing tutor logins: {str(e)}"}),
            mimetype="application/json",
            status_code=500,
        )

def get_activity_logs(payload, cursor, conn):
    """Retrieve user activity logs with filtering options."""
    try:
        start_date = payload.get('start_date')
        end_date = payload.get('end_date')
        user_email = payload.get('user_email')
        action_type_filter = payload.get('action_type')
        
        # Debug logging
        logging.info(f"Activity logs request: start={start_date}, end={end_date}, user={user_email}, action={action_type_filter}")
        
        # Build query with proper date handling
        query = """
            SELECT LogID, ActionType, UserEmail, Details, Result, ErrorMessage, Timestamp 
            FROM UserActivityLogs 
            WHERE 1=1
        """
        params = []
        
        if start_date:
            query += " AND CAST(Timestamp AS DATE) >= CAST(? AS DATE)"
            params.append(start_date)
        
        if end_date:
            query += " AND CAST(Timestamp AS DATE) <= CAST(? AS DATE)"
            params.append(end_date)
        
        if user_email:
            query += " AND UserEmail LIKE ?"
            params.append(f"%{user_email}%")
        
        if action_type_filter:
            query += " AND ActionType = ?"
            params.append(action_type_filter)
        
        query += " ORDER BY Timestamp DESC"
        
        cursor.execute(query, params)
        rows = cursor.fetchall()
        logging.info(f"Query returned {len(rows)} rows")
        
        result = []
        for row in rows:
            result.append({
                "LogID": row[0],
                "ActionType": row[1],
                "UserEmail": row[2],
                "Details": row[3],
                "Result": row[4],
                "ErrorMessage": row[5],
                "Timestamp": row[6].isoformat() if row[6] else None
            })
        
        logging.info(f"Retrieved {len(result)} activity log entries")
        
        return func.HttpResponse(
            json.dumps({"status": "success", "data": result}),
            status_code=200,
            mimetype="application/json",
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in get_activity_logs: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            status_code=500,
            mimetype="application/json",
            headers=get_cors_headers()
        )

def get_activity_summary(payload, cursor, conn):
    """Get summary statistics for user activity."""
    try:
        start_date = payload.get('start_date')
        end_date = payload.get('end_date')
        
        # Build summary query
        query = """
            SELECT 
                COUNT(*) as total_actions,
                COUNT(DISTINCT UserEmail) as unique_users,
                COUNT(CASE WHEN Result = 'success' THEN 1 END) as successful_actions,
                COUNT(CASE WHEN Result = 'error' THEN 1 END) as failed_actions,
                MIN(Timestamp) as first_action,
                MAX(Timestamp) as last_action
            FROM UserActivityLogs
            WHERE 1=1
        """
        params = []
        
        if start_date:
            query += " AND CAST(Timestamp AS DATE) >= CAST(? AS DATE)"
            params.append(start_date)
        
        if end_date:
            query += " AND CAST(Timestamp AS DATE) <= CAST(? AS DATE)"
            params.append(end_date)
        
        cursor.execute(query, params)
        row = cursor.fetchone()
        
        if row:
            summary = {
                "total_actions": row[0] or 0,
                "unique_users": row[1] or 0,
                "successful_actions": row[2] or 0,
                "failed_actions": row[3] or 0,
                "success_rate": round((row[2] / row[0] * 100), 1) if row[0] > 0 else 0,
                "first_action": row[4].isoformat() if row[4] else None,
                "last_action": row[5].isoformat() if row[5] else None
            }
        else:
            summary = {
                "total_actions": 0,
                "unique_users": 0,
                "successful_actions": 0,
                "failed_actions": 0,
                "success_rate": 0,
                "first_action": None,
                "last_action": None
            }
        
        # Get action type breakdown with proper parameter handling
        breakdown_query = """
            SELECT ActionType, COUNT(*) as count
            FROM UserActivityLogs
            WHERE 1=1
        """
        breakdown_params = []
        
        if start_date:
            breakdown_query += " AND CAST(Timestamp AS DATE) >= CAST(? AS DATE)"
            breakdown_params.append(start_date)
        
        if end_date:
            breakdown_query += " AND CAST(Timestamp AS DATE) <= CAST(? AS DATE)"
            breakdown_params.append(end_date)
        
        breakdown_query += " GROUP BY ActionType ORDER BY count DESC"
        
        cursor.execute(breakdown_query, breakdown_params)
        
        action_breakdown = {}
        for row in cursor.fetchall():
            action_breakdown[row[0]] = row[1]
        
        summary["action_breakdown"] = action_breakdown
        
        return func.HttpResponse(
            json.dumps({"status": "success", "summary": summary}),
            status_code=200,
            mimetype="application/json",
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in get_activity_summary: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            status_code=500,
            mimetype="application/json",
            headers=get_cors_headers()
        )

def get_user_activity_stats(payload, cursor, conn):
    """Get activity statistics for a specific user."""
    try:
        user_email = payload.get('user_email')
        start_date = payload.get('start_date')
        end_date = payload.get('end_date')
        
        if not user_email:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "User email is required"}),
                status_code=400,
                mimetype="application/json",
                headers=get_cors_headers()
            )
        
        # Get user-specific stats
        query = """
            SELECT 
                COUNT(*) as total_actions,
                COUNT(CASE WHEN Result = 'success' THEN 1 END) as successful_actions,
                COUNT(CASE WHEN Result = 'error' THEN 1 END) as failed_actions,
                MIN(Timestamp) as first_action,
                MAX(Timestamp) as last_action
            FROM UserActivityLogs
            WHERE UserEmail = ?
        """
        params = [user_email]
        
        if start_date:
            query += " AND CAST(Timestamp AS DATE) >= CAST(? AS DATE)"
            params.append(start_date)
        
        if end_date:
            query += " AND CAST(Timestamp AS DATE) <= CAST(? AS DATE)"
            params.append(end_date)
        
        cursor.execute(query, params)
        row = cursor.fetchone()
        
        if row and row[0] > 0:
            stats = {
                "user_email": user_email,
                "total_actions": row[0],
                "successful_actions": row[1],
                "failed_actions": row[2],
                "success_rate": round((row[1] / row[0] * 100), 1) if row[0] > 0 else 0,
                "first_action": row[3].isoformat() if row[3] else None,
                "last_action": row[4].isoformat() if row[4] else None
            }
        else:
            stats = {
                "user_email": user_email,
                "total_actions": 0,
                "successful_actions": 0,
                "failed_actions": 0,
                "success_rate": 0,
                "first_action": None,
                "last_action": None
            }
        
        # Get recent actions for this user
        cursor.execute("""
            SELECT TOP 10 ActionType, Timestamp, Result
            FROM UserActivityLogs
            WHERE UserEmail = ?
            ORDER BY Timestamp DESC
        """, (user_email,))
        
        recent_actions = []
        for row in cursor.fetchall():
            recent_actions.append({
                "action_type": row[0],
                "timestamp": row[1].isoformat() if row[1] else None,
                "result": row[2]
            })
        
        stats["recent_actions"] = recent_actions
        
        return func.HttpResponse(
            json.dumps({"status": "success", "stats": stats}),
            status_code=200,
            mimetype="application/json",
            headers=get_cors_headers()
        )
        
    except Exception as e:
        logging.error(f"Error in get_user_activity_stats: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            status_code=500,
            mimetype="application/json",
            headers=get_cors_headers()
        )