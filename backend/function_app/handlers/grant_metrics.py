"""
Grant Objectives Metrics Handler
Calculates KPIs for all 5 grant objectives based on grant year periods (Oct 1 - Sept 30)
"""

import pyodbc
import logging
import json
import azure.functions as func
from datetime import datetime, date
from typing import Dict, Any, Optional


def get_grant_year_dates(grant_year: int) -> tuple[date, date]:
    """
    Get start and end dates for a given grant year.
    Grant years run from October 1 to September 30.

    Args:
        grant_year: 1-5 (Year 1: 2021-2022, Year 2: 2022-2023, etc.)

    Returns:
        Tuple of (start_date, end_date)
    """
    base_year = 2021
    start_year = base_year + (grant_year - 1)
    end_year = start_year + 1

    start_date = date(start_year, 10, 1)
    end_date = date(end_year, 9, 30)

    return start_date, end_date


def get_academic_year_dates(grant_year: int) -> tuple[date, date]:
    """
    Get academic year dates (August 1 - July 31) for a given grant year.
    Used for Shark PALS and Undergraduate Research which follow academic year cycles.

    Args:
        grant_year: 1-5 (Year 1: Aug 2021 - Jul 2022, Year 2: Aug 2022 - Jul 2023, etc.)

    Returns:
        Tuple of (start_date, end_date)
    """
    base_year = 2021
    start_year = base_year + (grant_year - 1)
    end_year = start_year + 1

    start_date = date(start_year, 8, 1)
    end_date = date(end_year, 7, 31)

    return start_date, end_date


def get_current_grant_year() -> int:
    """
    Determine the current grant year based on today's date.

    Returns:
        Current grant year (1-5)
    """
    today = datetime.now().date()

    # Year 1: Oct 1, 2021 - Sept 30, 2022
    # Year 2: Oct 1, 2022 - Sept 30, 2023
    # Year 3: Oct 1, 2023 - Sept 30, 2024
    # Year 4: Oct 1, 2024 - Sept 30, 2025
    # Year 5: Oct 1, 2025 - Sept 30, 2026

    if today < date(2021, 10, 1):
        return 1
    elif today < date(2022, 10, 1):
        return 1
    elif today < date(2023, 10, 1):
        return 2
    elif today < date(2024, 10, 1):
        return 3
    elif today < date(2025, 10, 1):
        return 4
    else:
        return 5


def calculate_objective1_metrics(conn: pyodbc.Connection, grant_year: int) -> Dict[str, Any]:
    """
    Objective 1: Enrollment in STEM Programs

    KPIs:
    - High School Outreach: 250 students yearly (events type 'outreach')
    - Meta Major Orientations: 500 students yearly (events type 'orientation')
    - Overall STEM Enrollment: 5% increase (external data - not calculated)
    """
    start_date, end_date = get_grant_year_dates(grant_year)
    cursor = conn.cursor()

    try:
        # High School Outreach Events (EventTypeID = 4)
        # Count all attendance records (not just distinct students)
        cursor.execute("""
            SELECT COUNT(*) as student_count
            FROM Event_Attendance ea
            INNER JOIN Events e ON ea.EventID = e.Event_ID
            WHERE e.EventTypeID = 4
            AND e.Date BETWEEN ? AND ?
        """, start_date, end_date)

        outreach_result = cursor.fetchone()
        high_school_outreach = outreach_result.student_count if outreach_result else 0

        # Meta Major Orientations (EventTypeID = 1)
        # Count all attendance records (not just distinct students)
        cursor.execute("""
            SELECT COUNT(*) as student_count
            FROM Event_Attendance ea
            INNER JOIN Events e ON ea.EventID = e.Event_ID
            WHERE e.EventTypeID = 1
            AND e.Date BETWEEN ? AND ?
        """, start_date, end_date)

        orientation_result = cursor.fetchone()
        meta_major_orientations = orientation_result.student_count if orientation_result else 0

        return {
            'objective': 'Enrollment in STEM Programs',
            'metrics': {
                'high_school_outreach': {
                    'actual': high_school_outreach,
                    'target': 250,
                    'percentage': round((high_school_outreach / 250) * 100, 2) if high_school_outreach else 0,
                    'status': 'exceeded' if high_school_outreach >= 250 else 'below_target'
                },
                'orientations': {
                    'actual': meta_major_orientations,
                    'target': 500,
                    'percentage': round((meta_major_orientations / 500) * 100, 2) if meta_major_orientations else 0,
                    'status': 'exceeded' if meta_major_orientations >= 500 else 'below_target'
                },
                'overall_stem_enrollment': {
                    'note': 'External data - not tracked in system',
                    'target': '5% increase'
                }
            }
        }
    finally:
        cursor.close()


def calculate_objective2_metrics(conn: pyodbc.Connection, grant_year: int) -> Dict[str, Any]:
    """
    Objective 2: Student Retention

    KPIs:
    - Summer Bridge Program: 40 students per year
    - Community of Interest (COI): 500 students yearly
    - STEM Activities Engagement: 10 activities/events
    - Retention Rate: 70% target (from cohort)
    """
    start_date, end_date = get_grant_year_dates(grant_year)
    cursor = conn.cursor()

    try:
        # Summer Bridge Program
        cursor.execute("""
            SELECT COUNT(DISTINCT StudentID) as student_count
            FROM Summer_Bridge_Program
            WHERE GrantYear = ? AND IsActive = 1
        """, grant_year)

        summer_bridge_result = cursor.fetchone()
        summer_bridge = summer_bridge_result.student_count if summer_bridge_result else 0

        # Community of Interest (COI) Impact
        # Filter by campaign date instead of grant year (grant year is auto-calculated from date)
        cursor.execute("""
            SELECT COALESCE(SUM(CampaignSize), 0) as total_students
            FROM Awareness_Campaigns
            WHERE CampaignDate BETWEEN ? AND ?
            AND IsActive = 1
        """, start_date, end_date)

        coi_result = cursor.fetchone()
        coi_impact = coi_result.total_students if coi_result else 0

        # STEM Activities/Events
        cursor.execute("""
            SELECT COUNT(DISTINCT e.Event_ID) as event_count
            FROM Events e
            INNER JOIN dim_eventstype et ON e.EventTypeID = et.EventTypeID
            WHERE et.EventTypeName LIKE '%STEM%'
            AND e.Date BETWEEN ? AND ?
        """, start_date, end_date)

        stem_activities_result = cursor.fetchone()
        stem_activities = stem_activities_result.event_count if stem_activities_result else 0

        # Retention Rate (from cohort analysis)
        cursor.execute("""
            SELECT
                COUNT(DISTINCT StudentID) as total_students,
                SUM(CASE WHEN EnrollmentStatus = 'Retained' THEN 1 ELSE 0 END) as retained_students
            FROM Cohort_Analysis_Results
            WHERE FirstParticipationDate BETWEEN ? AND ?
        """, start_date, end_date)

        retention_result = cursor.fetchone()
        total_students = retention_result.total_students if retention_result and retention_result.total_students else 0
        retained_students = retention_result.retained_students if retention_result and retention_result.retained_students else 0
        retention_rate = round((retained_students / total_students) * 100, 2) if total_students > 0 else 0

        return {
            'objective': 'Student Retention',
            'metrics': {
                'summer_bridge': {
                    'actual': summer_bridge,
                    'target': 40,
                    'percentage': round((summer_bridge / 40) * 100, 2) if summer_bridge else 0,
                    'status': 'exceeded' if summer_bridge >= 40 else 'below_target'
                },
                'coi_awareness': {
                    'actual': coi_impact,
                    'target': 500,
                    'percentage': round((coi_impact / 500) * 100, 2) if coi_impact else 0,
                    'status': 'exceeded' if coi_impact >= 500 else 'below_target'
                },
                'stem_activities': {
                    'actual': stem_activities,
                    'target': 10,
                    'percentage': round((stem_activities / 10) * 100, 2) if stem_activities else 0,
                    'status': 'exceeded' if stem_activities >= 10 else 'below_target'
                },
                'retention_rate': {
                    'actual': retention_rate,
                    'target': 70,
                    'total_students': total_students,
                    'retained_students': retained_students,
                    'status': 'exceeded' if retention_rate >= 70 else 'below_target'
                }
            }
        }
    finally:
        cursor.close()


def calculate_objective3_metrics(conn: pyodbc.Connection, grant_year: int) -> Dict[str, Any]:
    """
    Objective 3: STEM Center Satisfaction

    KPIs:
    - STEM Center Creation: 1 center (manual tracking)
    - SHARK PALs Program: 75 students (academic year: Aug 1 - Jul 31)
    - Tutoring Services: 300 students (fiscal year: Oct 1 - Sep 30)
    - Satisfaction: 80% target (from feedback)
    """
    start_date, end_date = get_grant_year_dates(grant_year)
    academic_start, academic_end = get_academic_year_dates(grant_year)
    cursor = conn.cursor()

    try:
        # SHARK PALs (follows academic year cycle)
        cursor.execute("""
            SELECT COUNT(DISTINCT EMPLID) as student_count
            FROM SharkPALS
            WHERE DateAssigned BETWEEN ? AND ?
        """, academic_start, academic_end)

        shark_pals_result = cursor.fetchone()
        shark_pals = shark_pals_result.student_count if shark_pals_result else 0

        # Tutoring Services
        cursor.execute("""
            SELECT COUNT(DISTINCT StudentID) as student_count
            FROM Tutoring_Interactions
            WHERE CAST(LogTime AS DATE) BETWEEN ? AND ?
        """, start_date, end_date)

        tutoring_result = cursor.fetchone()
        tutoring_services = tutoring_result.student_count if tutoring_result else 0

        # Satisfaction Rate (from REEFS feedback)
        # Score scale: 1=poor, 2=average, 3=good, 4=excellent
        # Satisfaction = percentage of responses with score >= 3 (good/excellent)
        cursor.execute("""
            SELECT
                COUNT(CASE WHEN score >= 3 THEN 1 END) as satisfied_count,
                COUNT(*) as total_responses,
                AVG(CAST(score as FLOAT)) as avg_score
            FROM StemFeedback
            WHERE CAST(ts_utc AS DATE) BETWEEN ? AND ?
        """, start_date, end_date)

        satisfaction_result = cursor.fetchone()
        satisfied_count = satisfaction_result.satisfied_count if satisfaction_result and satisfaction_result.satisfied_count else 0
        total_responses = satisfaction_result.total_responses if satisfaction_result else 0
        avg_score = satisfaction_result.avg_score if satisfaction_result and satisfaction_result.avg_score else 0

        # Calculate satisfaction percentage (score >= 3 = satisfied)
        satisfaction_percentage = round((satisfied_count / total_responses) * 100, 2) if total_responses > 0 else 0

        # REEFS Center Attendance (unique student visits)
        cursor.execute("""
            SELECT COUNT(DISTINCT StudentID) as unique_visitors
            FROM REEFS_Attendance
            WHERE CAST(LogTime AS DATE) BETWEEN ? AND ?
        """, start_date, end_date)

        reefs_result = cursor.fetchone()
        reefs_visitors = reefs_result.unique_visitors if reefs_result else 0

        return {
            'objective': 'STEM Center Satisfaction',
            'metrics': {
                'shark_pals': {
                    'actual': shark_pals,
                    'target': 75,
                    'percentage': round((shark_pals / 75) * 100, 2) if shark_pals else 0,
                    'status': 'exceeded' if shark_pals >= 75 else 'below_target'
                },
                'tutoring_services': {
                    'actual': tutoring_services,
                    'target': 300,
                    'percentage': round((tutoring_services / 300) * 100, 2) if tutoring_services else 0,
                    'status': 'exceeded' if tutoring_services >= 300 else 'below_target'
                },
                'stem_center_satisfaction': {
                    'actual': satisfaction_percentage,
                    'target': 80,
                    'percentage': satisfaction_percentage,
                    'satisfied_count': satisfied_count,
                    'total_responses': total_responses,
                    'avg_score': round(avg_score, 2),
                    'status': 'on_track' if satisfaction_percentage >= 80 else 'below_target',
                    'note': f'{satisfied_count} of {total_responses} responses rated good/excellent'
                },
                'reefs_attendance': {
                    'actual': reefs_visitors,
                    'target': 500,
                    'percentage': round((reefs_visitors / 500) * 100, 2) if reefs_visitors else 0,
                    'status': 'on_track' if reefs_visitors >= 500 else 'below_target',
                    'note': 'Unique student visitors to REEFS Center'
                }
            }
        }
    finally:
        cursor.close()


def calculate_objective4_metrics(conn: pyodbc.Connection, grant_year: int) -> Dict[str, Any]:
    """
    Objective 4: Graduation Rates

    KPIs:
    - Career/Transfer Advising: 500 students yearly
    - Articulation Agreements: 100 students transferring
    - Graduation Rate: 70% target
    """
    start_date, end_date = get_grant_year_dates(grant_year)
    cursor = conn.cursor()

    try:
        # Career/Transfer Advising
        cursor.execute("""
            SELECT COUNT(DISTINCT StudentID) as student_count
            FROM Student_Advisor_Interactions
            WHERE InteractionDate BETWEEN ? AND ?
        """, start_date, end_date)

        advising_result = cursor.fetchone()
        advising_students = advising_result.student_count if advising_result else 0

        # Articulation Agreements (Transferring Students)
        cursor.execute("""
            SELECT COUNT(DISTINCT StudentID) as transfer_count
            FROM Cohort_Analysis_Results
            WHERE TransferStatus = 'Transferred'
            AND FirstParticipationDate BETWEEN ? AND ?
        """, start_date, end_date)

        transfer_result = cursor.fetchone()
        transfer_students = transfer_result.transfer_count if transfer_result else 0

        # Graduation Rate
        cursor.execute("""
            SELECT
                COUNT(DISTINCT StudentID) as total_students,
                SUM(CASE WHEN GraduationStatus = 'Graduated' THEN 1 ELSE 0 END) as graduated_students
            FROM Cohort_Analysis_Results
            WHERE FirstParticipationDate BETWEEN ? AND ?
        """, start_date, end_date)

        graduation_result = cursor.fetchone()
        total_students = graduation_result.total_students if graduation_result and graduation_result.total_students else 0
        graduated_students = graduation_result.graduated_students if graduation_result and graduation_result.graduated_students else 0
        graduation_rate = round((graduated_students / total_students) * 100, 2) if total_students > 0 else 0

        return {
            'objective': 'Graduation Rates',
            'metrics': {
                'advising': {
                    'actual': advising_students,
                    'target': 500,
                    'percentage': round((advising_students / 500) * 100, 2) if advising_students else 0,
                    'status': 'exceeded' if advising_students >= 500 else 'below_target'
                },
                'transfer_students': {
                    'actual': transfer_students,
                    'target': 100,
                    'percentage': round((transfer_students / 100) * 100, 2) if transfer_students else 0,
                    'status': 'exceeded' if transfer_students >= 100 else 'met' if transfer_students == 100 else 'below_target'
                },
                'graduation_rate': {
                    'actual': graduation_rate,
                    'target': 70,
                    'total_students': total_students,
                    'graduated_students': graduated_students,
                    'status': 'exceeded' if graduation_rate >= 70 else 'below_target',
                    'note': 'Mid-grant measurement' if grant_year <= 3 else None
                }
            }
        }
    finally:
        cursor.close()


def calculate_objective5_metrics(conn: pyodbc.Connection, grant_year: int) -> Dict[str, Any]:
    """
    Objective 5: STEM Education Continuation

    KPIs:
    - Undergraduate Research: 20 students per summer (academic year: Aug 1 - Jul 31)
    - Research/Internship Experiences: 60 students impacted
    - Transfer to 4-year Institution: 80% target (fiscal year: Oct 1 - Sep 30)
    """
    start_date, end_date = get_grant_year_dates(grant_year)
    academic_start, academic_end = get_academic_year_dates(grant_year)
    cursor = conn.cursor()

    try:
        # Import term utils for handling NULL DateAssigned
        from ..utils.term_utils import get_term_date_range

        # Undergraduate Research (follows academic year cycle)
        # First, count records with DateAssigned in range
        cursor.execute("""
            SELECT COUNT(DISTINCT StudentID) as student_count
            FROM Undergraduate_Research
            WHERE DateAssigned IS NOT NULL
            AND DateAssigned BETWEEN ? AND ?
        """, academic_start, academic_end)

        undergrad_research_result = cursor.fetchone()
        count_with_date = undergrad_research_result.student_count if undergrad_research_result else 0

        # Then, get records with NULL DateAssigned and check if term overlaps
        cursor.execute("""
            SELECT DISTINCT StudentID, Term
            FROM Undergraduate_Research
            WHERE DateAssigned IS NULL AND Term IS NOT NULL
        """)

        rows = cursor.fetchall()
        counted_students = set()  # Track unique students counted by term

        for row in rows:
            student_id = row[0]
            term = row[1]
            if term and student_id:
                term_start, term_end = get_term_date_range(term)
                if term_start and term_end:
                    # Check if term date range overlaps with academic year range
                    if term_start <= academic_end and term_end >= academic_start:
                        counted_students.add(student_id)

        # Combine counts (students with dates + unique students from terms)
        undergrad_research = count_with_date + len(counted_students)

        # Research/Internship Experiences (assuming same as undergrad research for now)
        research_internship = undergrad_research

        # Transfer to 4-year continuing STEM
        cursor.execute("""
            SELECT
                COUNT(DISTINCT StudentID) as total_transferred,
                SUM(CASE WHEN Field = 'STEM' OR Pathway LIKE '%STEM%' THEN 1 ELSE 0 END) as stem_transfers
            FROM Cohort_Analysis_Results
            WHERE TransferStatus = 'Transferred'
            AND FirstParticipationDate BETWEEN ? AND ?
        """, start_date, end_date)

        transfer_result = cursor.fetchone()
        total_transferred = transfer_result.total_transferred if transfer_result and transfer_result.total_transferred else 0
        stem_transfers = transfer_result.stem_transfers if transfer_result and transfer_result.stem_transfers else 0
        stem_continuation_rate = round((stem_transfers / total_transferred) * 100, 2) if total_transferred > 0 else 0

        return {
            'objective': 'STEM Education Continuation',
            'metrics': {
                'undergrad_research': {
                    'actual': undergrad_research,
                    'target': 20,
                    'percentage': round((undergrad_research / 20) * 100, 2) if undergrad_research else 0,
                    'status': 'exceeded' if undergrad_research >= 20 else 'below_target'
                },
                'research_internship': {
                    'actual': research_internship,
                    'target': 60,
                    'percentage': round((research_internship / 60) * 100, 2) if research_internship else 0,
                    'status': 'exceeded' if research_internship >= 60 else 'below_target'
                },
                'stem_continuation': {
                    'actual': stem_continuation_rate,
                    'target': 80,
                    'total_transferred': total_transferred,
                    'stem_transfers': stem_transfers,
                    'status': 'exceeded' if stem_continuation_rate >= 80 else 'below_target'
                }
            }
        }
    finally:
        cursor.close()


def calculate_overall_progress(objectives: list[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Calculate overall grant progress based on all objectives.

    Returns percentage complete and status summary.
    """
    total_metrics = 0
    metrics_on_track = 0

    for objective in objectives:
        metrics = objective.get('metrics', {})
        for metric_name, metric_data in metrics.items():
            if isinstance(metric_data, dict) and 'status' in metric_data:
                total_metrics += 1
                if metric_data['status'] in ['exceeded', 'met']:
                    metrics_on_track += 1

    overall_percentage = round((metrics_on_track / total_metrics) * 100, 2) if total_metrics > 0 else 0

    return {
        'overall_percentage': overall_percentage,
        'metrics_on_track': metrics_on_track,
        'total_metrics': total_metrics,
        'status': 'excellent' if overall_percentage >= 80 else 'good' if overall_percentage >= 60 else 'needs_attention'
    }


# Azure Functions Handler Functions (matching expected signature: payload, cursor, conn)

def get_current_grant_year_handler(payload, cursor, conn):
    """Handler for getting current grant year - matches Azure Functions signature."""
    try:
        current_year = get_current_grant_year()
        response = {
            'status': 'success',
            'current_grant_year': current_year,
            'year_dates': {
                'start': get_grant_year_dates(current_year)[0].isoformat(),
                'end': get_grant_year_dates(current_year)[1].isoformat()
            }
        }
        return func.HttpResponse(
            json.dumps(response),
            mimetype="application/json",
            status_code=200
        )
    except Exception as e:
        logging.error(f"Error getting current grant year: {str(e)}")
        return func.HttpResponse(
            json.dumps({'status': 'error', 'message': str(e)}),
            mimetype="application/json",
            status_code=500
        )


def get_grant_metrics(payload, cursor, conn):
    """Handler for getting grant metrics for a specific year - matches Azure Functions signature."""
    try:
        grant_year = payload.get('grant_year', get_current_grant_year())

        objective1 = calculate_objective1_metrics(conn, grant_year)
        objective2 = calculate_objective2_metrics(conn, grant_year)
        objective3 = calculate_objective3_metrics(conn, grant_year)
        objective4 = calculate_objective4_metrics(conn, grant_year)
        objective5 = calculate_objective5_metrics(conn, grant_year)

        objectives = [objective1, objective2, objective3, objective4, objective5]
        overall = calculate_overall_progress(objectives)

        start_date, end_date = get_grant_year_dates(grant_year)

        response = {
            'status': 'success',
            'grant_year': grant_year,
            'period': {
                'start': start_date.isoformat(),
                'end': end_date.isoformat()
            },
            'objectives': objectives,
            'overall_progress': overall
        }

        return func.HttpResponse(
            json.dumps(response),
            mimetype="application/json",
            status_code=200
        )
    except Exception as e:
        logging.error(f"Error getting grant metrics: {str(e)}")
        return func.HttpResponse(
            json.dumps({'status': 'error', 'message': str(e)}),
            mimetype="application/json",
            status_code=500
        )


def get_all_grant_years_metrics(payload, cursor, conn):
    """Handler for getting metrics for all grant years - matches Azure Functions signature."""
    try:
        all_years_data = []

        for year in range(1, 6):  # Years 1-5
            try:
                objective1 = calculate_objective1_metrics(conn, year)
                objective2 = calculate_objective2_metrics(conn, year)
                objective3 = calculate_objective3_metrics(conn, year)
                objective4 = calculate_objective4_metrics(conn, year)
                objective5 = calculate_objective5_metrics(conn, year)

                objectives = [objective1, objective2, objective3, objective4, objective5]
                overall = calculate_overall_progress(objectives)

                start_date, end_date = get_grant_year_dates(year)

                all_years_data.append({
                    'grant_year': year,
                    'period': {
                        'start': start_date.isoformat(),
                        'end': end_date.isoformat()
                    },
                    'objectives': objectives,
                    'overall_progress': overall
                })
            except Exception as e:
                logging.error(f"Error calculating metrics for year {year}: {str(e)}")
                continue

        response = {
            'status': 'success',
            'years': all_years_data,
            'current_year': get_current_grant_year()
        }

        return func.HttpResponse(
            json.dumps(response),
            mimetype="application/json",
            status_code=200
        )
    except Exception as e:
        logging.error(f"Error getting all grant years metrics: {str(e)}")
        return func.HttpResponse(
            json.dumps({'status': 'error', 'message': str(e)}),
            mimetype="application/json",
            status_code=500
        )


def get_metric_drill_down(payload, cursor, conn):
    """
    Get detailed student list for a specific metric.

    Payload:
        - metric_name: Name of the metric (e.g., 'high_school_outreach', 'shark_pals')
        - grant_year: Grant year (1-5) or 'current'
        - start_date: Optional custom start date (YYYY-MM-DD)
        - end_date: Optional custom end date (YYYY-MM-DD)

    Returns:
        JSON response with student list and metadata
    """
    try:
        metric_name = payload.get('metric_name')
        grant_year = payload.get('grant_year', 'current')
        custom_start = payload.get('start_date')
        custom_end = payload.get('end_date')

        if not metric_name:
            return func.HttpResponse(
                json.dumps({'status': 'error', 'message': 'metric_name is required'}),
                mimetype="application/json",
                status_code=400
            )

        # Determine date range
        if custom_start and custom_end:
            start_date = datetime.strptime(custom_start, '%Y-%m-%d').date()
            end_date = datetime.strptime(custom_end, '%Y-%m-%d').date()
        else:
            if grant_year == 'current':
                grant_year = get_current_grant_year()
            else:
                grant_year = int(grant_year)

            # Some metrics use academic year, others use grant year
            if metric_name in ['shark_pals', 'undergraduate_research', 'undergrad_research']:
                start_date, end_date = get_academic_year_dates(grant_year)
            else:
                start_date, end_date = get_grant_year_dates(grant_year)

        students = []

        # Query based on metric name
        if metric_name == 'high_school_outreach':
            cursor.execute("""
                SELECT
                    ea.StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    e.Date as ParticipationDate,
                    e.Title as Activity,
                    'High School Outreach' as Program
                FROM Event_Attendance ea
                LEFT JOIN Events e ON ea.EventID = e.Event_ID
                LEFT JOIN Students_Demographics sd ON ea.StudentID = sd.EMPLID
                WHERE e.Date BETWEEN ? AND ?
                AND e.EventTypeID = 4
                ORDER BY e.Date DESC
            """, start_date, end_date)

        elif metric_name == 'meta_major_orientations' or metric_name == 'orientations':
            cursor.execute("""
                SELECT
                    ea.StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    e.Date as ParticipationDate,
                    e.Title as Activity,
                    'Meta Major Orientation' as Program
                FROM Event_Attendance ea
                LEFT JOIN Events e ON ea.EventID = e.Event_ID
                LEFT JOIN Students_Demographics sd ON ea.StudentID = sd.EMPLID
                WHERE e.Date BETWEEN ? AND ?
                AND e.EventTypeID = 2
                ORDER BY e.Date DESC
            """, start_date, end_date)

        elif metric_name == 'summer_bridge_program' or metric_name == 'summer_bridge':
            cursor.execute("""
                SELECT
                    sb.StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    sb.Year as ParticipationYear,
                    CONCAT('Summer Bridge ', sb.Year) as Activity,
                    'Summer Bridge Program' as Program
                FROM Summer_Bridge_Program sb
                LEFT JOIN Students_Demographics sd ON sb.StudentID = sd.EMPLID
                WHERE sb.Year BETWEEN YEAR(?) AND YEAR(?)
                AND sb.IsActive = 1
                ORDER BY sb.Year DESC, sb.StudentID
            """, start_date, end_date)

        elif metric_name == 'community_of_interest':
            cursor.execute("""
                SELECT DISTINCT
                    ea.StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    ea.AttendanceDate as ParticipationDate,
                    e.title as Activity,
                    'Community of Interest Event' as Program
                FROM Event_Attendance ea
                JOIN Events e ON ea.EventID = e.EventID
                JOIN Event_Type et ON e.event_type = et.EventTypeID
                LEFT JOIN Students_Demographics sd ON ea.StudentID = sd.EMPLID
                WHERE ea.AttendanceDate BETWEEN ? AND ?
                AND et.TypeName LIKE '%COI%'
                ORDER BY ea.AttendanceDate DESC
            """, start_date, end_date)

        elif metric_name == 'stem_activities':
            cursor.execute("""
                SELECT DISTINCT
                    ea.StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    ea.AttendanceDate as ParticipationDate,
                    e.title as Activity,
                    'STEM Activity' as Program
                FROM Event_Attendance ea
                JOIN Events e ON ea.EventID = e.EventID
                JOIN Event_Type et ON e.event_type = et.EventTypeID
                LEFT JOIN Students_Demographics sd ON ea.StudentID = sd.EMPLID
                WHERE ea.AttendanceDate BETWEEN ? AND ?
                AND et.TypeName LIKE '%STEM%'
                ORDER BY ea.AttendanceDate DESC
            """, start_date, end_date)

        elif metric_name == 'shark_pals':
            cursor.execute("""
                SELECT DISTINCT
                    sp.EMPLID as StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    sp.DateAssigned as ParticipationDate,
                    sp.Term,
                    'Shark PALS Program' as Program
                FROM SharkPALS sp
                LEFT JOIN Students_Demographics sd ON sp.EMPLID = sd.EMPLID
                WHERE sp.DateAssigned BETWEEN ? AND ?
                ORDER BY sp.DateAssigned DESC
            """, start_date, end_date)

        elif metric_name == 'tutoring_services':
            cursor.execute("""
                SELECT DISTINCT
                    ti.StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    MIN(ti.LogTime) as FirstSession,
                    COUNT(*) as SessionCount,
                    'Tutoring Services' as Program
                FROM Tutoring_Interactions ti
                LEFT JOIN Students_Demographics sd ON ti.StudentID = sd.EMPLID
                WHERE ti.LogTime BETWEEN ? AND ?
                GROUP BY ti.StudentID, sd.STUDENT_NAME, sd.STUDENT_CAMP_EMAIL
                ORDER BY MIN(ti.LogTime) DESC
            """, start_date, end_date)

        elif metric_name == 'reefs_attendance':
            cursor.execute("""
                SELECT DISTINCT
                    ra.StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    COUNT(DISTINCT CAST(ra.LogTime AS DATE)) as VisitCount,
                    MIN(CAST(ra.LogTime AS DATE)) as FirstVisit,
                    MAX(CAST(ra.LogTime AS DATE)) as LastVisit,
                    'REEFS Attendance' as Program
                FROM REEFS_Attendance ra
                LEFT JOIN Students_Demographics sd ON ra.StudentID = sd.EMPLID
                WHERE ra.LogTime BETWEEN ? AND ?
                GROUP BY ra.StudentID, sd.STUDENT_NAME, sd.STUDENT_CAMP_EMAIL
                HAVING COUNT(DISTINCT CAST(ra.LogTime AS DATE)) >= 5
                ORDER BY COUNT(DISTINCT CAST(ra.LogTime AS DATE)) DESC
            """, start_date, end_date)

        elif metric_name == 'undergraduate_research' or metric_name == 'undergrad_research':
            # First get students with DateAssigned
            cursor.execute("""
                SELECT DISTINCT
                    ur.StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    ur.DateAssigned as ParticipationDate,
                    ur.Term,
                    'Undergraduate Research' as Program
                FROM Undergraduate_Research ur
                LEFT JOIN Students_Demographics sd ON ur.StudentID = sd.EMPLID
                WHERE ur.DateAssigned IS NOT NULL
                AND ur.DateAssigned BETWEEN ? AND ?
                ORDER BY ur.DateAssigned DESC
            """, start_date, end_date)

            # Also get students with NULL DateAssigned but valid terms
            rows_with_dates = cursor.fetchall()

            cursor.execute("""
                SELECT DISTINCT
                    ur.StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    ur.Term,
                    'Undergraduate Research' as Program
                FROM Undergraduate_Research ur
                LEFT JOIN Students_Demographics sd ON ur.StudentID = sd.EMPLID
                WHERE ur.DateAssigned IS NULL
                AND ur.Term IS NOT NULL
            """)

            rows_with_terms = cursor.fetchall()

            # Combine results
            from ..utils.term_utils import get_term_date_range

            # Process date-based records
            for row in rows_with_dates:
                students.append({
                    'student_id': row[0],
                    'first_name': row[1],
                    'last_name': row[2],
                    'email': row[3],
                    'participation_date': row[4].isoformat() if row[4] else None,
                    'term': row[5],
                    'program': row[6]
                })

            # Process term-based records
            counted_ids = {row[0] for row in rows_with_dates}
            for row in rows_with_terms:
                student_id = row[0]
                term = row[4]

                if student_id in counted_ids:
                    continue

                if term:
                    term_start, term_end = get_term_date_range(term)
                    if term_start and term_end:
                        if term_start <= end_date and term_end >= start_date:
                            students.append({
                                'student_id': student_id,
                                'first_name': row[1],
                                'last_name': row[2],
                                'email': row[3],
                                'participation_date': None,
                                'term': term,
                                'program': row[5]
                            })
                            counted_ids.add(student_id)

        elif metric_name == 'advising' or metric_name == 'career_transfer_advising':
            cursor.execute("""
                SELECT DISTINCT
                    sai.StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    sai.InteractionDate as ParticipationDate,
                    sai.Services as Activity,
                    'Advisement Services' as Program
                FROM Student_Advisor_Interactions sai
                LEFT JOIN Students_Demographics sd ON sai.StudentID = sd.EMPLID
                WHERE sai.InteractionDate BETWEEN ? AND ?
                ORDER BY sai.InteractionDate DESC
            """, start_date, end_date)

        elif metric_name == 'transfer_students' or metric_name == 'articulation_agreements':
            cursor.execute("""
                SELECT DISTINCT
                    nsc.EMPLID as StudentID,
                    sd.STUDENT_NAME as FullName,
                    NULL as FirstName,
                    NULL as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    nsc.degr_confer_dt as GraduationDate,
                    nsc.INSTITUTION_NAME as TransferInstitution,
                    nsc.TRANSFER_Major as TransferMajor,
                    'Transfer Student' as Program
                FROM NSC nsc
                LEFT JOIN Students_Demographics sd ON nsc.EMPLID = sd.EMPLID
                WHERE nsc.DID_TRANSFER = 'YES'
                AND nsc.degr_confer_dt BETWEEN ? AND ?
                ORDER BY nsc.degr_confer_dt DESC
            """, start_date, end_date)

        elif metric_name == 'graduation_rate':
            cursor.execute("""
                SELECT DISTINCT
                    gs.EMPLID as StudentID,
                    sd.STUDENT_NAME as FullName,
                    NULL as FirstName,
                    NULL as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    gs.Confer_Dt as GraduationDate,
                    gs.Degree,
                    gs.Diploma_Description as Activity,
                    'Graduate' as Program
                FROM graduated_student_list gs
                LEFT JOIN Students_Demographics sd ON gs.EMPLID = sd.EMPLID
                WHERE gs.Confer_Dt BETWEEN ? AND ?
                ORDER BY gs.Confer_Dt DESC
            """, start_date, end_date)

        elif metric_name == 'retention_rate':
            # Retention rate is calculated, not a student list
            response = {
                'status': 'success',
                'metric_name': metric_name,
                'date_range': {
                    'start': start_date.isoformat(),
                    'end': end_date.isoformat()
                },
                'students': [],
                'total_count': 0,
                'note': 'Retention rate is a calculated percentage metric. Individual student data not available for drill-down.'
            }
            return func.HttpResponse(
                json.dumps(response),
                mimetype="application/json",
                status_code=200
            )

        elif metric_name == 'research_internship':
            # Same as undergrad_research for now
            metric_name = 'undergrad_research'
            cursor.execute("""
                SELECT DISTINCT
                    ur.StudentID,
                    SUBSTRING(sd.STUDENT_NAME, 1, CHARINDEX(' ', sd.STUDENT_NAME + ' ') - 1) as FirstName,
                    SUBSTRING(sd.STUDENT_NAME, CHARINDEX(' ', sd.STUDENT_NAME + ' ') + 1, LEN(sd.STUDENT_NAME)) as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    ur.DateAssigned as ParticipationDate,
                    ur.Term,
                    'Research/Internship' as Program
                FROM Undergraduate_Research ur
                LEFT JOIN Students_Demographics sd ON ur.StudentID = sd.EMPLID
                WHERE ur.DateAssigned IS NOT NULL
                AND ur.DateAssigned BETWEEN ? AND ?
                ORDER BY ur.DateAssigned DESC
            """, start_date, end_date)

        elif metric_name == 'stem_continuation':
            # STEM continuation rate - this is also calculated from NSC data
            cursor.execute("""
                SELECT DISTINCT
                    nsc.EMPLID as StudentID,
                    sd.STUDENT_NAME as FullName,
                    NULL as FirstName,
                    NULL as LastName,
                    sd.STUDENT_CAMP_EMAIL as Email,
                    nsc.degr_confer_dt as GraduationDate,
                    nsc.INSTITUTION_NAME as Institution,
                    nsc.TRANSFER_Major as Major,
                    'STEM Continuation' as Program
                FROM NSC nsc
                LEFT JOIN Students_Demographics sd ON nsc.EMPLID = sd.EMPLID
                WHERE (nsc.Field = 'STEM' OR nsc.Pathway LIKE '%STEM%')
                AND nsc.degr_confer_dt BETWEEN ? AND ?
                ORDER BY nsc.degr_confer_dt DESC
            """, start_date, end_date)

        elif metric_name == 'coi_awareness':
            cursor.execute("""
                SELECT
                    ac.CampaignDate,
                    ac.Description,
                    ac.CampaignSize as StudentsReached,
                    ac.Method,
                    ac.Notes
                FROM Awareness_Campaigns ac
                WHERE ac.CampaignDate BETWEEN ? AND ?
                AND ac.IsActive = 1
                ORDER BY ac.CampaignDate DESC
            """, start_date, end_date)

            # For awareness campaigns, return campaign details instead of student lists
            rows = cursor.fetchall()
            campaigns = []
            for row in rows:
                campaigns.append({
                    'campaign_date': row[0].isoformat() if row[0] else None,
                    'description': row[1],
                    'students_reached': row[2],
                    'method': row[3],
                    'notes': row[4]
                })

            response = {
                'status': 'success',
                'metric_name': metric_name,
                'date_range': {
                    'start': start_date.isoformat(),
                    'end': end_date.isoformat()
                },
                'campaigns': campaigns,
                'total_campaigns': len(campaigns),
                'total_students_reached': sum(c['students_reached'] for c in campaigns)
            }

            return func.HttpResponse(
                json.dumps(response),
                mimetype="application/json",
                status_code=200
            )

        else:
            return func.HttpResponse(
                json.dumps({'status': 'error', 'message': f'Unknown metric: {metric_name}'}),
                mimetype="application/json",
                status_code=400
            )

        # If students list wasn't populated yet (for non-undergraduate_research metrics)
        if not students and metric_name not in ['undergraduate_research', 'undergrad_research']:
            rows = cursor.fetchall()
            for row in rows:
                student_data = {
                    'student_id': row[0],
                    'first_name': row[1],
                    'last_name': row[2],
                    'email': row[3]
                }

                # Add metric-specific fields
                if len(row) > 4:
                    if metric_name in ['tutoring_services', 'reefs_attendance']:
                        if metric_name == 'tutoring_services':
                            student_data['first_session'] = row[4].isoformat() if row[4] else None
                            student_data['session_count'] = row[5]
                            student_data['program'] = row[6]
                        else:  # reefs_attendance
                            student_data['visit_count'] = row[4]
                            student_data['first_visit'] = row[5].isoformat() if row[5] else None
                            student_data['last_visit'] = row[6].isoformat() if row[6] else None
                            student_data['program'] = row[7]
                    elif metric_name == 'summer_bridge_program':
                        student_data['participation_year'] = row[4]
                        student_data['activity'] = row[5]
                        student_data['program'] = row[6]
                    elif metric_name == 'shark_pals':
                        student_data['participation_date'] = row[4].isoformat() if row[4] else None
                        student_data['term'] = row[5]
                        student_data['program'] = row[6]
                    else:
                        student_data['participation_date'] = row[4].isoformat() if row[4] else None
                        student_data['activity'] = row[5] if len(row) > 5 else None
                        student_data['program'] = row[6] if len(row) > 6 else None

                students.append(student_data)

        response = {
            'status': 'success',
            'metric_name': metric_name,
            'date_range': {
                'start': start_date.isoformat(),
                'end': end_date.isoformat()
            },
            'students': students,
            'total_count': len(students)
        }

        return func.HttpResponse(
            json.dumps(response),
            mimetype="application/json",
            status_code=200
        )

    except Exception as e:
        logging.error(f"Error getting metric drill-down: {str(e)}")
        import traceback
        logging.error(traceback.format_exc())
        return func.HttpResponse(
            json.dumps({'status': 'error', 'message': str(e)}),
            mimetype="application/json",
            status_code=500
        )
