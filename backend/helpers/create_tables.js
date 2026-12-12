import { get_db_connection, RelationalDB } from './rdbms.js';
import dotenv from 'dotenv';
dotenv.config();

const db_host = process.env.DATABASE_HOST;

if (!db_host) {
  console.error("Please set your database host in the DATABASE_HOST environment variable in .env");
  process.exit(1);
}

// Database connection setup
const dbaccess = get_db_connection();

function sendQueryOrCommand(db, query, params = []) {
  return new Promise((resolve, reject) => {
    db.query(query, params, (err, results) => {
      if (err) {
        reject(err);
      } else {
        resolve(results);
      }
    });
  });
}

async function create_tables() {

  /**
   * These should exist from HW2 and 3
   */

  // Note here that birth/death year should really be int but have often been put as string
  await dbaccess.create_tables('CREATE TABLE IF NOT EXISTS names ( \
    nconst VARCHAR(255) UNIQUE PRIMARY KEY, \
    primaryName VARCHAR(255), \
    birthYear VARCHAR(4), \
    deathYear VARCHAR(4) \
    );')

  await dbaccess.create_tables('CREATE TABLE IF NOT EXISTS recommendations ( \
      person VARCHAR(255), \
      recommendation VARCHAR(255), \
      strength int, \
      FOREIGN KEY (person) REFERENCES names(nconst), \
      FOREIGN KEY (recommendation) REFERENCES names(nconst) \
      );')

  /**
   * This should also exist from HW3
   */

  /**
   * This should also exist from HW3
   */
  await dbaccess.create_tables('CREATE TABLE IF NOT EXISTS friends ( \
    user1_id VARCHAR(255), \
    user2_id VARCHAR(255) \
    );')

  ///////////
  // create users and posts tables

  await dbaccess.create_tables('CREATE TABLE IF NOT EXISTS users ( \
    user_id INT NOT NULL AUTO_INCREMENT, \
    username VARCHAR(255), \
    hashed_password VARCHAR(255), \
    linked_nconst VARCHAR(255), \
    firstname VARCHAR(255), \
    lastname VARCHAR(255), \
    email VARCHAR(255), \
    affiliation VARCHAR(255), \
    birthday DATE, \
    hashtags JSON, \
    image VARCHAR(255), \
    similaractors JSON, \
    PRIMARY KEY (user_id) \
    );')

  await dbaccess.create_tables('CREATE TABLE IF NOT EXISTS posts ( \
      post_id INT NOT NULL AUTO_INCREMENT, \
      parent_post INT, \
      title VARCHAR(255), \
      content VARCHAR(255), \
      author_id INT, \
      time_posted DATETIME DEFAULT CURRENT_TIMESTAMP, \
      PRIMARY KEY(post_id), \
      FOREIGN KEY(parent_post) REFERENCES posts(post_id), \
      FOREIGN KEY(author_id) REFERENCES users(user_id) \
    );');


  // websocket-chat tables
  await dbaccess.create_tables('CREATE TABLE IF NOT EXISTS messages ( \
    message_id INT NOT NULL AUTO_INCREMENT, \
    chat_id INT, \
    user_id INT, \
    content VARCHAR(255), \
    created_at TIMESTAMP, \
    PRIMARY KEY (message_id), \
    FOREIGN KEY (user_id) REFERENCES users(user_id) \
    );')

  await dbaccess.create_tables('CREATE TABLE IF NOT EXISTS chat_sessions ( \
      chat_id INT, \
      user1 INT, \
      user2 INT, \
      is_group_chat TINYINT(1), \
      is_active TINYINT(1), \
      created_at TIMESTAMP, \
      FOREIGN KEY (user1) REFERENCES users(user_id), \
      FOREIGN KEY (user2) REFERENCES users(user_id) \
      );')

  await dbaccess.create_tables('CREATE TABLE IF NOT EXISTS chat_members ( \
        chat_id INT, \
        user_id INT, \
        FOREIGN KEY (user_id) REFERENCES users(user_id) \
        );')

  return null;
}

console.log('Creating tables');

async function create_populate() {
  await dbaccess.connect();
  await create_tables();
  console.log('Tables created');
}

create_populate().then(() => {
  console.log('Done');
  dbaccess.close();
}).catch((err) => {
  console.error(err);
  dbaccess.close();
}
).finally(() => {
  process.exit(0);
});
