import azure.functions as func
import datetime
import json
import logging
import pytz
from croniter import croniter

from function_app import get_db_connection
from function_app.handlers import weekly_report


def get_fiscal_year_start(reference_date):
    """
    Calculate the grant year start date (October 1) based on a reference date.
    Grant year runs from October 1 to September 30.

    Examples:
    - If reference_date is 2025-10-06 (October), grant year start is 2025-10-01
    - If reference_date is 2025-09-15 (September), grant year start is 2024-10-01
    """
    if reference_date.month >= 10:  # October to December
        return datetime.date(reference_date.year, 10, 1)
    else:  # January to September
        return datetime.date(reference_date.year - 1, 10, 1)


def should_run(cron_expr, tz_offset, now):
    """Return True if cron schedule is due at the current time."""
    try:
        # Handle timezone
        if tz_offset:
            tz = pytz.FixedOffset(tz_offset * 60)
            local_time = now.astimezone(tz)
        else:
            local_time = now
            
        # Convert to naive datetime for croniter
        naive_time = local_time.replace(tzinfo=None)
        
        # Create croniter instance
        itr = croniter(cron_expr, naive_time)
        
        # Get the previous scheduled time
        prev_run = itr.get_prev(datetime.datetime)
        
        # Calculate time difference in seconds since the last scheduled time
        time_since_prev = (naive_time - prev_run).total_seconds()
        
        # Should run if the previous scheduled time was within the last 5 minutes (300 seconds)
        # This accounts for the Azure Function running every minute and gives a 5-minute window
        should_execute = 0 <= time_since_prev <= 300
        
        logging.info(f"Cron check: expr={cron_expr}, local_time={local_time}, prev_run={prev_run}, time_diff={time_since_prev:.0f}s, should_run={should_execute}")
        
        return should_execute
        
    except Exception as e:
        logging.error("Invalid cron expression %s: %s", cron_expr, e)
        return False


def main(mytimer: func.TimerRequest) -> None:
    utc_now = datetime.datetime.utcnow().replace(tzinfo=pytz.utc)
    conn = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT ConfigID, PeriodType, CustomStartDate, CustomEndDate,
                   Recipients, IncludeAIInsights, CronExpression, TimezoneOffset
            FROM WeeklyReportConfig
            WHERE ScheduleEnabled = 1 AND IsActive = 1
            """        )
        rows = cursor.fetchall()
        for row in rows:
            (cfg_id, period_type, c_start, c_end, recips,
             include_ai, cron_expr, tz_offset) = row
            if cron_expr and not should_run(cron_expr, tz_offset, utc_now):
                continue
              # Handle recipients format - could be JSON array or plain string
            try:
                if isinstance(recips, str):
                    if recips.startswith('[') and recips.endswith(']'):
                        # It's a JSON array string like ["email1@domain.com", "email2@domain.com"]
                        recipients_list = json.loads(recips)
                        if isinstance(recipients_list, list):
                            # Join list elements with commas
                            recipients = ",".join(recipients_list)
                        else:
                            recipients = str(recipients_list)
                    else:
                        # It's a plain string - use as is
                        recipients = recips
                else:
                    recipients = str(recips)
            except (json.JSONDecodeError, TypeError) as e:
                logging.warning(f"Failed to parse recipients '{recips}': {e}, using as string")
                recipients = str(recips)
            
            today = utc_now.date()
            if period_type == "weekly":
                start_date = today - datetime.timedelta(days=7)
                end_date = today - datetime.timedelta(days=1)
            elif period_type == "monthly":
                first = (today.replace(day=1) - datetime.timedelta(days=1)).replace(day=1)
                end_date = first + datetime.timedelta(days=first.replace(month=first.month % 12 + 1, day=1).toordinal() - first.toordinal() - 1)
                start_date = first
            else:
                start_date = c_start or (today - datetime.timedelta(days=7))
                end_date = c_end or (today - datetime.timedelta(days=1))

            # Calculate grant year start (October 1)
            fiscal_year_start = get_fiscal_year_start(end_date)

            logging.info(f"Processing config {cfg_id}: {period_type} report from {start_date} to {end_date} for {recipients}")
            logging.info(f"Grant year start: {fiscal_year_start}")

            resp = weekly_report.generate_weekly_report({
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "ytd_start": fiscal_year_start.isoformat(),
                "include_ai": bool(include_ai),
            }, cursor, conn)

            if resp.status_code != 200:
                logging.error("Failed to generate report for config %s", cfg_id)
                continue

            data = json.loads(resp.get_body())
            weekly = data.get('weekly', {})
            ytd = data.get('ytd', {})
            ai_summary = data.get('ai_summary', '')

            # Build HTML email body
            subject = f"Weekly Report {start_date.strftime('%m/%d/%Y')} - {end_date.strftime('%m/%d/%Y')}"
            body = f"""
            <html>
            <head>
                <style>
                    body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
                    h2 {{ color: #1e3a5f; border-bottom: 2px solid #2c5082; padding-bottom: 10px; }}
                    h3 {{ color: #2c5082; margin-top: 20px; }}
                    ul {{ list-style-type: none; padding-left: 0; }}
                    li {{ margin-bottom: 8px; padding: 8px; background-color: #f5f5f5; border-radius: 4px; }}
                    .summary {{ background-color: #e8f4f8; padding: 15px; border-radius: 8px; margin: 20px 0; }}
                </style>
            </head>
            <body>
                <h2>📊 STEM PACTS Weekly Report</h2>
                <p><strong>Period:</strong> {start_date.strftime('%B %d, %Y')} - {end_date.strftime('%B %d, %Y')}</p>

                {f'<div class="summary"><h3>🤖 AI Insights</h3><p>{ai_summary}</p></div>' if ai_summary else ''}

                <h3>📈 Weekly Metrics ({start_date.strftime('%m/%d')} - {end_date.strftime('%m/%d')})</h3>
                <ul>
                    <li><b>Tutoring Sessions:</b> {weekly.get('tutoring_sessions', 0)}</li>
                    <li><b>Event Attendance:</b> {weekly.get('event_attendance', 0)}</li>
                    <li><b>REEFS Attendance:</b> {weekly.get('reefs_attendance', 0)}</li>
                    <li><b>Advisement Interactions:</b> {weekly.get('advisement_interactions', 0)}</li>
                    <li><b>Undergraduate Research:</b> {weekly.get('undergrad_research', 0)}</li>
                    <li><b>Feedback Responses:</b> {weekly.get('feedback_responses', 0)} (avg {weekly.get('avg_feedback_score', 0)})</li>
                </ul>

                <h3>📊 Grant Year-to-Date Metrics</h3>
                <ul>
                    <li><b>Tutoring Sessions (YTD):</b> {ytd.get('tutoring_sessions', 0)}</li>
                    <li><b>Event Attendance (YTD):</b> {ytd.get('event_attendance', 0)}</li>
                    <li><b>REEFS Attendance (YTD):</b> {ytd.get('reefs_attendance', 0)}</li>
                    <li><b>Advisement Interactions (YTD):</b> {ytd.get('advisement_interactions', 0)}</li>
                    <li><b>Undergraduate Research (YTD):</b> {ytd.get('undergrad_research', 0)}</li>
                    <li><b>Summer Bridge Participants (YTD):</b> {ytd.get('summer_bridge_participants', 0)}</li>
                    <li><b>Feedback Responses (YTD):</b> {ytd.get('feedback_responses', 0)} (avg {ytd.get('avg_feedback_score', 0)})</li>
                </ul>

                <p style="margin-top: 30px; color: #666; font-size: 12px;">
                    This is an automated report from the STEM PACTS system.
                </p>
            </body>
            </html>
            """

            logging.info(f"Sending scheduled report to {recipients} with subject: {subject}")

            try:
                weekly_report.send_generic_email({
                    "to": recipients,
                    "subject": subject,
                    "body": body,
                    "html": True,
                }, cursor, conn)
                logging.info(f"Successfully sent scheduled report for config {cfg_id}")
            except Exception as email_error:
                logging.error(f"Failed to send email for config {cfg_id}: {email_error}")
        conn.commit()
    except Exception as e:
        logging.error("Scheduled report error: %s", e)
    finally:
        if conn:
            conn.close()
