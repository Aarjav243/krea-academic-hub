# Put Krea Academic Hub online on Oracle Cloud (free forever)

The app runs on Oracle exactly like on the laptop: same SQLite database, same `storage/` folder, same Reset button. No code changes.

**You need:** a credit or debit card that works for online international payments (Oracle uses it only to check who you are), a Google or GitHub account (for a free web address), and about an hour.

---

## 1. Sign up

1. Go to https://cloud.oracle.com and click **Sign up**.
2. **Home region:** pick **India South (Hyderabad)** or **India West (Mumbai)**. You cannot change it later. Free servers can only be made there.
3. Add the card. Oracle may hold about ₹100 / $1 and gives it back. A Free Tier account is never charged.

## 2. Stop Oracle from taking back the server (recommended)

Oracle takes back a free server that sits idle for 7 days. A pitch site is idle most of the time, so:

1. **Billing & Cost Management → Upgrade and Manage Payment → Pay As You Go.** Still ₹0 while you use only "Always Free" things.
2. **Billing & Cost Management → Budgets → Create budget:** amount 1 (₹ or $), alert at 100%, your email. If anything ever costs money, you get an email.

Only create things marked **"Always Free-eligible"**.

## 3. Create the server

**Compute → Instances → Create instance**

| Field | Choose |
|---|---|
| Name | `krea-hub` |
| Image | **Canonical Ubuntu 24.04** |
| Shape | Change shape → **Ampere** → **VM.Standard.A1.Flex**, **2 OCPUs, 12 GB memory** |
| Networking | Create new virtual cloud network, **public subnet**, **assign a public IPv4 address** |
| SSH keys | **Generate a key pair for me** → **Save private key** to `C:\Users\aarja\.ssh\krea.key` |
| Boot volume | leave the default (50 GB) |

Click **Create**. Write down the **Public IP address**.

If it says **"Out of capacity"**, pick another Availability Domain in the same form, or try again in a few hours.

## 4. Open the web ports in Oracle's network

Instance page → click the **Subnet** → **Security Lists** → the default list → **Add Ingress Rules**. Add two rules:

| Source CIDR | IP Protocol | Destination Port |
|---|---|---|
| `0.0.0.0/0` | TCP | `80` |
| `0.0.0.0/0` | TCP | `443` |

## 5. Get a free web address

1. Go to https://www.duckdns.org and sign in (Google or GitHub).
2. Add a subdomain, for example `kreahub` → you get `kreahub.duckdns.org`.
3. Put the server's **Public IP** in the box and click **update ip**.

Below, replace `kreahub.duckdns.org` with yours and `<IP>` with the Public IP.

## 6. Connect to the server (PowerShell on the laptop)

```powershell
icacls C:\Users\aarja\.ssh\krea.key /inheritance:r /grant:r "$($env:USERNAME):(R)"
ssh -i C:\Users\aarja\.ssh\krea.key ubuntu@<IP>
```

The first line fixes the key's permissions (Windows SSH refuses a key others can read). Type `yes` when asked about the fingerprint.

## 7. Install Node, Caddy and open the server's own firewall (on the server)

```bash
sudo apt update && sudo apt -y upgrade
sudo apt -y install build-essential python3 caddy
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt -y install nodejs
node -v

# Oracle's Ubuntu blocks every port except SSH. Open 80 and 443:
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

`node -v` should print `v24...`. Type `exit` to go back to the laptop.

## 8. Copy the app to the server (PowerShell on the laptop, in the project folder)

```powershell
tar -czf $env:TEMP\krea.tgz --exclude=node_modules --exclude=.next --exclude=.git --exclude="*.mp4" --exclude="*.mov" --exclude=recording-frames --exclude=shots --exclude=test-results --exclude=playwright-report --exclude=undefined --exclude=src/generated --exclude="*.db" --exclude="*.db-journal" --exclude=prisma/snapshot --exclude=storage --exclude="*.tsbuildinfo" .
scp -i C:\Users\aarja\.ssh\krea.key $env:TEMP\krea.tgz ubuntu@<IP>:~
```

The pack is about 1 MB. It **leaves out the screen recording** (`*.mp4`), screenshots, the laptop database and uploads. Never send the recording to the server.

## 9. Build and fill the database (on the server)

```bash
ssh -i C:\Users\aarja\.ssh\krea.key ubuntu@<IP>     # from the laptop

mkdir -p ~/krea && tar -xzf ~/krea.tgz -C ~/krea && cd ~/krea
npm ci
npx prisma db push
npm run seed      # makes the whole made-up school, about 5 minutes
npm run build
```

## 10. Keep the app running, even after a restart (on the server)

```bash
SECRET=$(openssl rand -hex 32)
sudo tee /etc/systemd/system/krea.service > /dev/null <<EOF
[Unit]
Description=Krea Academic Hub
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/krea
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

## 11. Turn on HTTPS (the padlock) (on the server)

```bash
echo 'kreahub.duckdns.org {
  reverse_proxy 127.0.0.1:3000
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Open **https://kreahub.duckdns.org/login** on your phone. Caddy gets the certificate by itself on the first visit (it can take a minute).

---

## Update the site after code changes

1. Laptop: run step 8 again.
2. Server:
   ```bash
   cd ~/krea && tar -xzf ~/krea.tgz && npm ci && npx prisma db push && npm run build && sudo systemctl restart krea
   ```
3. If the seed or the database schema changed, also run `npm run seed` before `npm run build`.

## If something goes wrong

| Problem | Check |
|---|---|
| Page does not open at all | Step 4 rules **and** step 7 firewall lines; `sudo systemctl status krea` |
| App error | `journalctl -u krea -n 50` |
| No padlock / HTTPS error | DuckDNS IP equals the Public IP; ports 80 and 443 open; `journalctl -u caddy -n 50` |
| "Out of capacity" when creating | Another Availability Domain, or try later |
| `ssh` says "unprotected private key" | Run the `icacls` line in step 6 again |

## Good to know

- **Anyone with the link can log in** with the demo password and press "Reset demo data" on the login page. All data is made up, so this is fine for a pitch; press Reset before you present.
- The server has 12 GB memory and 2 CPUs, more than the laptop gives the app, so it should feel as fast.
- To stop it: `sudo systemctl stop krea`. To delete everything: terminate the instance in Oracle (the data goes with it).
