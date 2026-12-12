#!/bin/bash

set -e

echo "[*] Starting SSH tunnel..."
chmod 600 nets2120_tunnel
ssh -i nets2120_tunnel -4 -f -N -L 9092:localhost:9092 sshtunnel@${KAFKA_TUNNEL_HOST} &

echo "[*] Starting Kafka..."
npm run start &

wait
