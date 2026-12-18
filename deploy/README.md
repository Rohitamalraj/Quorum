# Deploying Quorum (Azure + DuckDNS)

One small Linux server runs everything:

- the Fiber hub (`fnn`);
- the Quorum server;
- the web app;
- Caddy, which provides free HTTPS.

Browsers reach the hub's Fiber node over `wss://<your-domain>/`.

## 1. Create the server (Azure)

1. Sign up at https://azure.microsoft.com/free. If you have a university email, use **Azure for Students**, which needs no card.
2. Create a **Virtual machine** with these settings:
   - Image: **Ubuntu Server 24.04 LTS, x64**.
   - Size: **B1s** (free-tier eligible).
   - Authentication: **SSH public key**. Username: `azureuser`. Let Azure generate a key pair and download the `.pem` file.
   - Inbound ports: allow **SSH (22)**, **HTTP (80)** and **HTTPS (443)**.
   - Disk: the default Standard SSD. Don't add extra disks.
3. Once it's running, copy its **public IP address**.

## 2. Get a name (DuckDNS)

1. Sign in at https://www.duckdns.org with GitHub or Google.
2. Add a subdomain, for example `quorum`, and set its IP to the server's public IP.
3. Your domain is now `quorum.duckdns.org`.

## 3. Set up the server (once)

In Git Bash on your PC, from the repository root:

```bash
chmod 600 ~/Downloads/<key>.pem
scp -i ~/Downloads/<key>.pem -r deploy azureuser@<ip>:~/
ssh -i ~/Downloads/<key>.pem azureuser@<ip> "sudo bash deploy/setup.sh quorum.duckdns.org"
```

This installs swap, Node 24, Caddy and `fnn` v0.10.1. It also creates a fresh hub key that stays on the server.

## 4. Deploy (first time, and after every change)

```bash
eval "$(ssh-agent -s)" && ssh-add ~/Downloads/<key>.pem
deploy/deploy.sh azureuser@<ip> quorum.duckdns.org
```

On the first run it also does three things:

1. copies `SPONSOR_KEY` from `server/.env` to the server, over SSH;
2. funds the new hub with 10,000 testnet CKB from the sponsor;
3. starts the hub.

Then open `https://quorum.duckdns.org`.

## Useful commands on the server

```bash
systemctl status quorum-hub quorum-server quorum-web
journalctl -u quorum-hub -f        # hub log
journalctl -u quorum-server -f     # server log
```
