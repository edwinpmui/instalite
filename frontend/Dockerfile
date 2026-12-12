FROM ubuntu:22.04

ARG IMAGE_NAME=nets2120
ARG NODE_VERSION=22.13.0
ARG BACKEND_URL;

ENV DEBIAN_FRONTEND=noninteractive
ENV BACKEND_URL $BACKEND_URL

# Install core packages
RUN apt-get update && apt-get install -y \
    curl

ENV NVM_DIR=/root/.nvm
RUN curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash && \
    . "$NVM_DIR/nvm.sh" && \
    nvm install ${NODE_VERSION} && \
    nvm use ${NODE_VERSION} && \
    nvm alias default ${NODE_VERSION}

# Make node/npm available in path
ENV PATH=$NVM_DIR/versions/node/v${NODE_VERSION}/bin:$PATH

WORKDIR /${IMAGE_NAME}
COPY . .

WORKDIR /${IMAGE_NAME}
RUN npm install

# setup run cmd
RUN chmod +x run_frontend.sh

# windows-mac CLRF thingy lol
RUN apt-get install -y dos2unix \
    && dos2unix *.sh

EXPOSE 4567

WORKDIR /${IMAGE_NAME}
CMD ["./run_frontend.sh"]
