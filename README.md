# Grant Tracking System - Complete Deployment Package

**Version:** 1.0
**Date:** 2025-11-09
**Purpose:** Complete deployment package for setting up a brand new grant tracking system

---

## 📦 What's Included

This folder contains everything needed to deploy a complete grant tracking system for a new grant program:

```
migrations/
├── README.md                      # This file - start here!
├── QUICKSTART.md                  # Quick deployment guide
├── SETUP_GUIDE.md                 # Setup script documentation
├── setup.py                       # Interactive setup script ⭐ NEW!
├── setup.bat                      # Windows setup launcher
├── setup.sh                       # Linux/Mac setup launcher
├── sql/                           # Database setup scripts
│   ├── 001_complete_schema.sql    # Creates all database tables
│   ├── 002_stored_procedures.sql  # Creates stored procedures
│   └── 003_initial_data.sql       # Populates reference data
├── backend/                       # Azure Functions Python backend
│   ├── function_app/              # All backend logic
│   ├── requirements.txt           # Python dependencies
│   └── host.json                  # Azure Functions config
├── frontend/                      # Next.js React frontend
│   ├── src/                       # Application source code
│   ├── package.json               # Dependencies
│   └── next.config.ts             # Next.js configuration
├── config/                        # Configuration templates
│   ├── backend.env.example        # Backend environment variables
│   └── frontend.env.example       # Frontend environment variables
└── docs/                          # Additional documentation
    └── DEPLOYMENT_GUIDE.md        # Detailed deployment instructions

```

---

## 🎯 What This System Does

The Grant Tracking System provides:

### Core Features
- **User Management** - Role-based access control (Admin, Grant Manager, Tutor, Advisor, Student)
- **Tutoring Tracking** - Log tutoring sessions, track student interactions
- **Event Management** - Create events, track attendance
- **Student Booking** - Students can book tutoring sessions
- **Reporting** - Generate grant reports and analytics
- **Security** - Session management, rate limiting, FERPA compliance
- **Awareness Campaigns** - Track outreach and marketing activities

### Technical Stack
- **Frontend:** Next.js 15, React 19, Material-UI, TypeScript
- **Backend:** Python Azure Functions
- **Database:** Azure SQL Database / SQL Server
- **Authentication:** bcrypt password hashing, session tokens
- **Security:** Rate limiting, IP blocking, audit logging

---

## 🚀 Quick Start - Two Ways to Setup

### ⭐ Option 1: Interactive Setup (Recommended - 5 minutes)

Run the automated setup script that guides you through configuration:

**Windows:**
```bash
setup.bat
```

**Linux/Mac:**
```bash
./setup.sh
```

**What it does:**
- ✅ Collects all configuration interactively (grant name, database, etc.)
- ✅ Validates all inputs
- ✅ Generates `backend/local.settings.json` automatically
- ✅ Generates `frontend/.env.local` automatically
- ✅ Updates SQL scripts with your database name
- ✅ Creates secure API keys
- ✅ Provides clear next steps

**See [SETUP_GUIDE.md](SETUP_GUIDE.md) for complete documentation**

Then skip to [After Setup - Next Steps](#after-setup---next-steps) below.

---

### Option 2: Manual Setup (5 Steps)

### Prerequisites
- Azure subscription (or local SQL Server)
- SQL Server or Azure SQL Database
- Node.js 20+ installed
- Python 3.11+ installed
- Git installed

### Step 1: Database Setup
```bash
# Connect to your SQL Server and run these scripts in order:
1. sql/001_complete_schema.sql      # Creates all tables
2. sql/002_stored_procedures.sql    # Creates procedures
3. sql/003_initial_data.sql         # Adds reference data
```

**Default Login After Setup:**
- Email: `admin@example.com`
- Password: `ChangeMe123!`
- ⚠️ **You MUST change this password on first login**

### Step 2: Backend Deployment
```bash
# Configure backend
cd backend
cp ../config/backend.env.example local.settings.json

# Edit local.settings.json with your database credentials
# Install dependencies
pip install -r requirements.txt

# Test locally
func start

# Deploy to Azure
func azure functionapp publish YOUR_FUNCTION_APP_NAME
```

### Step 3: Frontend Deployment
```bash
# Configure frontend
cd frontend
cp ../config/frontend.env.example .env.local

# Edit .env.local with your Azure Functions URL and key
# Install dependencies
npm install

# Test locally
npm run dev

# Build for production
npm run build

# Deploy to Azure Web App (or any hosting)
# See docs/DEPLOYMENT_GUIDE.md for details
```

### Step 4: Configure Azure Resources
1. Create SQL Database firewall rules
2. Enable CORS on Azure Functions
3. Set up Azure Key Vault for secrets (recommended)
4. Configure custom domain (optional)

### Step 5: First Login & Configuration
1. Navigate to your frontend URL
2. Login with default credentials
3. **Change the admin password immediately**
4. Create additional user accounts
5. Configure grant-specific settings

---

## 📋 Detailed Setup Guide

### Database Setup

#### Option A: Azure SQL Database
1. Create Azure SQL Database in Azure Portal
2. Note the server name: `yourserver.database.windows.net`
3. Create database: `SoS_Students_DB` (or your chosen name)
4. Configure firewall to allow your IP
5. Run SQL scripts using Azure Data Studio or SSMS

#### Option B: Local SQL Server
1. Install SQL Server Developer Edition (free)
2. Install SQL Server Management Studio (SSMS)
3. Create new database
4. Run SQL scripts in SSMS

#### Running SQL Scripts
```sql
-- Open each file in SSMS or Azure Data Studio
-- Replace [your_database_name] with your actual database name
-- Execute in order: 001, 002, 003
```

The scripts are idempotent - safe to run multiple times.

### Backend Setup (Azure Functions)

#### Local Development
```bash
cd backend

# Create local.settings.json from template
cat > local.settings.json <<EOF
{
  "IsEncrypted": false,
  "Values": {
    "AzureWebJobsStorage": "",
    "FUNCTIONS_WORKER_RUNTIME": "python",
    "AZURE_SQL_SERVER": "localhost",
    "AZURE_SQL_DATABASE": "GrantTracking_Dev",
    "AZURE_SQL_USERNAME": "sa",
    "AZURE_SQL_PASSWORD": "YourPassword123!",
    "AZURE_FUNCTION_KEY": "dev-key-123",
    "GMAIL_ADDRESS": "your-email@gmail.com",
    "GMAIL_PASSWORD": "your-app-password",
    "APP_URL": "http://localhost:3000"
  }
}
EOF

# Install Python dependencies
pip install -r requirements.txt

# Install Azure Functions Core Tools
# Windows: npm install -g azure-functions-core-tools@4
# Mac: brew tap azure/functions && brew install azure-functions-core-tools@4
# Linux: See https://docs.microsoft.com/en-us/azure/azure-functions/functions-run-local

# Start local development server
func start
```

#### Azure Deployment
```bash
# Login to Azure
az login

# Create Function App (if not exists)
az functionapp create \
  --resource-group YOUR_RESOURCE_GROUP \
  --name YOUR_FUNCTION_APP_NAME \
  --storage-account YOUR_STORAGE_ACCOUNT \
  --runtime python \
  --runtime-version 3.11 \
  --functions-version 4 \
  --os-type Linux

# Configure application settings
az functionapp config appsettings set \
  --name YOUR_FUNCTION_APP_NAME \
  --resource-group YOUR_RESOURCE_GROUP \
  --settings \
    AZURE_SQL_SERVER="yourserver.database.windows.net" \
    AZURE_SQL_DATABASE="SoS_Students_DB" \
    AZURE_SQL_USERNAME="your_username" \
    AZURE_SQL_PASSWORD="your_password" \
    AZURE_FUNCTION_KEY="your-secure-key"

# Deploy
func azure functionapp publish YOUR_FUNCTION_APP_NAME

# Get Function URL
az functionapp show \
  --name YOUR_FUNCTION_APP_NAME \
  --resource-group YOUR_RESOURCE_GROUP \
  --query "defaultHostName" -o tsv
```

### Frontend Setup (Next.js)

#### Local Development
```bash
cd frontend

# Create .env.local
cat > .env.local <<EOF
NEXT_PUBLIC_AZURE_FUNCTION_URL=http://localhost:7071
NEXT_PUBLIC_AZURE_FUNCTION_KEY=dev-key-123
EOF

# Install dependencies
npm install

# Start development server
npm run dev

# Visit http://localhost:3000
```

#### Production Build
```bash
# Build application
npm run build

# Test production build locally
npm start

# Output is in .next/ folder
```

#### Azure Deployment (Web App)
```bash
# Create Web App
az webapp create \
  --resource-group YOUR_RESOURCE_GROUP \
  --plan YOUR_APP_SERVICE_PLAN \
  --name YOUR_WEB_APP_NAME \
  --runtime "NODE:20-lts"

# Configure environment variables
az webapp config appsettings set \
  --name YOUR_WEB_APP_NAME \
  --resource-group YOUR_RESOURCE_GROUP \
  --settings \
    NEXT_PUBLIC_AZURE_FUNCTION_URL="https://your-function-app.azurewebsites.net" \
    NEXT_PUBLIC_AZURE_FUNCTION_KEY="your-function-key" \
    WEBSITE_NODE_DEFAULT_VERSION="20.0.0"

# Deploy (multiple options):

# Option 1: GitHub Actions (recommended)
# - Push code to GitHub
# - Configure deployment center in Azure Portal
# - Auto-deploys on push to main branch

# Option 2: ZIP Deploy
npm run build
zip -r frontend.zip .next package.json next.config.ts public
az webapp deployment source config-zip \
  --resource-group YOUR_RESOURCE_GROUP \
  --name YOUR_WEB_APP_NAME \
  --src frontend.zip

# Option 3: FTP/FTPS
# - Get publish profile from Azure Portal
# - Use FTP client to upload files
```

---

## 🔐 Security Configuration

### Initial Security Steps
1. **Change default admin password** (required on first login)
2. **Create individual user accounts** - don't share the admin account
3. **Set up role-based access** - assign appropriate roles to users
4. **Configure rate limiting** - already enabled, but review settings
5. **Enable HTTPS** - use custom domains with SSL certificates
6. **Set up Azure Key Vault** - store secrets securely
7. **Enable audit logging** - review StudentRecordAccessLog regularly

### Scheduled Maintenance (Required)
Set up these automated tasks:

```sql
-- Run daily at 2 AM
EXEC CleanupExpiredSessions;
EXEC CleanupRateLimits @RetentionHours = 24;
```

Create SQL Server Agent Job or Azure Automation Runbook for the above.

### FERPA Compliance
The system includes FERPA-compliant audit logging:
- All student record access is logged
- Logs include who, what, when, where, and why
- Review `StudentRecordAccessLog` table regularly
- Retain logs per your institution's policy

---

## 🧪 Testing Your Deployment

### Backend API Test
```bash
# Test health endpoint
curl https://your-function-app.azurewebsites.net/api/health

# Expected response: {"status": "healthy"}
```

### Frontend Test Checklist
- [ ] Home page loads
- [ ] Can login with admin credentials
- [ ] Password change modal appears
- [ ] Can change password successfully
- [ ] Can create new user accounts
- [ ] Tutor login works
- [ ] Event creation works
- [ ] Student booking works
- [ ] Reports generate correctly

### Database Test
```sql
-- Verify tables exist
SELECT COUNT(*) as TableCount
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_TYPE = 'BASE TABLE';
-- Should return 20+ tables

-- Verify admin user exists
SELECT * FROM users WHERE email = 'admin@example.com';

-- Verify stored procedures exist
SELECT name FROM sys.procedures ORDER BY name;
-- Should see: CheckRateLimit, CleanupExpiredSessions, etc.
```

---

## 📊 System Architecture

```
┌─────────────┐
│   Browser   │
└──────┬──────┘
       │ HTTPS
       ▼
┌─────────────────┐
│  Next.js Frontend│
│  (Azure Web App) │
└──────┬──────────┘
       │ API Calls
       ▼
┌──────────────────────┐
│ Azure Functions      │
│ (Python Backend)     │
└──────┬───────────────┘
       │ SQL
       ▼
┌────────────────────┐
│ Azure SQL Database │
│ (or SQL Server)    │
└────────────────────┘
```

### Data Flow
1. User accesses frontend (Next.js)
2. Frontend makes API calls to Azure Functions
3. Azure Functions authenticate request (function key)
4. Backend validates session and permissions
5. Backend queries/updates database
6. Response returned to frontend
7. Frontend displays results to user

---

## 🛠️ Troubleshooting

### Database Connection Issues
**Error:** "Login failed for user"
**Solution:**
- Check firewall rules in Azure SQL
- Verify username/password in configuration
- Ensure database exists

### Frontend Can't Connect to Backend
**Error:** "Network Error" or CORS errors
**Solution:**
- Check AZURE_FUNCTION_URL in .env.local
- Verify CORS settings in Azure Functions
- Ensure function key is correct

### Build Errors
**Error:** "Module not found"
**Solution:**
- Delete node_modules and package-lock.json
- Run `npm install` again
- Check Node.js version (must be 20+)

### Authentication Errors
**Error:** "Invalid credentials"
**Solution:**
- Verify password was changed after initial setup
- Check if user account is active (is_active = 1)
- Review FailedLoginAttempts table for issues

---

## 📞 Support & Resources

### Documentation
- [Technical Structure](docs/TECHNICAL_STRUCTURE.md) - System architecture
- [Security Guide](docs/SECURITY_IMPLEMENTATION_STATUS.md) - Security features
- [API Documentation](backend/README.md) - Backend API reference

### External Resources
- [Next.js Documentation](https://nextjs.org/docs)
- [Azure Functions Python](https://docs.microsoft.com/en-us/azure/azure-functions/functions-reference-python)
- [Material-UI](https://mui.com/material-ui/getting-started/)
- [Azure SQL Database](https://docs.microsoft.com/en-us/azure/azure-sql/)

### Getting Help
1. Check the troubleshooting section above
2. Review system logs in Azure Portal
3. Check browser console for frontend errors
4. Review Azure Functions logs for backend errors

---

## 📝 License & Credits

This grant tracking system was developed for STEM education programs.

**Technologies Used:**
- Next.js, React, TypeScript
- Python, Azure Functions
- SQL Server, Azure SQL Database
- Material-UI, React Query

---

## 🔄 Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2025-11-09 | Initial release - complete deployment package |

---

**Ready to deploy? Start with the QUICKSTART.md guide!**
