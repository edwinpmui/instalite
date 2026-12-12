So you want to learn how to set up our project? Well, you've come to the right place!

Lambda URL: <your-lambda-function-url>

# 1. whenisthefinal 

## 2. Team members

June Guo

Edwin Mui

Meiling Mathur

Amber He

## 3. Features Implemented
Websocket chat

Chatbot

Image upload / Chroma DB

Kafka Stream

Feed Ranking / Adsorption / Social Rank

## 4. Extra Credit
Dockerized backend, frontend, and ChromaDB

Shared volumes for embeddings

Serverless Kafka client on AWS Lambda

Kubernetes on 3 EC2 nodes (control-plane & 2 workers)

CI/CD with GitHub Actions → EC2 deploy

Web Sockets for Chat

## 5. List of Source Files

| Path | Contents |
|---|---|
| `backend/routes/` | Express route handlers, one file per feature |
| `backend/helpers/` | Database, S3, ChromaDB and presence helpers |
| `backend/feed_ranking/` | Spark jobs (social rank, adsorption) and feed building, in Java |
| `backend/tests/` | Unit tests (`npm test`) and Python integration tests |
| `frontend/src/` | React pages and components |
| `chroma_db/` | ChromaDB container and the face embedding script |
| `kafka/` | Original Kafka client, replaced by AWS Lambda |
| `compose.yaml` | Runs the app locally and on EC2 |
| `k8s/` | Kubernetes manifests |
| `.github/workflows/` | Deployment through GitHub Actions |

The code was cleaned up after submission; see [docs/CLEANUP.md](docs/CLEANUP.md) for what changed and the known issues.

## Architecture

```mermaid
flowchart LR
    browser["Browser<br/>React + Vite"]

    subgraph ec2["Docker on EC2"]
        frontend["Frontend<br/>React, port 4567"]
        api["API + Socket.IO<br/>Express, ports 8080 and 4000"]
        chroma[("ChromaDB<br/>actor face vectors")]
    end

    subgraph managed["Managed services"]
        rds[("RDS MySQL<br/>users, posts, chats, feeds")]
        s3[("S3<br/>uploaded images")]
        emr["EMR Spark, via Livy<br/>SocialRank and adsorption"]
        lambda["Lambda Kafka client<br/>federated and Bluesky posts"]
        openai["OpenAI<br/>chatbot, natural language to SQL"]
    end

    browser -->|"page load"| frontend
    browser <-->|"REST, and Socket.IO for chat and online status"| api
    api --> chroma
    api --> rds
    api --> s3
    api --> openai
    api -->|"cron, every 2 hours, submits the ranking jobs over an SSH tunnel"| emr
    emr <-->|"reads the graph, writes ranks and weights"| rds
    lambda -->|"saves posts from the Kafka topics"| rds
```

Pushing to `main` triggers GitHub Actions, which connects to EC2 over SSH, pulls the `production` branch and restarts the containers with Docker Compose. The same cron job in the API container writes each user's ranked feed to RDS once the Spark jobs finish. `k8s/` holds an alternative Kubernetes deployment of the same three containers.

## Database Schemas


| Table | Columns | Keys |
|---|---|---|
| `users` | `user_id` INT AUTO_INCREMENT, `username`, `hashed_password`, `linked_nconst`, `firstname`, `lastname`, `email`, `affiliation` (all VARCHAR(255)), `birthday` DATE, `hashtags` JSON, `image` VARCHAR(255), `similaractors` JSON | PK `user_id` |
| `posts` | `post_id` INT AUTO_INCREMENT, `parent_post` INT, `title` VARCHAR(255), `content` VARCHAR(255), `author_id` INT, `time_posted` DATETIME (defaults to now) | PK `post_id`; FK `parent_post` → `posts`, `author_id` → `users` |
| `friends` | `user1_id` VARCHAR(255), `user2_id` VARCHAR(255) | none |
| `messages` | `message_id` INT AUTO_INCREMENT, `chat_id` INT, `user_id` INT, `content` VARCHAR(255), `created_at` TIMESTAMP | PK `message_id`; FK `user_id` → `users`. `chat_id` = -1 marks a message sent outside any chat |
| `chat_sessions` | `chat_id` INT, `user1` INT, `user2` INT, `is_group_chat` TINYINT(1), `is_active` TINYINT(1), `created_at` TIMESTAMP | FK `user1`, `user2` → `users` |
| `chat_members` | `chat_id` INT, `user_id` INT | FK `user_id` → `users` |
| `names` | `nconst` VARCHAR(255), `primaryName` VARCHAR(255), `birthYear` VARCHAR(4), `deathYear` VARCHAR(4) | PK `nconst` (IMDb actors, from HW2/3) |
| `recommendations` | `person` VARCHAR(255), `recommendation` VARCHAR(255), `strength` INT | FK both → `names.nconst` |
| `comments` | `comment_id`, `post_id`, `parent_comment_id`, `user_id`, `content`, `time_commented` | `routes/posts.js` | Threaded through `parent_comment_id` |
| `post_likes` | `post_id`, `user_id` | `routes/posts.js` | Unique on the pair (`INSERT IGNORE`) |
| `hashtags` | `hashtag_id` | `routes/auth.js`, `routes/posts.js` | `hashtag_id` is the tag text itself and is unique |
| `post_has_hashtag` | `post_id`, `hashtag_id` | `routes/posts.js` | Unique on the pair |
| `user_follows_hashtag` | `user_id`, `hashtag_id` | `routes/auth.js`, `routes/profile.js` | Unique on the pair |
| `social_rank` | `user_id` INT, `score` DOUBLE | `SocialRankJob` (Spark) | Overwritten on every run |
| `graph_edges` | `src`, `dst`, `weight` DOUBLE, `user_start` | `AdsorptionJob` (Spark) | Node ids are prefixed strings: `user:12`, `post:34`, `hashtag:cats` |
| `adsorption_node_weights` | `user_id`, `node`, `weight` | `FeedRanking` | Sum of `graph_edges` weights per user and node; truncated each run |
| `user_current_feeds` | `user_id`, `post_id`, `source`, `ord` | `FeedRanking` | `source` is `own`, `friend`, `soc_friend`, `algorithm`, `bluesky` or `federated`; `ord` is the position in the feed; truncated each run |
| `user_past_feeds` | `user_id`, `post_id`, `source` | `FeedRanking` | Every post a user has been shown, so it is not repeated |
| `federated_posts_kafka` | `id`, `username`, `source_site`, `post_uuid_within_site`, `post_text`, `content_type`, `attach`, `created_at` | Kafka client | Posts from the `FederatedPosts` topic |
| `bluesky_posts_kafka` | `id`, `source_site`, `uri`, `text`, `created_at`, `author_handle`, `author_display_name`, `author_avatar`, `likes`, `replies`, `reposts`, `embed_type`, `embed_data` | Kafka client | Posts from the `Bluesky-Kafka` topic |
| `titles`, `ratings`, `principals` | `titles`: `tconst`, `titleType`, `primaryTitle`, `startYear`, `runtimeMinutes`; `ratings`: `tconst`, `averageRating`, `numVotes`; `principals`: `tconst`, `nconst`, `category`, `job`, `characters` | Loaded from IMDb (HW2/3) | Read only by the chatbot |

Bluesky and federated post ids can overlap with local `post_id`s, so likes and comments only apply to local posts.

### ChromaDB

One collection, named by `CHROMA_DB_NAME` (`imdb_photos`), built by `chroma_db/chroma_index_data.js` from `merged_imdb_data.csv`. Each item is one actor:

| Field | Value |
|---|---|
| `id` | Row number in the CSV |
| `embedding` | Face embedding of the actor's IMDb photo |
| `document` | JSON string `{ nconst, path, actor_name }` |

When a user uploads a profile photo, `routes/photos.js` embeds the face, finds the 5 nearest actors and saves them in `users.similaractors`.

## 6. Declaration
We certify that all code in this repo was written by yours and yours truly

## 7. Local Installation
Clone Repo: `git clone https://github.com/your-org/nets2120-instalite.git`

Environment: Copy `env.example` to `env` (and `kafka/.env.example` to `kafka/.env` if using Kafka). Both copies are gitignored, so never commit real keys. Then change the AWS credentials and host ips as needed

`cd` into the folder with compose.yml

Run docker compose up to build containers

Frontend can be accessed on port 4567



## The New (Cooler) Docker Setup

### AWS Credential Setup

Before you do anything below, make sure the `env` file is up to date with new user keys as follows:
```
DEFAULT_AWS_ACCESS_KEY_ID=YOUR_AWS_ACCESS_KEY_ID
DEFAULT_AWS_SECRET_ACCESS_KEY=YOUR_AWS_SECRET_ACCESS_KEY

{****replace these keys with refreshed ones from awsacademy here*****}
USER_AWS_ACCESS_KEY_ID=________________
USER_AWS_SECRET_ACCESS_KEY=________________
USER_AWS_SESSION_TOKEN=________________
```

### Running Our Docker Container

In the root directory, run:
```
docker compose up
```

You should be all good to go!

After you make edits to something, run:
```
docker compose up {CONTAINER_NAME} --build
```
and if it's not recognizing your changes:
```
docker compose build --no-cache
docker compose up
```

### Livy Job
Run in your backend docker container on two seperate terminals:
```
ssh -i nets2120-EMR-tunnel.pem -L 8998:localhost:8998 hadoop@<your-emr-primary-node>

mvn package && mvn exec:java@compute-ranks
```


### Testing mysql connection (alternative to DataGrip: debugging purposes)
```
brew install mysql-client@8.4

/opt/homebrew/opt/mysql-client@8.4/bin/mysql --host=<your-rds-endpoint> --user=admin --password=YOUR_DB_PASSWORD final-project
```

### Upload to EC2
```
scp -r -i nets2120-final-project-key.pem . ubuntu@<your-ec2-host>:~/project-instalite-whenisthefinal
ssh -i nets2120-final-project-key.pem ubuntu@<your-ec2-host>
```

### EC2 Pre Docker-Compose Setup
Update before it all works:

In `env`, to resolve CORS policy issue, set
```
SITE_HOST=http://34.229.158.93:4567/
```

In frontend.env, set:
```
{
    "serverRootURL": "http://localhost:8080"
}
```
to
```
{
    "serverRootURL": "http://34.229.158.93:8080"
}
```
because "localhost" doesn't work here, and "backend" won't work either

## Old Setup

### AWS Credential Setup

Before you do anything below, make sure your `.aws/credentials` file is as follows:
```
[default]
aws_access_key_id = YOUR_AWS_ACCESS_KEY_ID
aws_secret_access_key = YOUR_AWS_SECRET_ACCESS_KEY

[user]
****insert your key from awsacademy here*****
```

###  First Launch (Local Dev)

Git clone the directory and go to the `project-instalite-whenisthefinal` folder.

1) Run `source face_chroma_setup.sh` (this step may take a while if you haven't ran `npm install` prior!)
2) Run `source face_run_chroma.sh` in the same window.

-------
Step 2 note: if you get the error:

`ERROR:    [17-04-2025 20:54:26] [Errno 98] error while attempting to bind on address ('0.0.0.0', 800x): address already in use`

change the `--port` value in `face_run_chroma.sh` from like `8005` to `8006`, and change the port in `server/chroma_config.json` to the same value.

-------

Open a new shell from there:

3) Run `service mysql start` to start local the local SQL server.
4) Run `npm run create_tables` to create all the necesssary tables for local dev.
5) Run `npm run chroma_index` to populate chromaDB. This will also update the s3 bucket backup on AWS!
6) Run `npm run start` to start the backend

Open another new shell:

7) `cd frontend`, then `npm install`
8) Run `npm run dev` to start the frontend

###  Recurring Launches (Local Dev)

1) Run `source face_chroma_setup.sh`
2) Run `source face_run_chroma.sh` in the same window.

Open a new shell from there:

3) Run `npm run chroma_index` to populate chromaDB.
4) Run `npm run start` to start the backend

Open another new shell:

5) `cd frontend`, and then `npm run dev` to start the frontend

###  First Launch (AWS Integrated)
lol coming soon idk ask edwin how to do this idk
