# how to test chatbot

## .env file
- make sure the env file contains database access to your local db, and also the open ai API key.
- my .env file looks like this:
```
AWS_ACCESS_KEY_ID=whenisthefinal
AWS_SECRET_ACCESS_KEY=YOUR_AWS_SECRET_ACCESS_KEY
AUTH_TOKEN=YOUR_AWS_SESSION_TOKEN
DATABASE_HOST=localhost
DATABASE_NAME=imdb_basic
DATABASE_USER=nets2120_hw2
DATABASE_PASSWORD=YOUR_DB_PASSWORD
OPENAI_API_KEY=YOUR_OPENAI_API_KEY
USE_PERSISTENCE=TRUE
```

## setting up the server and dbs
- drop the users and posts tables in local database
- inside backend, run `npm run create_tables`
- inside backend, run `npm run start` to start the server

## testing
- inside backend, run `pytest tests/integration/setup_integration_test.py`
- lastly, run `pytest`

