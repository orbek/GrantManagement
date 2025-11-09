import json
import logging
import azure.functions as func
import hashlib
import secrets
import string

import datetime as dt
import pytz

from ..utils.security import get_cors_headers, validate_input_string, sanitize_error_message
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
from ..utils.rate_limit_utils import (
    check_rate_limit,
    record_rate_limit_attempt,
    record_failed_login,
    is_ip_blocked
)

EST = pytz.timezone('America/New_York')



def login(payload, cursor, conn, req: func.HttpRequest = None):
    try:
        email = payload.get("email")
        password_hash = payload.get("password_hash")
        plain_password = payload.get("password")  # Plain password for bcrypt verification

        # Input validation
        if not email or not password_hash:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Email and password are required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate email format
        if not validate_input_string(email, max_length=255) or "@" not in email:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid email format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Extract IP address for rate limiting
        ip_address = None
        user_agent = None
        if req:
            ip_address, user_agent = get_request_metadata(req)

        # Use a default IP if not available (for testing/fallback)
        if not ip_address:
            ip_address = "0.0.0.0"

        # Check if IP is blocked
        is_blocked, block_reason, blocked_until = is_ip_blocked(cursor, ip_address)
        if is_blocked:
            logging.warning(f"Login attempt from blocked IP: {ip_address}")
            retry_after = 3600  # Default 1 hour
            if blocked_until:
                from datetime import datetime
                retry_after = int((blocked_until - datetime.now()).total_seconds())
                if retry_after < 0:
                    retry_after = 0

            headers = get_cors_headers()
            headers['Retry-After'] = str(retry_after)

            return func.HttpResponse(
                json.dumps({
                    "status": "error",
                    "message": "Too many failed login attempts. Your IP has been temporarily blocked.",
                    "retry_after": retry_after,
                    "reason": block_reason
                }),
                mimetype="application/json",
                status_code=429,  # Too Many Requests
                headers=headers
            )

        # Check rate limit using hybrid approach (IP: 20/15min, Email: 7/15min, Combo: 5/15min)
        is_allowed, remaining_attempts, retry_after_seconds, block_reason = check_rate_limit(
            cursor,
            ip_address,
            'admin_login',
            email=email,
            window_minutes=15,
            max_attempts_ip=20,      # Higher threshold for shared networks
            max_attempts_email=7,     # Prevents account-specific attacks
            max_attempts_combo=5      # Detects targeted attacks
        )

        if not is_allowed:
            logging.warning(f"Rate limit exceeded for IP: {ip_address}, Email: {email}. Reason: {block_reason}")
            headers = get_cors_headers()
            headers['Retry-After'] = str(retry_after_seconds)
            headers['X-RateLimit-Limit'] = '20'  # Show IP limit as primary
            headers['X-RateLimit-Remaining'] = '0'
            headers['X-RateLimit-Reset'] = str(retry_after_seconds)

            return func.HttpResponse(
                json.dumps({
                    "status": "error",
                    "message": f"Too many login attempts. {block_reason or 'Please try again later.'}",
                    "retry_after": retry_after_seconds,
                    "reason": block_reason
                }),
                mimetype="application/json",
                status_code=429,
                headers=headers
            )
        cursor.execute(
            """
                SELECT u.user_id, u.email, u.full_name, u.password_hash, u.is_temporary_password, u.is_active, u.password_migration_required
                FROM users u WHERE u.email = ? AND u.is_active = 1
            """,
            (email,)
        )
        user_row = cursor.fetchone()

        if not user_row:
            # Record rate limit attempt and failed login
            record_rate_limit_attempt(cursor, conn, ip_address, 'admin_login', max_attempts_ip=20)
            record_failed_login(cursor, conn, email, ip_address, user_agent, "User not found")

            logging.warning(f"Login failed for email: {email} - user not found")
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid email or password"}),
                mimetype="application/json",
                status_code=401,
                headers=get_cors_headers()
            )

        # Verify password with migration check
        # Note: Frontend sends both:
        #   - password_hash = SHA256(plain_password) for SHA-256 passwords
        #   - password = plain_password for bcrypt verification
        stored_password_hash = user_row[3]

        # Check if stored hash is bcrypt format
        if is_bcrypt_hash(stored_password_hash):
            # Bcrypt verification requires plain password
            if plain_password:
                is_valid = verify_password_bcrypt(plain_password, stored_password_hash)
                needs_migration = False  # Already using bcrypt
                logging.info(f"bcrypt verification for {email}: {'success' if is_valid else 'failed'}")
            else:
                # Frontend didn't send plain password (old version)
                logging.error(f"Login attempt for bcrypt password without plain password: {email}")
                is_valid = False
                needs_migration = False
        else:
            # SHA-256 comparison: frontend hash vs stored hash
            is_valid = (password_hash == stored_password_hash)
            needs_migration = is_valid  # If valid SHA-256, needs migration to bcrypt
            if is_valid:
                logging.info(f"SHA-256 verification for {email}: success (needs migration)")
            else:
                logging.info(f"SHA-256 verification for {email}: failed")

        if not is_valid:
            # Record rate limit attempt and failed login
            record_rate_limit_attempt(cursor, conn, ip_address, 'admin_login', max_attempts_ip=20)
            record_failed_login(cursor, conn, email, ip_address, user_agent, "Invalid password")

            logging.warning(f"Login failed for email: {email} - invalid password")
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid email or password"}),
                mimetype="application/json",
                status_code=401,
                headers=get_cors_headers()
            )
        user_id = user_row[0]
        cursor.execute(
            """
                SELECT DISTINCT r.role_name, p.page_name, p.page_title, p.description
                FROM user_role_assignments ura
                INNER JOIN user_roles r ON ura.role_id = r.role_id
                INNER JOIN role_page_permissions rpp ON r.role_id = rpp.role_id
                INNER JOIN page_permissions p ON rpp.permission_id = p.permission_id
                WHERE ura.user_id = ?
                ORDER BY p.page_name
            """,
            (user_id,)
        )
        permissions = [
            {
                "role_name": row[0],
                "page_name": row[1],
                "page_title": row[2],
                "description": row[3],
            }
            for row in cursor.fetchall()
        ]
        cursor.execute(
            """UPDATE users SET last_login = GETDATE() WHERE user_id = ?""",
            (user_id,)
        )
        conn.commit()

        # Parse device info
        device_info = parse_device_info(user_agent) if user_agent else None
        session_token, expires_at = None, None

        # Create session and enforce session limit
        try:
            enforce_session_limit(cursor, conn, email, max_sessions=3)
            session_token, expires_at = create_session(
                cursor, conn, email, ip_address, user_agent, device_info
            )
            logging.info(f"Session created for {email}, expires: {expires_at}")
        except Exception as session_error:
            logging.error(f"Session creation failed: {session_error}")
            # Continue with login even if session creation fails

        logging.info(f"Successful login for user: {email}, permissions: {len(permissions)}")
        response_data = {
            "status": "success",
            "user_id": user_row[0],
            "email": user_row[1],
            "full_name": user_row[2],
            "is_temporary_password": bool(user_row[4]),
            "password_migration_required": needs_migration or bool(user_row[6] if len(user_row) > 6 else False),
            "permissions": permissions,
        }

        # Include session token if created
        if session_token:
            response_data["session_token"] = session_token
            response_data["session_expires_at"] = expires_at.isoformat() if expires_at else None

        # Add rate limit headers for successful login
        headers = get_cors_headers()
        headers['X-RateLimit-Limit'] = '5'
        headers['X-RateLimit-Remaining'] = str(remaining_attempts)

        return func.HttpResponse(
            json.dumps(response_data),
            mimetype="application/json",
            status_code=200,
            headers=headers
        )
    except Exception as e:
        logging.error(f"Login error: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Login failed"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def create_user(payload, cursor, conn):
    try:
        email = payload.get("email")
        password_hash = payload.get("password_hash")
        full_name = payload.get("full_name")
        role_ids = payload.get("role_ids", [])
        created_by = payload.get("created_by")
        if not all([email, password_hash, full_name, role_ids]):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "All required fields must be provided"}),
                mimetype="application/json",
                status_code=400
            )

        # Validate email format
        if not validate_input_string(email, max_length=100, pattern=r'^[\w\.-]+@[\w\.-]+\.\w+$'):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid email format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate full name
        if not validate_input_string(full_name, max_length=200):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid name format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        cursor.execute("SELECT user_id FROM users WHERE email = ?", (email,))
        if cursor.fetchone():
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "User with this email already exists"}),
                mimetype="application/json",
                status_code=409
            )
        cursor.execute(
            """INSERT INTO users (email, password_hash, full_name, is_temporary_password, created_by)
                VALUES (?, ?, ?, 1, ?)""",
            (email, password_hash, full_name, created_by)
        )
        cursor.execute("SELECT @@IDENTITY AS NewUserID")
        new_user_id = cursor.fetchone()[0]
        for role_id in role_ids:
            cursor.execute(
                """INSERT INTO user_role_assignments (user_id, role_id, assigned_by)
                    VALUES (?, ?, ?)""",
                (new_user_id, role_id, created_by)
            )
        conn.commit()
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "User created successfully", "user_id": int(new_user_id)}),
            mimetype="application/json",
            status_code=201
        )
    except Exception as e:
        logging.error(f"Create user error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500
        )


def change_password(payload, cursor, conn):
    """Change user password with validation and bcrypt hashing."""
    try:
        user_id = payload.get("user_id")
        current_password_hash = payload.get("current_password_hash")
        current_password = payload.get("current_password")  # Plain current password for bcrypt verification
        new_password = payload.get("new_password")  # Plain text for validation
        new_password_hash = payload.get("new_password_hash")  # SHA-256 for legacy support

        if not all([user_id, current_password_hash]):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "User ID and current password are required"}),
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
            """SELECT password_hash FROM users WHERE user_id = ? AND is_active = 1""",
            (user_id,)
        )
        row = cursor.fetchone()

        if not row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "User not found"}),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )

        # Verify current password
        # Frontend sends both SHA-256 hash (legacy) and plain password (bcrypt)
        stored_hash = row[0]

        if is_bcrypt_hash(stored_hash):
            # Bcrypt verification requires plain password
            if current_password:
                is_valid = verify_password_bcrypt(current_password, stored_hash)
                logging.info(f"bcrypt verification for password change user_id={user_id}: {'success' if is_valid else 'failed'}")
            else:
                # Frontend didn't send plain password (old version)
                logging.error(f"Password change attempt for bcrypt password without plain password: user_id={user_id}")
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

        # Update password with bcrypt hash and clear migration flag
        cursor.execute(
            """UPDATE users SET password_hash = ?, is_temporary_password = 0, password_migration_required = 0, updated_at = GETDATE() WHERE user_id = ?""",
            (final_password_hash, user_id)
        )
        conn.commit()

        logging.info(f"Password changed successfully for user ID: {user_id}")

        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Password changed successfully"}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Change password error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Failed to change password. Please try again."}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def password_reset_request(payload, cursor, conn):
    try:
        logging.info("Starting password reset request")
        email = payload.get("email")
        token = payload.get("token")
        expires_at = payload.get("expires_at")

        logging.info(f"Password reset request for email: {email}")

        if not all([email, token, expires_at]):
            logging.error("Missing required fields in password reset request")
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "All fields are required"}),
                mimetype="application/json",
                status_code=400
            )

        # Validate email format
        if not validate_input_string(email, max_length=100, pattern=r'^[\w\.-]+@[\w\.-]+\.\w+$'):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid email format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )
        
        logging.info(f"Looking up user with email: {email}")
        cursor.execute("SELECT user_id FROM users WHERE email = ? AND is_active = 1", (email,))
        user_row = cursor.fetchone()
        
        if not user_row:
            logging.error(f"User not found for email: {email}")
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "User not found"}),
                mimetype="application/json",
                status_code=404
            )
        
        user_id = user_row[0]
        logging.info(f"Found user_id: {user_id} for email: {email}")
        
        logging.info(f"Inserting reset token into password_reset_tokens table")
        cursor.execute(
            """INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES (?, ?, ?)""",
            (user_id, token, expires_at)
        )
        conn.commit()
        logging.info(f"Successfully inserted reset token for user_id: {user_id}")
        
        # Send email from backend where environment variables are available
        try:
            import os
            import smtplib
            from email.mime.multipart import MIMEMultipart
            from email.mime.text import MIMEText
            
            gmail_address = os.getenv("GMAIL_ADDRESS")
            gmail_password = os.getenv("GMAIL_PASSWORD")
            app_url = os.getenv("APP_URL", "https://mdcgrant.azurewebsites.net")
            
            if gmail_address and gmail_password:
                msg = MIMEMultipart()
                msg['From'] = gmail_address
                msg['To'] = email
                msg['Subject'] = "Password Reset Request - STEM PACTS Admin System"

                # Create reset URL pointing to new Next.js app
                base_url = app_url.rstrip('/')
                reset_url = f"{base_url}/admin/reset-password?token={token}"
                
                body = f"""
Hello,

You have requested a password reset for your STEM PACTS Admin System account.

Click the link below to reset your password:
{reset_url}

This link will expire in 24 hours for security purposes.

If you did not request this password reset, please ignore this email and contact your administrator immediately.

Best regards,
STEM PACTS Team
Miami Dade College
                """
                
                msg.attach(MIMEText(body, 'plain'))
                
                # Send email
                server = smtplib.SMTP('smtp.gmail.com', 587)
                server.starttls()
                server.login(gmail_address, gmail_password)
                server.send_message(msg)
                server.quit()
                
                logging.info(f"Password reset email sent successfully to {email}")
                return func.HttpResponse(
                    json.dumps({"status": "success", "message": "Password reset email sent successfully"}),
                    mimetype="application/json",
                    status_code=200
                )
            else:
                logging.warning("Gmail credentials not configured in backend environment")
                return func.HttpResponse(
                    json.dumps({"status": "success", "message": "Reset token created but email service not configured"}),
                    mimetype="application/json",
                    status_code=200
                )
                
        except Exception as email_error:
            logging.error(f"Failed to send password reset email: {email_error}")
            return func.HttpResponse(
                json.dumps({"status": "success", "message": "Reset token created but email sending failed"}),
                mimetype="application/json",
                status_code=200
            )
        
    except Exception as e:
        logging.error(f"Password reset request error: {sanitize_error_message(str(e))}")
        logging.error(f"Exception type: {type(e).__name__}")
        import traceback
        logging.error(f"Traceback: {traceback.format_exc()}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500
        )


def password_reset_confirm(payload, cursor, conn):
    try:
        token = payload.get("token")
        new_password_hash = payload.get("new_password_hash")
        if not all([token, new_password_hash]):
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Token and new password are required"}),
                mimetype="application/json",
                status_code=400
            )
        cursor.execute(
            """SELECT prt.user_id FROM password_reset_tokens prt WHERE prt.token = ? AND prt.expires_at > GETDATE() AND prt.used = 0""",
            (token,)
        )
        token_row = cursor.fetchone()
        if not token_row:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid or expired token"}),
                mimetype="application/json",
                status_code=400
            )
        user_id = token_row[0]
        cursor.execute(
            """UPDATE users SET password_hash = ?, is_temporary_password = 0, updated_at = GETDATE() WHERE user_id = ?""",
            (new_password_hash, user_id)
        )
        cursor.execute(
            """UPDATE password_reset_tokens SET used = 1 WHERE token = ?""",
            (token,)
        )
        conn.commit()
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Password reset successfully"}),
            mimetype="application/json",
            status_code=200
        )
    except Exception as e:
        logging.error(f"Password reset confirm error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500
        )


def get_all_users(payload, cursor, conn):
    try:
        # First get all users
        cursor.execute(
            """
                SELECT u.user_id, u.email, u.full_name, u.is_temporary_password, u.is_active, u.last_login, u.created_at
                FROM users u
                ORDER BY u.created_at DESC
            """
        )
        users = []
        for row in cursor.fetchall():
            user_id = row[0]

            # Get roles for this user
            cursor.execute(
                """
                    SELECT r.role_id, r.role_name, r.description
                    FROM user_role_assignments ura
                    INNER JOIN user_roles r ON ura.role_id = r.role_id
                    WHERE ura.user_id = ?
                    ORDER BY r.role_name
                """,
                (user_id,)
            )

            roles = [
                {
                    "role_id": role_row[0],
                    "role_name": role_row[1],
                    "description": role_row[2]
                }
                for role_row in cursor.fetchall()
            ]

            users.append({
                "user_id": user_id,
                "email": row[1],
                "full_name": row[2],
                "is_temporary_password": bool(row[3]),
                "is_active": bool(row[4]),
                "last_login": row[5].isoformat() if row[5] else None,
                "created_at": row[6].isoformat() if row[6] else None,
                "roles": roles,
            })
        return func.HttpResponse(
            json.dumps({"status": "success", "users": users}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Get users error: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def get_all_roles(payload, cursor, conn):
    try:
        cursor.execute(
            """SELECT role_id, role_name, description, created_at FROM user_roles ORDER BY role_name"""
        )
        roles = [
            {
                "role_id": row[0],
                "role_name": row[1],
                "description": row[2],
                "created_at": row[3].isoformat() if row[3] else None,
            }
            for row in cursor.fetchall()
        ]
        return func.HttpResponse(
            json.dumps({"status": "success", "roles": roles}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Get roles error: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def update_user_roles(payload, cursor, conn):
    """Update a user's role assignments."""
    try:
        user_id = payload.get("user_id")
        role_ids = payload.get("role_ids", [])
        updated_by = payload.get("updated_by")

        if not user_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "User ID is required"}),
                mimetype="application/json",
                status_code=400,
            )

        # Remove existing roles
        cursor.execute("DELETE FROM user_role_assignments WHERE user_id = ?", (user_id,))

        # Insert new assignments
        for role_id in role_ids:
            cursor.execute(
                """
                INSERT INTO user_role_assignments (user_id, role_id, assigned_by)
                VALUES (?, ?, ?)
                """,
                (user_id, role_id, updated_by),
            )

        conn.commit()

        return func.HttpResponse(
            json.dumps({"status": "success", "message": "User roles updated successfully"}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Update user roles error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def deactivate_user(payload, cursor, conn):
    """Deactivate a user account."""
    try:
        user_id = payload.get("user_id")

        if not user_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "User ID is required"}),
                mimetype="application/json",
                status_code=400,
            )

        cursor.execute(
            """
            UPDATE users
            SET is_active = 0, updated_at = GETDATE()
            WHERE user_id = ?
            """,
            (user_id,),
        )

        conn.commit()

        return func.HttpResponse(
            json.dumps({"status": "success", "message": "User deactivated successfully"}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Deactivate user error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def activate_user(payload, cursor, conn):
    """Activate a user account."""
    try:
        user_id = payload.get("user_id")

        if not user_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "User ID is required"}),
                mimetype="application/json",
                status_code=400,
            )


        current_time = dt.datetime.now(EST)
        cursor.execute(
            """
            UPDATE users
            SET is_active = 1, updated_at = ?
            WHERE user_id = ?
            """,
            (current_time, user_id),
        )

        cursor.execute(
            """
            UPDATE users
            SET is_active = 1, updated_at = GETDATE()
            WHERE user_id = ?
            """,
            (user_id,),
        )

        conn.commit()

        return func.HttpResponse(
            json.dumps({"status": "success", "message": "User activated successfully"}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Activate user error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def reset_user_password(payload, cursor, conn):
    """Reset a user's password and return a temporary password."""
    try:
        user_id = payload.get("user_id")

        if not user_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "User ID is required"}),
                mimetype="application/json",
                status_code=400,
            )

        alphabet = string.ascii_letters + string.digits
        temp_password = "".join(secrets.choice(alphabet) for _ in range(12))
        password_hash = hashlib.sha256(temp_password.encode()).hexdigest()

        current_time = dt.datetime.now(EST)
        cursor.execute(
            """
            UPDATE users
            SET password_hash = ?, is_temporary_password = 1, updated_at = ?
            WHERE user_id = ?
            """,
            (password_hash, current_time, user_id),
        )

        cursor.execute(
            """
            UPDATE users
            SET password_hash = ?, is_temporary_password = 1, updated_at = GETDATE()
            WHERE user_id = ?
            """,
            (password_hash, user_id),
        )

        conn.commit()

        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": "Password reset successfully",
                "temporary_password": temp_password,
            }),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Reset password error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )


def get_user_permissions(payload, cursor, conn):
    """Retrieve permissions for a user."""
    try:
        user_id = payload.get("user_id")

        if not user_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "User ID is required"}),
                mimetype="application/json",
                status_code=400,
            )

        cursor.execute(
            """
                SELECT r.role_name, p.page_name, p.page_title
                FROM user_role_assignments ura
                JOIN user_roles r ON ura.role_id = r.role_id
                JOIN role_page_permissions rpp ON r.role_id = rpp.role_id
                JOIN page_permissions p ON rpp.permission_id = p.permission_id
                WHERE ura.user_id = ?
            """,
            (user_id,),
        )

        permissions = [
            {"role_name": row[0], "page_name": row[1], "page_title": row[2]}
            for row in cursor.fetchall()
        ]

        return func.HttpResponse(
            json.dumps({"status": "success", "permissions": permissions}),
            mimetype="application/json",
            status_code=200,
        )
    except Exception as e:
        logging.error(f"Get user permissions error: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500,
        )

def get_all_permissions(payload, cursor, conn):
    """Get all available page permissions."""
    try:
        cursor.execute(
            """
            SELECT permission_id, page_name, page_title, description, created_at
            FROM page_permissions
            ORDER BY page_title
            """
        )
        permissions = [
            {
                "permission_id": row[0],
                "page_name": row[1],
                "page_title": row[2],
                "description": row[3],
                "created_at": row[4].isoformat() if row[4] else None,
            }
            for row in cursor.fetchall()
        ]
        return func.HttpResponse(
            json.dumps({"status": "success", "permissions": permissions}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Get all permissions error: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Failed to retrieve permissions"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def get_role_permissions(payload, cursor, conn):
    """Get all permissions assigned to a specific role."""
    try:
        role_id = payload.get("role_id")

        if not role_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Role ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        cursor.execute(
            """
            SELECT p.permission_id, p.page_name, p.page_title, p.description
            FROM role_page_permissions rpp
            INNER JOIN page_permissions p ON rpp.permission_id = p.permission_id
            WHERE rpp.role_id = ?
            ORDER BY p.page_title
            """,
            (role_id,)
        )
        permissions = [
            {
                "permission_id": row[0],
                "page_name": row[1],
                "page_title": row[2],
                "description": row[3],
            }
            for row in cursor.fetchall()
        ]
        return func.HttpResponse(
            json.dumps({"status": "success", "permissions": permissions}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Get role permissions error: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Failed to retrieve role permissions"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def update_role_permissions(payload, cursor, conn):
    """Update permissions for a specific role."""
    try:
        role_id = payload.get("role_id")
        permission_ids = payload.get("permission_ids", [])
        updated_by = payload.get("updated_by", "admin")

        if not role_id:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Role ID is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Remove existing permissions for this role
        cursor.execute("DELETE FROM role_page_permissions WHERE role_id = ?", (role_id,))

        # Insert new permissions
        for permission_id in permission_ids:
            cursor.execute(
                """
                INSERT INTO role_page_permissions (role_id, permission_id)
                VALUES (?, ?)
                """,
                (role_id, permission_id)
            )

        conn.commit()

        logging.info(f"Role {role_id} permissions updated by {updated_by}")
        return func.HttpResponse(
            json.dumps({"status": "success", "message": "Role permissions updated successfully"}),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )
    except Exception as e:
        logging.error(f"Update role permissions error: {sanitize_error_message(str(e))}")
        conn.rollback()
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Failed to update role permissions"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )
