"""
Password Utilities for Security Improvements

This module provides utilities for secure password hashing and validation using bcrypt.
It also supports legacy SHA-256 password migration.
"""

import bcrypt
import hashlib
import re
import logging
from typing import Tuple, Optional

logger = logging.getLogger(__name__)

# Password requirements
MIN_PASSWORD_LENGTH = 8
REQUIRE_UPPERCASE = True
REQUIRE_LOWERCASE = True
REQUIRE_DIGIT = True
REQUIRE_SYMBOL = True

# Password complexity regex patterns
UPPERCASE_PATTERN = re.compile(r'[A-Z]')
LOWERCASE_PATTERN = re.compile(r'[a-z]')
DIGIT_PATTERN = re.compile(r'[0-9]')
SYMBOL_PATTERN = re.compile(r'[!@#$%^&*()_+\-=\[\]{};:\'",.<>?/\\|`~]')


def hash_password_bcrypt(password: str) -> str:
    """
    Hash a password using bcrypt with 12 rounds.

    Args:
        password: Plain text password to hash

    Returns:
        Bcrypt hashed password (string format)

    Example:
        >>> hashed = hash_password_bcrypt("MySecurePassword123!")
        >>> isinstance(hashed, str)
        True
    """
    if not password:
        raise ValueError("Password cannot be empty")

    # Generate salt and hash password (12 rounds = 2^12 iterations)
    salt = bcrypt.gensalt(rounds=12)
    hashed = bcrypt.hashpw(password.encode('utf-8'), salt)

    # Return as string (bcrypt returns bytes)
    return hashed.decode('utf-8')


def verify_password_bcrypt(password: str, hashed_password: str) -> bool:
    """
    Verify a password against a bcrypt hash.

    Args:
        password: Plain text password to verify
        hashed_password: Bcrypt hashed password

    Returns:
        True if password matches, False otherwise

    Example:
        >>> hashed = hash_password_bcrypt("password123")
        >>> verify_password_bcrypt("password123", hashed)
        True
        >>> verify_password_bcrypt("wrongpassword", hashed)
        False
    """
    if not password or not hashed_password:
        return False

    try:
        # bcrypt.checkpw requires bytes
        return bcrypt.checkpw(
            password.encode('utf-8'),
            hashed_password.encode('utf-8')
        )
    except Exception as e:
        logger.error(f"Error verifying bcrypt password: {str(e)}")
        return False


def hash_password_sha256(password: str) -> str:
    """
    Legacy SHA-256 password hashing (for backward compatibility only).

    This is DEPRECATED and only used for verifying old passwords during migration.
    New passwords should use bcrypt.

    Args:
        password: Plain text password to hash

    Returns:
        SHA-256 hex digest
    """
    if not password:
        raise ValueError("Password cannot be empty")

    return hashlib.sha256(password.encode('utf-8')).hexdigest()


def is_bcrypt_hash(hashed_password: str) -> bool:
    """
    Check if a password hash is in bcrypt format.

    Bcrypt hashes start with '$2a$', '$2b$', or '$2y$' and have a specific length.

    Args:
        hashed_password: Password hash to check

    Returns:
        True if hash is bcrypt format, False otherwise

    Example:
        >>> is_bcrypt_hash("$2b$12$abcdefghijklmnopqrstuvwxyz")
        True
        >>> is_bcrypt_hash("5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8")
        False
    """
    if not hashed_password:
        return False

    # Bcrypt hashes start with $2a$, $2b$, or $2y$ and are 60 characters
    return (
        hashed_password.startswith(('$2a$', '$2b$', '$2y$')) and
        len(hashed_password) == 60
    )


def validate_password_strength(password: str) -> Tuple[bool, Optional[str]]:
    """
    Validate password meets security requirements.

    Requirements:
    - Minimum 8 characters
    - At least one uppercase letter
    - At least one lowercase letter
    - At least one digit
    - At least one symbol

    Args:
        password: Password to validate

    Returns:
        Tuple of (is_valid, error_message)

    Example:
        >>> validate_password_strength("Test123!")
        (True, None)
        >>> validate_password_strength("weak")
        (False, "Password must be at least 8 characters long")
    """
    if not password:
        return False, "Password cannot be empty"

    if len(password) < MIN_PASSWORD_LENGTH:
        return False, f"Password must be at least {MIN_PASSWORD_LENGTH} characters long"

    if REQUIRE_UPPERCASE and not UPPERCASE_PATTERN.search(password):
        return False, "Password must contain at least one uppercase letter (A-Z)"

    if REQUIRE_LOWERCASE and not LOWERCASE_PATTERN.search(password):
        return False, "Password must contain at least one lowercase letter (a-z)"

    if REQUIRE_DIGIT and not DIGIT_PATTERN.search(password):
        return False, "Password must contain at least one digit (0-9)"

    if REQUIRE_SYMBOL and not SYMBOL_PATTERN.search(password):
        return False, "Password must contain at least one symbol (!@#$%^&* etc.)"

    return True, None


def verify_password_with_migration_check(
    password: str,
    stored_hash: str
) -> Tuple[bool, bool]:
    """
    Verify password and check if migration to bcrypt is needed.

    This function supports both bcrypt and legacy SHA-256 hashes.
    Returns whether password is valid and whether migration is needed.

    Args:
        password: Plain text password to verify
        stored_hash: Stored password hash (bcrypt or SHA-256)

    Returns:
        Tuple of (is_valid, needs_migration)
        - is_valid: True if password matches stored hash
        - needs_migration: True if password is using old SHA-256 format

    Example:
        >>> bcrypt_hash = hash_password_bcrypt("password123")
        >>> verify_password_with_migration_check("password123", bcrypt_hash)
        (True, False)
        >>> sha256_hash = hash_password_sha256("password123")
        >>> verify_password_with_migration_check("password123", sha256_hash)
        (True, True)
    """
    if not password or not stored_hash:
        return False, False

    # Check if stored hash is bcrypt format
    if is_bcrypt_hash(stored_hash):
        # Verify using bcrypt
        is_valid = verify_password_bcrypt(password, stored_hash)
        return is_valid, False  # Already using bcrypt, no migration needed
    else:
        # Assume legacy SHA-256 format
        sha256_hash = hash_password_sha256(password)
        is_valid = sha256_hash == stored_hash
        return is_valid, is_valid  # If valid, needs migration to bcrypt


def get_password_requirements_text() -> str:
    """
    Get human-readable password requirements text for display to users.

    Returns:
        String describing password requirements
    """
    requirements = [
        f"At least {MIN_PASSWORD_LENGTH} characters long",
        "At least one uppercase letter (A-Z)",
        "At least one lowercase letter (a-z)",
        "At least one digit (0-9)",
        "At least one symbol (!@#$%^&*()_+-=[]{}etc.)"
    ]

    return "Password must contain:\n- " + "\n- ".join(requirements)


# Example usage and testing
if __name__ == "__main__":
    print("Password Utilities Test")
    print("=" * 50)

    # Test password validation
    test_passwords = [
        ("weak", False),
        ("Weak123", False),
        ("Weak123!", True),
        ("MySecureP@ssw0rd", True),
        ("12345678", False),
        ("UPPERCASE1!", False),
        ("lowercase1!", False),
    ]

    print("\nPassword Validation Tests:")
    for password, expected_valid in test_passwords:
        is_valid, error = validate_password_strength(password)
        status = "✓" if is_valid == expected_valid else "✗"
        print(f"{status} '{password}': {is_valid} - {error or 'Valid'}")

    # Test bcrypt hashing
    print("\n" + "=" * 50)
    print("Bcrypt Hashing Test:")
    test_password = "TestPassword123!"
    hashed = hash_password_bcrypt(test_password)
    print(f"Original: {test_password}")
    print(f"Hashed: {hashed}")
    print(f"Verify correct: {verify_password_bcrypt(test_password, hashed)}")
    print(f"Verify incorrect: {verify_password_bcrypt('wrong', hashed)}")

    # Test migration check
    print("\n" + "=" * 50)
    print("Migration Check Test:")
    sha256_hash = hash_password_sha256(test_password)
    bcrypt_hash = hash_password_bcrypt(test_password)

    valid, needs_migration = verify_password_with_migration_check(test_password, sha256_hash)
    print(f"SHA-256 hash: Valid={valid}, Needs Migration={needs_migration}")

    valid, needs_migration = verify_password_with_migration_check(test_password, bcrypt_hash)
    print(f"Bcrypt hash: Valid={valid}, Needs Migration={needs_migration}")

    print("\n" + "=" * 50)
    print("Password Requirements:")
    print(get_password_requirements_text())
