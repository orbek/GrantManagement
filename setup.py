#!/usr/bin/env python3
"""
Grant Tracking System - Interactive Setup Script
Version: 1.0
Date: 2025-11-09

This script guides you through the setup process for deploying a new
grant tracking system. It will collect all necessary configuration
settings and generate the required configuration files.
"""

import os
import sys
import json
import re
import secrets
from pathlib import Path
from datetime import datetime

# Color codes for terminal output
class Colors:
    HEADER = '\033[95m'
    OKBLUE = '\033[94m'
    OKCYAN = '\033[96m'
    OKGREEN = '\033[92m'
    WARNING = '\033[93m'
    FAIL = '\033[91m'
    ENDC = '\033[0m'
    BOLD = '\033[1m'
    UNDERLINE = '\033[4m'

def print_header(text):
    """Print a styled header"""
    print(f"\n{Colors.HEADER}{Colors.BOLD}{'='*60}{Colors.ENDC}")
    print(f"{Colors.HEADER}{Colors.BOLD}{text.center(60)}{Colors.ENDC}")
    print(f"{Colors.HEADER}{Colors.BOLD}{'='*60}{Colors.ENDC}\n")

def print_success(text):
    """Print success message"""
    print(f"{Colors.OKGREEN}✓ {text}{Colors.ENDC}")

def print_error(text):
    """Print error message"""
    print(f"{Colors.FAIL}✗ {text}{Colors.ENDC}")

def print_warning(text):
    """Print warning message"""
    print(f"{Colors.WARNING}⚠ {text}{Colors.ENDC}")

def print_info(text):
    """Print info message"""
    print(f"{Colors.OKCYAN}ℹ {text}{Colors.ENDC}")

def prompt_input(prompt_text, default=None, required=True):
    """Prompt user for input with optional default"""
    if default:
        full_prompt = f"{prompt_text} [{default}]: "
    else:
        full_prompt = f"{prompt_text}: "

    while True:
        value = input(full_prompt).strip()

        if value:
            return value
        elif default:
            return default
        elif not required:
            return ""
        else:
            print_error("This field is required. Please enter a value.")

def prompt_yes_no(prompt_text, default=True):
    """Prompt user for yes/no question"""
    default_str = "Y/n" if default else "y/N"
    response = input(f"{prompt_text} [{default_str}]: ").strip().lower()

    if response == "":
        return default
    return response in ['y', 'yes']

def validate_email(email):
    """Validate email format"""
    pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    return re.match(pattern, email) is not None

def generate_secure_key(length=32):
    """Generate a secure random key"""
    return secrets.token_urlsafe(length)

def validate_sql_identifier(name):
    """Validate SQL database/server name"""
    # Basic validation - alphanumeric, underscore, hyphen
    pattern = r'^[a-zA-Z0-9_\-\.]+$'
    return re.match(pattern, name) is not None

class SetupWizard:
    def __init__(self):
        self.config = {}
        self.script_dir = Path(__file__).parent

    def run(self):
        """Run the complete setup wizard"""
        try:
            self.print_welcome()
            self.collect_grant_info()
            self.collect_database_config()
            self.collect_backend_config()
            self.collect_frontend_config()
            self.collect_email_config()
            self.review_configuration()

            if prompt_yes_no("\nProceed with generating configuration files?", True):
                self.generate_config_files()
                self.update_sql_scripts()
                self.print_next_steps()
                print_success("\nSetup completed successfully!")
            else:
                print_warning("\nSetup cancelled. No files were modified.")

        except KeyboardInterrupt:
            print_warning("\n\nSetup interrupted by user. No files were modified.")
            sys.exit(1)
        except Exception as e:
            print_error(f"\n\nAn error occurred: {e}")
            sys.exit(1)

    def print_welcome(self):
        """Print welcome message"""
        print_header("Grant Tracking System Setup Wizard")
        print("Welcome! This wizard will guide you through setting up your")
        print("grant tracking system. Please have the following information ready:")
        print()
        print("  • Grant program name and details")
        print("  • SQL Server/Azure SQL Database information")
        print("  • Azure Functions settings (if deploying to Azure)")
        print("  • Email configuration for notifications")
        print()
        print_info("Press Ctrl+C at any time to cancel setup")
        print()
        input("Press Enter to continue...")

    def collect_grant_info(self):
        """Collect grant program information"""
        print_header("Grant Program Information")

        self.config['grant_name'] = prompt_input(
            "Grant program name (e.g., 'STEM PACTS', 'NSF Grant 2024')"
        )

        self.config['grant_year'] = prompt_input(
            "Grant year (e.g., '2024', '2024-2025')",
            default=str(datetime.now().year)
        )

        self.config['institution_name'] = prompt_input(
            "Institution/Organization name"
        )

        self.config['app_name'] = prompt_input(
            "Application name (no spaces, used for naming)",
            default=self.config['grant_name'].replace(' ', '_')
        )

        print_success("Grant information collected")

    def collect_database_config(self):
        """Collect database configuration"""
        print_header("Database Configuration")

        print("Choose your database environment:")
        print("  1. Azure SQL Database (Production)")
        print("  2. Local SQL Server (Development)")
        print()

        db_choice = prompt_input("Enter choice (1 or 2)", default="1")

        if db_choice == "1":
            self.config['db_type'] = 'azure'
            self.config['db_server'] = prompt_input(
                "Azure SQL Server name (e.g., 'myserver.database.windows.net')"
            )

            while not self.config['db_server'].endswith('.database.windows.net'):
                if prompt_yes_no(f"Did you mean '{self.config['db_server']}.database.windows.net'?", True):
                    self.config['db_server'] = f"{self.config['db_server']}.database.windows.net"
                    break
                else:
                    self.config['db_server'] = prompt_input(
                        "Azure SQL Server name (e.g., 'myserver.database.windows.net')"
                    )
        else:
            self.config['db_type'] = 'local'
            self.config['db_server'] = prompt_input(
                "SQL Server hostname",
                default="localhost"
            )

        self.config['db_name'] = prompt_input(
            "Database name",
            default=f"{self.config['app_name']}_DB"
        )

        while not validate_sql_identifier(self.config['db_name']):
            print_error("Invalid database name. Use only letters, numbers, underscores, and hyphens.")
            self.config['db_name'] = prompt_input("Database name")

        self.config['db_username'] = prompt_input("Database username")
        self.config['db_password'] = prompt_input("Database password")

        if len(self.config['db_password']) < 8:
            print_warning("Password is less than 8 characters. Consider using a stronger password.")

        print_success("Database configuration collected")

    def collect_backend_config(self):
        """Collect backend configuration"""
        print_header("Backend Configuration")

        print("The backend uses Azure Functions. You can deploy to Azure or run locally.")
        print()

        deploy_to_azure = prompt_yes_no("Will you deploy to Azure Functions?", True)

        if deploy_to_azure:
            self.config['backend_type'] = 'azure'
            self.config['function_app_name'] = prompt_input(
                "Azure Function App name (e.g., 'mygrant-api')"
            )
            self.config['function_url'] = f"https://{self.config['function_app_name']}.azurewebsites.net"

            print_info("You'll need to create the Azure Function App separately")
            print_info("For Azure Web Jobs Storage, you'll need a Storage Account")

            self.config['storage_account_name'] = prompt_input(
                "Azure Storage Account name (for Functions)",
                required=False
            )

            if self.config['storage_account_name']:
                self.config['storage_connection'] = f"DefaultEndpointsProtocol=https;AccountName={self.config['storage_account_name']};AccountKey=YOUR_KEY_HERE;EndpointSuffix=core.windows.net"
            else:
                self.config['storage_connection'] = ""
        else:
            self.config['backend_type'] = 'local'
            self.config['function_url'] = "http://localhost:7071"
            self.config['storage_connection'] = ""

        # Generate secure function key
        print()
        print("Generating secure API key for backend authentication...")
        self.config['function_key'] = generate_secure_key(32)
        print_success(f"Generated key: {self.config['function_key'][:20]}...")

        print_success("Backend configuration collected")

    def collect_frontend_config(self):
        """Collect frontend configuration"""
        print_header("Frontend Configuration")

        print("The frontend is a Next.js application.")
        print()

        deploy_frontend = prompt_yes_no("Will you deploy to production?", False)

        if deploy_frontend:
            self.config['frontend_type'] = 'production'
            self.config['app_url'] = prompt_input(
                "Frontend URL (e.g., 'https://mygrant.azurewebsites.net')"
            )
        else:
            self.config['frontend_type'] = 'development'
            self.config['app_url'] = "http://localhost:3000"

        print_success("Frontend configuration collected")

    def collect_email_config(self):
        """Collect email configuration"""
        print_header("Email Configuration (Optional)")

        print("Email is used for notifications and password resets.")
        print()

        setup_email = prompt_yes_no("Configure email now?", False)

        if setup_email:
            self.config['gmail_address'] = prompt_input("Gmail address")

            while not validate_email(self.config['gmail_address']):
                print_error("Invalid email format")
                self.config['gmail_address'] = prompt_input("Gmail address")

            print()
            print_info("You need a Gmail App Password (not your regular password)")
            print_info("Generate at: https://myaccount.google.com/apppasswords")
            print()

            self.config['gmail_password'] = prompt_input("Gmail App Password")
            print_success("Email configuration collected")
        else:
            self.config['gmail_address'] = "your-email@gmail.com"
            self.config['gmail_password'] = "your-app-password"
            print_info("Email can be configured later in the config files")

    def review_configuration(self):
        """Display configuration summary for review"""
        print_header("Configuration Summary")

        print(f"{Colors.BOLD}Grant Information:{Colors.ENDC}")
        print(f"  Grant Name:        {self.config['grant_name']}")
        print(f"  Grant Year:        {self.config['grant_year']}")
        print(f"  Institution:       {self.config['institution_name']}")
        print(f"  Application Name:  {self.config['app_name']}")
        print()

        print(f"{Colors.BOLD}Database:{Colors.ENDC}")
        print(f"  Type:              {self.config['db_type']}")
        print(f"  Server:            {self.config['db_server']}")
        print(f"  Database:          {self.config['db_name']}")
        print(f"  Username:          {self.config['db_username']}")
        print(f"  Password:          {'*' * len(self.config['db_password'])}")
        print()

        print(f"{Colors.BOLD}Backend:{Colors.ENDC}")
        print(f"  Type:              {self.config['backend_type']}")
        print(f"  Function URL:      {self.config['function_url']}")
        print(f"  API Key:           {self.config['function_key'][:20]}...")
        print()

        print(f"{Colors.BOLD}Frontend:{Colors.ENDC}")
        print(f"  Type:              {self.config['frontend_type']}")
        print(f"  URL:               {self.config['app_url']}")
        print()

        print(f"{Colors.BOLD}Email:{Colors.ENDC}")
        print(f"  Gmail Address:     {self.config['gmail_address']}")
        print(f"  Configured:        {'Yes' if self.config['gmail_address'] != 'your-email@gmail.com' else 'No (configure later)'}")
        print()

    def generate_config_files(self):
        """Generate configuration files"""
        print_header("Generating Configuration Files")

        # Generate backend config
        self.generate_backend_config()

        # Generate frontend config
        self.generate_frontend_config()

        # Generate setup info file
        self.generate_setup_info()

        print_success("All configuration files generated")

    def generate_backend_config(self):
        """Generate backend local.settings.json"""
        backend_dir = self.script_dir / 'backend'
        config_file = backend_dir / 'local.settings.json'

        config_data = {
            "IsEncrypted": False,
            "Values": {
                "AzureWebJobsStorage": self.config['storage_connection'],
                "FUNCTIONS_WORKER_RUNTIME": "python",
                "AZURE_SQL_SERVER": self.config['db_server'],
                "AZURE_SQL_DATABASE": self.config['db_name'],
                "AZURE_SQL_USERNAME": self.config['db_username'],
                "AZURE_SQL_PASSWORD": self.config['db_password'],
                "AZURE_FUNCTION_KEY": self.config['function_key'],
                "GMAIL_ADDRESS": self.config['gmail_address'],
                "GMAIL_PASSWORD": self.config['gmail_password'],
                "APP_URL": self.config['app_url']
            }
        }

        with open(config_file, 'w') as f:
            json.dump(config_data, f, indent=2)

        print_success(f"Created: {config_file}")

    def generate_frontend_config(self):
        """Generate frontend .env.local"""
        frontend_dir = self.script_dir / 'frontend'
        config_file = frontend_dir / '.env.local'

        config_content = f"""# Grant Tracking System - Frontend Configuration
# Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}
# Grant: {self.config['grant_name']}

# Backend API Configuration
NEXT_PUBLIC_AZURE_FUNCTION_URL={self.config['function_url']}
NEXT_PUBLIC_AZURE_FUNCTION_KEY={self.config['function_key']}

# Application Information
NEXT_PUBLIC_GRANT_NAME={self.config['grant_name']}
NEXT_PUBLIC_INSTITUTION={self.config['institution_name']}
"""

        with open(config_file, 'w') as f:
            f.write(config_content)

        print_success(f"Created: {config_file}")

    def generate_setup_info(self):
        """Generate setup information file"""
        info_file = self.script_dir / 'SETUP_INFO.txt'

        info_content = f"""
{'='*60}
Grant Tracking System - Setup Information
{'='*60}
Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}

GRANT INFORMATION
-----------------
Grant Name:        {self.config['grant_name']}
Grant Year:        {self.config['grant_year']}
Institution:       {self.config['institution_name']}
Application Name:  {self.config['app_name']}

DATABASE CONFIGURATION
----------------------
Type:              {self.config['db_type']}
Server:            {self.config['db_server']}
Database Name:     {self.config['db_name']}
Username:          {self.config['db_username']}
Password:          {'*' * len(self.config['db_password'])}

BACKEND CONFIGURATION
---------------------
Type:              {self.config['backend_type']}
Function URL:      {self.config['function_url']}
API Key:           {self.config['function_key']}
Storage Account:   {self.config.get('storage_account_name', 'Not configured')}

FRONTEND CONFIGURATION
----------------------
Type:              {self.config['frontend_type']}
App URL:           {self.config['app_url']}

EMAIL CONFIGURATION
-------------------
Gmail Address:     {self.config['gmail_address']}
Configured:        {'Yes' if self.config['gmail_address'] != 'your-email@gmail.com' else 'No (configure later)'}

DEFAULT ADMIN CREDENTIALS
-------------------------
Email:             admin@example.com
Password:          ChangeMe123!

⚠ IMPORTANT: Change the admin password immediately after first login!

GENERATED FILES
---------------
✓ backend/local.settings.json - Backend configuration
✓ frontend/.env.local - Frontend configuration
✓ SETUP_INFO.txt - This file

NEXT STEPS
----------
1. Run SQL scripts to create database:
   - sql/001_complete_schema.sql
   - sql/002_stored_procedures.sql
   - sql/003_initial_data.sql

2. Install and start backend:
   cd backend
   pip install -r requirements.txt
   func start

3. Install and start frontend:
   cd frontend
   npm install
   npm run dev

4. Access application at: {self.config['app_url']}

5. Login with default credentials and change password

For detailed instructions, see README.md and QUICKSTART.md

{'='*60}
KEEP THIS FILE SECURE - IT CONTAINS SENSITIVE INFORMATION
{'='*60}
"""

        with open(info_file, 'w') as f:
            f.write(info_content)

        print_success(f"Created: {info_file}")
        print_warning("Keep SETUP_INFO.txt secure - it contains sensitive configuration")

    def update_sql_scripts(self):
        """Update SQL scripts with database name"""
        print_header("Updating SQL Scripts")

        sql_dir = self.script_dir / 'sql'
        placeholder = '[your_database_name]'
        replacement = self.config['db_name']

        sql_files = [
            '001_complete_schema.sql',
            '002_stored_procedures.sql',
            '003_initial_data.sql'
        ]

        for filename in sql_files:
            filepath = sql_dir / filename

            if filepath.exists():
                with open(filepath, 'r', encoding='utf-8') as f:
                    content = f.read()

                updated_content = content.replace(placeholder, replacement)

                with open(filepath, 'w', encoding='utf-8') as f:
                    f.write(updated_content)

                print_success(f"Updated: {filepath}")
            else:
                print_warning(f"Not found: {filepath}")

    def print_next_steps(self):
        """Print next steps for user"""
        print_header("Next Steps")

        print(f"{Colors.BOLD}1. Create Database{Colors.ENDC}")
        print(f"   Connect to SQL Server and run these scripts in order:")
        print(f"   • sql/001_complete_schema.sql")
        print(f"   • sql/002_stored_procedures.sql")
        print(f"   • sql/003_initial_data.sql")
        print()

        print(f"{Colors.BOLD}2. Start Backend{Colors.ENDC}")
        print(f"   cd backend")
        print(f"   pip install -r requirements.txt")
        print(f"   func start")
        print()

        print(f"{Colors.BOLD}3. Start Frontend{Colors.ENDC}")
        print(f"   cd frontend")
        print(f"   npm install")
        print(f"   npm run dev")
        print()

        print(f"{Colors.BOLD}4. Access Application{Colors.ENDC}")
        print(f"   URL: {self.config['app_url']}")
        print(f"   Email: admin@example.com")
        print(f"   Password: ChangeMe123!")
        print()

        print_warning("IMPORTANT: Change the admin password on first login!")
        print()

        print_info("See SETUP_INFO.txt for complete configuration details")
        print_info("See QUICKSTART.md for detailed step-by-step instructions")

def main():
    """Main entry point"""
    wizard = SetupWizard()
    wizard.run()

if __name__ == "__main__":
    main()
