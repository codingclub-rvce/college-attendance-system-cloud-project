# Deployment

The app runs on the Coding Club server with Docker Compose and is published on loopback port `10102`.
nginx terminates HTTPS and forwards to it.

| Part | Where |
| --- | --- |
| App and Postgres | `docker-compose.yml` (project folder `~/college-attendance` on the server) |
| Auto-deploy | `.github/workflows/deploy.yml`, runs on the club server's self-hosted runner when `main` changes |
| nginx | `deploy/nginx/` |

## nginx and HTTPS

1. DNS: an A record `collegeattendance` pointing to the server.
2. On the server: `sudo bash deploy/nginx/install.sh`. It adds a temporary HTTP block, gets a Let's Encrypt
   certificate, then installs `collegeattendance.codingclubrvce.com.conf`, where HTTP redirects to HTTPS.
3. nginx overwrites `X-Real-IP`; the app trusts it for rate limiting (`VERIFICATION_TRUSTED_CLIENT_IP_HEADER=x-real-ip`).
