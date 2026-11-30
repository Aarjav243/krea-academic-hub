# Put Krea Academic Hub online on Azure for Students (no card)

The app runs on Azure exactly like on the laptop: same SQLite database, same `storage/` folder, same Reset button. No code changes.

**You need:** your Krea email (`@krea.ac.in`), a phone for a text code, and about an hour. **No card.**

**What it costs:** Azure gives students **$100 credit for 12 months**, renewed each year while you are a student. The small server (B2ats v2) is in the student free list; the public IP address costs about $4 a month from the credit. When the credit ends, Azure **stops** the server. It never charges you.

---

## 1. Sign up

1. Go to https://azure.microsoft.com/en-in/free/students and click **Start free**.
2. Sign in with your Krea email. Microsoft sends a code to that email; type it in.
3. Verify your phone with the text code.
4. When it finishes, you land in the **Azure portal** (https://portal.azure.com). Search **Education** at the top to see your credit.

If it says your school is not verified, use the same page with **"Verify with a different method"** (student ID upload).

## 2. Check that the free server size is on your list

Portal search bar → **Free services** → look for **Virtual Machines, B2ats v2 (Linux)**. If it is there, step 3 costs no credit for the server itself.

## 3. Create the server

Search **Virtual machines** → **Create** → **Azure virtual machine**.

**Basics tab**

| Field | Choose |
|---|---|
| Subscription | **Azure for Students** |
| Resource group | Create new → `krea` |
| Virtual machine name | `krea-hub` |
| Region | **South Central India** (the student policy allows only: koreacentral, eastasia, indiasouthcentral, malaysiawest, indonesiacentral) |
| Availability options | No infrastructure redundancy required |
| Security type | Standard |
| Image | **Ubuntu Server 24.04 LTS - x64 Gen2** |
| Size | **Standard_B2ats_v2** (2 vCPU, 1 GiB; B1s is the backup). Click "See all sizes" if it is not shown |
| Authentication type | **SSH public key** |
| Username | `azureuser` |
| SSH public key source | Generate new key pair, key pair name `krea` |
| Public inbound ports | **Allow selected ports** → tick **SSH (22), HTTP (80), HTTPS (443)** |

**Disks tab:** OS disk type **Standard SSD** (keep the default size, 30 GiB).

Click **Review + create** → **Create** → **Download private key and create resource**. Save the file as `C:\Users\aarja\.ssh\krea.pem`.

When it finishes, click **Go to resource** and write down the **Public IP address**.

## 4. Get a free web address (inside Azure)

On the server's page: **Public IP address** (click the number) → **Configuration** → **DNS name label** → type `kreahub` → **Save**.

Your address is now `kreahub.indiasouthcentral.cloudapp.azure.com` (the middle part is your region). Below, replace `kreahub.indiasouthcentral.cloudapp.azure.com` with yours and `<IP>` with the Public IP.

## 5. Connect to the server (PowerShell on the laptop)

```powershell
icacls C:\Users\aarja\.ssh\krea.pem /inheritance:r /grant:r "$($env:USERNAME):(R)"
ssh -i C:\Users\aarja\.ssh\krea.pem azureuser@<IP>
```

The first line fixes the key's permissions (Windows SSH refuses a key others can read). Type `yes` when asked about the fingerprint.

## 6. Add spare memory, install Node and Caddy (on the server)

The B1s has only 1 GB of memory. Building the app needs more, so first add 4 GB of "swap" (disk used as extra memory):

```bash
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

`free -h` should show `Swap: 4.0Gi`. Now install the tools:

```bash
sudo apt update && sudo apt -y upgrade
sudo apt -y install build-essential python3 caddy
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt -y install nodejs
node -v
```

`node -v` should print `v24...`. Azure's Ubuntu has no extra firewall, so nothing else to open. Type `exit` to go back to the laptop.

## 7. Copy the app to the server (PowerShell on the laptop, in the project folder)

```powershell
tar -czf $env:TEMP\krea.tgz --exclude=node_modules --exclude=.next --exclude=.git --exclude="*.mp4" --exclude="*.mov" --exclude=recording-frames --exclude=shots --exclude=test-results --exclude=playwright-report --exclude=undefined --exclude=src/generated --exclude="*.db" --exclude="*.db-journal" --exclude=prisma/snapshot --exclude=storage --exclude="*.tsbuildinfo" .
scp -i C:\Users\aarja\.ssh\krea.pem $env:TEMP\krea.tgz azureuser@<IP>:~
```

The pack is about 1 MB. It **leaves out the screen recording** (`*.mp4`), screenshots, the laptop database and uploads. Never send the recording to the server.

## 8. Build and fill the database (on the server)

```bash
ssh -i C:\Users\aarja\.ssh\krea.pem azureuser@<IP>     # from the laptop

mkdir -p ~/krea && tar -xzf ~/krea.tgz -C ~/krea && cd ~/krea
export NODE_OPTIONS=--max-old-space-size=3072   # let Node use the swap, or the build runs out of memory
npm ci
npx prisma db push
npm run seed      # makes the whole made-up school; slower than the laptop, up to about 20 minutes
npm run build     # also slow on this small server, about 10 to 15 minutes
```

## 9. Keep the app running, even after a restart (on the server)

```bash
SECRET=$(openssl rand -hex 32)
sudo tee /etc/systemd/system/krea.service > /dev/null <<EOF
[Unit]
Description=Krea Academic Hub
After=network.target

[Service]
User=azureuser
WorkingDirectory=/home/azureuser/krea
Environment=NODE_ENV=production
Environment=SESSION_SECRET=$SECRET
Environment=DEMO_MODE=1
ExecStart=/usr/bin/node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000
Restart=always

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now krea
sleep 5 && curl -sI http://127.0.0.1:3000/login | head -1
```

The last line should print `HTTP/1.1 200 OK`.

## 10. Turn on HTTPS (the padlock) (on the server)

```bash
echo 'kreahub.indiasouthcentral.cloudapp.azure.com {
  reverse_proxy 127.0.0.1:3000
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Open **https://kreahub.indiasouthcentral.cloudapp.azure.com/login** on your phone. Caddy gets the certificate by itself on the first visit (it can take a minute).

---

## Update the site after code changes

1. Laptop: run step 7 again.
2. Server:
   ```bash
   cd ~/krea && tar -xzf ~/krea.tgz && export NODE_OPTIONS=--max-old-space-size=3072 && npm ci && npx prisma db push && npm run build && sudo systemctl restart krea
   ```
3. If the seed or the database schema changed, also run `npm run seed` before `npm run build`.

## If something goes wrong

| Problem | Check |
|---|---|
| Page does not open at all | Server page → **Networking**: rules for ports 80 and 443 exist; `sudo systemctl status krea` |
| Build stops with "heap out of memory" or "Killed" | `free -h` shows the 4 GB swap; the `export NODE_OPTIONS=...` line was run in the same window |
| App error | `journalctl -u krea -n 50` |
| No padlock / HTTPS error | The DNS name in the Caddyfile matches step 4 exactly; `journalctl -u caddy -n 50` |
| "Disallowed by policy" when creating | Student accounts may only use some regions; pick one the message lists |
| B1s not in the size list | Try another region; or pick **B1ms** (2 GB, about $15 a month from the credit) |
| `ssh` says "unprotected private key" | Run the `icacls` line in step 5 again |

## Good to know

- **Anyone with the link can log in** with the demo password and press "Reset demo data" on the login page. All data is made up, so this is fine for a pitch; press Reset before you present.
- **Do not stop and start the server from the portal before a demo**: it is fine, but the first page after a start is slow. Leave it running.
- **Check your credit** each month: portal search **Education**. When it ends, the server stops; renew the student offer each year to keep it.
- 1 GB of memory is enough to run the app for a demo, but pages may feel slower than on the laptop. If it feels slow, change the size to **B1ms** (server page → **Size**) and it uses the credit (about 6 months of it).
- To delete everything: portal → **Resource groups** → `krea` → **Delete resource group** (the data goes with it).

## What was actually done (2026-10-21)

- Deployed with the Azure CLI: `az login` in a normal browser window (device-code login is blocked by security defaults), sign in **with GitHub**. VM `krea-hub`, group `krea`, South Central India, B2ats v2, Ubuntu 24.04, 61 GB Premium disk (Azure chose it), key `~/.ssh/krea`.
- The `.env` (SESSION_SECRET, DEMO_MODE=1) is made on the server and is not in the pack; the systemd unit reads it through Next.
- Live at https://kreahub.indiasouthcentral.cloudapp.azure.com/login.
