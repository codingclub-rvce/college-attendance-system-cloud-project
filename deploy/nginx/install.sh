#!/bin/bash
# Run on the club server with: sudo bash deploy/nginx/install.sh
# 1. Puts a temporary HTTP block in place, 2. issues the certificate, 3. swaps in the HTTPS config
# (HTTP redirects to HTTPS) and reloads nginx.
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
N=collegeattendance.codingclubrvce.com
mkdir -p /var/www/certbot
cp "$D/collegeattendance.http-temp.conf" /etc/nginx/sites-enabled/$N.conf
nginx -t && systemctl reload nginx
certbot certonly --webroot -w /var/www/certbot -d $N --non-interactive --agree-tos --register-unsafely-without-email
cp "$D/$N.conf" /etc/nginx/sites-enabled/$N.conf
nginx -t && systemctl reload nginx
curl -sSI https://$N/ | head -3
