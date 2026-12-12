#!/bin/bash

set -e

echo "[*] Starting ChromaDB..."
./face_run_chroma.sh &

sleep 5

# Prepare & run chroma_index
mkdir -p /root/.aws
printf "[default]\naws_access_key_id = ${DEFAULT_AWS_ACCESS_KEY_ID}\naws_secret_access_key = ${DEFAULT_AWS_SECRET_ACCESS_KEY}\n" > /root/.aws/credentials 

npm install

npm rebuild @tensorflow/tfjs-node --build-from-source
npm install long

echo "[*] Running chroma_index_data.js..."
npm run chroma_index

wait
