"""
Awareness Campaigns Management Handler
Handles CRUD operations for Community of Interest (COI) tracking - Grant Objective 2
"""

import pyodbc
import logging
import json
import azure.functions as func
from datetime import datetime
from typing import Dict, Any, Optional


def _list_campaigns(conn: pyodbc.Connection, payload: Dict[str, Any]) -> Dict[str, Any]:
    """List all awareness campaigns with optional filtering."""
    grant_year = payload.get('grant_year')
    include_inactive = payload.get('include_inactive', False)

    cursor = conn.cursor()

    try:
        query = """
            SELECT
                CampaignID,
                CampaignDate,
                Description,
                CampaignSize,
                Method,
                GrantYear,
                Notes,
                CreatedBy,
                CreatedDate,
                ModifiedBy,
                ModifiedDate,
                IsActive
            FROM Awareness_Campaigns
            WHERE 1=1
        """

        params = []

        if grant_year:
            query += " AND GrantYear = ?"
            params.append(grant_year)

        if not include_inactive:
            query += " AND IsActive = 1"

        query += " ORDER BY CampaignDate DESC, CampaignID DESC"

        cursor.execute(query, *params)

        campaigns = []
        for row in cursor.fetchall():
            campaigns.append({
                'campaign_id': row.CampaignID,
                'campaign_date': row.CampaignDate.isoformat() if row.CampaignDate else None,
                'description': row.Description,
                'campaign_size': row.CampaignSize,
                'method': row.Method,
                'grant_year': row.GrantYear,
                'notes': row.Notes,
                'created_by': row.CreatedBy,
                'created_date': row.CreatedDate.isoformat() if row.CreatedDate else None,
                'modified_by': row.ModifiedBy,
                'modified_date': row.ModifiedDate.isoformat() if row.ModifiedDate else None,
                'is_active': bool(row.IsActive)
            })

        return {
            'status': 'success',
            'campaigns': campaigns,
            'count': len(campaigns)
        }

    finally:
        cursor.close()


def _get_campaign(conn: pyodbc.Connection, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Get a specific campaign by ID."""
    campaign_id = payload.get('campaign_id')

    if not campaign_id:
        return {'status': 'error', 'message': 'campaign_id is required'}

    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT
                CampaignID,
                CampaignDate,
                Description,
                CampaignSize,
                Method,
                GrantYear,
                Notes,
                CreatedBy,
                CreatedDate,
                ModifiedBy,
                ModifiedDate,
                IsActive
            FROM Awareness_Campaigns
            WHERE CampaignID = ?
        """, campaign_id)

        row = cursor.fetchone()

        if not row:
            return {'status': 'error', 'message': 'Campaign not found'}

        campaign = {
            'campaign_id': row.CampaignID,
            'campaign_date': row.CampaignDate.isoformat() if row.CampaignDate else None,
            'description': row.Description,
            'campaign_size': row.CampaignSize,
            'method': row.Method,
            'grant_year': row.GrantYear,
            'notes': row.Notes,
            'created_by': row.CreatedBy,
            'created_date': row.CreatedDate.isoformat() if row.CreatedDate else None,
            'modified_by': row.ModifiedBy,
            'modified_date': row.ModifiedDate.isoformat() if row.ModifiedDate else None,
            'is_active': bool(row.IsActive)
        }

        return {
            'status': 'success',
            'campaign': campaign
        }

    finally:
        cursor.close()


def _create_campaign(conn: pyodbc.Connection, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Create a new awareness campaign."""
    required_fields = ['campaign_date', 'description', 'campaign_size', 'method', 'grant_year']

    for field in required_fields:
        if field not in payload:
            return {'status': 'error', 'message': f'{field} is required'}

    campaign_date = payload.get('campaign_date')
    description = payload.get('description')
    campaign_size = payload.get('campaign_size')
    method = payload.get('method')
    grant_year = payload.get('grant_year')
    notes = payload.get('notes')
    created_by = payload.get('created_by', 'system')

    cursor = conn.cursor()

    try:
        cursor.execute("""
            INSERT INTO Awareness_Campaigns
                (CampaignDate, Description, CampaignSize, Method, GrantYear, Notes, CreatedBy, CreatedDate, ModifiedDate, IsActive)
            VALUES
                (?, ?, ?, ?, ?, ?, ?, GETDATE(), GETDATE(), 1)
        """, campaign_date, description, campaign_size, method, grant_year, notes, created_by)

        conn.commit()

        # Get the new ID
        cursor.execute("SELECT @@IDENTITY AS campaign_id")
        result = cursor.fetchone()
        campaign_id = result.campaign_id if result else None

        return {
            'status': 'success',
            'message': 'Campaign created successfully',
            'campaign_id': campaign_id
        }

    except Exception as e:
        conn.rollback()
        logging.error(f"Error creating campaign: {str(e)}")
        return {'status': 'error', 'message': f'Failed to create campaign: {str(e)}'}

    finally:
        cursor.close()


def _update_campaign(conn: pyodbc.Connection, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Update an existing campaign."""
    campaign_id = payload.get('campaign_id')

    if not campaign_id:
        return {'status': 'error', 'message': 'campaign_id is required'}

    # Build update query dynamically based on provided fields
    update_fields = []
    params = []

    if 'campaign_date' in payload:
        update_fields.append("CampaignDate = ?")
        params.append(payload['campaign_date'])

    if 'description' in payload:
        update_fields.append("Description = ?")
        params.append(payload['description'])

    if 'campaign_size' in payload:
        update_fields.append("CampaignSize = ?")
        params.append(payload['campaign_size'])

    if 'method' in payload:
        update_fields.append("Method = ?")
        params.append(payload['method'])

    if 'grant_year' in payload:
        update_fields.append("GrantYear = ?")
        params.append(payload['grant_year'])

    if 'notes' in payload:
        update_fields.append("Notes = ?")
        params.append(payload['notes'])

    if 'is_active' in payload:
        update_fields.append("IsActive = ?")
        params.append(1 if payload['is_active'] else 0)

    if not update_fields:
        return {'status': 'error', 'message': 'No fields to update'}

    # Add modified by and date
    update_fields.append("ModifiedBy = ?")
    update_fields.append("ModifiedDate = GETDATE()")
    params.append(payload.get('modified_by', 'system'))

    # Add campaign_id for WHERE clause
    params.append(campaign_id)

    cursor = conn.cursor()

    try:
        query = f"""
            UPDATE Awareness_Campaigns
            SET {', '.join(update_fields)}
            WHERE CampaignID = ?
        """

        cursor.execute(query, *params)
        conn.commit()

        if cursor.rowcount == 0:
            return {'status': 'error', 'message': 'Campaign not found'}

        return {
            'status': 'success',
            'message': 'Campaign updated successfully',
            'rows_affected': cursor.rowcount
        }

    except Exception as e:
        conn.rollback()
        logging.error(f"Error updating campaign: {str(e)}")
        return {'status': 'error', 'message': f'Failed to update campaign: {str(e)}'}

    finally:
        cursor.close()


def _delete_campaign(conn: pyodbc.Connection, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Soft delete a campaign (set IsActive to 0)."""
    campaign_id = payload.get('campaign_id')

    if not campaign_id:
        return {'status': 'error', 'message': 'campaign_id is required'}

    modified_by = payload.get('modified_by', 'system')

    cursor = conn.cursor()

    try:
        cursor.execute("""
            UPDATE Awareness_Campaigns
            SET IsActive = 0,
                ModifiedBy = ?,
                ModifiedDate = GETDATE()
            WHERE CampaignID = ?
        """, modified_by, campaign_id)

        conn.commit()

        if cursor.rowcount == 0:
            return {'status': 'error', 'message': 'Campaign not found'}

        return {
            'status': 'success',
            'message': 'Campaign deleted successfully'
        }

    except Exception as e:
        conn.rollback()
        logging.error(f"Error deleting campaign: {str(e)}")
        return {'status': 'error', 'message': f'Failed to delete campaign: {str(e)}'}

    finally:
        cursor.close()


def _get_campaigns_summary(conn: pyodbc.Connection, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Get summary statistics for campaigns by grant year."""
    grant_year = payload.get('grant_year')

    cursor = conn.cursor()

    try:
        if grant_year:
            # Summary for specific year
            cursor.execute("""
                SELECT
                    COUNT(*) as total_campaigns,
                    SUM(CampaignSize) as total_students_reached,
                    MIN(CampaignDate) as earliest_campaign,
                    MAX(CampaignDate) as latest_campaign,
                    COUNT(DISTINCT Method) as unique_methods
                FROM Awareness_Campaigns
                WHERE GrantYear = ? AND IsActive = 1
            """, grant_year)

            row = cursor.fetchone()

            if row:
                summary = {
                    'grant_year': grant_year,
                    'total_campaigns': row.total_campaigns or 0,
                    'total_students_reached': row.total_students_reached or 0,
                    'earliest_campaign': row.earliest_campaign.isoformat() if row.earliest_campaign else None,
                    'latest_campaign': row.latest_campaign.isoformat() if row.latest_campaign else None,
                    'unique_methods': row.unique_methods or 0,
                    'target': 500,
                    'percentage_of_target': round(((row.total_students_reached or 0) / 500) * 100, 2)
                }
            else:
                summary = {
                    'grant_year': grant_year,
                    'total_campaigns': 0,
                    'total_students_reached': 0,
                    'target': 500,
                    'percentage_of_target': 0
                }

            return {
                'status': 'success',
                'summary': summary
            }
        else:
            # Summary for all years
            cursor.execute("""
                SELECT
                    GrantYear,
                    COUNT(*) as total_campaigns,
                    SUM(CampaignSize) as total_students_reached,
                    MIN(CampaignDate) as earliest_campaign,
                    MAX(CampaignDate) as latest_campaign
                FROM Awareness_Campaigns
                WHERE IsActive = 1
                GROUP BY GrantYear
                ORDER BY GrantYear
            """)

            summaries = []
            for row in cursor.fetchall():
                summaries.append({
                    'grant_year': row.GrantYear,
                    'total_campaigns': row.total_campaigns or 0,
                    'total_students_reached': row.total_students_reached or 0,
                    'earliest_campaign': row.earliest_campaign.isoformat() if row.earliest_campaign else None,
                    'latest_campaign': row.latest_campaign.isoformat() if row.latest_campaign else None,
                    'target': 500,
                    'percentage_of_target': round(((row.total_students_reached or 0) / 500) * 100, 2)
                })

            return {
                'status': 'success',
                'summaries': summaries
            }

    finally:
        cursor.close()


# Azure Functions Handler Functions (matching expected signature: payload, cursor, conn)

def list_campaigns(payload, cursor, conn):
    """Handler for listing awareness campaigns - matches Azure Functions signature."""
    try:
        result = _list_campaigns(conn, payload)
        return func.HttpResponse(
            json.dumps(result),
            mimetype="application/json",
            status_code=200
        )
    except Exception as e:
        logging.error(f"Error listing campaigns: {str(e)}")
        return func.HttpResponse(
            json.dumps({'status': 'error', 'message': str(e)}),
            mimetype="application/json",
            status_code=500
        )


def get_campaign(payload, cursor, conn):
    """Handler for getting a single campaign - matches Azure Functions signature."""
    try:
        result = _get_campaign(conn, payload)
        status_code = 200 if result.get('status') == 'success' else 400
        return func.HttpResponse(
            json.dumps(result),
            mimetype="application/json",
            status_code=status_code
        )
    except Exception as e:
        logging.error(f"Error getting campaign: {str(e)}")
        return func.HttpResponse(
            json.dumps({'status': 'error', 'message': str(e)}),
            mimetype="application/json",
            status_code=500
        )


def create_campaign(payload, cursor, conn):
    """Handler for creating a campaign - matches Azure Functions signature."""
    try:
        result = _create_campaign(conn, payload)
        status_code = 201 if result.get('status') == 'success' else 400
        return func.HttpResponse(
            json.dumps(result),
            mimetype="application/json",
            status_code=status_code
        )
    except Exception as e:
        logging.error(f"Error creating campaign: {str(e)}")
        return func.HttpResponse(
            json.dumps({'status': 'error', 'message': str(e)}),
            mimetype="application/json",
            status_code=500
        )


def update_campaign(payload, cursor, conn):
    """Handler for updating a campaign - matches Azure Functions signature."""
    try:
        result = _update_campaign(conn, payload)
        status_code = 200 if result.get('status') == 'success' else 400
        return func.HttpResponse(
            json.dumps(result),
            mimetype="application/json",
            status_code=status_code
        )
    except Exception as e:
        logging.error(f"Error updating campaign: {str(e)}")
        return func.HttpResponse(
            json.dumps({'status': 'error', 'message': str(e)}),
            mimetype="application/json",
            status_code=500
        )


def delete_campaign(payload, cursor, conn):
    """Handler for deleting a campaign - matches Azure Functions signature."""
    try:
        result = _delete_campaign(conn, payload)
        status_code = 200 if result.get('status') == 'success' else 400
        return func.HttpResponse(
            json.dumps(result),
            mimetype="application/json",
            status_code=status_code
        )
    except Exception as e:
        logging.error(f"Error deleting campaign: {str(e)}")
        return func.HttpResponse(
            json.dumps({'status': 'error', 'message': str(e)}),
            mimetype="application/json",
            status_code=500
        )


def get_campaigns_summary(payload, cursor, conn):
    """Handler for getting campaigns summary - matches Azure Functions signature."""
    try:
        result = _get_campaigns_summary(conn, payload)
        return func.HttpResponse(
            json.dumps(result),
            mimetype="application/json",
            status_code=200
        )
    except Exception as e:
        logging.error(f"Error getting campaigns summary: {str(e)}")
        return func.HttpResponse(
            json.dumps({'status': 'error', 'message': str(e)}),
            mimetype="application/json",
            status_code=500
        )
