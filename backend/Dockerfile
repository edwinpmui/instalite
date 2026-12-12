FROM ubuntu:22.04

ARG IMAGE_NAME
ARG NODE_VERSION=22.13.0
ENV DEBIAN_FRONTEND=noninteractive

# Install core packages
RUN apt-get update && apt-get install -y \
    build-essential \
    software-properties-common \
    byobu curl git htop man unzip vim wget \
    openssh-client \
    ca-certificates \
    python3 \
    openjdk-11-jdk \
    maven \
    gnupg \
    cron \
    && rm -rf /var/lib/apt/lists/*

# Set up Spark. archive.apache.org keeps every release; dlcdn keeps only the latest
ENV SPARK_VERSION=3.5.5
ENV HADOOP_VERSION=3
ENV SPARK_HOME=/usr/local/spark-${SPARK_VERSION}-bin-hadoop${HADOOP_VERSION}

RUN curl -fL -o spark.tgz https://archive.apache.org/dist/spark/spark-${SPARK_VERSION}/spark-${SPARK_VERSION}-bin-hadoop${HADOOP_VERSION}.tgz \
    && tar -xzf spark.tgz -C /usr/local \
    && ln -s /usr/local/spark-${SPARK_VERSION}-bin-hadoop${HADOOP_VERSION} /usr/local/spark \
    && rm spark.tgz

# Set up Livy
ENV LIVY_VERSION=0.8.0
ENV LIVY_SCALA_VERSION=2.12
ENV LIVY_HOME=/usr/local/apache-livy-${LIVY_VERSION}-incubating_${LIVY_SCALA_VERSION}-bin

RUN wget -q https://archive.apache.org/dist/incubator/livy/${LIVY_VERSION}-incubating/apache-livy-${LIVY_VERSION}-incubating_${LIVY_SCALA_VERSION}-bin.zip -O livy.zip \
    && unzip livy.zip -d /usr/local \
    && ln -s ${LIVY_HOME} /usr/local/livy \
    && rm livy.zip

# Set up NVM & Node.js
ENV NVM_DIR=/root/.nvm
RUN curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash && \
    . "$NVM_DIR/nvm.sh" && \
    nvm install ${NODE_VERSION} && \
    nvm use ${NODE_VERSION} && \
    nvm alias default ${NODE_VERSION}

# Make node/npm available in path
ENV PATH=$NVM_DIR/versions/node/v${NODE_VERSION}/bin:$PATH

# Copy app source code
WORKDIR /${IMAGE_NAME}
COPY . .

# Install Node deps
WORKDIR /${IMAGE_NAME}
RUN npm ci --omit=dev
RUN npm rebuild @tensorflow/tfjs-node --build-from-source 
RUN npm install long

# Update PATH
WORKDIR /${IMAGE_NAME}
ENV PATH=$PATH:$SPARK_HOME/bin:$LIVY_HOME/bin

# windows-mac CLRF thingy lol
RUN apt-get update && apt-get install -y dos2unix \
    && dos2unix *.sh

# chmod for script
RUN chmod 777 start_backend.sh face_chroma_setup.sh

# setup face_embed.js
RUN ./face_chroma_setup.sh

EXPOSE 8000 80 8088 8080 8998 4000

RUN chmod +x /${IMAGE_NAME}/run_livy.sh \
    && echo "0 */2 * * * /${IMAGE_NAME}/run_livy.sh >> /var/log/run_livy.log 2>&1" | crontab -


# Entrypoint (make sure it's executable)
WORKDIR /${IMAGE_NAME}
CMD ["./start_backend.sh"]
