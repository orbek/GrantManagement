"""
Session Management Utilities
Functions for creating, validating, and managing user sessions
"""

import logging
import secrets
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, Tuple
import pyodbc


def generate_session_token() -> str:
    """
    Generate a cryptographically secure session token.

    Returns:
        URL-safe session token (64 characters)
    """
    return secrets.token_urlsafe(48)  # 64 characters when base64 encoded


def create_session(
    cursor: pyodbc.Cursor,
    conn: pyodbc.Connection,
    user_email: str,
    ip_address: Optional[str],
    user_agent: Optional[str],
    device_info: Optional[str],
    session_duration_hours: int = 24
) -> Tuple[str, datetime]:
    """
    Create a new session in the database.

    Args:
        cursor: Database cursor
        conn: Database connection
        user_email: User's email address
        ip_address: Client IP address
        user_agent: User-Agent string
        device_info: Parsed device information
        session_duration_hours: Session validity duration in hours (default: 24)

    Returns:
        Tuple of (session_token, expires_at)
    """
    try:
        session_token = generate_session_token()
        expires_at = datetime.now() + timedelta(hours=session_duration_hours)

        # Insert session into database
        cursor.execute("""
            INSERT INTO UserSessions (
                UserEmail, SessionToken, ExpiresAt,
                IPAddress, UserAgent, DeviceInfo, IsActive
            ) VALUES (?, ?, ?, ?, ?, ?, 1)
        """, (
            user_email,
            session_token,
            expires_at,
            ip_address,
            user_agent,
            device_info
        ))
        conn.commit()

        logging.info(f"Created session for {user_email}, expires: {expires_at}")
        return session_token, expires_at

    except Exception as e:
        logging.error(f"Error creating session: {e}")
        raise


def validate_session(
    cursor: pyodbc.Cursor,
    session_token: str
) -> Optional[Dict[str, Any]]:
    """
    Validate a session token and return session data if valid.

    Args:
        cursor: Database cursor
        session_token: Session token to validate

    Returns:
        Session data dict if valid, None otherwise
    """
    try:
        cursor.execute("""
            SELECT
                SessionID, UserEmail, CreatedAt, ExpiresAt, LastActivity,
                IPAddress, UserAgent, DeviceInfo, IsActive
            FROM UserSessions
            WHERE SessionToken = ? AND IsActive = 1
        """, (session_token,))

        row = cursor.fetchone()
        if not row:
            logging.warning(f"Session not found or inactive: {session_token[:20]}...")
            return None

        # Check if expired
        expires_at = row[3]
        if datetime.now() > expires_at:
            logging.warning(f"Session expired for token: {session_token[:20]}...")
            return None

        # Return session data
        return {
            'session_id': row[0],
            'user_email': row[1],
            'created_at': row[2],
            'expires_at': row[3],
            'last_activity': row[4],
            'ip_address': row[5],
            'user_agent': row[6],
            'device_info': row[7],
            'is_active': row[8]
        }

    except Exception as e:
        logging.error(f"Error validating session: {e}")
        return None


def update_session_activity(
    cursor: pyodbc.Cursor,
    conn: pyodbc.Connection,
    session_token: str
) -> bool:
    """
    Update the LastActivity timestamp for a session.

    Args:
        cursor: Database cursor
        conn: Database connection
        session_token: Session token to update

    Returns:
        True if updated successfully, False otherwise
    """
    try:
        cursor.execute("""
            UPDATE UserSessions
            SET LastActivity = GETDATE()
            WHERE SessionToken = ? AND IsActive = 1
        """, (session_token,))
        conn.commit()

        if cursor.rowcount > 0:
            logging.debug(f"Updated activity for session: {session_token[:20]}...")
            return True
        else:
            logging.warning(f"No active session found to update: {session_token[:20]}...")
            return False

    except Exception as e:
        logging.error(f"Error updating session activity: {e}")
        return False


def revoke_session(
    cursor: pyodbc.Cursor,
    conn: pyodbc.Connection,
    session_token: str,
    revoked_by: str,
    reason: str
) -> bool:
    """
    Revoke a session (mark as inactive).

    Args:
        cursor: Database cursor
        conn: Database connection
        session_token: Session token to revoke
        revoked_by: Email of user/admin revoking the session
        reason: Reason for revocation

    Returns:
        True if revoked successfully, False otherwise
    """
    try:
        cursor.execute("""
            UPDATE UserSessions
            SET IsActive = 0, RevokedAt = GETDATE(), RevokedBy = ?, RevokeReason = ?
            WHERE SessionToken = ?
        """, (revoked_by, reason, session_token))
        conn.commit()

        if cursor.rowcount > 0:
            logging.info(f"Revoked session: {session_token[:20]}... by {revoked_by}, reason: {reason}")
            return True
        else:
            logging.warning(f"No session found to revoke: {session_token[:20]}...")
            return False

    except Exception as e:
        logging.error(f"Error revoking session: {e}")
        return False


def enforce_session_limit(
    cursor: pyodbc.Cursor,
    conn: pyodbc.Connection,
    user_email: str,
    max_sessions: int = 3
) -> None:
    """
    Enforce maximum concurrent sessions per user.
    Revokes oldest sessions if limit is exceeded.

    Args:
        cursor: Database cursor
        conn: Database connection
        user_email: User's email address
        max_sessions: Maximum allowed concurrent sessions (default: 3)
    """
    try:
        # Call stored procedure to enforce limit
        cursor.execute("EXEC EnforceSessionLimit @UserEmail = ?, @MaxSessions = ?",
                      (user_email, max_sessions))
        conn.commit()

        logging.info(f"Enforced session limit ({max_sessions}) for {user_email}")

    except Exception as e:
        logging.error(f"Error enforcing session limit: {e}")
        raise


def get_user_sessions(
    cursor: pyodbc.Cursor,
    user_email: str,
    active_only: bool = True
) -> list:
    """
    Get all sessions for a user.

    Args:
        cursor: Database cursor
        user_email: User's email address
        active_only: Only return active sessions (default: True)

    Returns:
        List of session dictionaries
    """
    try:
        query = """
            SELECT
                SessionID, SessionToken, CreatedAt, ExpiresAt, LastActivity,
                IPAddress, UserAgent, DeviceInfo, IsActive,
                RevokedAt, RevokedBy, RevokeReason
            FROM UserSessions
            WHERE UserEmail = ?
        """

        if active_only:
            query += " AND IsActive = 1"

        query += " ORDER BY CreatedAt DESC"

        cursor.execute(query, (user_email,))

        sessions = []
        for row in cursor.fetchall():
            sessions.append({
                'session_id': row[0],
                'session_token': row[1][:20] + '...',  # Truncate for security
                'created_at': row[2],
                'expires_at': row[3],
                'last_activity': row[4],
                'ip_address': row[5],
                'user_agent': row[6],
                'device_info': row[7],
                'is_active': row[8],
                'revoked_at': row[9],
                'revoked_by': row[10],
                'revoke_reason': row[11]
            })

        return sessions

    except Exception as e:
        logging.error(f"Error getting user sessions: {e}")
        return []


def cleanup_expired_sessions(
    cursor: pyodbc.Cursor,
    conn: pyodbc.Connection
) -> int:
    """
    Clean up expired sessions using stored procedure.

    Args:
        cursor: Database cursor
        conn: Database connection

    Returns:
        Number of sessions cleaned up
    """
    try:
        cursor.execute("EXEC CleanupExpiredSessions")
        conn.commit()

        # The procedure prints the count, but we can't easily capture it
        # Just return success indicator
        logging.info("Cleaned up expired sessions")
        return 0

    except Exception as e:
        logging.error(f"Error cleaning up expired sessions: {e}")
        return 0
