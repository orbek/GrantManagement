import json
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id

import logging
import azure.functions as func
import csv
import io
import base64
from datetime import datetime, date

def generate_external_data_reports(payload, cursor, conn):
    """
    Generate external data reports based on selected report types and date range.
    
    Args:
        payload (dict): Contains report_types (list), start_date (str), end_date (str)
        cursor: Database cursor
        conn: Database connection
        
    Returns:
        func.HttpResponse: JSON response with report data or download links
    """
    try:
        logging.info("Starting external data report generation")
        
        report_types = payload.get("report_types", [])
        start_date = payload.get("start_date")
        end_date = payload.get("end_date")
        
        if not report_types:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "No report types specified"}),
                mimetype="application/json",
                status_code=400
            )
        
        logging.info(f"Generating reports: {report_types}")
        logging.info(f"Date range: {start_date} to {end_date}")
        
        reports_data = {}
        
        # Process each requested report type
        for report_type in report_types:
            try:
                # Create payload for individual report functions
                report_payload = {
                    "start_date": start_date,
                    "end_date": end_date
                }
                
                if report_type == "Advisement":
                    report_data = generate_advisement_report(report_payload, cursor, conn)
                    reports_data[report_type] = report_data
                elif report_type == "Activities":
                    report_data = generate_activities_report(report_payload, cursor, conn)
                    reports_data[report_type] = report_data
                elif report_type == "Shark PALS":
                    report_data = generate_shark_pals_report(report_payload, cursor, conn)
                    reports_data[report_type] = report_data
                elif report_type == "Summer Bridge Program":
                    report_data = generate_summer_bridge_report(report_payload, cursor, conn)
                    reports_data[report_type] = report_data
                elif report_type == "Undergraduate Research":
                    report_data = generate_undergraduate_research_report(report_payload, cursor, conn)
                    reports_data[report_type] = report_data
                elif report_type == "Cohort":
                    report_data = generate_cohort_report(report_payload, cursor, conn)
                    reports_data[report_type] = report_data
                else:
                    reports_data[report_type] = {
                        "status": "error", 
                        "message": f"Unknown report type: {report_type}"
                    }
                    
            except Exception as report_error:
                logging.error(f"Error generating {report_type} report: {str(report_error)}")
                reports_data[report_type] = {
                    "status": "error", 
                    "message": f"Failed to generate {report_type} report: {str(report_error)}"
                }
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "message": f"Generated {len(report_types)} reports",
                "reports": reports_data,
                "date_range": {
                    "start_date": start_date,
                    "end_date": end_date
                }
            }),
            mimetype="application/json",
            status_code=200
        )
        
    except Exception as e:
        logging.error(f"External data reporting error: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500
        )


def generate_advisement_report(payload, cursor, conn):
    """
    Generate the Advisement report with comprehensive student interaction data.
    
    Args:
        payload (dict): Request payload containing start_date and end_date
        cursor: Database cursor
        conn: Database connection (unused)
        
    Returns:
        dict: Report data with status, record count, and CSV data
    """
    # Extract date parameters from payload
    start_date_str = payload.get("start_date")
    end_date_str = payload.get("end_date")
    
    start_date = None
    end_date = None
    
    if start_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(start_date_str, str):
                start_date = datetime.strptime(start_date_str, "%Y-%m-%d").date()
            elif isinstance(start_date_str, date):
                start_date = start_date_str
            else:
                start_date = start_date_str
        except ValueError:
            logging.warning(f"Invalid start_date format: {start_date_str}")
    
    if end_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(end_date_str, str):
                end_date = datetime.strptime(end_date_str, "%Y-%m-%d").date()
            elif isinstance(end_date_str, date):
                end_date = end_date_str
            else:
                end_date = end_date_str
        except ValueError:
            logging.warning(f"Invalid end_date format: {end_date_str}")
    try:
        logging.info("Generating Advisement report")
        
        # Build the WHERE clause for date filtering
        date_filter = ""
        params = []
        
        if start_date and end_date:
            date_filter = "AND sai.InteractionDate >= ? AND sai.InteractionDate <= ?"
            params = [start_date, end_date]
        elif start_date:
            date_filter = "AND sai.InteractionDate >= ?"
            params = [start_date]
        elif end_date:
            date_filter = "AND sai.InteractionDate <= ?"
            params = [end_date]
        
        # The comprehensive advisement report query
        query = f"""
        SELECT DISTINCT
            sai.StudentID,
            
            -- Get Gender and Ethnicity from Students_Demographics table
            COALESCE(sd.GENDER, 'Unknown') as Gender,
            COALESCE(sd.ETHNICITY, 'Unknown') as Ethnicity,
            
            -- Date of visit
            sai.InteractionDate as DateOfVisit,
            
            -- Count of services (split by comma and count)
            CASE 
                WHEN sai.Services IS NULL OR sai.Services = '' THEN 0
                ELSE LEN(sai.Services) - LEN(REPLACE(sai.Services, ',', '')) + 1
            END as NumberOfServices,
            
            -- Services provided
            sai.Services,
            
            -- Pathway from academic_plan table
            COALESCE(ap.acad_plan_descr, 'Unknown') as Pathway,
            
            -- Modality
            sai.Modality,
            
            -- Graduation status
            CASE 
                WHEN gsl.EMPLID IS NOT NULL 
                     AND gsl.Degree IN ('AS', 'AA', 'BS', 'BAS', 'BSN') 
                THEN 'Yes'
                ELSE 'No'
            END as Graduated,
            
            -- Advisor information
            sai.AdvisorUsername

        FROM [dbo].[Student_Advisor_Interactions] sai

        -- Join with Students_Demographics for gender and ethnicity
        LEFT JOIN [dbo].[Students_Demographics] sd 
            ON sai.StudentID = sd.EMPLID

        -- Join with academic_plan for pathway information
        LEFT JOIN [dbo].[academic_plan] ap 
            ON sai.StudentID = ap.emplid

        -- Join with graduated_student_list to check graduation status
        LEFT JOIN [dbo].[graduated_student_list] gsl 
            ON sai.StudentID = gsl.EMPLID
            AND gsl.Degree IN ('AS', 'AA', 'BS', 'BAS', 'BSN')

        WHERE sai.InteractionDate IS NOT NULL
        {date_filter}

        ORDER BY sai.InteractionDate DESC, sai.StudentID
        """
        
        logging.info(f"Executing advisement report query with params: {params}")
        cursor.execute(query, params)
        
        # Fetch all results
        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()
        
        logging.info(f"Advisement report generated: {len(rows)} records")
        
        # Convert to list of dictionaries
        report_data = []
        for row in rows:
            record = {}
            for i, column in enumerate(columns):
                value = row[i]
                # Handle datetime objects
                if isinstance(value, datetime):
                    record[column] = value.strftime('%Y-%m-%d %H:%M:%S')
                elif isinstance(value, date):
                    record[column] = value.strftime('%Y-%m-%d')
                else:
                    record[column] = value
            report_data.append(record)
        
        # Generate CSV data
        csv_data = generate_csv_from_data(report_data, columns)
        
        # Calculate date range for response
        actual_date_range = "All dates"
        if start_date and end_date:
            actual_date_range = f"{start_date} to {end_date}"
        elif start_date:
            actual_date_range = f"From {start_date}"
        elif end_date:
            actual_date_range = f"Up to {end_date}"
        
        return {
            "status": "success",
            "record_count": len(report_data),
            "date_range": actual_date_range,
            "csv_data": csv_data,
            "columns": columns,
            "message": f"Advisement report generated successfully with {len(report_data)} records"
        }
        
    except Exception as e:
        logging.error(f"Error generating advisement report: {sanitize_error_message(str(e))}")
        return {
            "status": "error",
            "message": f"Failed to generate advisement report: {str(e)}"
        }


def generate_activities_report(payload, cursor, conn):
    """
    Generate the Activities report with student activity participation data.
    
    Args:
        payload (dict): Request payload containing start_date and end_date
        cursor: Database cursor
        conn: Database connection (unused)
        
    Returns:
        dict: Report data with status, record count, and CSV data
    """
    # Extract date parameters from payload
    start_date_str = payload.get("start_date")
    end_date_str = payload.get("end_date")
    
    start_date = None
    end_date = None
    
    if start_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(start_date_str, str):
                start_date = datetime.strptime(start_date_str, "%Y-%m-%d").date()
            elif isinstance(start_date_str, date):
                start_date = start_date_str
            else:
                start_date = start_date_str
        except ValueError:
            logging.warning(f"Invalid start_date format: {start_date_str}")
    
    if end_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(end_date_str, str):
                end_date = datetime.strptime(end_date_str, "%Y-%m-%d").date()
            elif isinstance(end_date_str, date):
                end_date = end_date_str
            else:
                end_date = end_date_str
        except ValueError:
            logging.warning(f"Invalid end_date format: {end_date_str}")
    
    try:
        logging.info("Generating Activities report")
        
        # Build the WHERE clause for date filtering
        date_filter = ""
        params = []
        
        if start_date and end_date:
            date_filter = "AND ea.LogTime >= ? AND ea.LogTime <= ?"
            params = [start_date, end_date]
        elif start_date:
            date_filter = "AND ea.LogTime >= ?"
            params = [start_date]
        elif end_date:
            date_filter = "AND ea.LogTime <= ?"
            params = [end_date]
        
        # The Activities report query - comprehensive event attendance data
        query = f"""
        SELECT DISTINCT
            e.Event_ID as EventID,
            det.EventTypeName as EventTypeDescription,
            e.Title,
            e.Presenter,
            e.EventLocation as Location,
            e.EventFormat as Format,
            ea.StudentID,
            
            -- Gender (only for non-Outreach events)
            CASE 
                WHEN e.EventTypeID != 4 THEN COALESCE(sd.GENDER, 'Unknown')
                ELSE NULL
            END as Gender,
            
            -- Ethnicity (only for non-Outreach events)
            CASE 
                WHEN e.EventTypeID != 4 THEN COALESCE(sd.ETHNICITY, 'Unknown')
                ELSE NULL
            END as Ethnicity,
            
            -- Academic Plan Description (only for non-Outreach events)
            CASE 
                WHEN e.EventTypeID != 4 THEN COALESCE(ap.ACAD_PLAN_DESCR, 'Unknown')
                ELSE NULL
            END as AcademicPlan,
            
            -- Event date and attendance log time
            e.Date as EventDate,
            ea.LogTime as AttendanceLogTime

        FROM [dbo].[Event_Attendance] ea

        -- Join with Events table to get event details
        INNER JOIN [dbo].[Events] e 
            ON ea.EventID = e.Event_ID

        -- Join with dim_eventstype to get event type description
        LEFT JOIN [dbo].[dim_eventstype] det 
            ON e.EventTypeID = det.EventTypeID

        -- Join with Students_Demographics (only for non-Outreach events)
        LEFT JOIN [dbo].[Students_Demographics] sd 
            ON ea.StudentID = sd.EMPLID
            AND e.EventTypeID != 4

        -- Join with academic_plan (only for non-Outreach events)
        LEFT JOIN [dbo].[academic_plan] ap 
            ON ea.StudentID = ap.EMPLID
            AND e.EventTypeID != 4

        WHERE ea.LogTime IS NOT NULL
        {date_filter}

        ORDER BY ea.LogTime DESC, e.Event_ID, ea.StudentID
        """
        
        logging.info(f"Executing activities report query with params: {params}")
        cursor.execute(query, params)
        
        # Fetch all results
        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()
        
        logging.info(f"Activities report generated: {len(rows)} records")
        
        # Convert to list of dictionaries
        report_data = []
        for row in rows:
            record = {}
            for i, column in enumerate(columns):
                value = row[i]
                # Handle datetime objects
                if isinstance(value, datetime):
                    record[column] = value.strftime('%Y-%m-%d %H:%M:%S')
                elif isinstance(value, date):
                    record[column] = value.strftime('%Y-%m-%d')
                else:
                    record[column] = value
            report_data.append(record)
        
        # Generate CSV data
        csv_data = generate_csv_from_data(report_data, columns)
        
        # Calculate date range for response
        actual_date_range = "All dates"
        if start_date and end_date:
            actual_date_range = f"{start_date} to {end_date}"
        elif start_date:
            actual_date_range = f"From {start_date}"
        elif end_date:
            actual_date_range = f"Up to {end_date}"
        
        return {
            "status": "success",
            "record_count": len(report_data),
            "date_range": actual_date_range,
            "csv_data": csv_data,
            "columns": columns,
            "message": f"Activities report generated successfully with {len(report_data)} records"
        }
        
    except Exception as e:
        logging.error(f"Error generating Activities report: {sanitize_error_message(str(e))}")
        return {
            "status": "error",
            "message": f"Failed to generate Activities report: {str(e)}"
        }


def generate_shark_pals_report(payload, cursor, conn):
    """
    Generate the Shark PALS report with student participation data.
    
    Args:
        payload (dict): Request payload containing start_date and end_date
        cursor: Database cursor
        conn: Database connection (unused)
        
    Returns:
        dict: Report data with status, record count, and CSV data
    """
    # Extract date parameters from payload
    start_date_str = payload.get("start_date")
    end_date_str = payload.get("end_date")
    
    start_date = None
    end_date = None
    
    if start_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(start_date_str, str):
                start_date = datetime.strptime(start_date_str, "%Y-%m-%d").date()
            elif isinstance(start_date_str, date):
                start_date = start_date_str
            else:
                start_date = start_date_str
        except ValueError:
            logging.warning(f"Invalid start_date format: {start_date_str}")
    
    if end_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(end_date_str, str):
                end_date = datetime.strptime(end_date_str, "%Y-%m-%d").date()
            elif isinstance(end_date_str, date):
                end_date = end_date_str
            else:
                end_date = end_date_str
        except ValueError:
            logging.warning(f"Invalid end_date format: {end_date_str}")
    try:
        logging.info("Generating Shark PALS report")
        
        # Build the WHERE clause for date filtering
        date_filter = ""
        params = []
        
        if start_date and end_date:
            date_filter = "AND sp.DateAssigned >= ? AND sp.DateAssigned <= ?"
            params = [start_date, end_date]
        elif start_date:
            date_filter = "AND sp.DateAssigned >= ?"
            params = [start_date]
        elif end_date:
            date_filter = "AND sp.DateAssigned <= ?"
            params = [end_date]
        
        # The Shark PALS report query
        query = f"""
        SELECT 
            sp.EMPLID,
            sp.Term,
            sp.Category,
            sp.CourseCode,
            sp.ClassReference,
            -- Student Demographics (only needed fields)
            COALESCE(sd.ETHNICITY, 'Unknown') as Ethnicity,
            COALESCE(sd.GENDER, 'Unknown') as Gender,
            -- Academic Plan (only needed field)
            COALESCE(ap.ACAD_PLAN_DESCR, 'Unknown') as Acad_Plan_Descr
        FROM [dbo].[SharkPALS] sp
        LEFT JOIN [dbo].[Students_Demographics] sd ON sp.EMPLID = sd.EMPLID
        LEFT JOIN [dbo].[academic_plan] ap ON sp.EMPLID = ap.EMPLID
        WHERE sp.DateAssigned IS NOT NULL
        {date_filter}
        ORDER BY sp.Term DESC, sp.Category, sp.CourseCode
        """
        
        logging.info(f"Executing Shark PALS report query with params: {params}")
        cursor.execute(query, params)
        
        # Fetch all results
        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()
        
        logging.info(f"Shark PALS report generated: {len(rows)} records")
        
        # Convert to list of dictionaries
        report_data = []
        for row in rows:
            record = {}
            for i, column in enumerate(columns):
                value = row[i]
                # Handle datetime objects
                if isinstance(value, datetime):
                    record[column] = value.strftime('%Y-%m-%d %H:%M:%S')
                elif isinstance(value, date):
                    record[column] = value.strftime('%Y-%m-%d')
                else:
                    record[column] = value
            report_data.append(record)
        
        # Generate CSV data
        csv_data = generate_csv_from_data(report_data, columns)
        
        # Calculate date range for response
        actual_date_range = "All dates"
        if start_date and end_date:
            actual_date_range = f"{start_date} to {end_date}"
        elif start_date:
            actual_date_range = f"From {start_date}"
        elif end_date:
            actual_date_range = f"Up to {end_date}"
        
        return {
            "status": "success",
            "record_count": len(report_data),
            "date_range": actual_date_range,
            "csv_data": csv_data,
            "columns": columns,
            "message": f"Shark PALS report generated successfully with {len(report_data)} records"
        }
        
    except Exception as e:
        logging.error(f"Error generating Shark PALS report: {sanitize_error_message(str(e))}")
        return {
            "status": "error",
            "message": f"Failed to generate Shark PALS report: {str(e)}"
        }


def generate_summer_bridge_report(payload, cursor, conn):
    """
    Generate the Summer Bridge Program report with student participation and assessment data.
    
    Args:
        payload (dict): Request payload containing start_date and end_date
        cursor: Database cursor
        conn: Database connection (unused)
        
    Returns:
        dict: Report data with status, record count, and CSV data
    """
    # Extract date parameters from payload
    start_date_str = payload.get("start_date")
    end_date_str = payload.get("end_date")
    
    start_date = None
    end_date = None
    
    if start_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(start_date_str, str):
                start_date = datetime.strptime(start_date_str, "%Y-%m-%d").date()
            elif isinstance(start_date_str, date):
                start_date = start_date_str
            else:
                start_date = start_date_str
        except ValueError:
            logging.warning(f"Invalid start_date format: {start_date_str}")
    
    if end_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(end_date_str, str):
                end_date = datetime.strptime(end_date_str, "%Y-%m-%d").date()
            elif isinstance(end_date_str, date):
                end_date = end_date_str
            else:
                end_date = end_date_str
        except ValueError:
            logging.warning(f"Invalid end_date format: {end_date_str}")
    try:
        logging.info("Generating Summer Bridge Program report")
        
        # Build the WHERE clause for academic year filtering
        year_filter = ""
        params = []
        
        if start_date and end_date:
            # Calculate academic year based on the end date
            # Academic year runs from 10/01/YYYY to 09/30/YYYY+1
            # The academic year is the year that ends on 09/30
            # Handle both string and datetime.date inputs
            if isinstance(end_date, str):
                try:
                    end_date_obj = datetime.strptime(end_date, '%Y-%m-%d').date()
                except ValueError:
                    logging.warning(f"Invalid end_date format: {end_date}")
                    end_date_obj = None
            elif isinstance(end_date, date):
                end_date_obj = end_date
            else:
                end_date_obj = end_date
            
            if end_date_obj:
                # If the end date is between 10/01 and 12/31, it's the next academic year
                if end_date_obj.month >= 10:
                    academic_year = end_date_obj.year + 1
                else:
                    academic_year = end_date_obj.year
                
                year_filter = "AND sbp.Year = ?"
                params = [academic_year]
                logging.info(f"Filtering Summer Bridge report by academic year: {academic_year}")
        elif start_date:
            # Handle both string and datetime.date inputs
            if isinstance(start_date, str):
                try:
                    start_date_obj = datetime.strptime(start_date, '%Y-%m-%d').date()
                except ValueError:
                    logging.warning(f"Invalid start_date format: {start_date}")
                    start_date_obj = None
            elif isinstance(start_date, date):
                start_date_obj = start_date
            else:
                start_date_obj = start_date
            
            if start_date_obj:
                # If the start date is between 10/01 and 12/31, it's the next academic year
                if start_date_obj.month >= 10:
                    academic_year = start_date_obj.year + 1
                else:
                    academic_year = start_date_obj.year
                
                year_filter = "AND sbp.Year = ?"
                params = [academic_year]
                logging.info(f"Filtering Summer Bridge report by academic year: {academic_year}")
        elif end_date:
            # Handle both string and datetime.date inputs
            if isinstance(end_date, str):
                try:
                    end_date_obj = datetime.strptime(end_date, '%Y-%m-%d').date()
                except ValueError:
                    logging.warning(f"Invalid end_date format: {end_date}")
                    end_date_obj = None
            elif isinstance(end_date, date):
                end_date_obj = end_date
            else:
                end_date_obj = end_date
            
            if end_date_obj:
                # If the end date is between 10/01 and 12/31, it's the next academic year
                if end_date_obj.month >= 10:
                    academic_year = end_date_obj.year + 1
                else:
                    academic_year = end_date_obj.year
                
                year_filter = "AND sbp.Year = ?"
                params = [academic_year]
                logging.info(f"Filtering Summer Bridge report by academic year: {academic_year}")
        
        # The Summer Bridge Program report query
        query = f"""
        SELECT 
            -- Summer Bridge Program data (excluding unnecessary columns)
            sbp.StudentID,
            sbp.MathPreTestScore,
            sbp.MathPostTestScore,
            sbp.ChemistryPreTestScore,
            sbp.ChemistryPostTestScore,
            sbp.CARTScore,
            sbp.CARTStatus,
            sbp.MathACCScore,
            sbp.MathACCStatus,
            sbp.MathPERTScore,
            sbp.MathPERTStatus,
            sbp.FCLEStatus,
            
            -- Student Demographics (only needed fields)
            COALESCE(sd.ETHNICITY, 'Unknown') as Ethnicity,
            COALESCE(sd.GENDER, 'Unknown') as Gender,
            
            -- Academic Plan (only needed field)
            COALESCE(ap.ACAD_PLAN_DESCR, 'Unknown') as Acad_Plan_Descr,
            
            -- Academic Year (calculated from the Year column)
            sbp.Year as AcademicYear,
            sbp.GrantYear

        FROM [dbo].[Summer_Bridge_Program] sbp
        LEFT JOIN [dbo].[Students_Demographics] sd ON sbp.StudentID = sd.EMPLID
        LEFT JOIN [dbo].[academic_plan] ap ON sbp.StudentID = ap.EMPLID
        WHERE sbp.IsActive = 1  -- Only active records
        {year_filter}
        ORDER BY sbp.Year DESC, sbp.StudentID
        """
        
        logging.info(f"Executing Summer Bridge Program report query with params: {params}")
        cursor.execute(query, params)
        
        # Fetch all results
        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()
        
        logging.info(f"Summer Bridge Program report generated: {len(rows)} records")
        
        # Convert to list of dictionaries
        report_data = []
        for row in rows:
            record = {}
            for i, column in enumerate(columns):
                value = row[i]
                # Handle datetime objects
                if isinstance(value, datetime):
                    record[column] = value.strftime('%Y-%m-%d %H:%M:%S')
                elif isinstance(value, date):
                    record[column] = value.strftime('%Y-%m-%d')
                else:
                    record[column] = value
            report_data.append(record)
        
        # Generate CSV data
        csv_data = generate_csv_from_data(report_data, columns)
        
        # Calculate academic year range for response
        actual_year_range = "All academic years"
        if params:
            actual_year_range = f"Academic Year {params[0]}"
        
        return {
            "status": "success",
            "record_count": len(report_data),
            "academic_year": actual_year_range,
            "csv_data": csv_data,
            "columns": columns,
            "message": f"Summer Bridge Program report generated successfully with {len(report_data)} records"
        }
        
    except Exception as e:
        logging.error(f"Error generating Summer Bridge Program report: {sanitize_error_message(str(e))}")
        return {
            "status": "error",
            "message": f"Failed to generate Summer Bridge Program report: {str(e)}"
        }


def generate_undergraduate_research_report(payload, cursor, conn):
    """
    Generate the Undergraduate Research report with student research participation data.
    
    Args:
        payload (dict): Request payload containing start_date and end_date
        cursor: Database cursor
        conn: Database connection (unused)
        
    Returns:
        dict: Report data with status, record count, and CSV data
    """
    # Extract date parameters from payload
    start_date_str = payload.get("start_date")
    end_date_str = payload.get("end_date")
    
    start_date = None
    end_date = None
    
    if start_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(start_date_str, str):
                start_date = datetime.strptime(start_date_str, "%Y-%m-%d").date()
            elif isinstance(start_date_str, date):
                start_date = start_date_str
            else:
                start_date = start_date_str
        except ValueError:
            logging.warning(f"Invalid start_date format: {start_date_str}")
    
    if end_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(end_date_str, str):
                end_date = datetime.strptime(end_date_str, "%Y-%m-%d").date()
            elif isinstance(end_date_str, date):
                end_date = end_date_str
            else:
                end_date = end_date_str
        except ValueError:
            logging.warning(f"Invalid end_date format: {end_date_str}")
    try:
        logging.info("Generating Undergraduate Research report")
        
        # Build the WHERE clause for term filtering based on date range
        term_filter = ""
        params = []
        
        if start_date and end_date:
            # Handle both string and datetime.date inputs
            if isinstance(start_date, str):
                try:
                    start_date_obj = datetime.strptime(start_date, '%Y-%m-%d').date()
                except ValueError:
                    logging.warning(f"Invalid start_date format: {start_date}")
                    start_date_obj = None
            elif isinstance(start_date, date):
                start_date_obj = start_date
            else:
                start_date_obj = start_date
            
            if isinstance(end_date, str):
                try:
                    end_date_obj = datetime.strptime(end_date, '%Y-%m-%d').date()
                except ValueError:
                    logging.warning(f"Invalid end_date format: {end_date}")
                    end_date_obj = None
            elif isinstance(end_date, date):
                end_date_obj = end_date
            else:
                end_date_obj = end_date
            
            if start_date_obj and end_date_obj:
                # Extract years from the date range for term filtering
                start_year = start_date_obj.year
                end_year = end_date_obj.year
                
                # Create a list of years to filter by
                years = list(range(start_year, end_year + 1))
                
                # Build the term filter using SQL parameters to prevent SQL injection
                year_conditions = []
                for year in years:
                    year_conditions.append(f"ur.Term LIKE ?")
                    params.append(f'%{year}%')
                
                if year_conditions:
                    term_filter = "AND (" + " OR ".join(year_conditions) + ")"
                    logging.info(f"Filtering Undergraduate Research report by years: {years}")
        elif start_date:
            # Handle both string and datetime.date inputs
            if isinstance(start_date, str):
                try:
                    start_date_obj = datetime.strptime(start_date, '%Y-%m-%d').date()
                except ValueError:
                    logging.warning(f"Invalid start_date format: {start_date}")
                    start_date_obj = None
            elif isinstance(start_date, date):
                start_date_obj = start_date
            else:
                start_date_obj = start_date
            
            if start_date_obj:
                start_year = start_date_obj.year
                
                term_filter = "AND ur.Term LIKE ?"
                params = [f'%{start_year}%']
                logging.info(f"Filtering Undergraduate Research report by start year: {start_year}")
        elif end_date:
            # Handle both string and datetime.date inputs
            if isinstance(end_date, str):
                try:
                    end_date_obj = datetime.strptime(end_date, '%Y-%m-%d').date()
                except ValueError:
                    logging.warning(f"Invalid end_date format: {end_date}")
                    end_date_obj = None
            elif isinstance(end_date, date):
                end_date_obj = end_date
            else:
                end_date_obj = end_date
            
            if end_date_obj:
                end_year = end_date_obj.year
                
                term_filter = "AND ur.Term LIKE ?"
                params = [f'%{end_year}%']
                logging.info(f"Filtering Undergraduate Research report by end year: {end_year}")
        
        # The Undergraduate Research report query
        query = f"""
        SELECT 
            -- Undergraduate Research data (only needed columns)
            ur.Term,
            ur.Modality,
            ur.ProjectTitle,
            ur.Status,
            ur.Location,
            ur.MentorFaculty,
            ur.StudentID,
            ur.ConferenceAttendance,
            
            -- Student Demographics (only needed fields)
            COALESCE(sd.ETHNICITY, 'Unknown') as Ethnicity,
            COALESCE(sd.GENDER, 'Unknown') as Gender,
            
            -- Academic Program (only needed field)
            COALESCE(ap.ACAD_PLAN_DESCR, 'Unknown') as Acad_Plan_Descr

        FROM [dbo].[Undergraduate_Research] ur
        LEFT JOIN [dbo].[Students_Demographics] sd ON ur.StudentID = sd.EMPLID
        LEFT JOIN [dbo].[academic_plan] ap ON ur.StudentID = ap.EMPLID
        WHERE 1=1
        {term_filter}
        ORDER BY ur.Term DESC, ur.StudentID
        """
        
        logging.info(f"Executing Undergraduate Research report query with params: {params}")
        cursor.execute(query, params)
        
        # Fetch all results
        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()
        
        logging.info(f"Undergraduate Research report generated: {len(rows)} records")
        
        # Convert to list of dictionaries
        report_data = []
        for row in rows:
            record = {}
            for i, column in enumerate(columns):
                value = row[i]
                # Handle datetime objects
                if isinstance(value, datetime):
                    record[column] = value.strftime('%Y-%m-%d %H:%M:%S')
                elif isinstance(value, date):
                    record[column] = value.strftime('%Y-%m-%d')
                else:
                    record[column] = value
            report_data.append(record)
        
        # Generate CSV data
        csv_data = generate_csv_from_data(report_data, columns)
        
        # Calculate term range for response
        actual_term_range = "All terms"
        if params:
            if len(params) == 1:
                actual_term_range = f"Terms containing year {params[0].replace('%', '')}"
            else:
                actual_term_range = f"Terms containing years {start_year}-{end_year}"
        
        return {
            "status": "success",
            "record_count": len(report_data),
            "term_range": actual_term_range,
            "csv_data": csv_data,
            "columns": columns,
            "message": f"Undergraduate Research report generated successfully with {len(report_data)} records"
        }
        
    except Exception as e:
        logging.error(f"Error generating Undergraduate Research report: {sanitize_error_message(str(e))}")
        return {
            "status": "error",
            "message": f"Failed to generate Undergraduate Research report: {str(e)}"
        }


def generate_cohort_report(payload, cursor, conn):
    """
    Generate the Cohort report from pre-calculated table data.
    
    Args:
        payload (dict): Request payload containing start_date and end_date
        cursor: Database cursor
        conn: Database connection (unused)
        
    Returns:
        dict: Report data with status, record count, and CSV data
    """
    # Extract date parameters from payload
    start_date_str = payload.get("start_date")
    end_date_str = payload.get("end_date")
    
    start_date = None
    end_date = None
    
    if start_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(start_date_str, str):
                start_date = datetime.strptime(start_date_str, "%Y-%m-%d").date()
            elif isinstance(start_date_str, date):
                start_date = start_date_str
            else:
                start_date = start_date_str
        except ValueError:
            logging.warning(f"Invalid start_date format: {start_date_str}")
    
    if end_date_str:
        try:
            # Handle both string and datetime.date inputs
            if isinstance(end_date_str, str):
                end_date = datetime.strptime(end_date_str, "%Y-%m-%d").date()
            elif isinstance(end_date_str, date):
                end_date = end_date_str
            else:
                end_date = end_date_str
        except ValueError:
            logging.warning(f"Invalid end_date format: {end_date_str}")
    try:
        logging.info("Generating Cohort report from pre-calculated table")
        
        # Build the WHERE clause for date filtering
        date_filter = ""
        params = []
        
        if start_date and end_date:
            date_filter = "AND FirstParticipationDate >= ? AND FirstParticipationDate <= ?"
            params = [start_date, end_date]
        elif start_date:
            date_filter = "AND FirstParticipationDate >= ?"
            params = [start_date]
        elif end_date:
            date_filter = "AND FirstParticipationDate <= ?"
            params = [end_date]
        
        # Check if cohort data exists and when it was last updated
        check_query = """
        SELECT 
            MAX(LastUpdated) as LastUpdateTime,
            COUNT(*) as TotalRecords,
            CASE 
                WHEN MAX(LastUpdated) > DATEADD(HOUR, -24, GETDATE()) THEN 'Up to date'
                WHEN MAX(LastUpdated) > DATEADD(HOUR, -48, GETDATE()) THEN 'Updated yesterday'
                ELSE 'Needs update'
            END as UpdateStatus
        FROM [dbo].[Cohort_Analysis_Results]
        """
        
        cursor.execute(check_query)
        update_info = cursor.fetchone()
        
        if not update_info or update_info[1] == 0:
            return {
                "status": "error",
                "message": "Cohort data not available. Please contact administrator to update cohort analysis.",
                "suggestion": "Cohort data needs to be generated first using the Update_Cohort_Analysis stored procedure."
            }
        
        # The Cohort report query from the pre-calculated table
        query = f"""
        SELECT 
            StudentID,
            FirstParticipationDate,
            FirstParticipationTerm,
            EnrollmentStatus,
            TotalTermsEnrolled,
            Ethnicity,
            Gender,
            Acad_Plan_Descr,
            GraduationStatus,
            Degree,
            Completion_Term,
            Confer_Dt,
            TransferStatus,
            Institution_Name,
            Transfer_Major,
            Pathway,
            Field,
            FinalStatus,
            LastUpdated
        FROM [dbo].[Cohort_Analysis_Results]
        WHERE 1=1
        {date_filter}
        ORDER BY FirstParticipationDate DESC, StudentID
        """
        
        logging.info(f"Executing Cohort report query with params: {params}")
        cursor.execute(query, params)
        
        # Fetch all results
        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()
        
        logging.info(f"Cohort report generated: {len(rows)} records")
        
        # Convert to list of dictionaries
        report_data = []
        for row in rows:
            record = {}
            for i, column in enumerate(columns):
                value = row[i]
                # Handle datetime objects
                if isinstance(value, datetime):
                    record[column] = value.strftime('%Y-%m-%d %H:%M:%S')
                elif isinstance(value, date):
                    record[column] = value.strftime('%Y-%m-%d')
                else:
                    record[column] = value
            report_data.append(record)
        
        # Generate CSV data
        csv_data = generate_csv_from_data(report_data, columns)
        
        # Calculate date range for response
        actual_date_range = "All dates"
        if start_date and end_date:
            actual_date_range = f"{start_date} to {end_date}"
        elif start_date:
            actual_date_range = f"From {start_date}"
        elif end_date:
            actual_date_range = f"Up to {end_date}"
        
        # Include update information in response
        update_status = update_info[2] if update_info else "Unknown"
        last_update = update_info[0].strftime('%Y-%m-%d %H:%M:%S') if update_info and update_info[0] else "Unknown"
        
        return {
            "status": "success",
            "record_count": len(report_data),
            "date_range": actual_date_range,
            "csv_data": csv_data,
            "columns": columns,
            "message": f"Cohort report generated successfully with {len(report_data)} records",
            "data_info": {
                "last_updated": last_update,
                "update_status": update_status,
                "total_records_available": update_info[1] if update_info else 0
            }
        }
        
    except Exception as e:
        logging.error(f"Error generating Cohort report: {sanitize_error_message(str(e))}")
        return {
            "status": "error",
            "message": f"Failed to generate Cohort report: {str(e)}"
        }


def update_cohort_data(payload, cursor, conn):
    """
    Trigger an update of the cohort analysis data.
    
    Args:
        payload (dict): Request payload containing force_update flag
        cursor: Database cursor
        conn: Database connection (unused)
        
    Returns:
        dict: Update status and information
    """
    # Extract force_update from payload
    force_update = payload.get("force_update", False)
    try:
        logging.info("Triggering cohort data update")
        
        # First, check if the cohort table exists
        table_check_query = """
        SELECT COUNT(*) 
        FROM INFORMATION_SCHEMA.TABLES 
        WHERE TABLE_SCHEMA = 'dbo' 
        AND TABLE_NAME = 'Cohort_Analysis_Results'
        """
        
        cursor.execute(table_check_query)
        table_exists = cursor.fetchone()[0] > 0
        
        if not table_exists:
            return {
                "status": "error",
                "message": "Cohort analysis table does not exist",
                "suggestion": "Database setup required. Contact administrator to create cohort infrastructure.",
                "setup_required": True
            }
        
        # Check if the stored procedure exists
        procedure_check_query = """
        SELECT COUNT(*) 
        FROM INFORMATION_SCHEMA.ROUTINES 
        WHERE ROUTINE_SCHEMA = 'dbo' 
        AND ROUTINE_NAME = 'Update_Cohort_Analysis'
        """
        
        cursor.execute(procedure_check_query)
        procedure_exists = cursor.fetchone()[0] > 0
        
        if not procedure_exists:
            return {
                "status": "error",
                "message": "Cohort update procedure does not exist",
                "suggestion": "Database setup required. Contact administrator to create cohort infrastructure.",
                "setup_required": True
            }
        
        # Check current status
        check_query = """
        SELECT 
            MAX(LastUpdated) as LastUpdateTime,
            COUNT(*) as TotalRecords
        FROM [dbo].[Cohort_Analysis_Results]
        """
        
        cursor.execute(check_query)
        current_status = cursor.fetchone()
        
        if not force_update and current_status and current_status[0]:
            # Check if update is needed (data older than 24 hours)
            last_update = current_status[0]
            hours_since_update = (datetime.now() - last_update).total_seconds() / 3600
            
            if hours_since_update < 24:
                return {
                    "status": "info",
                    "message": f"Cohort data was updated {hours_since_update:.1f} hours ago. No update needed.",
                    "suggestion": "Use force_update=True to override this check.",
                    "last_update": last_update.strftime('%Y-%m-%d %H:%M:%S'),
                    "hours_since_update": hours_since_update
                }
        
        # Execute the stored procedure to update cohort data
        update_query = "EXEC [dbo].[Update_Cohort_Analysis] @ForceUpdate = ?"
        cursor.execute(update_query, [1 if force_update else 0])
        
        # Check new status
        cursor.execute(check_query)
        new_status = cursor.fetchone()
        
        return {
            "status": "success",
            "message": "Cohort data update completed successfully",
            "previous_records": current_status[1] if current_status else 0,
            "new_records": new_status[1] if new_status else 0,
            "last_update": new_status[0].strftime('%Y-%m-%d %H:%M:%S') if new_status and new_status[0] else "Unknown"
        }
        
    except Exception as e:
        logging.error(f"Error updating cohort data: {sanitize_error_message(str(e))}")
        return {
            "status": "error",
            "message": f"Failed to update cohort data: {str(e)}"
        }


def get_cohort_data_status(payload, cursor, conn):
    """
    Get the current status of cohort data.
    
    Args:
        payload (dict): Request payload (unused)
        cursor: Database cursor
        conn: Database connection (unused)
        
    Returns:
        dict: Status information about cohort data
    """
    try:
        logging.info("Getting cohort data status")
        
        # First, check if the cohort table exists
        table_check_query = """
        SELECT COUNT(*) 
        FROM INFORMATION_SCHEMA.TABLES 
        WHERE TABLE_SCHEMA = 'dbo' 
        AND TABLE_NAME = 'Cohort_Analysis_Results'
        """
        
        cursor.execute(table_check_query)
        table_exists = cursor.fetchone()[0] > 0
        
        if not table_exists:
            return {
                "status": "no_table",
                "message": "Cohort analysis table does not exist",
                "suggestion": "Database setup required. Contact administrator to create cohort infrastructure.",
                "setup_required": True
            }
        
        # Check if the stored procedure exists
        procedure_check_query = """
        SELECT COUNT(*) 
        FROM INFORMATION_SCHEMA.ROUTINES 
        WHERE ROUTINE_SCHEMA = 'dbo' 
        AND ROUTINE_NAME = 'Update_Cohort_Analysis'
        """
        
        cursor.execute(procedure_check_query)
        procedure_exists = cursor.fetchone()[0] > 0
        
        if not procedure_exists:
            return {
                "status": "no_procedure",
                "message": "Cohort update procedure does not exist",
                "suggestion": "Database setup required. Contact administrator to create cohort infrastructure.",
                "setup_required": True
            }
        
        # Now check the actual cohort data with better error handling
        try:
            # First, let's get a simple count to see if there's any data
            count_query = "SELECT COUNT(*) as TotalRecords FROM [dbo].[Cohort_Analysis_Results]"
            cursor.execute(count_query)
            count_result = cursor.fetchone()
            total_records = count_result[0] if count_result else 0
            
            logging.info(f"Found {total_records} records in Cohort_Analysis_Results table")
            
            if total_records == 0:
                return {
                    "status": "no_data",
                    "message": "No cohort data available",
                    "suggestion": "Run the cohort data update process first",
                    "setup_required": False
                }
            
            # Now get the detailed status with safer handling
            status_query = """
            SELECT 
                MAX(LastUpdated) as LastUpdateTime,
                COUNT(*) as TotalRecords,
                CASE 
                    WHEN MAX(LastUpdated) > DATEADD(HOUR, -24, GETDATE()) THEN 'Up to date'
                    WHEN MAX(LastUpdated) > DATEADD(HOUR, -48, GETDATE()) THEN 'Updated yesterday'
                    ELSE 'Needs update'
                END as UpdateStatus,
                MIN(FirstParticipationDate) as EarliestParticipation,
                MAX(FirstParticipationDate) as LatestParticipation
            FROM [dbo].[Cohort_Analysis_Results]
            """
            
            cursor.execute(status_query)
            status_info = cursor.fetchone()
            
            if not status_info:
                return {
                    "status": "error",
                    "message": "Failed to retrieve status information from cohort data",
                    "setup_required": False
                }
            
            # Safe extraction of values with proper null handling
            last_update = status_info[0]
            total_records = status_info[1]
            update_status = status_info[2]
            earliest_participation = status_info[3]
            latest_participation = status_info[4]
            
            logging.info(f"Status info: LastUpdate={last_update}, Total={total_records}, Status={update_status}")
            
            return {
                "status": "success",
                "last_update": last_update.strftime('%Y-%m-%d %H:%M:%S') if last_update else "Unknown",
                "total_records": total_records,
                "update_status": update_status,
                "data_range": {
                    "earliest_participation": earliest_participation.strftime('%Y-%m-%d') if earliest_participation else "Unknown",
                    "latest_participation": latest_participation.strftime('%Y-%m-%d') if latest_participation else "Unknown"
                },
                "setup_required": False
            }
            
        except Exception as query_error:
            logging.error(f"Error executing cohort status query: {str(query_error)}")
            return {
                "status": "error",
                "message": f"Database query error: {str(query_error)}",
                "setup_required": False
            }
        
    except Exception as e:
        logging.error(f"Error getting cohort data status: {sanitize_error_message(str(e))}")
        return {
            "status": "error",
            "message": f"Failed to get cohort data status: {str(e)}",
            "setup_required": True
        }


def generate_csv_from_data(data, columns):
    """
    Convert report data to CSV format.
    
    Args:
        data (list): List of dictionaries containing report data
        columns (list): List of column names
        
    Returns:
        str: Base64 encoded CSV data
    """
    try:
        if not data:
            return ""
        
        # Create CSV in memory
        output = io.StringIO()
        writer = csv.DictWriter(output, fieldnames=columns)
        
        # Write header
        writer.writeheader()
        
        # Write data rows
        for row in data:
            writer.writerow(row)
        
        # Get CSV content
        csv_content = output.getvalue()
        output.close()
        
        # Encode as base64 for safe transport
        csv_base64 = base64.b64encode(csv_content.encode('utf-8')).decode('utf-8')
        
        return csv_base64
        
    except Exception as e:
        logging.error(f"Error generating CSV: {sanitize_error_message(str(e))}")
        return ""


def get_available_external_reports(payload, cursor, conn):
    """
    Get list of available external report types and their descriptions.
    
    Returns:
        func.HttpResponse: JSON response with available report types
    """
    try:
        available_reports = {
            "Advisement": {
                "description": "Student advisement interactions and sessions",
                "fields": [
                    "StudentID", "Gender", "Ethnicity", "DateOfVisit", 
                    "NumberOfServices", "Services", "Pathway", "Modality", 
                    "Graduated", "AdvisorUsername"
                ],
                "status": "available"
            },
            "Activities": {
                "description": "Student activities and participation tracking",
                "fields": [
                    "EventID", "EventTypeDescription", "Title", "Presenter", 
                    "Location", "Format", "StudentID", "Gender", "Ethnicity", 
                    "AcademicPlan", "EventDate", "AttendanceLogTime"
                ],
                "status": "available"
            },
            "Shark PALS": {
                "description": "Shark PALS program participation and outcomes",
                "fields": ["EMPLID", "Term", "Category", "CourseCode", "ClassReference", "Ethnicity", "Gender", "Acad_Plan_Descr"],
                "status": "available"
            },
            "Research": {
                "description": "Research activities and participation",
                "fields": ["To be defined"],
                "status": "pending_implementation"
            },
            "Summer Bridge Program": {
                "description": "Summer Bridge program enrollment and completion",
                "fields": ["StudentID", "MathPreTestScore", "MathPostTestScore", "ChemistryPreTestScore", "ChemistryPostTestScore", "CARTScore", "CARTStatus", "MathACCScore", "MathACCStatus", "MathPERTScore", "MathPERTStatus", "FCLEStatus", "Ethnicity", "Gender", "Acad_Plan_Descr", "AcademicYear", "GrantYear"],
                "status": "available"
            },
            "Cohort": {
                "description": "Cohort tracking and progression data",
                "fields": ["StudentID", "FirstParticipationDate", "FirstParticipationTerm", "EnrollmentStatus", "TotalTermsEnrolled", "Ethnicity", "Gender", "Acad_Plan_Descr", "GraduationStatus", "Degree", "Completion_Term", "Confer_Dt", "TransferStatus", "Institution_Name", "Transfer_Major", "Pathway", "Field", "FinalStatus", "LastUpdated"],
                "status": "available"
            },
            "Undergraduate Research": {
                "description": "Undergraduate research participation and outcomes",
                "fields": ["Term", "Modality", "ProjectTitle", "Status", "Location", "MentorFaculty", "StudentID", "ConferenceAttendance", "Ethnicity", "Gender", "Acad_Plan_Descr"],
                "status": "available"
            }
        }
        
        return func.HttpResponse(
            json.dumps({
                "status": "success",
                "available_reports": available_reports,
                "total_reports": len(available_reports)
            }),
            mimetype="application/json",
            status_code=200
        )
        
    except Exception as e:
        logging.error(f"Error getting available reports: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500
        )


def download_external_report(payload, cursor, conn):
    """
    Download a specific external data report as CSV.
    
    Args:
        payload (dict): Contains report_type, start_date, end_date
        
    Returns:
        func.HttpResponse: CSV file download response
    """
    try:
        report_type = payload.get("report_type")
        start_date = payload.get("start_date")
        end_date = payload.get("end_date")
        
        if not report_type:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": "Report type is required"}),
                mimetype="application/json",
                status_code=400
            )
        
        logging.info(f"Downloading {report_type} report")
        
        if report_type == "Advisement":
            report_payload = {"start_date": start_date, "end_date": end_date}
            report_data = generate_advisement_report(report_payload, cursor, conn)
            
            if report_data.get("status") == "success":
                csv_data = report_data.get("csv_data", "")
                
                if csv_data:
                    # Decode base64 CSV data
                    csv_content = base64.b64decode(csv_data).decode('utf-8')
                    
                    # Generate filename with timestamp
                    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                    filename = f"advisement_report_{timestamp}.csv"
                    
                    return func.HttpResponse(
                        csv_content,
                        mimetype="text/csv",
                        status_code=200,
                        headers={
                            "Content-Disposition": f"attachment; filename={filename}",
                            **get_cors_headers()
                        }
                    )
                else:
                    return func.HttpResponse(
                        json.dumps({"status": "error", "message": "No CSV data generated"}),
                        mimetype="application/json",
                        status_code=500
                    )
            else:
                return func.HttpResponse(
                    json.dumps(report_data),
                    mimetype="application/json",
                    status_code=500
                )
        elif report_type == "Activities":
            report_payload = {"start_date": start_date, "end_date": end_date}
            report_data = generate_activities_report(report_payload, cursor, conn)
            
            if report_data.get("status") == "success":
                csv_data = report_data.get("csv_data", "")
                
                if csv_data:
                    # Decode base64 CSV data
                    csv_content = base64.b64decode(csv_data).decode('utf-8')
                    
                    # Generate filename with timestamp
                    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                    filename = f"activities_report_{timestamp}.csv"
                    
                    return func.HttpResponse(
                        csv_content,
                        mimetype="text/csv",
                        status_code=200,
                        headers={
                            "Content-Disposition": f"attachment; filename={filename}",
                            **get_cors_headers()
                        }
                    )
                else:
                    return func.HttpResponse(
                        json.dumps({"status": "error", "message": "No CSV data generated"}),
                        mimetype="application/json",
                        status_code=500
                    )
            else:
                return func.HttpResponse(
                    json.dumps(report_data),
                    mimetype="application/json",
                    status_code=500
                )
        elif report_type == "Shark PALS":
            report_payload = {"start_date": start_date, "end_date": end_date}
            report_data = generate_shark_pals_report(report_payload, cursor, conn)
            
            if report_data.get("status") == "success":
                csv_data = report_data.get("csv_data", "")
                
                if csv_data:
                    # Decode base64 CSV data
                    csv_content = base64.b64decode(csv_data).decode('utf-8')
                    
                    # Generate filename with timestamp
                    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                    filename = f"shark_pals_report_{timestamp}.csv"
                    
                    return func.HttpResponse(
                        csv_content,
                        mimetype="text/csv",
                        status_code=200,
                        headers={
                            "Content-Disposition": f"attachment; filename={filename}",
                            **get_cors_headers()
                        }
                    )
                else:
                    return func.HttpResponse(
                        json.dumps({"status": "error", "message": "No CSV data generated"}),
                        mimetype="application/json",
                        status_code=500
                    )
            else:
                return func.HttpResponse(
                    json.dumps(report_data),
                    mimetype="application/json",
                    status_code=500
                )
        elif report_type == "Summer Bridge Program":
            report_payload = {"start_date": start_date, "end_date": end_date}
            report_data = generate_summer_bridge_report(report_payload, cursor, conn)
            
            if report_data.get("status") == "success":
                csv_data = report_data.get("csv_data", "")
                
                if csv_data:
                    # Decode base64 CSV data
                    csv_content = base64.b64decode(csv_data).decode('utf-8')
                    
                    # Generate filename with timestamp
                    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                    filename = f"summer_bridge_report_{timestamp}.csv"
                    
                    return func.HttpResponse(
                        csv_content,
                        mimetype="text/csv",
                        status_code=200,
                        headers={
                            "Content-Disposition": f"attachment; filename={filename}",
                            **get_cors_headers()
                        }
                    )
                else:
                    return func.HttpResponse(
                        json.dumps({"status": "error", "message": "No CSV data generated"}),
                        mimetype="application/json",
                        status_code=500
                    )
            else:
                return func.HttpResponse(
                    json.dumps(report_data),
                    mimetype="application/json",
                    status_code=500
                )
        elif report_type == "Undergraduate Research":
            report_payload = {"start_date": start_date, "end_date": end_date}
            report_data = generate_undergraduate_research_report(report_payload, cursor, conn)
            
            if report_data.get("status") == "success":
                csv_data = report_data.get("csv_data", "")
                
                if csv_data:
                    # Decode base64 CSV data
                    csv_content = base64.b64decode(csv_data).decode('utf-8')
                    
                    # Generate filename with timestamp
                    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                    filename = f"undergraduate_research_report_{timestamp}.csv"
                    
                    return func.HttpResponse(
                        csv_content,
                        mimetype="text/csv",
                        status_code=200,
                        headers={
                            "Content-Disposition": f"attachment; filename={filename}",
                            **get_cors_headers()
                        }
                    )
                else:
                    return func.HttpResponse(
                        json.dumps({"status": "error", "message": "No CSV data generated"}),
                        mimetype="application/json",
                        status_code=500
                    )
            else:
                return func.HttpResponse(
                    json.dumps(report_data),
                    mimetype="application/json",
                    status_code=500
                )
        elif report_type == "Cohort":
            report_payload = {"start_date": start_date, "end_date": end_date}
            report_data = generate_cohort_report(report_payload, cursor, conn)
            
            if report_data.get("status") == "success":
                csv_data = report_data.get("csv_data", "")
                
                if csv_data:
                    # Decode base64 CSV data
                    csv_content = base64.b64decode(csv_data).decode('utf-8')
                    
                    # Generate filename with timestamp
                    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                    filename = f"cohort_report_{timestamp}.csv"
                    
                    return func.HttpResponse(
                        csv_content,
                        mimetype="text/csv",
                        status_code=200,
                        headers={
                            "Content-Disposition": f"attachment; filename={filename}",
                            **get_cors_headers()
                        }
                    )
                else:
                    return func.HttpResponse(
                        json.dumps({"status": "error", "message": "No CSV data generated"}),
                        mimetype="application/json",
                        status_code=500
                    )
            else:
                return func.HttpResponse(
                    json.dumps(report_data),
                    mimetype="application/json",
                    status_code=500
                )
        else:
            return func.HttpResponse(
                json.dumps({"status": "error", "message": f"Report type '{report_type}' not yet implemented"}),
                mimetype="application/json",
                status_code=400
            )
            
    except Exception as e:
        logging.error(f"Error downloading external report: {sanitize_error_message(str(e))}")
        return func.HttpResponse(
            json.dumps({"status": "error", "message": str(e)}),
            mimetype="application/json",
            status_code=500
        )


def test_simple_response(payload, cursor, conn):
    """
    Very simple test function that just returns a static response.
    This helps verify the Azure Function is working at all.
    
    Args:
        payload (dict): Request payload (unused)
        cursor: Database cursor (unused)
        conn: Database connection (unused)
        
    Returns:
        dict: Simple test result
    """
    try:
        return {
            "status": "success",
            "message": "Simple test function is working!",
            "timestamp": str(datetime.now()),
            "function": "test_simple_response"
        }
    except Exception as e:
        return {
            "status": "error",
            "message": f"Simple test failed: {str(e)}"
        }


def test_cohort_connection(payload, cursor, conn):
    """
    Simple test function to check if cohort functions can connect to database.
    
    Args:
        payload (dict): Request payload (unused)
        cursor: Database cursor
        conn: Database connection (unused)
        
    Returns:
        dict: Simple test result
    """
    try:
        logging.info("Testing cohort database connection")
        
        # Simple test query
        test_query = "SELECT 1 as test_value, GETDATE() as current_time"
        cursor.execute(test_query)
        result = cursor.fetchone()
        
        return {
            "status": "success",
            "message": "Database connection successful",
            "test_value": result[0] if result else None,
            "current_time": str(result[1]) if result and result[1] else None
        }
        
    except Exception as e:
        logging.error(f"Error in test_cohort_connection: {sanitize_error_message(str(e))}")
        return {
            "status": "error",
            "message": f"Database connection test failed: {str(e)}"
        }


def diagnose_cohort_table(payload, cursor, conn):
    """
    Diagnostic function to check the cohort table structure and data.
    
    Args:
        payload (dict): Request payload (unused)
        cursor: Database cursor
        conn: Database connection (unused)
        
    Returns:
        dict: Diagnostic information about the cohort table
    """
    try:
        logging.info("Running cohort table diagnostics")
        
        diagnostics = {
            "table_exists": False,
            "procedure_exists": False,
            "record_count": 0,
            "sample_data": None,
            "column_info": None,
            "errors": []
        }
        
        # Check if table exists
        try:
            table_check_query = """
            SELECT COUNT(*) 
            FROM INFORMATION_SCHEMA.TABLES 
            WHERE TABLE_SCHEMA = 'dbo' 
            AND TABLE_NAME = 'Cohort_Analysis_Results'
            """
            cursor.execute(table_check_query)
            diagnostics["table_exists"] = cursor.fetchone()[0] > 0
        except Exception as e:
            diagnostics["errors"].append(f"Table check error: {str(e)}")
        
        # Check if procedure exists
        try:
            procedure_check_query = """
            SELECT COUNT(*) 
            FROM INFORMATION_SCHEMA.ROUTINES 
            WHERE ROUTINE_SCHEMA = 'dbo' 
            AND ROUTINE_NAME = 'Update_Cohort_Analysis'
            """
            cursor.execute(procedure_check_query)
            diagnostics["procedure_exists"] = cursor.fetchone()[0] > 0
        except Exception as e:
            diagnostics["errors"].append(f"Procedure check error: {str(e)}")
        
        # Get column information
        try:
            column_query = """
            SELECT 
                COLUMN_NAME,
                DATA_TYPE,
                IS_NULLABLE,
                CHARACTER_MAXIMUM_LENGTH
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE TABLE_SCHEMA = 'dbo' 
            AND TABLE_NAME = 'Cohort_Analysis_Results'
            ORDER BY ORDINAL_POSITION
            """
            cursor.execute(column_query)
            columns = cursor.fetchall()
            diagnostics["column_info"] = [
                {
                    "name": col[0],
                    "type": col[1],
                    "nullable": col[2],
                    "max_length": col[3]
                }
                for col in columns
            ]
        except Exception as e:
            diagnostics["errors"].append(f"Column info error: {str(e)}")
        
        # Get record count
        try:
            if diagnostics["table_exists"]:
                count_query = "SELECT COUNT(*) FROM [dbo].[Cohort_Analysis_Results]"
                cursor.execute(count_query)
                diagnostics["record_count"] = cursor.fetchone()[0]
        except Exception as e:
            diagnostics["errors"].append(f"Record count error: {str(e)}")
        
        # Get sample data
        try:
            if diagnostics["table_exists"] and diagnostics["record_count"] > 0:
                sample_query = "SELECT TOP 1 * FROM [dbo].[Cohort_Analysis_Results]"
                cursor.execute(sample_query)
                sample_row = cursor.fetchone()
                if sample_row:
                    # Get column names
                    column_names = [desc[0] for desc in cursor.description]
                    # Create sample data dict
                    sample_data = {}
                    for i, col_name in enumerate(column_names):
                        value = sample_row[i]
                        if isinstance(value, (datetime, date)):
                            sample_data[col_name] = value.strftime('%Y-%m-%d %H:%M:%S') if isinstance(value, datetime) else value.strftime('%Y-%m-%d')
                        else:
                            sample_data[col_name] = str(value) if value is not None else None
                    diagnostics["sample_data"] = sample_data
        except Exception as e:
            diagnostics["errors"].append(f"Sample data error: {str(e)}")
        
        # Test the status query
        try:
            if diagnostics["table_exists"] and diagnostics["record_count"] > 0:
                status_query = """
                SELECT 
                    MAX(LastUpdated) as LastUpdateTime,
                    COUNT(*) as TotalRecords,
                    CASE 
                        WHEN MAX(LastUpdated) > DATEADD(HOUR, -24, GETDATE()) THEN 'Up to date'
                        WHEN MAX(LastUpdated) > DATEADD(HOUR, -48, GETDATE()) THEN 'Updated yesterday'
                        ELSE 'Needs update'
                    END as UpdateStatus,
                    MIN(FirstParticipationDate) as EarliestParticipation,
                    MAX(FirstParticipationDate) as LatestParticipation
                FROM [dbo].[Cohort_Analysis_Results]
                """
                cursor.execute(status_query)
                status_result = cursor.fetchone()
                diagnostics["status_query_result"] = {
                    "last_update": str(status_result[0]) if status_result and status_result[0] else None,
                    "total_records": status_result[1] if status_result else None,
                    "update_status": status_result[2] if status_result else None,
                    "earliest_participation": str(status_result[3]) if status_result and status_result[3] else None,
                    "latest_participation": str(status_result[4]) if status_result and status_result[4] else None
                }
        except Exception as e:
            diagnostics["errors"].append(f"Status query error: {str(e)}")
        
        return {
            "status": "success",
            "diagnostics": diagnostics
        }
        
    except Exception as e:
        logging.error(f"Error in cohort diagnostics: {sanitize_error_message(str(e))}")
        return {
            "status": "error",
            "message": f"Diagnostic error: {str(e)}"
        }
