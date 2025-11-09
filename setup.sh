#!/bin/bash
# Grant Tracking System Setup Script for Unix/Linux/Mac
# This script runs the interactive Python setup wizard

echo ""
echo "========================================"
echo "Grant Tracking System Setup Wizard"
echo "========================================"
echo ""

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "ERROR: Python 3 is not installed"
    echo ""
    echo "Please install Python 3.7 or higher:"
    echo "  • Ubuntu/Debian: sudo apt-get install python3"
    echo "  • macOS: brew install python3"
    echo "  • Or download from: https://www.python.org/downloads/"
    echo ""
    exit 1
fi

# Check Python version
PYTHON_VERSION=$(python3 -c 'import sys; print(".".join(map(str, sys.version_info[:2])))')
REQUIRED_VERSION="3.7"

if ! python3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 7) else 1)" 2>/dev/null; then
    echo "ERROR: Python 3.7 or higher is required"
    echo ""
    echo "Current version: Python $PYTHON_VERSION"
    echo "Please upgrade Python from: https://www.python.org/downloads/"
    echo ""
    exit 1
fi

# Make script executable if not already
chmod +x setup.py 2>/dev/null

# Run the setup script
echo "Starting setup wizard..."
echo ""
python3 setup.py

if [ $? -ne 0 ]; then
    echo ""
    echo "Setup failed or was cancelled"
    exit 1
fi

echo ""
echo "========================================"
echo "Setup completed successfully!"
echo "========================================"
echo ""
echo "Next steps:"
echo "1. Run the SQL scripts in your database"
echo "2. Start the backend: cd backend && pip install -r requirements.txt && func start"
echo "3. Start the frontend: cd frontend && npm install && npm run dev"
echo ""
echo "See SETUP_INFO.txt for complete details"
echo ""
