// revamped from hw3-ms2

package com.instalite.feed_ranking.config;

import io.github.cdimascio.dotenv.Dotenv;

public class ConfigSingleton {
    private static Config instance;

    public static Config getInstance() {
        if (instance != null) {
            return instance;
        }

        // load .env, if not, ignore... i had some issues with this idk i think it works
        // now
        Dotenv dotenv = Dotenv.configure().ignoreIfMissing().directory("/root/").filename("env").load();

        instance = new Config();

        // get the env vars from env if set, if not then whatever
        String server = System.getenv().getOrDefault("DATABASE_SERVER", dotenv.get("DATABASE_HOST", ""));
        String name = System.getenv().getOrDefault("DATABASE_NAME", dotenv.get("DATABASE_NAME", ""));
        String user = System.getenv().getOrDefault("DATABASE_USER", dotenv.get("DATABASE_USER", ""));
        String password = System.getenv().getOrDefault("DATABASE_PASSWORD",
                dotenv.get("DATABASE_PASSWORD", ""));

        // connect to db
        instance.DATABASE_CONNECTION = "jdbc:mysql://" + server + ":3306/" + name; // have rds on port 3306
        instance.DATABASE_USERNAME = user;
        instance.DATABASE_PASSWORD = password;
        instance.ACCESS_KEY_ID = System.getenv().getOrDefault("USER_AWS_ACCESS_KEY_ID",
                dotenv.get("USER_AWS_ACCESS_KEY_ID", ""));
        instance.SECRET_ACCESS_KEY = System.getenv().getOrDefault("USER_AWS_SECRET_ACCESS_KEY",
                dotenv.get("USER_AWS_SECRET_ACCESS_KEY", ""));

        // spark master, again get from env if u can or set to local
        instance.SPARK_MASTER_URL = System.getenv()
                .getOrDefault("SPARK_MASTER_URL", dotenv.get("SPARK_MASTER_URL", "local[*]"));

        // RDD workers, so i can test with distributed on local
        String p = System.getenv().getOrDefault("PARTITIONS", dotenv.get("PARTITIONS", "5"));
        instance.PARTITIONS = Integer.parseInt(p);

        return instance;
    }
}
