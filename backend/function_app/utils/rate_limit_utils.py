"""
Rate Limiting Utilities
Functions for implementing rate limiting and brute force protection
"""

import logging
from typing import Optional, Tuple, Dict, Any
import pyodbc
from datetime import datetime


def check_rate_limit(
    cursor: pyodbc.Cursor,
    ip_address: str,
    endpoint: str,
    email: Optional[str] = None,
    window_minutes: int = 15,
    max_attempts_ip: int = 20,
    max_attempts_email: int = 7,
    max_attempts_combo: int = 5
) -> Tuple[bool, int, int, Optional[str]]:
    """
    Check if a request should be rate limited using hybrid IP + Email approach.

    Args:
        cursor: Database cursor
        ip_address: Client IP address
        endpoint: API endpoint being accessed
        email: Email address (optional, for hybrid checking)
        window_minutes: Time window in minutes (default: 15)
        max_attempts_ip: Max attempts per IP (default: 20, accommodates shared networks)
        max_attempts_email: Max attempts per email (default: 7, prevents account takeover)
        max_attempts_combo: Max attempts per email-IP combo (default: 5, detects targeted attacks)

    Returns:
        Tuple of (is_allowed, remaining_attempts, retry_after_seconds, block_reason)
    """
    try:
        # Call stored procedure with hybrid parameters
        cursor.execute("""
            DECLARE @IsAllowed BIT;
            DECLARE @RemainingAttempts INT;
            DECLARE @RetryAfterSeconds INT;
            DECLARE @BlockReason NVARCHAR(500);

            EXEC CheckRateLimit
                @IPAddress = ?,
                @Email = ?,
                @Endpoint = ?,
                @WindowMinutes = ?,
                @MaxAttemptsIP = ?,
                @MaxAttemptsEmail = ?,
                @MaxAttemptsCombo = ?,
                @IsAllowed = @IsAllowed OUTPUT,
                @RemainingAttempts = @RemainingAttempts OUTPUT,
                @RetryAfterSeconds = @RetryAfterSeconds OUTPUT,
                @BlockReason = @BlockReason OUTPUT;

            SELECT @IsAllowed AS IsAllowed,
                   @RemainingAttempts AS RemainingAttempts,
                   @RetryAfterSeconds AS RetryAfterSeconds,
                   @BlockReason AS BlockReason;
        """, (ip_address, email, endpoint, window_minutes, max_attempts_ip, max_attempts_email, max_attempts_combo))

        result = cursor.fetchone()

        if result:
            is_allowed = bool(result[0])
            remaining_attempts = int(result[1]) if result[1] is not None else 0
            retry_after_seconds = int(result[2]) if result[2] is not None else 0
            block_reason = result[3] if len(result) > 3 else None

            if not is_allowed:
                logging.warning(
                    f"Rate limit exceeded for IP {ip_address} on endpoint {endpoint}. "
                    f"Reason: {block_reason}. Retry after {retry_after_seconds} seconds."
                )
            else:
                logging.debug(
                    f"Rate limit check passed for IP {ip_address}. "
                    f"Remaining attempts: {remaining_attempts}"
                )

            return is_allowed, remaining_attempts, retry_after_seconds, block_reason
        else:
            # If procedure fails, allow request but log error
            logging.error("Failed to execute CheckRateLimit procedure, allowing request")
            return True, max_attempts_ip, 0, None

    except Exception as e:
        logging.error(f"Error checking rate limit: {e}")
        # Fail open - allow request if rate limiting system fails
        return True, max_attempts_ip, 0, None


def record_rate_limit_attempt(
    cursor: pyodbc.Cursor,
    conn: pyodbc.Connection,
    ip_address: str,
    endpoint: str,
    window_minutes: int = 15,
    max_attempts_ip: int = 20,
    block_duration_minutes: int = 60
) -> None:
    """
    Record a rate limit attempt for an IP/endpoint combination.

    Args:
        cursor: Database cursor
        conn: Database connection
        ip_address: Client IP address
        endpoint: API endpoint being accessed
        window_minutes: Time window in minutes (default: 15)
        max_attempts_ip: Maximum attempts allowed per IP in window (default: 20)
        block_duration_minutes: How long to block after exceeding limit (default: 60)
    """
    try:
        cursor.execute("""
            EXEC RecordRateLimitAttempt
                @IPAddress = ?,
                @Endpoint = ?,
                @WindowMinutes = ?,
                @MaxAttempts = ?,
                @BlockDurationMinutes = ?
        """, (ip_address, endpoint, window_minutes, max_attempts_ip, block_duration_minutes))

        conn.commit()
        logging.debug(f"Recorded rate limit attempt for IP {ip_address} on endpoint {endpoint}")

    except Exception as e:
        logging.error(f"Error recording rate limit attempt: {e}")
        # Don't raise - rate limiting is not critical enough to break the application


def record_failed_login(
    cursor: pyodbc.Cursor,
    conn: pyodbc.Connection,
    email: str,
    ip_address: str,
    user_agent: Optional[str] = None,
    failure_reason: str = "Invalid credentials"
) -> int:
    """
    Record a failed login attempt.

    Args:
        cursor: Database cursor
        conn: Database connection
        email: Email address used in login attempt
        ip_address: Client IP address
        user_agent: User-Agent string
        failure_reason: Reason for failure

    Returns:
        Number of recent failures for this email
    """
    try:
        cursor.execute("""
            EXEC RecordFailedLogin
                @Email = ?,
                @IPAddress = ?,
                @UserAgent = ?,
                @FailureReason = ?
        """, (email, ip_address, user_agent, failure_reason))

        result = cursor.fetchone()
        conn.commit()

        failure_count = result[0] if result else 0

        logging.info(
            f"Recorded failed login for {email} from {ip_address}. "
            f"Total failures in last hour: {failure_count}"
        )

        # Warn if account has many failures
        if failure_count >= 5:
            logging.warning(
                f"Account {email} has {failure_count} failed login attempts in the last hour. "
                "Possible brute force attack."
            )

        return failure_count

    except Exception as e:
        logging.error(f"Error recording failed login: {e}")
        return 0


def is_ip_blocked(
    cursor: pyodbc.Cursor,
    ip_address: str
) -> Tuple[bool, Optional[str], Optional[datetime]]:
    """
    Check if an IP address is blocked.

    Args:
        cursor: Database cursor
        ip_address: IP address to check

    Returns:
        Tuple of (is_blocked, reason, blocked_until)
    """
    try:
        cursor.execute("""
            SELECT Reason, BlockedUntil
            FROM BlockedIPs
            WHERE IPAddress = ?
                AND IsActive = 1
                AND (BlockedUntil IS NULL OR BlockedUntil > GETDATE())
        """, (ip_address,))

        result = cursor.fetchone()

        if result:
            reason = result[0]
            blocked_until = result[1]

            if blocked_until:
                logging.info(f"IP {ip_address} is temporarily blocked until {blocked_until}")
            else:
                logging.info(f"IP {ip_address} is permanently blocked")

            return True, reason, blocked_until
        else:
            return False, None, None

    except Exception as e:
        logging.error(f"Error checking if IP is blocked: {e}")
        return False, None, None


def get_rate_limit_status(
    cursor: pyodbc.Cursor,
    ip_address: Optional[str] = None,
    email: Optional[str] = None
) -> Dict[str, Any]:
    """
    Get rate limiting status for an IP or email.

    Args:
        cursor: Database cursor
        ip_address: IP address to check
        email: Email address to check

    Returns:
        Dictionary with rate limit status information
    """
    try:
        status = {
            'ip_limits': [],
            'ip_blocks': [],
            'failed_attempts': 0,
            'recent_failures': []
        }

        cursor.execute("""
            EXEC GetRateLimitStatus
                @IPAddress = ?,
                @Email = ?
        """, (ip_address, email))

        # Get IP-based rate limits
        if cursor.description:
            ip_limits = []
            for row in cursor.fetchall():
                ip_limits.append({
                    'ip_address': row[0],
                    'endpoint': row[1],
                    'attempt_count': row[2],
                    'window_start': row[3],
                    'last_attempt': row[4],
                    'is_blocked': bool(row[5]),
                    'blocked_until': row[6],
                    'seconds_until_unblock': row[7]
                })
            status['ip_limits'] = ip_limits

        # Get IP blocks
        if cursor.nextset() and cursor.description:
            ip_blocks = []
            for row in cursor.fetchall():
                ip_blocks.append({
                    'block_id': row[0],
                    'ip_address': row[1],
                    'reason': row[2],
                    'blocked_at': row[3],
                    'blocked_until': row[4],
                    'blocked_by': row[5]
                })
            status['ip_blocks'] = ip_blocks

        # Get email-based failures count
        if cursor.nextset() and cursor.description:
            result = cursor.fetchone()
            if result:
                status['failed_attempts'] = result[0]

        # Get recent failures detail
        if cursor.nextset() and cursor.description:
            recent_failures = []
            for row in cursor.fetchall():
                recent_failures.append({
                    'attempt_time': row[0],
                    'ip_address': row[1],
                    'failure_reason': row[2]
                })
            status['recent_failures'] = recent_failures

        return status

    except Exception as e:
        logging.error(f"Error getting rate limit status: {e}")
        return {
            'ip_limits': [],
            'ip_blocks': [],
            'failed_attempts': 0,
            'recent_failures': []
        }


def cleanup_rate_limits(
    cursor: pyodbc.Cursor,
    conn: pyodbc.Connection,
    retention_hours: int = 24
) -> Dict[str, int]:
    """
    Clean up old rate limit records.

    Args:
        cursor: Database cursor
        conn: Database connection
        retention_hours: How many hours of history to keep (default: 24)

    Returns:
        Dictionary with cleanup statistics
    """
    try:
        cursor.execute("""
            EXEC CleanupRateLimits
                @RetentionHours = ?
        """, (retention_hours,))

        result = cursor.fetchone()
        conn.commit()

        if result:
            stats = {
                'deleted_rate_limits': result[0],
                'deleted_failed_logins': result[1],
                'unblocked_ips': result[2]
            }

            logging.info(
                f"Rate limit cleanup completed: "
                f"{stats['deleted_rate_limits']} rate limits, "
                f"{stats['deleted_failed_logins']} failed logins, "
                f"{stats['unblocked_ips']} IP unblocks"
            )

            return stats
        else:
            return {
                'deleted_rate_limits': 0,
                'deleted_failed_logins': 0,
                'unblocked_ips': 0
            }

    except Exception as e:
        logging.error(f"Error cleaning up rate limits: {e}")
        return {
            'deleted_rate_limits': 0,
            'deleted_failed_logins': 0,
            'unblocked_ips': 0
        }


def unblock_ip(
    cursor: pyodbc.Cursor,
    conn: pyodbc.Connection,
    ip_address: str,
    unblocked_by: str
) -> bool:
    """
    Manually unblock an IP address.

    Args:
        cursor: Database cursor
        conn: Database connection
        ip_address: IP address to unblock
        unblocked_by: Email of admin unblocking the IP

    Returns:
        True if successful, False otherwise
    """
    try:
        cursor.execute("""
            UPDATE BlockedIPs
            SET IsActive = 0,
                UnblockedAt = GETDATE(),
                UnblockedBy = ?
            WHERE IPAddress = ?
                AND IsActive = 1
        """, (unblocked_by, ip_address))

        conn.commit()

        if cursor.rowcount > 0:
            logging.info(f"IP {ip_address} unblocked by {unblocked_by}")
            return True
        else:
            logging.warning(f"No active block found for IP {ip_address}")
            return False

    except Exception as e:
        logging.error(f"Error unblocking IP: {e}")
        return False


def block_ip(
    cursor: pyodbc.Cursor,
    conn: pyodbc.Connection,
    ip_address: str,
    reason: str,
    blocked_by: str,
    block_duration_minutes: Optional[int] = None
) -> bool:
    """
    Manually block an IP address.

    Args:
        cursor: Database cursor
        conn: Database connection
        ip_address: IP address to block
        reason: Reason for blocking
        blocked_by: Email of admin blocking the IP
        block_duration_minutes: Duration in minutes (None = permanent)

    Returns:
        True if successful, False otherwise
    """
    try:
        # Check if already blocked
        cursor.execute("""
            SELECT BlockID FROM BlockedIPs
            WHERE IPAddress = ? AND IsActive = 1
        """, (ip_address,))

        if cursor.fetchone():
            logging.warning(f"IP {ip_address} is already blocked")
            return False

        # Insert block record
        if block_duration_minutes:
            cursor.execute("""
                INSERT INTO BlockedIPs (IPAddress, Reason, BlockedBy, BlockedUntil)
                VALUES (?, ?, ?, DATEADD(MINUTE, ?, GETDATE()))
            """, (ip_address, reason, blocked_by, block_duration_minutes))
        else:
            cursor.execute("""
                INSERT INTO BlockedIPs (IPAddress, Reason, BlockedBy, BlockedUntil)
                VALUES (?, ?, ?, NULL)
            """, (ip_address, reason, blocked_by))

        conn.commit()

        logging.info(
            f"IP {ip_address} blocked by {blocked_by}. "
            f"Duration: {'permanent' if not block_duration_minutes else f'{block_duration_minutes} minutes'}"
        )

        return True

    except Exception as e:
        logging.error(f"Error blocking IP: {e}")
        return False
