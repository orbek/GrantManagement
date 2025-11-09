"""
Request Utilities
Helper functions for extracting request metadata (IP, User Agent, etc.)
"""

import logging
from typing import Optional, Tuple
import azure.functions as func


def get_client_ip(req: func.HttpRequest) -> Optional[str]:
    """
    Extract client IP address from Azure Function request.
    Checks X-Forwarded-For header first (for proxy/load balancer scenarios),
    then falls back to direct client IP.

    Args:
        req: Azure Function HTTP request object

    Returns:
        Client IP address or None if not available
    """
    try:
        # Check X-Forwarded-For header (Azure may use this)
        forwarded_for = req.headers.get('X-Forwarded-For')
        if forwarded_for:
            # X-Forwarded-For can contain multiple IPs, take the first one (original client)
            client_ip = forwarded_for.split(',')[0].strip()
            logging.info(f"Client IP from X-Forwarded-For: {client_ip}")
            return client_ip

        # Check X-Real-IP header (alternative proxy header)
        real_ip = req.headers.get('X-Real-IP')
        if real_ip:
            logging.info(f"Client IP from X-Real-IP: {real_ip}")
            return real_ip

        # Fallback to direct client IP (if available)
        # Note: Azure Functions may not always expose this
        if hasattr(req, 'params') and 'REMOTE_ADDR' in req.params:
            client_ip = req.params['REMOTE_ADDR']
            logging.info(f"Client IP from REMOTE_ADDR: {client_ip}")
            return client_ip

        logging.warning("Could not determine client IP address")
        return None

    except Exception as e:
        logging.error(f"Error extracting client IP: {e}")
        return None


def get_user_agent(req: func.HttpRequest) -> Optional[str]:
    """
    Extract User-Agent string from Azure Function request.

    Args:
        req: Azure Function HTTP request object

    Returns:
        User-Agent string or None if not available
    """
    try:
        user_agent = req.headers.get('User-Agent')
        if user_agent:
            # Truncate if too long (database column is NVARCHAR(1000))
            if len(user_agent) > 1000:
                user_agent = user_agent[:1000]
            return user_agent

        logging.debug("No User-Agent header found")
        return None

    except Exception as e:
        logging.error(f"Error extracting User-Agent: {e}")
        return None


def get_request_metadata(req: func.HttpRequest) -> Tuple[Optional[str], Optional[str]]:
    """
    Extract both IP address and User-Agent from request.
    Convenience function for logging both at once.

    Args:
        req: Azure Function HTTP request object

    Returns:
        Tuple of (ip_address, user_agent)
    """
    ip_address = get_client_ip(req)
    user_agent = get_user_agent(req)

    logging.info(f"Request metadata - IP: {ip_address}, User-Agent: {user_agent[:50] if user_agent else None}...")

    return ip_address, user_agent


def parse_device_info(user_agent: Optional[str]) -> Optional[str]:
    """
    Parse User-Agent to extract basic device information.
    Simple parsing - returns platform/browser info.

    Args:
        user_agent: User-Agent string

    Returns:
        Simplified device info string or None
    """
    if not user_agent:
        return None

    try:
        device_info = []

        # Detect platform
        if 'Windows' in user_agent:
            device_info.append('Windows')
        elif 'Mac OS X' in user_agent or 'Macintosh' in user_agent:
            device_info.append('macOS')
        elif 'Linux' in user_agent:
            device_info.append('Linux')
        elif 'Android' in user_agent:
            device_info.append('Android')
        elif 'iPhone' in user_agent or 'iPad' in user_agent:
            device_info.append('iOS')

        # Detect browser
        if 'Edge' in user_agent or 'Edg/' in user_agent:
            device_info.append('Edge')
        elif 'Chrome' in user_agent and 'Safari' in user_agent:
            device_info.append('Chrome')
        elif 'Safari' in user_agent:
            device_info.append('Safari')
        elif 'Firefox' in user_agent:
            device_info.append('Firefox')

        if device_info:
            result = ' / '.join(device_info)
            # Truncate if too long (database column is NVARCHAR(510))
            if len(result) > 510:
                result = result[:510]
            return result

        return None

    except Exception as e:
        logging.error(f"Error parsing device info: {e}")
        return None
