# what the hell is happening in feed_ranking

## docker/mvn/pom/config/env setup
- mysql should be on port 3306!! if not, please change it in ConfigSingleton.java
- pom has all the dependencies, might have to be changed for aws integration
- make sure to add the `DATABASE_SERVER=<your-rds-endpoint>` to backend.env!!
- here is what my backend.env file looks like, and it is also in the main directory.

```
SERVER_PORT=8080
USER_ID=whenisthefinal
DATABASE_HOST=<your-rds-endpoint>
DATABASE_NAME=final_project
DATABASE_USER=admin
DATABASE_PASSWORD=YOUR_DB_PASSWORD
DATABASE_SERVER=<your-rds-endpoint>
KAFKA_GROUP_ID=whenisthefinal
KAFKA_BOOTSTRAP_SERVERS=localhost:9092
KAFKA_SOURCE_SITE=g01
OPENAI_API_KEY=YOUR_OPENAI_API_KEY
USE_PERSISTENCE=TRUE
AWS_REGION=us-east-1

MAX=100
CHROMA_DB_NAME=imdb_photos
CHROMA_SERVER_URL=http://chromadb:8005

DEFAULT_AWS_ACCESS_KEY_ID=YOUR_AWS_ACCESS_KEY_ID
DEFAULT_AWS_SECRET_ACCESS_KEY=YOUR_AWS_SECRET_ACCESS_KEY

USER_AWS_ACCESS_KEY_ID=xxx
USER_AWS_SECRET_ACCESS_KEY=xxx
USER_AWS_SESSION_TOKEN=xxx
```


## how to actually run the adsorption algorithm
- launch backend container
- inside **backend docker container terminal**, `cd feed_ranking`
- then, `mvn clean compile`
- to run the actual adsorption part, `mvn exec:java -Dexec.mainClass=com.instalite.feed_ranking.AdsorptionJob`
- you do not have to relaunch and rebuild backend container each time you change something, because i mounted it into the container. all you have to do is compile and run again !! inside backend docker container terminal
- for the first time, do relaunch and rebuild containers becasue i added things to dockerfile

## what does running adsorption job do?
- its an adsorption algo
- it makes a graph based on the following tables in our rds, and then stores the weight of all the edges of the graph after adsorption. 
- it runs the adsorption algorithm once for each user!! so now, each user has a different graph with edge weights.
- **IT DOES NOT GIVE RECCOMENDATIONS TO USERS**, that is something to implement elsewhere (based on the edge weights outputted from this algo)
- additionally, it splits into a certain number of workers, set in config. this is so i can see if it is working in a distributed fashion
- future steps, it has to be done on livy

## rds tables & their use

### users: user_id
- the algorithm only uses the user_id. all other columns are ignored/not used

### posts: post_id
- the algorithm only uses post_id. all other columns are not used

### friends: userid1, userid2
- these two are foreign keys from the users table, and they represent a friend relationship between two people. it doesnt really matter if it has both directions, because no matter what, the algo interprets as two directions because thats what it says in the project specification
- the algo makes edges between both users

### hashtags: hashtag_id
- this is the hashtag table, which is only one row, the hashtag varchar(255) looking like #hello
- basically, this is only here for foriegn key references

### user_follows_hashtag: user_id, hashtag_id
- this is the user-hashtag table
- both columns are foreign keys
- this represents a user follows this hashtag
- **!!! the actual front/backend has to be updated so that when the user signs up or changes their hashtags, it uses these new hashtag tables instead of the hashtag column in the user table.**
- in the algorithm, the graph puts both edge directions into the graph

### post_has_hashtag: post_id, hashtag_id
- this is the post-hashtag table
- both, again, are foreign keys
- this represents that a post has a certain hashtag
- **!!!again, front/backend has to be updated to incorporate post hashtags into this table**
- in the algo, there is both directions for edges again

### post_likes: post_id, user_id
- this is the post-user table
- both are foriegn keys
- this represents that a user has liked a post
- **!!!again, front/backend has to be updated to incorporate post likes into this table**
- in the algo, there is both directions for edges again

### graph_edges: src, dst, weight, user_start
- this the the table for the graph AFTER THE ALGORITHM
- this is where the output of the weight algorithm is stored
- THE OUTPUT OF THE WEIGHT ALGO OVERWRITES THE PREVIOUS ONE
- this is only changed by the algorithm. nothing else should affect it
- this is important, since later on, i will implement actual reccomendations based on the edge weights contained inside for each user

### future tables
- in the future, there will be tables for the post reccomendations for each user...
