"""
Session Management Handler
API endpoints for managing user sessions
"""

import json
import logging
import azure.functions as func

from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string
from ..utils.session_utils import (
    validate_session,
    update_session_activity,
    revoke_session,
    get_user_sessions,
    cleanup_expired_sessions
)


def get_sessions(payload, cursor, conn):
    """
    Get all sessions for a user.

    Payload:
        user_email: str - User's email address
        active_only: bool - Only return active sessions (default: True)
    """
    try:
        user_email = payload.get('user_email')
        active_only = payload.get('active_only', True)

        if not user_email:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "User email is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        # Validate email format
        if not validate_input_string(user_email, max_length=255) or "@" not in user_email:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Invalid email format"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        sessions = get_user_sessions(cursor, user_email, active_only=active_only)

        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "sessions": sessions,
                "count": len(sessions)
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )

    except Exception as e:
        logging.error(f"Error getting sessions: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Failed to retrieve sessions"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def validate_session_token(payload, cursor, conn):
    """
    Validate a session token.

    Payload:
        session_token: str - Session token to validate
    """
    try:
        session_token = payload.get('session_token')

        if not session_token:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Session token is required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        session_data = validate_session(cursor, session_token)

        if session_data:
            # Update last activity
            update_session_activity(cursor, conn, session_token)

            return func.HttpResponse(
                json.dumps({
                    "status": "success",
                    "valid": True,
                    "session": {
                        "user_email": session_data['user_email'],
                        "expires_at": session_data['expires_at'].isoformat() if session_data['expires_at'] else None,
                        "last_activity": session_data['last_activity'].isoformat() if session_data['last_activity'] else None
                    }
                }),
                mimetype="application/json",
                status_code=200,
                headers=get_cors_headers()
            )
        else:
            return func.HttpResponse(
                json.dumps({
                    "status": "success",
                    "valid": False,
                    "message": "Invalid or expired session token"
                }),
                mimetype="application/json",
                status_code=200,
                headers=get_cors_headers()
            )

    except Exception as e:
        logging.error(f"Error validating session: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Failed to validate session"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def revoke_session_endpoint(payload, cursor, conn):
    """
    Revoke a session.

    Payload:
        session_token: str - Session token to revoke
        revoked_by: str - Email of user/admin revoking the session
        reason: str - Reason for revocation
    """
    try:
        session_token = payload.get('session_token')
        revoked_by = payload.get('revoked_by')
        reason = payload.get('reason', 'Manual revocation')

        if not session_token or not revoked_by:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Session token and revoked_by are required"}),
                mimetype="application/json",
                status_code=400,
                headers=get_cors_headers()
            )

        success = revoke_session(cursor, conn, session_token, revoked_by, reason)

        if success:
            return func.HttpResponse(
                json.dumps({
                    "status": "success",
                    "message": "Session revoked successfully"
                }),
                mimetype="application/json",
                status_code=200,
                headers=get_cors_headers()
            )
        else:
            return func.HttpResponse(
                json.dumps({
                    "status": "error",
                    "message": "Session not found or already revoked"
                }),
                mimetype="application/json",
                status_code=404,
                headers=get_cors_headers()
            )

    except Exception as e:
        logging.error(f"Error revoking session: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Failed to revoke session"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )


def cleanup_sessions(payload, cursor, conn):
    """
    Cleanup expired sessions.
    This endpoint can be called manually or via scheduled job.
    """
    try:
        cleanup_expired_sessions(cursor, conn)

        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": "Expired sessions cleaned up successfully"
            }),
            mimetype="application/json",
            status_code=200,
            headers=get_cors_headers()
        )

    except Exception as e:
        logging.error(f"Error cleaning up sessions: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": "Failed to cleanup sessions"}),
            mimetype="application/json",
            status_code=500,
            headers=get_cors_headers()
        )
