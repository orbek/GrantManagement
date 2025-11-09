@echo off
REM Grant Tracking System Setup Script for Windows
REM This script runs the interactive Python setup wizard

echo.
echo ========================================
echo Grant Tracking System Setup Wizard
echo ========================================
echo.

REM Check if Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH
    echo.
    echo Please install Python 3.7 or higher from:
    echo https://www.python.org/downloads/
    echo.
    echo Make sure to check "Add Python to PATH" during installation
    pause
    exit /b 1
)

REM Check Python version
python -c "import sys; sys.exit(0 if sys.version_info >= (3, 7) else 1)" >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python 3.7 or higher is required
    echo.
    python --version
    echo.
    echo Please upgrade Python from:
    echo https://www.python.org/downloads/
    pause
    exit /b 1
)

REM Run the setup script
echo Starting setup wizard...
echo.
python setup.py

if errorlevel 1 (
    echo.
    echo Setup failed or was cancelled
    pause
    exit /b 1
)

echo.
echo ========================================
echo Setup completed successfully!
echo ========================================
echo.
echo Next steps:
echo 1. Run the SQL scripts in your database
echo 2. Start the backend: cd backend ^&^& pip install -r requirements.txt ^&^& func start
echo 3. Start the frontend: cd frontend ^&^& npm install ^&^& npm run dev
echo.
echo See SETUP_INFO.txt for complete details
echo.
pause
