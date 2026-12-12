#!/bin/bash

set -e

echo "[*] Starting Backend..."

# create AWS Credentials File
mkdir -p /root/.aws
printf "[default]\naws_access_key_id = ${DEFAULT_AWS_ACCESS_KEY_ID}\naws_secret_access_key = ${DEFAULT_AWS_SECRET_ACCESS_KEY}\n\n[user]\naws_access_key_id=${USER_AWS_ACCESS_KEY_ID}\naws_secret_access_key=${USER_AWS_SECRET_ACCESS_KEY}\naws_session_token=${USER_AWS_SESSION_TOKEN}\n" > /root/.aws/credentials 

# create config singleton env file
touch /root/env
printf "DATABASE_SERVER=${DATABASE_HOST}\n" >> /root/env 
printf "DATABASE_NAME=${DATABASE_NAME}\n" >> /root/env 
printf "DATABASE_USER=${DATABASE_USER}\n" >> /root/env 
printf "DATABASE_PASSWORD=${DATABASE_PASSWORD}\n" >> /root/env 

printf "USER_AWS_ACCESS_KEY_ID=${USER_AWS_ACCESS_KEY_ID}\n" >> /root/env
printf "USER_AWS_SECRET_ACCESS_KEY=${USER_AWS_SECRET_ACCESS_KEY}\n" >> /root/env

export -p > /root/cron_env
chmod 600 /root/cron_env

cron

# backend dependencies
npm run create_tables

# actual backend start
exec npm run start