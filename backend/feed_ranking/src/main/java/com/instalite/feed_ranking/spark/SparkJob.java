package com.instalite.feed_ranking.spark;

import java.io.File;
import java.io.IOException;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.concurrent.ExecutionException;

import org.apache.livy.Job;
import org.apache.livy.JobContext;
import org.apache.livy.LivyClient;
import org.apache.livy.LivyClientBuilder;
import org.apache.spark.api.java.JavaSparkContext;
import org.apache.spark.sql.Dataset;
import org.apache.spark.sql.Row;
import org.apache.spark.sql.SparkSession;

import com.instalite.feed_ranking.config.Config;
import com.instalite.feed_ranking.utils.FlexibleLogger; // logging

/**
 * A basic Spark job with session info, initialize, shutdown, and run methods
 */
public abstract class SparkJob<T> implements Job<T> {
    private static final long serialVersionUID = 1L;
    /**
     * The basic logger
     */
    protected FlexibleLogger logger;

    /**
     * Connection to Apache Spark
     */
    protected SparkSession spark;
    protected JavaSparkContext context;
    protected Config config;

    /**
     * Database settings, copied out of Config when the job is created. Config
     * holds them in static fields, which are not sent along when Livy ships the
     * job to the cluster; instance fields are.
     */
    private String dbUrl;
    private String dbUser;
    private String dbPassword;

    protected boolean isLocal = true;
    boolean run_with_debug = false;

    public SparkJob(FlexibleLogger logger, Config config, boolean isLocal, boolean debug) {
        System.setProperty("file.encoding", "UTF-8");
        this.isLocal = isLocal;
        this.config = config;
        this.run_with_debug = debug;
        this.logger = logger;
        this.dbUrl = Config.DATABASE_CONNECTION;
        this.dbUser = Config.DATABASE_USERNAME;
        this.dbPassword = Config.DATABASE_PASSWORD;
    }

    /**
     * Read a whole table from the application database
     */
    protected Dataset<Row> readTable(String table) {
        requireDatabaseSettings();
        return spark.read()
                .format("jdbc")
                .option("url", dbUrl)
                .option("dbtable", table)
                .option("user", dbUser)
                .option("password", dbPassword)
                .load();
    }

    /**
     * Write rows to a table in the application database
     *
     * @param mode Spark save mode, "overwrite" or "append"
     */
    protected void writeTable(Dataset<Row> rows, String table, String mode) {
        requireDatabaseSettings();
        rows.write()
                .format("jdbc")
                .option("url", dbUrl)
                .option("dbtable", table)
                .option("user", dbUser)
                .option("password", dbPassword)
                .mode(mode)
                .save();
    }

    private void requireDatabaseSettings() {
        if (isBlank(dbUrl) || isBlank(dbUser) || isBlank(dbPassword)) {
            throw new IllegalStateException(
                    "Database settings are missing: set DATABASE_HOST, DATABASE_NAME, DATABASE_USER and DATABASE_PASSWORD.");
        }
    }

    private static boolean isBlank(String s) {
        return s == null || s.trim().isEmpty();
    }

    /**
     * Initialize the connection to Spark
     *
     * @throws IOException
     * @throws InterruptedException
     */
    public void initialize() throws IOException, InterruptedException {
        logger.info("Connecting to Spark...");

        spark = SparkConnector.getSparkConnection(config);
        context = SparkConnector.getSparkContext(config);

        logger.debug("Connected!");
    }

    /**
     * Main functionality in the program: read and process the social network
     *
     * @throws IOException          File read, network, and other errors
     * @throws InterruptedException User presses Ctrl-C
     */
    public abstract T run(boolean debug) throws Exception;

    /**
     * Graceful shutdown
     */
    public void shutdown() {
        logger.info("Shutting down");

        if (isLocal && spark != null)
            spark.close();
    }

    /**
     * Initialize - run loop that catches errors and shuts down
     */
    public T mainLogic() {
        if (!isLocal)
            throw new RuntimeException("mainLogic() should not be called on a Livy Job");

        try {
            initialize();

            return run(run_with_debug);
        } catch (final IOException ie) {
            logger.error("I/O error: ");
            ie.printStackTrace();
            return null;
        } catch (final Exception e) {
            e.printStackTrace();
            return null;
        } finally {
            shutdown();
        }
    }

    @Override
    public T call(JobContext arg0) throws Exception {
        initialize();
        return run(run_with_debug);
    }

    /**
     * Gets the URL for Livy, in most cases from the environment.
     *
     * @param optArgs -- optional command-line args from main()
     * @return URL
     */
    public static String getLivyUrl(String[] optArgs) {
        String livy = "http://localhost:8998";

        if (optArgs.length > 0) {
            livy = optArgs[0];
        } else if (System.getenv("host") != null) {
            livy = System.getenv("LIVY_HOST");
        }

        if (!livy.startsWith("http://"))
            livy = "http://" + livy;

        if (!livy.endsWith(":8998"))
            livy = livy + ":8998";

        return livy;
    }

    /**
     * Static method to run a SparkJob remotely at a Livy URL.
     * Will create the Livy client, upload the JAR, and run the job.
     *
     * @param <T>
     * @param livyUrl
     * @param job
     * @return
     * @throws IOException
     * @throws URISyntaxException
     * @throws InterruptedException
     * @throws ExecutionException
     */
    public static <T> T runJob(String livyUrl, SparkJob<T> job)
            throws IOException, URISyntaxException, InterruptedException, ExecutionException {

        LivyClient client = new LivyClientBuilder()
                .setURI(new URI(livyUrl))
                .build();

        try {
            String jar = Config.JAR;

            System.out.printf("Uploading %s to the Spark context...\n", jar);
            client.uploadJar(new File(jar)).get();

            System.out.printf("Running job...\n");
            T result = client.submit(job).get();

            return result;
        } finally {
            client.stop(true);
        }
    }
}
