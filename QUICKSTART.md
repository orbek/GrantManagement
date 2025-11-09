# Quick Start Guide - Grant Tracking System

Get your grant tracking system up and running in **under 30 minutes**!

---

## ⚡ Prerequisites Check

Before you begin, ensure you have:
- [ ] Azure subscription (or SQL Server installed locally)
- [ ] Node.js 20+ installed (`node --version`)
- [ ] Python 3.11+ installed (`python --version`)
- [ ] Git installed
- [ ] SQL Server Management Studio or Azure Data Studio

---

## 🎯 Step 1: Set Up Database (10 minutes)

### Option A: Azure SQL (Recommended for Production)
```bash
# 1. Login to Azure Portal
# 2. Create new SQL Database
#    - Server: Create new or use existing
#    - Database name: SoS_Students_DB
#    - Pricing: Basic or Standard
#    - Allow Azure services to access server: YES
# 3. Note your connection details:
#    Server: yourserver.database.windows.net
#    Database: SoS_Students_DB
#    Username: youradmin
#    Password: YourPassword123!
```

### Option B: Local SQL Server (For Development)
```bash
# 1. Install SQL Server Developer Edition (free)
# 2. Install SSMS
# 3. Create new database named: GrantTracking_Dev
```

### Run Database Scripts
1. Open **Azure Data Studio** or **SSMS**
2. Connect to your database
3. Open and execute these files **in order**:

```sql
-- File 1: Creates all tables
-- Open: sql/001_complete_schema.sql
-- Find/Replace: [your_database_name] → SoS_Students_DB
-- Execute (F5)

-- File 2: Creates stored procedures
-- Open: sql/002_stored_procedures.sql
-- Find/Replace: [your_database_name] → SoS_Students_DB
-- Execute (F5)

-- File 3: Adds initial data
-- Open: sql/003_initial_data.sql
-- Find/Replace: [your_database_name] → SoS_Students_DB
-- Execute (F5)
```

**✓ Checkpoint:** You should see "Database Schema Creation Complete!" message

---

## 🎯 Step 2: Deploy Backend (10 minutes)

### Local Testing First
```bash
# Navigate to backend folder
cd backend

# Create configuration file
cat > local.settings.json <<'EOF'
{
  "IsEncrypted": false,
  "Values": {
    "AzureWebJobsStorage": "",
    "FUNCTIONS_WORKER_RUNTIME": "python",
    "AZURE_SQL_SERVER": "YOUR_SERVER.database.windows.net",
    "AZURE_SQL_DATABASE": "SoS_Students_DB",
    "AZURE_SQL_USERNAME": "YOUR_USERNAME",
    "AZURE_SQL_PASSWORD": "YOUR_PASSWORD",
    "AZURE_FUNCTION_KEY": "mysecretkey123",
    "GMAIL_ADDRESS": "your-email@gmail.com",
    "GMAIL_PASSWORD": "your-app-password",
    "APP_URL": "http://localhost:3000"
  }
}
EOF

# Edit local.settings.json with your actual values
# Use your favorite editor: nano, vim, code, etc.

# Install Python dependencies
pip install -r requirements.txt

# Test locally
func start

# You should see: "Functions: ... Http Functions: api: [GET,POST] http://localhost:7071/api/{*route}"
```

**✓ Checkpoint:** Backend running at http://localhost:7071

### Deploy to Azure (Optional - for production)
```bash
# Install Azure CLI if not installed
# Windows: https://aka.ms/installazurecliwindows
# Mac: brew install azure-cli
# Linux: curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash

# Login
az login

# Deploy
func azure functionapp publish YOUR_FUNCTION_APP_NAME

# Note the URL: https://YOUR_FUNCTION_APP_NAME.azurewebsites.net
```

---

## 🎯 Step 3: Deploy Frontend (10 minutes)

```bash
# Navigate to frontend folder
cd frontend

# Create environment configuration
cat > .env.local <<'EOF'
NEXT_PUBLIC_AZURE_FUNCTION_URL=http://localhost:7071
NEXT_PUBLIC_AZURE_FUNCTION_KEY=mysecretkey123
EOF

# Edit .env.local if needed
# For Azure deployment, use your actual Azure Functions URL

# Install dependencies
npm install

# Start development server
npm run dev
```

**✓ Checkpoint:** Frontend running at http://localhost:3000

---

## 🎯 Step 4: First Login & Configuration (5 minutes)

1. **Open your browser:** http://localhost:3000

2. **Login with default credentials:**
   - Email: `admin@example.com`
   - Password: `ChangeMe123!`

3. **Change Password (REQUIRED):**
   - A modal will appear forcing you to change the password
   - New password must have:
     - At least 8 characters
     - One uppercase letter
     - One lowercase letter
     - One digit
     - One symbol

4. **Create Your First User:**
   - Go to User Management
   - Click "Add User"
   - Fill in details
   - Assign appropriate role

5. **Configure System Settings:**
   - Update grant year
   - Configure email settings
   - Set up tutor codes
   - Add event types

---

## 🎯 Step 5: Verify Everything Works

### Test Checklist
- [ ] Login successful
- [ ] Password changed
- [ ] Can create new user
- [ ] Can create an event
- [ ] Can log tutoring session
- [ ] Reports load correctly
- [ ] Session timeout works (wait 30 min or test)

### Quick Smoke Test
```bash
# Test backend health
curl http://localhost:7071/api/health

# Expected: {"status": "healthy"}

# Test database connection
# In SSMS or Azure Data Studio:
SELECT COUNT(*) FROM users;
# Expected: At least 1 (admin user)
```

---

## 🚀 You're Done!

Your grant tracking system is now running!

### What You Have
✅ Complete database with all tables and procedures
✅ Python backend API running
✅ Next.js frontend application
✅ User authentication and session management
✅ Security features (rate limiting, audit logging)
✅ Ready to track tutoring, events, and grant activities

### Next Steps
1. **Invite your team:** Create user accounts for staff
2. **Import data:** Add students, tutors, class codes
3. **Customize:** Update branding, colors, logo
4. **Deploy to production:** Use Azure for scalability
5. **Set up backups:** Schedule database backups
6. **Monitor:** Set up Azure Monitor alerts

---

## 📞 Need Help?

### Common Issues

**Issue:** Can't connect to database
**Fix:** Check firewall rules in Azure SQL, verify credentials

**Issue:** CORS error in browser
**Fix:** Add your frontend URL to Azure Functions CORS settings

**Issue:** "Module not found" error
**Fix:** Run `npm install` in frontend folder

**Issue:** Python packages missing
**Fix:** Run `pip install -r requirements.txt` in backend folder

### Resources
- Full documentation: See [README.md](README.md)
- Troubleshooting: See README.md "Troubleshooting" section
- Architecture: See `docs/TECHNICAL_STRUCTURE.md`

---

## 🎓 Learning Resources

New to these technologies?
- **Next.js Tutorial:** https://nextjs.org/learn
- **Azure Functions:** https://docs.microsoft.com/en-us/azure/azure-functions/
- **SQL Basics:** https://www.w3schools.com/sql/
- **Python:** https://docs.python.org/3/tutorial/

---

**Remember:**
- Default admin password: `ChangeMe123!`
- Change it immediately after first login!
- Create separate accounts for each user
- Never share credentials

**Enjoy your new grant tracking system!** 🎉
