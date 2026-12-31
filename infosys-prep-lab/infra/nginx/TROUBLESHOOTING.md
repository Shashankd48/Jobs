# Nginx Down Incident Runbook — First 5 Minutes Triage

## 1. Classify the Exact User Symptom (NEVER guess blindly!)
| Symptom | What It Actually Means | Likely Layer |
| :--- | :--- | :--- |
| `ERR_CONNECTION_REFUSED` / Timeout | Nothing listening on 80/443 OR firewall/SG blocked | Nginx process dead, crashed, port conflict, AWS SG/NACL |
| `502 Bad Gateway` | Nginx IS alive, upstream Node.js refused/crashed/socket dead | Node app crashed, wrong port, upstream `keepalive` mismatch |
| `504 Gateway Timeout` | Nginx IS alive, upstream accepted TCP but didn't reply in time | Node event loop blocked, slow DB query, deadlocked pool, `proxy_read_timeout` too low |
| `503 Service Temporarily Unavailable` | Rate limit (`limit_req`), connection limit, or all upstreams marked down | Traffic spike, DDoS, `max_fails` tripped, maintenance page |
| `500 Internal Server Error` | Nginx misconfig (rewrite loop, permission denied) OR app 500 | Bad regex/config or backend uncaught error |
| `ERR_CERT_DATE_INVALID` | TLS certificate expired | Certbot renewal failed / cron broken / DNS challenge failed |

## 2. Exact Command Checklist (Run in This Order)
```bash
# Step 1: Is Nginx running, or why did it exit?
systemctl status nginx --no-pager -l
journalctl -u nginx -n 100 --no-pager

# Step 2: Is anything bound to ports 80 / 443?
ss -tulpn | grep -E ':80|:443'

# Step 3: Validate config syntax BEFORE restarting (never restart blindly!)
nginx -t

# Step 4: Inspect last errors
tail -n 100 /var/log/nginx/error.log

# Step 5: Check OS-level silent killers (disk full, inode exhaustion, OOM killer, ulimits)
df -h
df -i
free -m
dmesg -T | grep -iE 'killed process|oom|nginx' | tail -n 20
ulimit -n
cat /proc/$(pgrep -o nginx)/limits | grep "open files"

# Step 6: Check upstream health directly (bypass Nginx)
curl -i --max-time 3 http://127.0.0.1:3000/health/ready

# Step 7: Recover cleanly
# If config is valid & stopped:
sudo systemctl start nginx
# If config changed & Nginx is running (zero downtime graceful reload):
sudo nginx -t && sudo systemctl reload nginx

# Step 8: External verification (TLS + response headers + DNS)
curl -Iv --resolve app.example.com:443:127.0.0.1 https://app.example.com/nginx-health
dig +short app.example.com
```

## 3. Common Hidden Root Causes Seniors Mention
1. **100% Disk or 100% Inodes** — Nginx cannot write access logs / temp buffers / PID file.
2. **File descriptor exhaustion** — `worker_connections` exceeded OS `LimitNOFILE`; fix via systemd override `LimitNOFILE=65535` + `worker_rlimit_nofile 65535`.
3. **OOM Killer** — Co-located Node/PM2 ate RAM, Linux kernel killed Nginx or worker.
4. **Bad cert renewal hook** — Certbot ran `nginx -s reload` against broken config or port 80 blocked.
5. **Single Point of Failure (SPOF)** — One EC2 running Nginx instead of AWS ALB + ASG across 2+ AZs!
6. **Stale DNS IP inside upstream block** — Open-source Nginx resolves upstream hostnames only at startup/reload unless using `resolver` + variable or AWS ALB/service discovery.
7. **Node.js `keepAliveTimeout` < Nginx keepalive** — Causes sporadic `502 Bad Gateway` ("upstream prematurely closed connection"). Fix: set Node `server.keepAliveTimeout = 65000` (higher than ALB's 60s idle timeout) and `server.headersTimeout = 66000`.
