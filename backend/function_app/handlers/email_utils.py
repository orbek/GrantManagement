import os
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id

import smtplib
import logging
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText


def send_email(to_address, subject, body, html=False):
    try:
        # Validate to_address
        if not to_address:
            raise Exception("Recipient email address is required (to_address is None or empty).")

        smtp_server = os.getenv("SMTP_SERVER") or "smtp.gmail.com"
        smtp_port = int(os.getenv("SMTP_PORT") or 587)
        smtp_user = os.getenv("GMAIL_ADDRESS")
        smtp_password = os.getenv("GMAIL_PASSWORD")
        from_address = smtp_user

        if not smtp_user or not smtp_password:
            raise Exception("Missing email credentials (GMAIL_ADDRESS or GMAIL_PASSWORD).")

        # Handle comma-separated email addresses
        if isinstance(to_address, str):
            # Split by comma and strip whitespace from each email
            to_addresses = [email.strip() for email in to_address.split(',') if email.strip()]
        elif isinstance(to_address, list):
            to_addresses = to_address
        else:
            raise Exception(f"Invalid to_address type: {type(to_address)}")

        if not to_addresses:
            raise Exception("No valid recipient email addresses found.")

        msg = MIMEMultipart()
        msg['From'] = from_address
        msg['To'] = ', '.join(to_addresses)  # Display all recipients in header
        msg['Subject'] = subject
        content_type = 'html' if html else 'plain'
        msg.attach(MIMEText(body, content_type))

        with smtplib.SMTP(smtp_server, smtp_port) as server:
            server.starttls()
            server.login(smtp_user, smtp_password)
            # sendmail expects a list of recipients
            server.sendmail(from_address, to_addresses, msg.as_string())

        logging.info(f"Email sent to {len(to_addresses)} recipient(s): {', '.join(to_addresses)}")
    except Exception as e:
        logging.error(f"Failed to send email: {e}")
        raise


def event_attendance_email(student_name, event_details):
    return f"""Dear {student_name},

We have confirmed your attendance for the following event:

{event_details}

Best regards,

STEM PACTS Team
"""
