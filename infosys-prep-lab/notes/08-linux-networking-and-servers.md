[← 07 Security Protocols](07-security-protocols-and-auth.md) | [🏠 Master README](../README.md) | [Next: 09 Cloud & DevOps →](09-cloud-devops-and-observability.md)

# 08 — Linux, Networking, HTTP/TLS & Web Servers

> **Day 6 (Morning) • ~2.5 hrs • Priority: HIGH (Separates "writes code locally" from "owns production"!)**  
> **CV Tie-In:** `Linux (Ubuntu)`, `NGINX`, `SSL/TLS`, `PM2`, `Linux cron`, `VPC Networking`, `Subnets`, `DNS`, `Load Balancers`, `Production Troubleshooting`

---

## 1. Linux Production Troubleshooting Playbook (First 5 Minutes of an Outage!)

```bash
# 1. CPU & Load Average / Live Processes
uptime                      # Load avg vs CPU core count (nproc)
top -b -n 1 | head -n 20    # Or htop — watch %wa (I/O wait!) & %sy (kernel)

# 2. Memory & OOM Killer Check
free -h                     # Check 'available' (NOT just 'free' — Linux caches disk!)
dmesg -T | grep -i "oom\|killed process" | tail -n 10

# 3. Disk Space & Inodes (hidden killer!)
df -h                       # Space full?
df -i                       # Inodes exhausted by millions of tiny temp/session files?
du -sh /var/log/* /tmp/* 2>/dev/null | sort -hr | head

# 4. Ports, Sockets & Active Connections
ss -tulpn                   # Which process owns port 3000 / 80 / 443?
ss -s                       # Watch TIME_WAIT spikes / socket exhaustion

# 5. Logs & Systemd Services
journalctl -u nginx -n 100 --no-pager -f
tail -f /var/log/nginx/error.log
systemctl status nginx docker
ps aux | grep node
```

### Linux Signals & File Permissions
- **`SIGTERM (15)`:** Polite graceful shutdown (caught by Node.js to drain requests & close DB pools!).
- **`SIGKILL (9)`:** Immediate kernel kill — **cannot be caught**, drops active requests & corrupts temp state! (Only last resort!)
- **`SIGHUP (1)`:** Often triggers config reload (`nginx -s reload`) without dropping connections.
- **Permissions (`chmod 640`, `755`):** `r=4, w=2, x=1` for Owner/Group/Others (`chmod 600 ~/.ssh/id_ed25519` — never `777`!).
- **Cron Gotchas (`Linux cron`):** Always use **absolute paths** (`/usr/bin/node`), explicit `PATH` / env loading, **`flock`** to prevent overlapping slow cron runs, and log stdout/stderr (`>> /var/log/job.log 2>&1`)!

---

## 2. Networking Core: What Happens When You Type `https://api.app.com`?

```mermaid
flowchart LR
    B["Browser"] --> DNS["1. DNS Lookup\n(Cache → Recursive → Auth NS)"]
    DNS --> TCP["2. TCP 3-Way Handshake\n(SYN → SYN-ACK → ACK)"]
    TCP --> TLS["3. TLS 1.3 Handshake\n(1-RTT Key Exchange + Cert)"]
    TLS --> HTTP["4. HTTP Request\n(Headers + Body)"]
    HTTP --> LB["5. ALB / NGINX\n(TLS Term → Upstream Proxy)"]
    LB --> App["6. NestJS App\n(:3000)"]
```

### TCP vs UDP
- **TCP (Reliable, Ordered, Stream):** 3-way handshake, ACKs, retransmissions, congestion control. Used by **HTTP/1.1, HTTP/2, WebSockets, PostgreSQL, Redis, TLS**.
- **UDP (Fast, Connectionless, Best-Effort):** Lower latency, no ordering guarantee. Used by **DNS, VoIP/WebRTC, gaming, HTTP/3 (QUIC)**.

### HTTP/1.1 vs HTTP/2 vs HTTP/3
- **HTTP/1.1:** Keep-alive connections, **Head-of-Line (HoL) blocking** at HTTP layer (browsers open ~6 parallel TCP connections per origin).
- **HTTP/2:** Binary framing, **multiplexing** many streams over 1 TCP connection, HPACK header compression — *still suffers TCP-level HoL blocking on packet loss*.
- **HTTP/3 (QUIC over UDP):** Eliminates TCP HoL blocking, faster 0-RTT/1-RTT reconnects on flaky mobile networks!

### DNS Record Types You Must Know
- **`A` / `AAAA`:** Domain → IPv4 / IPv6 address.
- **`CNAME`:** Alias to another hostname (cannot sit on root apex domain `@` — use Route 53 **`ALIAS`** record for apex!).
- **`TXT`:** Verification, **SPF / DKIM / DMARC** (email deliverability — prevents ZeptoMail/SES going to spam!).
- **`MX`:** Mail servers.
- **TTL Trade-off:** Lower TTL (`60s`) before blue/green DNS cutovers; higher TTL (`3600s`) for steady-state caching.

---

## 3. TLS 1.3 Handshake & SSL Termination
1. Browser sends `ClientHello` (supported ciphers + ephemeral ECDHE key share).
2. Proxy/NGINX responds `ServerHello` (chosen cipher + server key share + X.509 Certificate signed by CA like Let's Encrypt / AWS ACM).
3. Both sides derive symmetric session key (**Perfect Forward Secrecy** via ephemeral Diffie-Hellman — even if private key leaks later, past traffic stays encrypted!).
4. Bulk payload flows fast over **AES-256-GCM / ChaCha20-Poly1305**.
5. **Certbot / ACM Automation:** Auto-renew Let's Encrypt certs every 60 days via systemd timer/cron (`certbot renew --deploy-hook "nginx -s reload"`); on AWS prefer **ACM** (zero manual renewal!).

---

## 4. NGINX Reverse Proxy Production Config (`Easework` Pattern)

Key responsibilities of NGINX in front of Node.js:
- **TLS/SSL termination** + HTTP→HTTPS redirect.
- **Reverse proxying** + **WebSocket upgrade headers** (`Socket.IO`!).
- **Forwarding real client IP** (`X-Forwarded-For`, `X-Real-IP`, `X-Forwarded-Proto` — configure `app.set('trust proxy', 1)` in Express/NestJS so rate limiters don't block NGINX's IP instead of the attacker's!).
- **Gzip/Brotli compression**, `client_max_body_size`, upstream keepalive, rate limiting (`limit_req_zone`), security headers.

```nginx
upstream api_backend {
    server 127.0.0.1:4551 max_fails=3 fail_timeout=15s;
    keepalive 32;
}

server {
    listen 443 ssl http2;
    server_name api.example.com;

    ssl_certificate     /etc/letsencrypt/live/api.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.example.com/privkey.pem;

    client_max_body_size 20M;
    server_tokens off;

    location / {
        proxy_pass http://api_backend;
        proxy_http_version 1.1;

        # Crucial for Socket.IO / WebSockets!
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        # Preserve real client metadata
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }
}
```

### Decoding `502` vs `504` vs `503` (Classic Ops Interview Question!)
- **`502 Bad Gateway`:** NGINX reached upstream, but Node **crashed, isn't listening, reset the connection, or sent malformed response** (check `pm2 logs` / container OOM / port mismatch!).
- **`504 Gateway Timeout`:** Node **accepted** the request, **but didn't finish within `proxy_read_timeout`** (slow DB query, deadlock, blocked event loop, hung third-party API!).
- **`503 Service Unavailable`:** Intentionally returning unavailable (maintenance / readiness drain / upstream pool completely unhealthy).

---

## 5. PM2 Process Manager Essentials
- Keeps Node alive on crash, manages log rotation (`pm2-logrotate`), startup persistence (`pm2 startup` + `pm2 save`), and **zero-downtime reload (`pm2 reload app`)** vs hard `pm2 restart`!
- **`pm2 reload`** restarts workers one by one after the new worker reports ready (requires graceful `SIGINT` handling!).
- **Inside Docker?** Do **NOT** run PM2 inside Docker for single-process scaling — let Docker/ECS/K8s manage restarts, stdout logs, and replica scaling directly (`node dist/main.js` as PID 1 via `tini` or signal handler)!

---

## 6. Interactive Self-Check Flashcards

<details>
<summary>❓ Q1: Users report intermittent `504 Gateway Timeout` on one endpoint while others stay fast. How do you debug?</summary>

**Answer:** `504` means NGINX connected to Node fine, but upstream took longer than `proxy_read_timeout` (e.g., 60s). Check (1) slow DB queries / missing indexes / uncommitted lock (`pg_stat_activity` / MySQL `SHOW PROCESSLIST`), (2) hung external HTTP calls missing timeouts (`AbortSignal.timeout`), (3) Node event-loop blocking/CPU spike, (4) trace ID in OpenTelemetry / APM logs to pinpoint the exact span.
</details>

<details>
<summary>❓ Q2: Why must you set `trust proxy` in NestJS/Express when running behind NGINX or AWS ALB?</summary>

**Answer:** Without `trust proxy`, `req.ip` always resolves to NGINX/ALB's internal IP (`127.0.0.1` or VPC IP). One abuser triggering `@nestjs/throttler` rate limiting would **block ALL users globally**, and `Secure` cookies/HTTPS redirects (`req.protocol`) break because NGINX talks plain HTTP internally to Node. *(Be careful to set exact proxy hop count, e.g., `1`, not blindly `true`, to avoid spoofed `X-Forwarded-For` headers!)*
</details>

<details>
<summary>❓ Q3: Your disk reports `No space left on device`, yet `df -h` shows only 40% used. Why?</summary>

**Answer:** Either **inode exhaustion** (`df -i` = 100% used by millions of tiny files in `/tmp` or cache folders) OR a **deleted file still held open by a running process** (e.g., giant rotated log file — find with `lsof +L1` and gracefully reload/restart the process!).
</details>

<details>
<summary>❓ Q4: What does `flock` do in a Linux cron job running every 5 minutes?</summary>

**Answer:** `flock -n /tmp/sync.lock /usr/bin/node /app/sync.js` acquires an exclusive lock file. If the previous run takes 7 minutes, the next tick exits cleanly instead of spawning overlapping duplicate jobs that thrash the DB or send double emails.
</details>

<details>
<summary>❓ Q5: Explain why **WebSockets fail with `400` or drop after 60s** through NGINX if misconfigured.</summary>

**Answer:** Two classic missing settings: (1) missing `proxy_http_version 1.1;`, `Upgrade`, and `Connection "upgrade"` headers (HTTP/1.0 strips upgrade handshake!), (2) default `proxy_read_timeout 60s;` closes idle WebSocket connections after 60 seconds unless client sends heartbeats/pings or timeout is raised.
</details>

<details>
<summary>❓ Q6: What's the difference between `pm2 reload` and `pm2 restart`, and why shouldn't you run PM2 inside Kubernetes/Docker containers?</summary>

**Answer:** `pm2 restart` kills and starts immediately (brief downtime). `pm2 reload` rolls cluster workers sequentially for zero downtime. Inside Docker/K8s, running PM2 hides PID 1 exit codes/signals from the orchestrator and complicates stdout log aggregation and autoscaling—run `node dist/main.js` directly per container and scale replicas horizontally.
</details>

---

## ✅ Day 6 AM Checklist
- [ ] Know top Linux triage commands (`uptime`, `free -h`, `df -h`/`-i`, `ss -tulpn`, `dmesg`, `lsof +L1`)
- [ ] Can trace full URL request flow: DNS → TCP → TLS 1.3 → HTTP/2/3 → NGINX → Node
- [ ] Understand NGINX WebSocket headers, `X-Forwarded-For` + `trust proxy`, `502` vs `504` vs `503`
- [ ] Know `SIGTERM` vs `SIGKILL`, `flock` for cron, and PM2 `reload` vs Docker PID 1

[← 07 Security Protocols](07-security-protocols-and-auth.md) | [Next: 09 Cloud & DevOps →](09-cloud-devops-and-observability.md)
