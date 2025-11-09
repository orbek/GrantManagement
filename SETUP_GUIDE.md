# Setup Script Guide

## Overview

The interactive setup script makes it easy to configure your grant tracking system. It collects all necessary information and generates the required configuration files automatically.

---

## Quick Start

### Windows
```bash
# Double-click setup.bat or run in Command Prompt:
setup.bat
```

### Linux/Mac
```bash
# Make executable (first time only)
chmod +x setup.sh

# Run setup
./setup.sh
```

### Direct Python
```bash
# Any platform
python setup.py
# or
python3 setup.py
```

---

## What the Setup Script Does

1. **Collects Configuration** - Prompts you for:
   - Grant program information (name, year, institution)
   - Database settings (server, name, credentials)
   - Backend configuration (Azure Functions or local)
   - Frontend settings (production or development)
   - Email configuration (optional)

2. **Validates Input** - Ensures:
   - Email addresses are valid
   - Database names follow SQL naming rules
   - Required fields are not empty
   - Passwords meet minimum requirements

3. **Generates Files** - Creates:
   - `backend/local.settings.json` - Backend configuration
   - `frontend/.env.local` - Frontend environment variables
   - `SETUP_INFO.txt` - Complete setup summary with credentials
   - Updates SQL scripts with your database name

4. **Provides Next Steps** - Shows exactly what to do after setup

---

## Prerequisites

Before running setup:
- [ ] Python 3.7 or higher installed
- [ ] SQL Server or Azure SQL Database access
- [ ] Database credentials (username/password)
- [ ] Grant program details ready

---

## Interactive Setup Walkthrough

### 1. Grant Program Information

```
Grant program name: STEM PACTS 2024
Grant year: 2024
Institution/Organization name: Miami Dade College
Application name: STEM_PACTS_2024
```

**Tips:**
- Application name will be used for file naming
- No spaces in application name
- Use descriptive grant name

### 2. Database Configuration

```
Choose your database environment:
  1. Azure SQL Database (Production)
  2. Local SQL Server (Development)

Enter choice: 1
Azure SQL Server name: myserver.database.windows.net
Database name: STEM_PACTS_2024_DB
Database username: grant_admin
Database password: ********
```

**Tips:**
- For Azure SQL, server should end with `.database.windows.net`
- Database name can include underscores and hyphens
- Use strong passwords (8+ characters)
- Script validates server name format

### 3. Backend Configuration

```
Will you deploy to Azure Functions? [Y/n]: y
Azure Function App name: stem-pacts-api
Azure Storage Account name: stempactsstorage
```

**Tips:**
- Function app name must be globally unique
- Storage account needed for Azure Functions
- Script generates secure API key automatically
- For local development, choose "n"

### 4. Frontend Configuration

```
Will you deploy to production? [y/N]: n
```

**Tips:**
- For development, choose "n" (uses localhost:3000)
- For production, enter your app URL
- Can change later in .env.local

### 5. Email Configuration

```
Configure email now? [y/N]: y
Gmail address: notifications@example.com
Gmail App Password: ****************
```

**Tips:**
- Email is optional (can skip)
- Use Gmail App Password, not regular password
- Generate at: https://myaccount.google.com/apppasswords
- Can configure later if skipped

### 6. Review Configuration

The script displays a complete summary:

```
======================================
Configuration Summary
======================================

Grant Information:
  Grant Name:        STEM PACTS 2024
  Grant Year:        2024
  Institution:       Miami Dade College
  Application Name:  STEM_PACTS_2024

Database:
  Type:              azure
  Server:            myserver.database.windows.net
  Database:          STEM_PACTS_2024_DB
  Username:          grant_admin
  Password:          ********

Backend:
  Type:              azure
  Function URL:      https://stem-pacts-api.azurewebsites.net
  API Key:           abc123xyz456...

Frontend:
  Type:              development
  URL:               http://localhost:3000

Email:
  Gmail Address:     notifications@example.com
  Configured:        Yes

Proceed with generating configuration files? [Y/n]:
```

**Review carefully before proceeding!**

---

## Generated Files

After successful setup:

### 1. backend/local.settings.json
```json
{
  "IsEncrypted": false,
  "Values": {
    "AZURE_SQL_SERVER": "myserver.database.windows.net",
    "AZURE_SQL_DATABASE": "STEM_PACTS_2024_DB",
    "AZURE_SQL_USERNAME": "grant_admin",
    "AZURE_SQL_PASSWORD": "your-password",
    "AZURE_FUNCTION_KEY": "generated-secure-key",
    ...
  }
}
```

### 2. frontend/.env.local
```env
NEXT_PUBLIC_AZURE_FUNCTION_URL=http://localhost:7071
NEXT_PUBLIC_AZURE_FUNCTION_KEY=generated-secure-key
NEXT_PUBLIC_GRANT_NAME=STEM PACTS 2024
NEXT_PUBLIC_INSTITUTION=Miami Dade College
```

### 3. SETUP_INFO.txt
Complete summary of all configuration including:
- All settings entered
- Generated API keys
- Default admin credentials
- Next steps

⚠️ **IMPORTANT:** Keep `SETUP_INFO.txt` secure - it contains passwords and API keys!

### 4. Updated SQL Scripts
All SQL scripts are updated with your database name:
- `sql/001_complete_schema.sql`
- `sql/002_stored_procedures.sql`
- `sql/003_initial_data.sql`

You can now run them directly without manual find/replace!

---

## After Setup - Next Steps

### 1. Create Database (5-10 minutes)

**Option A: SQL Server Management Studio (SSMS)**
```sql
-- 1. Connect to your SQL Server
-- 2. Open each SQL file and execute in order:
--    • sql/001_complete_schema.sql
--    • sql/002_stored_procedures.sql
--    • sql/003_initial_data.sql
```

**Option B: Azure Data Studio**
```sql
-- 1. Connect to your Azure SQL Database
-- 2. Run each script in order
-- 3. Check messages for success confirmation
```

**Option C: Command Line (sqlcmd)**
```bash
sqlcmd -S myserver.database.windows.net -d STEM_PACTS_2024_DB -U grant_admin -P password -i sql/001_complete_schema.sql
sqlcmd -S myserver.database.windows.net -d STEM_PACTS_2024_DB -U grant_admin -P password -i sql/002_stored_procedures.sql
sqlcmd -S myserver.database.windows.net -d STEM_PACTS_2024_DB -U grant_admin -P password -i sql/003_initial_data.sql
```

### 2. Start Backend (2-3 minutes)

```bash
cd backend

# Install Python dependencies
pip install -r requirements.txt

# Install Azure Functions Core Tools (if not installed)
# Windows: npm install -g azure-functions-core-tools@4
# Mac: brew tap azure/functions && brew install azure-functions-core-tools@4
# Linux: See https://docs.microsoft.com/azure/azure-functions/functions-run-local

# Start local development server
func start

# You should see: "Functions: ... Http Functions: api: [GET,POST] http://localhost:7071/api/{*route}"
```

### 3. Start Frontend (2-3 minutes)

```bash
cd frontend

# Install Node.js dependencies
npm install

# Start development server
npm run dev

# Visit: http://localhost:3000
```

### 4. First Login

1. **Navigate to:** http://localhost:3000
2. **Login with:**
   - Email: `admin@example.com`
   - Password: `ChangeMe123!`
3. **Change Password:**
   - A modal will force you to change the password
   - New password must have:
     - 8+ characters
     - One uppercase letter
     - One lowercase letter
     - One digit
     - One symbol

---

## Troubleshooting

### "Python is not installed"
**Solution:** Install Python 3.7+ from https://python.org/downloads
- Windows: Check "Add Python to PATH" during installation
- Mac: `brew install python3`
- Linux: `sudo apt-get install python3`

### "Permission denied" (Linux/Mac)
**Solution:** Make script executable
```bash
chmod +x setup.sh
./setup.sh
```

### Setup cancelled accidentally
**Solution:** Just run setup again - no changes were made

### Want to change configuration
**Solution:**
1. Run setup again - it will overwrite existing files
2. Or manually edit `backend/local.settings.json` and `frontend/.env.local`

### Database connection fails
**Solution:**
- Check firewall rules (Azure SQL)
- Verify server name, database name, credentials
- Test connection with SSMS or Azure Data Studio first

### Backend won't start
**Solution:**
- Ensure Python dependencies installed: `pip install -r requirements.txt`
- Check `local.settings.json` has correct values
- Verify Azure Functions Core Tools installed

### Frontend won't start
**Solution:**
- Ensure Node.js dependencies installed: `npm install`
- Check `.env.local` has correct backend URL
- Verify Node.js version is 20+: `node --version`

---

## Security Best Practices

### During Setup
- [ ] Use strong database passwords (12+ characters)
- [ ] Use unique passwords for each environment
- [ ] Keep generated API keys secure
- [ ] Don't share SETUP_INFO.txt

### After Setup
- [ ] Change default admin password immediately
- [ ] Delete SETUP_INFO.txt or move to secure location
- [ ] Add `.env.local` and `local.settings.json` to `.gitignore`
- [ ] Never commit configuration files with real credentials
- [ ] Use Azure Key Vault for production secrets
- [ ] Rotate API keys periodically

---

## Configuration Files Location

```
migrations/
├── backend/
│   └── local.settings.json          ← Generated backend config
├── frontend/
│   └── .env.local                   ← Generated frontend config
├── SETUP_INFO.txt                   ← Generated summary (keep secure!)
└── sql/
    ├── 001_complete_schema.sql      ← Updated with DB name
    ├── 002_stored_procedures.sql    ← Updated with DB name
    └── 003_initial_data.sql         ← Updated with DB name
```

---

## Re-running Setup

You can run setup multiple times:
- **Safe to re-run:** Setup only generates config files, doesn't modify database
- **Overwrites:** Previous config files will be replaced
- **SQL Scripts:** Will be updated with new database name
- **Database:** Not affected - you can keep using the same database

---

## Advanced Usage

### Skip Setup - Manual Configuration

If you prefer manual configuration:

1. Copy templates:
```bash
cp config/backend.env.example backend/local.settings.json
cp config/frontend.env.example frontend/.env.local
```

2. Edit files manually with your values

3. Update SQL scripts:
```bash
# Find and replace [your_database_name] with your actual database name
```

### Automated/Scripted Setup

For CI/CD or automated deployments:

```bash
# Setup accepts all defaults (not recommended for production)
# Better to use environment variables or config management tools

# Example: Azure Key Vault for secrets
# Example: GitHub Actions secrets for CI/CD
```

---

## Support

Need help?
- See [README.md](README.md) for detailed documentation
- See [QUICKSTART.md](QUICKSTART.md) for step-by-step guide
- Check [Troubleshooting](#troubleshooting) section above

---

**Ready to begin? Run the setup script and follow the prompts!**

```bash
# Windows
setup.bat

# Linux/Mac
./setup.sh

# Direct
python setup.py
```
