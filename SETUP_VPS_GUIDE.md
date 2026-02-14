# 🔥 StreamFire Panel - Panduan Setup VPS

## 📋 Prasyarat VPS

### Sistem Operasi yang Didukung:
- Ubuntu 20.04 / 22.04 / 24.04 (RECOMMENDED)
- Debian 11 / 12
- CentOS 8 / Rocky Linux 8

### Spesifikasi Minimum VPS:
- **CPU**: 2 Core
- **RAM**: 2 GB
- **Storage**: 20 GB SSD
- **Bandwidth**: Unlimited atau minimal 1 TB/bulan
- **Port**: 7575 harus terbuka (firewall)

---

## 🚀 Langkah 1: Install Dependencies

### A. Update System
```bash
sudo apt update && sudo apt upgrade -y
```

### B. Install Node.js 18+ (REQUIRED)
```bash
# Install Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Verifikasi instalasi
node -v    # Harus v20.x.x atau lebih
npm -v     # Harus v10.x.x atau lebih
```

### C. Install FFmpeg (CRITICAL untuk streaming)
```bash
sudo apt install -y ffmpeg

# Verifikasi instalasi
ffmpeg -version
```

### D. Install Tools Pendukung
```bash
sudo apt install -y git curl wget build-essential
```

---

## 📦 Langkah 2: Upload & Setup Aplikasi

### Opsi A: Upload Manual via FTP/SFTP
1. Upload semua file ke folder di VPS (contoh: `/home/streamfire`)
2. File yang harus ada:
   - `server.js`
   - `index.html`
   - `package.json`

### Opsi B: Clone dari Git (jika sudah di repository)
```bash
cd /home
git clone <URL_REPOSITORY> streamfire
cd streamfire
```

### Struktur Folder Akhir:
```
/home/streamfire/
├── server.js
├── package.json
├── index.html
├── data/           (dibuat otomatis)
├── userdata/       (dibuat otomatis)
└── public/         (dibuat otomatis)
```

---

## 🔧 Langkah 3: Install Node Modules

```bash
cd /home/streamfire
npm install
```

Ini akan menginstall:
- express@^4.18.2
- multer@^1.4.5-lts.1
- dotenv@^16.3.1

---

## 📁 Langkah 4: Setup File Structure

### A. Buat folder public dan salin index.html
```bash
mkdir -p public
cp index.html public/
```

### B. (Opsional) Buat file .env untuk konfigurasi
```bash
nano .env
```

Isi dengan:
```env
PORT=7575
NODE_ENV=production
```

---

## 🔥 Langkah 5: Test Run Manual

```bash
cd /home/streamfire
node server.js
```

**Output yang benar:**
```
🔥 StreamFire Panel v3.0 berjalan!
🌐 Local   : http://localhost:7575
🌐 Network : http://0.0.0.0:7575
📁 Userdata: /home/streamfire/userdata

✅ GitHub Codespace: tab PORTS → forward 7575 → set Public
✅ VPS: http://IP_VPS:7575
```

**Test di browser:**
```
http://IP_VPS_ANDA:7575
```

Jika muncul halaman login StreamFire, berarti **BERHASIL!**

Tekan `CTRL+C` untuk stop sementara.

---

## 🌐 Langkah 6: Buka Port di Firewall

### A. UFW Firewall (Ubuntu/Debian)
```bash
sudo ufw allow 7575/tcp
sudo ufw reload
sudo ufw status
```

### B. Firewalld (CentOS/Rocky)
```bash
sudo firewall-cmd --permanent --add-port=7575/tcp
sudo firewall-cmd --reload
sudo firewall-cmd --list-ports
```

### C. Cloud Provider Firewall
Jika menggunakan:
- **AWS EC2**: Tambahkan rule di Security Group untuk port 7575
- **Google Cloud**: Tambahkan firewall rule untuk port 7575
- **DigitalOcean**: Tambahkan rule di Cloud Firewall
- **Vultr/Linode**: Buka port 7575 di dashboard firewall

---

## 🔄 Langkah 7: Setup PM2 (Production Mode)

PM2 = Process Manager untuk keep app running 24/7, auto restart jika crash.

### A. Install PM2 Global
```bash
sudo npm install -g pm2
```

### B. Start App dengan PM2
```bash
cd /home/streamfire
pm2 start server.js --name streamfire
```

### C. Setup Auto Start saat VPS Reboot
```bash
pm2 startup
# Akan muncul command, copy paste dan jalankan
# Contoh: sudo env PATH=$PATH:/usr/bin...

pm2 save
```

### D. Command PM2 Berguna
```bash
pm2 status              # Lihat status app
pm2 logs streamfire     # Lihat log real-time
pm2 restart streamfire  # Restart app
pm2 stop streamfire     # Stop app
pm2 delete streamfire   # Hapus app dari PM2
pm2 monit               # Monitor CPU/RAM usage
```

---

## 🎯 Langkah 8: Akses Aplikasi

### URL Akses:
```
http://IP_VPS_ANDA:7575
```

### Login Pertama Kali:
1. Klik tab **"Daftar"**
2. Buat akun dengan:
   - **User ID**: bebas (contoh: `admin`)
   - **Password**: minimal 6 karakter
3. Klik **Register**
4. Login dengan akun yang baru dibuat

---

## 🔒 Langkah 9: (Opsional) Setup Domain & SSL

### A. Setup Nginx Reverse Proxy
```bash
sudo apt install -y nginx
```

Buat config:
```bash
sudo nano /etc/nginx/sites-available/streamfire
```

Isi dengan:
```nginx
server {
    listen 80;
    server_name stream.domain-anda.com;

    location / {
        proxy_pass http://localhost:7575;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        
        # Untuk upload file besar
        client_max_body_size 2000M;
    }
}
```

Aktifkan:
```bash
sudo ln -s /etc/nginx/sites-available/streamfire /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### B. Install SSL dengan Certbot
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d stream.domain-anda.com
```

Sekarang akses dengan HTTPS:
```
https://stream.domain-anda.com
```

---

## 📊 Monitoring & Maintenance

### A. Cek Status App
```bash
pm2 status
pm2 logs streamfire --lines 50
```

### B. Cek Disk Space
```bash
df -h
```

### C. Cek Memory Usage
```bash
free -h
```

### D. Bersihkan Video Lama (Manual)
```bash
cd /home/streamfire/userdata
find . -name "*.mp4" -mtime +1 -delete  # Hapus video >1 hari
```

### E. Restart Berkala (Opsional)
Setup cron untuk restart malam hari:
```bash
crontab -e
```

Tambahkan:
```
0 3 * * * pm2 restart streamfire
```

---

## 🐛 Troubleshooting

### Problem: Port 7575 tidak bisa diakses
**Solusi:**
```bash
# Cek apakah app berjalan
pm2 status

# Cek port listening
sudo netstat -tulpn | grep 7575

# Cek firewall
sudo ufw status
```

### Problem: FFmpeg not found
**Solusi:**
```bash
sudo apt update
sudo apt install -y ffmpeg
which ffmpeg  # Harus show path
```

### Problem: Node version too old
**Solusi:**
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v  # Harus v20.x.x
```

### Problem: Upload file gagal (413 Request Entity Too Large)
**Solusi:** Sudah di-handle di server.js dengan multer limit 2GB.
Jika pakai Nginx, tambahkan di config:
```nginx
client_max_body_size 2000M;
```

### Problem: Stream tidak jalan / FFmpeg crash
**Solusi:**
```bash
# Cek log FFmpeg
pm2 logs streamfire

# Pastikan video file exists
ls -lh /home/streamfire/userdata/USER_ID/videos/

# Test manual FFmpeg
ffmpeg -version
```

---

## 📝 Catatan Penting

1. **BACKUP REGULAR**
   ```bash
   cd /home/streamfire
   tar -czf backup-$(date +%Y%m%d).tar.gz data/ userdata/
   ```

2. **Video TTL = 1 jam** sejak upload. Setelah itu auto-deleted.

3. **Default Port = 7575**. Bisa diubah di `.env` file.

4. **Multi-User Support**: Setiap user punya folder terpisah di `userdata/USER_ID/`

5. **Stream Keys**: Simpan di tab "Stream Keys" per platform (YouTube, TikTok, dll)

6. **Quality Options**: 360p, 480p, 720p30, 720p60, 1080p30, 1080p60

---

## 🎉 Selesai!

Aplikasi StreamFire Panel sekarang sudah berjalan di VPS Anda dengan fitur:

✅ Multi-user dengan login/register
✅ Upload video (auto-delete 1 jam)
✅ Live streaming 24/7 ke 6 platform
✅ Monitor CPU/RAM/Disk real-time
✅ Stream logs per session
✅ Auto restart dengan PM2

**Akses:** `http://IP_VPS_ANDA:7575`

Happy Streaming! 🔥
