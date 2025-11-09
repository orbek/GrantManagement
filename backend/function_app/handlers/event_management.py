import json
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id

import azure.functions as func


def list_events(payload, cursor, conn):
    cursor.execute(
        """
            SELECT e.Event_ID, e.Date, et.EventTypeName, e.Title, e.Presenter, e.Time, e.EventLocation, e.EventTypeID
            FROM Events e JOIN dim_eventstype et ON e.EventTypeID = et.EventTypeID
        """
    )
    rows = cursor.fetchall()
    events = [
        [
            r[0],
            r[1].strftime("%Y-%m-%d") if r[1] else None,
            r[2],
            r[3],
            r[4],
            r[5].strftime("%H:%M:%S") if r[5] else None,
            r[6],
            r[7],
        ]
        for r in rows
    ]
    return func.HttpResponse(json.dumps(events), mimetype="application/json", status_code=200)


def get_event_types(payload, cursor, conn):
    cursor.execute("SELECT EventTypeID, EventTypeName FROM dim_eventstype")
    rows = cursor.fetchall()
    event_types = {str(r[0]): r[1] for r in rows}
    return func.HttpResponse(json.dumps(event_types), mimetype="application/json", status_code=200)


def add_event(payload, cursor, conn):
    e = payload
    cursor.execute(
        """INSERT INTO Events (Date, EventTypeID, Title, Presenter, Time, EventLocation, EventFormat)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (
            e["event_date"],
            e["event_type_id"],
            e["title"],
            e["presenter"],
            e["event_time"],
            e["location"],
            e.get("event_format", "In-Person"),
        ),
    )
    
    # Get the ID of the newly created event using SCOPE_IDENTITY() for SQL Server
    cursor.execute("SELECT SCOPE_IDENTITY()")
    result = cursor.fetchone()
    event_id = int(result[0]) if result and result[0] is not None else None
    conn.commit()
    
    # Return JSON response with success status and event ID
    response_data = {
        "status": "success",
        "message": "Event created successfully",
        "event_id": event_id,
        "event_title": e["title"]
    }
    return func.HttpResponse(
        globals()['json'].dumps(response_data), 
        mimetype="application/json", 
        status_code=200
    )


def edit_event(payload, cursor, conn):
    e = payload
    cursor.execute(
        """UPDATE Events SET Date = ?, EventTypeID = ?, Title = ?, Presenter = ?, Time = ?, EventLocation = ?, EventFormat = ? WHERE Event_ID = ?""",
        (
            e["event_date"],
            e["event_type_id"],
            e["title"],
            e["presenter"],
            e["event_time"],
            e["location"],
            e.get("event_format", "In-Person"),
            e["event_id"],
        ),
    )
    conn.commit()
    
    # Return JSON response with success status
    response_data = {
        "status": "success",
        "message": "Event updated successfully",
        "event_id": e["event_id"],
        "event_title": e["title"]
    }
    return func.HttpResponse(
        globals()['json'].dumps(response_data), 
        mimetype="application/json", 
        status_code=200
    )


def delete_event(payload, cursor, conn):
    event_id = payload["event_id"]
    cursor.execute("DELETE FROM Events WHERE Event_ID = ?", (event_id,))
    conn.commit()
    
    # Return JSON response with success status
    response_data = {
        "status": "success",
        "message": "Event deleted successfully",
        "event_id": event_id
    }
    return func.HttpResponse(
        globals()['json'].dumps(response_data), 
        mimetype="application/json", 
        status_code=200
    )


def get_events_by_date(payload, cursor, conn):
    date = payload["date"]
    cursor.execute(
        """
            SELECT e.Event_ID, e.Date, et.EventTypeName AS EventType, e.Title, e.Presenter, e.Time
            FROM Events e JOIN dim_eventstype et ON e.EventTypeID = et.EventTypeID
            WHERE e.Date = ? ORDER BY e.Time
        """,
        (date,),
    )
    events = [
        {
            "event_id": r[0],
            "date": r[1].strftime("%Y-%m-%d") if hasattr(r[1], "strftime") else str(r[1]),
            "event_type": r[2],
            "title": r[3],
            "presenter": r[4],
            "time": r[5].strftime("%H:%M:%S") if r[5] else None,
        }
        for r in cursor.fetchall()
    ]
    return func.HttpResponse(globals()['json'].dumps(events), mimetype="application/json", status_code=200)
