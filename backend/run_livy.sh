#!/bin/bash
# Run by cron every 2 hours: computes SocialRank and adsorption on EMR, then writes the feeds.

set -e

# cron starts with an almost empty environment; start_backend.sh saved the container's
if [ -f /root/cron_env ]; then
  source /root/cron_env
fi

cd "$(dirname "$0")"
echo "[*] Feed ranking started at $(date)"

chmod 600 feed_ranking/nets2120-EMR-tunnel.pem

# Tunnel to Livy on EMR, closed when this script exits
ssh -i feed_ranking/nets2120-EMR-tunnel.pem -o StrictHostKeyChecking=no -N -L 8998:localhost:8998 hadoop@${EMR_IP} &
TUNNEL_PID=$!
trap 'kill $TUNNEL_PID 2>/dev/null' EXIT

sleep 10

cd feed_ranking
mvn package && mvn exec:java@compute-ranks && mvn exec:java@compute-adsorption && \
mvn exec:java -Dexec.mainClass=com.instalite.feed_ranking.FeedRanking

echo "[*] Feed ranking finished at $(date)"