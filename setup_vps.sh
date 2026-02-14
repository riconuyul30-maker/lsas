#!/bin/bash

# ============================================================
# 🔥 StreamFire Panel - Auto Setup Script for VPS
# Compatible: Ubuntu 20.04/22.04/24.04, Debian 11/12
# ============================================================

set -e

echo ""
echo "🔥 =================================================="
echo "🔥 StreamFire Panel - VPS Auto Setup"
echo "🔥 =================================================="
echo ""

# Check if running as root
if [[ $EUID -eq 0 ]]; then
   echo "⚠️  Jangan jalankan sebagai root! Gunakan user biasa dengan sudo."
   exit 1
fi

# Detect OS
if [ -f /etc/os-release ]; then
    . /etc/os-release
    OS=$NAME
    VER=$VERSION_ID
    echo "✅ OS Detected: $OS $VER"
else
    echo "❌ Tidak dapat mendeteksi OS!"
    exit 1
fi

# Check if Ubuntu/Debian
if [[ ! "$OS" =~ "Ubuntu" ]] && [[ ! "$OS" =~ "Debian" ]]; then
    echo "⚠️  Warning: Script ini dibuat untuk Ubuntu/Debian"
    echo "   Mungkin tidak berfungsi di OS lain."
    read -p "   Lanjutkan? (y/n): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

echo ""
echo "📦 STEP 1/7: Update system packages..."
sudo apt update && sudo apt upgrade -y

echo ""
echo "📦 STEP 2/7: Install Node.js 20 LTS..."
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt install -y nodejs
else
    NODE_VER=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_VER" -lt 18 ]; then
        echo "⚠️  Node.js versi lama terdeteksi. Update ke v20..."
        curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
        sudo apt install -y nodejs
    else
        echo "✅ Node.js sudah terinstall: $(node -v)"
    fi
fi

echo ""
echo "📦 STEP 3/7: Install FFmpeg (untuk streaming)..."
sudo apt install -y ffmpeg

echo ""
echo "📦 STEP 4/7: Install PM2 Process Manager..."
if ! command -v pm2 &> /dev/null; then
    sudo npm install -g pm2
else
    echo "✅ PM2 sudah terinstall: $(pm2 -v)"
fi

echo ""
echo "📦 STEP 5/7: Install tools pendukung..."
sudo apt install -y git curl wget build-essential

echo ""
echo "🔧 STEP 6/7: Setup aplikasi StreamFire..."

# Ask for installation directory
read -p "📁 Install directory (default: /home/$USER/streamfire): " INSTALL_DIR
INSTALL_DIR=${INSTALL_DIR:-/home/$USER/streamfire}

# Create directory if not exists
if [ ! -d "$INSTALL_DIR" ]; then
    mkdir -p "$INSTALL_DIR"
    echo "✅ Directory created: $INSTALL_DIR"
else
    echo "⚠️  Directory sudah ada: $INSTALL_DIR"
    read -p "   Lanjutkan dan overwrite? (y/n): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

cd "$INSTALL_DIR"

# Assume files are already uploaded via SFTP/FTP
# Check required files
REQUIRED_FILES=("server.js" "index.html" "package.json")
MISSING=0

for file in "${REQUIRED_FILES[@]}"; do
    if [ ! -f "$file" ]; then
        echo "❌ File tidak ditemukan: $file"
        MISSING=1
    fi
done

if [ $MISSING -eq 1 ]; then
    echo ""
    echo "⚠️  Upload file-file berikut ke $INSTALL_DIR:"
    echo "   - server.js"
    echo "   - index.html"
    echo "   - package.json"
    echo ""
    echo "   Gunakan SFTP/FTP client (FileZilla, WinSCP, dll)"
    echo "   Setelah upload, jalankan script ini lagi."
    exit 1
fi

echo "✅ Semua file required ditemukan!"

# Install npm packages
echo ""
echo "📦 Install dependencies..."
npm install

# Create public directory and copy index.html
mkdir -p public
cp index.html public/
echo "✅ index.html copied to public/"

# Create .env file
if [ ! -f .env ]; then
    echo "PORT=7575" > .env
    echo "NODE_ENV=production" >> .env
    echo "✅ .env file created"
fi

echo ""
echo "🔥 STEP 7/7: Start aplikasi dengan PM2..."

# Stop existing PM2 process if any
pm2 delete streamfire 2>/dev/null || true

# Start with PM2
pm2 start server.js --name streamfire

# Save PM2 config
pm2 save

# Setup PM2 startup
echo ""
echo "⚙️  Setup PM2 auto-start on reboot..."
pm2 startup | tail -1 | sudo bash

echo ""
echo "🔒 STEP 8/8: Configure firewall..."

# Ask if user wants to configure UFW
read -p "🔥 Buka port 7575 di firewall? (y/n): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    if command -v ufw &> /dev/null; then
        sudo ufw allow 7575/tcp
        sudo ufw reload
        echo "✅ Port 7575 dibuka di UFW firewall"
    else
        echo "⚠️  UFW tidak terinstall. Buka port 7575 manual di firewall Anda."
    fi
fi

# Get IP address
IP=$(curl -s ifconfig.me 2>/dev/null || curl -s icanhazip.com 2>/dev/null || echo "IP_VPS_ANDA")

echo ""
echo "🎉 =================================================="
echo "🎉 INSTALASI SELESAI!"
echo "🎉 =================================================="
echo ""
echo "✅ StreamFire Panel sudah berjalan di VPS!"
echo ""
echo "📍 Akses aplikasi:"
echo "   🌐 http://$IP:7575"
echo ""
echo "📊 Command berguna:"
echo "   pm2 status              # Cek status app"
echo "   pm2 logs streamfire     # Lihat log real-time"
echo "   pm2 restart streamfire  # Restart app"
echo "   pm2 stop streamfire     # Stop app"
echo "   pm2 monit               # Monitor CPU/RAM"
echo ""
echo "📁 Directory aplikasi: $INSTALL_DIR"
echo ""
echo "🔐 Login pertama kali:"
echo "   1. Buka browser ke http://$IP:7575"
echo "   2. Klik tab 'Daftar'"
echo "   3. Buat akun baru (User ID bebas)"
echo "   4. Login dengan akun yang dibuat"
echo ""
echo "💡 Tips:"
echo "   - Video yang diupload akan auto-delete setelah 1 jam"
echo "   - Simpan Stream Key di tab 'Stream Keys'"
echo "   - Pilih quality stream sesuai bandwidth VPS"
echo ""
echo "Happy Streaming! 🔥"
echo ""
