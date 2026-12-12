#!/bin/bash
export CHROMA_PATH=`pwd`
chroma run --host 0.0.0.0 --port 8005 --path ${CHROMA_PATH}/face_chroma_db
