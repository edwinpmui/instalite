FROM ubuntu:22.04

ARG IMAGE_NAME
ARG NODE_VERSION=22.13.0

RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    wget \
    curl

# Create a directory for the database
WORKDIR /${IMAGE_NAME}
COPY . . 
RUN mkdir face_chroma_db

# initial startup
WORKDIR /${IMAGE_NAME}
RUN pip3 install chromadb 
RUN chmod +x face_chroma_setup.sh face_run_chroma.sh start_chroma.sh

# windows-mac CLRF thingy lol
RUN apt-get install -y dos2unix \
    && dos2unix *.sh \
    && dos2unix *.csv

# Set up NVM & Node.js
ENV NVM_DIR=/root/.nvm
RUN curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash && \
    . "$NVM_DIR/nvm.sh" && \
    nvm install ${NODE_VERSION} && \
    nvm use ${NODE_VERSION} && \
    nvm alias default ${NODE_VERSION}

# Make node/npm available in path
ENV PATH=$NVM_DIR/versions/node/v${NODE_VERSION}/bin:$PATH

# Expose the port
EXPOSE 8005

RUN ./face_chroma_setup.sh

# Start chromadb
CMD ["./start_chroma.sh"]
