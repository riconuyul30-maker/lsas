# 🔥 StreamFire Panel VPS Deployment

## 📥 Quick Start (3 Langkah Mudah)

### 1️⃣ Upload File ke VPS
Upload file-file ini ke VPS Anda (via SFTP/FTP):
- `server.js`
- `index.html`
- `package.json`
- `setup_vps.sh` (opsional - untuk auto install)

**Recommended directory:** `/home/YOUR_USERNAME/streamfire`

---

### 2️⃣ Jalankan Auto Setup Script

```bash
# Login ke VPS via SSH
ssh user@IP_VPS

# Masuk ke folder upload
cd /home/YOUR_USERNAME/streamfire

# Jalankan auto setup
chmod +x setup_vps.sh
./setup_vps.sh
```

Script akan otomatis:
✅ Install Node.js 20
✅ Install FFmpeg
✅ Install PM2
✅ Install npm packages
✅ Setup folder structure
✅ Start aplikasi dengan PM2
✅ Konfigurasi firewall (jika diminta)

---

### 3️⃣ Akses Aplikasi

Buka browser ke:
```
http://IP_VPS_ANDA:7575
```

**Login pertama kali:**
1. Klik tab **"Daftar"**
2. Buat akun (User ID bebas, password min 6 karakter)
3. Login dengan akun baru

---

## 🛠️ Manual Setup (Jika Auto Script Gagal)

### Install Dependencies
```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Install FFmpeg
sudo apt install -y ffmpeg

# Install PM2
sudo npm install -g pm2
```

### Setup Aplikasi
```bash
cd /home/YOUR_USERNAME/streamfire

# Install npm packages
npm install

# Buat folder public dan copy index.html
mkdir -p public
cp index.html public/

# Start dengan PM2
pm2 start server.js --name streamfire
pm2 save
pm2 startup
```

### Buka Port Firewall
```bash
sudo ufw allow 7575/tcp
sudo ufw reload
```

---

## 📊 Command Berguna

```bash
pm2 status              # Lihat status app
pm2 logs streamfire     # Lihat log real-time  
pm2 restart streamfire  # Restart app
pm2 stop streamfire     # Stop app
pm2 delete streamfire   # Hapus app dari PM2
pm2 monit               # Monitor CPU/RAM usage
```

---

## 🔧 Troubleshooting

### Port 7575 tidak bisa diakses?
```bash
# Cek status app
pm2 status

# Cek port listening
sudo netstat -tulpn | grep 7575

# Cek firewall
sudo ufw status
```

### FFmpeg error?
```bash
# Reinstall FFmpeg
sudo apt update
sudo apt install -y ffmpeg
which ffmpeg
```

### Node.js version terlalu lama?
```bash
# Update ke Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v
```

---

## 🌐 (Opsional) Setup Domain + SSL

### 1. Install Nginx
```bash
sudo apt install -y nginx
```

### 2. Buat Config Nginx
```bash
sudo nano /etc/nginx/sites-available/streamfire
```

Paste config ini:
```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:7575;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        client_max_body_size 2000M;
    }
}
```

### 3. Aktifkan Config
```bash
sudo ln -s /etc/nginx/sites-available/streamfire /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### 4. Install SSL (Certbot)
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

Akses dengan HTTPS: `https://your-domain.com`

---

## 📝 Catatan Penting

⚠️ **Video Auto-Delete:** Video yang diupload akan otomatis terhapus setelah 1 jam sejak upload (kecuali sedang live)

⚠️ **Stream Keys:** Simpan Stream Key per platform di tab "Stream Keys"

⚠️ **Quality:** Pilih quality stream sesuai bandwidth VPS Anda:
- 360p/480p → VPS dengan bandwidth terbatas
- 720p30 → Standard streaming
- 720p60/1080p → High-quality (butuh bandwidth besar)

⚠️ **Backup Regular:**
```bash
cd /home/YOUR_USERNAME/streamfire
tar -czf backup-$(date +%Y%m%d).tar.gz data/ userdata/
```

---

## 🎯 Fitur Aplikasi

✅ Multi-user dengan sistem login/register
✅ Upload video (max 2GB, auto-delete 1 jam)
✅ Live streaming 24/7 ke 6 platform:
   - YouTube
   - TikTok
   - Shopee Live
   - Facebook Live
   - Instagram Live
   - Twitch

✅ Monitor real-time: CPU, RAM, Disk usage
✅ Stream logs per session
✅ Multiple quality options (360p - 1080p60)
✅ Auto-restart dengan PM2

---

## 📞 Support

Jika ada masalah, cek:
1. Log aplikasi: `pm2 logs streamfire`
2. Status sistem: `pm2 monit`
3. Guide lengkap: `SETUP_VPS_GUIDE.md`

**Happy Streaming! 🔥**
