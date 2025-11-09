import json
from ..utils.security import get_cors_headers, sanitize_error_message, validate_input_string, validate_numeric_id

import azure.functions as func


def list_class_codes(payload, cursor, conn):
    cursor.execute("SELECT ClassCodeID, ClassCode FROM ClassCodes")
    rows = cursor.fetchall()
    codes = [[r[0], r[1]] for r in rows]
    return func.HttpResponse(json.dumps(codes), mimetype="application/json", status_code=200)


def add_class_code(payload, cursor, conn):
    cursor.execute("INSERT INTO ClassCodes (ClassCode) VALUES (?)", (payload["class_code"],))
    conn.commit()
    return func.HttpResponse("Class code added", status_code=200)


def delete_class_code(payload, cursor, conn):
    cursor.execute("DELETE FROM ClassCodes WHERE ClassCodeID = ?", (payload["class_code_id"],))
    conn.commit()
    return func.HttpResponse("Class code deleted", status_code=200)
