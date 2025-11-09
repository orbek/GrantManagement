"""
Centralized term definition utilities for STEM PACTS application.

This module provides standardized term (semester) calculations to ensure
consistency across all handlers.

Term Definitions:
- Fall: August 15 (08/15) to December 31 (12/31)
- Spring: January 1 (01/01) to April 30 (04/30)
- Summer: May 1 (05/01) to August 14 (08/14)
"""

import datetime as dt
import logging
import pytz

EST = pytz.timezone('America/New_York')


def get_current_term():
    """
    Determine the current academic term based on today's date in EST timezone.

    Returns:
        str: Current term in format "Season Year" (e.g., "Fall 2024")

    Term boundaries:
    - Fall: August 15 - December 31
    - Spring: January 1 - April 30
    - Summer: May 1 - August 14
    """
    current_date = dt.datetime.now(EST)
    year = current_date.year
    month = current_date.month
    day = current_date.day

    # Fall: August 15 - December 31
    if month >= 9 or (month == 8 and day >= 15):
        return f"Fall {year}"
    # Spring: January 1 - April 30
    elif 1 <= month <= 4:
        return f"Spring {year}"
    # Summer: May 1 - August 14
    else:
        return f"Summer {year}"


def get_term_date_range(term_string):
    """
    Convert a term string (e.g., 'Spring 2024') to a date range.

    Args:
        term_string: String in format "Season Year" (e.g., "Fall 2024", "Spring 2025")

    Returns:
        tuple: (start_date, end_date) as date objects, or (None, None) if invalid

    Term boundaries:
    - Fall: August 15 - December 31
    - Spring: January 1 - April 30
    - Summer: May 1 - August 14
    """
    try:
        # Parse term string (e.g., "Spring 2024", "Fall 2023")
        # Filter out empty strings to handle multiple consecutive spaces
        parts = term_string.strip().split()
        parts = [p for p in parts if p]
        if len(parts) != 2:
            logging.warning(f"Invalid term format: '{term_string}' - expected 'Season Year'")
            return None, None

        season, year_str = parts
        year = int(year_str)

        season_lower = season.lower()

        if season_lower == "spring":
            # Spring: January 1 - April 30
            start_date = dt.date(year, 1, 1)
            end_date = dt.date(year, 4, 30)
        elif season_lower == "summer":
            # Summer: May 1 - August 14
            start_date = dt.date(year, 5, 1)
            end_date = dt.date(year, 8, 14)
        elif season_lower == "fall":
            # Fall: August 15 - December 31
            start_date = dt.date(year, 8, 15)
            end_date = dt.date(year, 12, 31)
        else:
            logging.warning(f"Unknown season: '{season}' - expected Fall, Spring, or Summer")
            return None, None

        return start_date, end_date

    except (ValueError, IndexError) as e:
        logging.error(f"Error parsing term '{term_string}': {e}")
        return None, None


def calculate_term_date(term_string):
    """
    Calculate a representative date for a given term.
    This is useful for term comparisons and sorting.

    Args:
        term_string: String in format "Season Year" (e.g., "Fall 2024", "Spring 2025")

    Returns:
        date: A representative date for the term (the start date)

    Raises:
        ValueError: If the term string is invalid

    Term representative dates:
    - Fall: August 15 of the year
    - Spring: January 1 of the year
    - Summer: May 1 of the year
    """
    start_date, end_date = get_term_date_range(term_string)

    if start_date is None:
        raise ValueError(f"Invalid term format: {term_string}")

    return start_date


def get_term_for_date(date_obj):
    """
    Determine which academic term a given date falls into.

    Args:
        date_obj: A date or datetime object

    Returns:
        str: Term string in format "Season Year" (e.g., "Fall 2024")

    Term boundaries:
    - Fall: August 15 - December 31
    - Spring: January 1 - April 30
    - Summer: May 1 - August 14
    """
    if isinstance(date_obj, dt.datetime):
        date_obj = date_obj.date()

    year = date_obj.year
    month = date_obj.month
    day = date_obj.day

    # Fall: August 15 - December 31
    if month >= 9 or (month == 8 and day >= 15):
        return f"Fall {year}"
    # Spring: January 1 - April 30
    elif 1 <= month <= 4:
        return f"Spring {year}"
    # Summer: May 1 - August 14
    else:
        return f"Summer {year}"
