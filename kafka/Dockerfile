FROM ubuntu:22.04

ARG IMAGE_NAME=kafka
ARG NODE_VERSION=22.13.0

RUN apt-get update && apt-get install -y \
    wget \
    curl \
    openssh-client

ENV NVM_DIR=/root/.nvm
RUN curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash && \
    . "$NVM_DIR/nvm.sh" && \
    nvm install ${NODE_VERSION} && \
    nvm use ${NODE_VERSION} && \
    nvm alias default ${NODE_VERSION}

# Make node/npm available in path
ENV PATH=$NVM_DIR/versions/node/v${NODE_VERSION}/bin:$PATH

# Verify Node.js and npm versions
RUN node -v && npm -v

RUN echo "StrictHostKeyChecking no" >> /etc/ssh/ssh_config

WORKDIR /${IMAGE_NAME}
COPY . . 

# The SSH key for the Kafka tunnel is not in the repo: put it at kafka/nets2120_tunnel (gitignored) before building

RUN npm install

EXPOSE 9093 9092

# Scripts checked out on Windows have CRLF line endings, which bash cannot run
RUN sed -i 's/\r$//' start_kafka.sh && chmod +x start_kafka.sh

CMD ["./start_kafka.sh"]

