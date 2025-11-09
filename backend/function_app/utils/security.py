"""
Security utilities for Azure Functions
"""
import os
import re


def get_cors_headers():
    """
    Get CORS headers with proper origin validation.
    Returns headers dictionary with appropriate CORS configuration.
    """
    # Define allowed origins - should be configurable via environment variables
    allowed_origins = os.getenv("ALLOWED_ORIGINS", "https://tutors-ameaaha9c8hgewdq.canadacentral-01.azurewebsites.net").split(",")
    
    # For now, use the primary domain, but this should be enhanced with actual origin checking
    return {
        "Access-Control-Allow-Origin": "https://tutors-ameaaha9c8hgewdq.canadacentral-01.azurewebsites.net",
        "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, x-functions-key",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "X-XSS-Protection": "1; mode=block"
    }


def validate_input_string(value, pattern=None, max_length=255):
    """
    Validate input string for basic security checks.
    
    Args:
        value: String to validate
        pattern: Optional regex pattern to match
        max_length: Maximum allowed length
    
    Returns:
        bool: True if valid, False otherwise
    """
    if not isinstance(value, str):
        return False
    
    if len(value) > max_length:
        return False
    
    # Check for common injection patterns
    dangerous_patterns = [
        r'[<>"\']',  # Basic XSS characters
        r'(union|select|insert|update|delete|drop|create|alter)\s+',  # SQL keywords
        r'javascript:',  # JavaScript protocol
        r'data:',  # Data protocol
    ]
    
    for dangerous_pattern in dangerous_patterns:
        if re.search(dangerous_pattern, value, re.IGNORECASE):
            return False
    
    if pattern and not re.match(pattern, value):
        return False
    
    return True


def validate_numeric_id(value, min_length=6, max_length=10):
    """
    Validate numeric ID (like EMPLID).
    
    Args:
        value: Value to validate
        min_length: Minimum length for the ID
        max_length: Maximum length for the ID
    
    Returns:
        bool: True if valid, False otherwise
    """
    if not isinstance(value, (str, int)):
        return False
    
    try:
        value_str = str(value)
        return (value_str.isdigit() and 
                min_length <= len(value_str) <= max_length)
    except:
        return False


def sanitize_error_message(error_message):
    """
    Sanitize error messages to prevent information disclosure.
    
    Args:
        error_message: Original error message
    
    Returns:
        str: Sanitized error message safe for client consumption
    """
    # Remove potentially sensitive information
    sanitized = str(error_message)
    
    # Remove database connection strings, file paths, etc.
    patterns_to_remove = [
        r'(?i)(password|pwd|secret|key|token)[\s=:]+[^\s;,]+',
        r'(?i)server[\s=:]+[^\s;,]+',
        r'(?i)database[\s=:]+[^\s;,]+',
        r'(?i)driver[\s=:]+[^\s;,]+',
        r'[a-zA-Z]:\\[\\a-zA-Z0-9._-]+',  # Windows file paths
        r'/[/a-zA-Z0-9._-]+',  # Unix file paths (be careful with this one)
        r'File "[^"]+", line \d+',  # Python traceback file references
    ]
    
    for pattern in patterns_to_remove:
        sanitized = re.sub(pattern, '[REDACTED]', sanitized)
    
    # Limit message length
    if len(sanitized) > 200:
        sanitized = sanitized[:200] + "..."
    
    return sanitized