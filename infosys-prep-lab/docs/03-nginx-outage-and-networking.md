---
title: "Nginx Down Outage & Production Triage"
category: "Case Study"
priority: "CRITICAL"
readTime: "12 min"
labLink: "/labs/nginx-incident"
tags: ["Nginx", "Outage", "502", "504", "systemd", "TLS", "ALB", "Keepalive", "Networking"]
---

# Case Study 03: Nginx Is Down — Users Cannot Access Their Dashboard

> **Real Interview Question:** *"Your monitoring pager fires at 2 PM: users cannot open their dashboard, and Nginx appears down in production. Walk me through your exact troubleshooting sequence, how you get users back online fast, and how you permanently eliminate Nginx as a single point of failure."*

## Step 1: Think in Layers (OSI / Request Path) Before Touching Anything
```text
Browser → DNS (Route53) → CDN/WAF (CloudFront) → Load Balancer (AWS ALB) → Nginx → Node.js API / Next.js → DB/Redis
```
**Ask immediately:** Is it affecting **all users/regions** or one ISP? **Dashboard only** or API too? What **exact HTTP status or browser error**?

| Exact Symptom | True Meaning | First Suspect |
| :--- | :--- | :--- |
| `ERR_CONNECTION_REFUSED` / TCP Timeout | Nothing accepting on `:80/:443` OR firewall dropped packet | Nginx stopped/crashed, port conflict, AWS SG/NACL |
| `502 Bad Gateway` | **Nginx IS up!** Upstream refused, crashed, or closed socket mid-flight | Node.js app dead, wrong port, `keepAliveTimeout` mismatch |
| `504 Gateway Timeout` | **Nginx IS up!** Upstream hung beyond `proxy_read_timeout` | Event loop blocked, slow SQL/lock, exhausted DB pool |
| `503 Service Unavailable` | All upstreams marked unhealthy OR `limit_req` / `limit_conn` tripped | Traffic surge, DDoS, `max_fails` too sensitive |
| `SSL_ERROR` / Expired Cert | TLS handshake failed | Certbot failed renewal / bad cert chain / permissions |
| `DNS_PROBE_FINISHED_NXDOMAIN` | Hostname doesn't resolve | Route53 record deleted / TTL misconfig |

## Step 2: Exact 5-Minute Terminal Runbook (Memorize Order!)
```bash
# 1. Confirm process state & crash reason
systemctl status nginx --no-pager -l
journalctl -u nginx -n 100 --no-pager

# 2. Verify sockets listening on 80 / 443 (did Apache/Caddy/another container grab :80?)
ss -tulpn | grep -E ':80|:443'

# 3. Validate config syntax BEFORE restarting! (Never blindly restart!)
nginx -t

# 4. Read exact error log (look for perm denied, too many open files, upstream refused, no space)
tail -n 100 /var/log/nginx/error.log

# 5. Check silent OS killers!
df -h && df -i                          # Disk full OR 100% INODES exhausted!
free -m                                 # RAM exhausted?
dmesg -T | grep -iE 'oom|killed' | tail # Did Linux OOMKiller assassinate Nginx/Node?
cat /proc/$(pgrep -o nginx)/limits | grep 'open files'

# 6. Test upstream directly (bypass Nginx completely!)
curl -i --max-time 3 http://127.0.0.1:3000/health/ready
curl -i --max-time 3 http://127.0.0.1:3001/

# 7. Restore cleanly
# Stopped & config valid:
sudo systemctl start nginx
# Running & config edited (ZERO DROPPED CONNECTIONS!):
sudo nginx -t && sudo systemctl reload nginx

# 8. Verify externally including SNI/TLS
curl -Iv --resolve app.example.com:443:127.0.0.1 https://app.example.com/nginx-health
```

## Step 3: Emergency Mitigation While Debugging Root Cause
- **Bad deploy / bad Nginx config edit?** `git revert` or restore last-known-good `/etc/nginx/sites-available/*.bak` → `nginx -t && systemctl reload nginx`.
- **Instance dead / kernel panic / AZ failure?** If behind AWS ALB + ASG, terminate/deregister unhealthy EC2 instance so healthy nodes absorb 100% of traffic (or temporarily route ALB target group directly to Next.js/Node pods bypassing Nginx host!).
- **Disk 100% full from logs?** Truncate safely (`sudo truncate -s 0 /var/log/nginx/access.log`) — **do NOT `rm` an open log file**, Nginx holds the file descriptor so disk space isn't freed until `nginx -s reopen`!
- **DDoS / runaway bot?** Enable Cloudflare/AWS WAF rate rule or temporary `limit_req` block.
- **Communicate early!** Post status page update within 5 minutes ("Investigating dashboard access degradation; ETA update in 10 min").

## 7 Subtle Senior-Level Nginx Bugs (Huge Interview Bonus!)
1. **Sporadic `502` from Node.js `keepAliveTimeout` Race:**  
   Node.js defaults `keepAliveTimeout` to **5 seconds**! Nginx/AWS ALB reuses idle keepalive connections for **60 seconds**. Right at second 5, Node closes the socket while ALB/Nginx sends a new request → **random 502!**  
   **Fix:** In Node.js/NestJS set:
   ```ts
   server.keepAliveTimeout = 65_000; // > ALB idle timeout (60s)
   server.headersTimeout = 66_000;   // Must be > keepAliveTimeout!
   ```
2. **File Descriptor Exhaustion (`24: Too many open files`):** Each proxied client uses **2 FDs** (client + upstream). Fix with `worker_rlimit_nofile 65535;` + systemd `LimitNOFILE=65535`.
3. **Stale DNS IP inside `upstream {}`:** Open-source Nginx resolves upstream domain names *once at startup*. If an ECS/K8s pod IP rotates, Nginx keeps hitting the dead IP! Fix: use `resolver 169.254.169.253 valid=10s;` with a variable in `proxy_pass`, OR use AWS ALB/service discovery directly.
4. **AI / LLM Streaming Frozen Until End:** `proxy_buffering on` (default) buffers SSE chunks until buffer fills! Fix: `proxy_buffering off; proxy_cache off;` on `/api/ai/stream`.
5. **Non-Idempotent Retry Disaster:** Never enable `proxy_next_upstream ... non_idempotent` on `POST /payments` or `POST /orders`!
6. **`connection ""` Forgotten with `upstream keepalive`:** Without `proxy_http_version 1.1; proxy_set_header Connection "";`, Nginx sends `Connection: close` on every request and exhausts ephemeral ports (`TIME_WAIT`)!
7. **Running Nginx as a Single Point of Failure:** One EC2 box running Nginx = outage on reboot/patch/AZ drop. **Permanent fix:** Move TLS termination & routing to **AWS ALB** (multi-AZ managed HA) + **ECS Fargate/EKS** across 2+ AZs + CloudFront + Route53 health checks + external synthetic uptime alerts (Pingdom/CloudWatch Synthetics) that page *before* customers tweet!

## Zero-Downtime Config Deployment Pipeline
Never SSH into prod and edit `/etc/nginx` by hand! Store Nginx configs in Git → CI runs `nginx -t` inside a Docker container matching prod → Ansible/AMI/Kubernetes Ingress rolls out with canary verification → auto-rollback if 5xx > 0.5%.

<details>
<summary>Q: What is the difference between `systemctl restart nginx` and `systemctl reload nginx`?</summary>

**Answer:** `restart` kills the master + all workers immediately, dropping in-flight connections and returning refused/502 errors during boot. `reload` sends `SIGHUP`: master validates config, spawns *new* workers with the updated config, and lets *old* workers gracefully drain active requests before exiting — **zero downtime**.
</details>

<details>
<summary>Q: `df -h` says disk is only 40% used, yet Nginx still fails with "No space left on device". Why?</summary>

**Answer:** **Inode exhaustion (`df -i` = 100%)!** Millions of tiny cache/session/temp files used up every inode even though gigabytes of free space remain. Or a deleted-but-still-open huge log file (check `lsof +L1`).
</details>
