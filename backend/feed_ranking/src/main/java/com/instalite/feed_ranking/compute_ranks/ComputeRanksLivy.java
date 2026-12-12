package com.instalite.feed_ranking.compute_ranks;

import java.io.FileOutputStream;
import java.io.IOException;
import java.io.PrintStream;
import java.net.URISyntaxException;
import java.util.List;
import java.util.concurrent.ExecutionException;

import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;
import com.instalite.feed_ranking.utils.FlexibleLogger;

import com.instalite.feed_ranking.utils.SerializablePair;
import com.instalite.feed_ranking.SocialRankJob;
import com.instalite.feed_ranking.config.Config;
import com.instalite.feed_ranking.config.ConfigSingleton;

import com.instalite.feed_ranking.spark.SparkJob;

/**
 * Submits {@link SocialRankJob} to a Livy server and waits for the result. The
 * job itself writes the scores to the social_rank table; a copy is also saved to
 * "socialrank-livy-backlinks.csv".
 */
public class ComputeRanksLivy {
    static Logger logger = LogManager.getLogger(ComputeRanksLivy.class);

    public static List<SerializablePair<String, Double>> callLivy(String livy, FlexibleLogger logger, Config config)
            throws IOException, URISyntaxException, InterruptedException, ExecutionException {
        SocialRankJob job = new SocialRankJob(true, false, logger, config);
        return SparkJob.runJob(livy, job);
    }

    public static void main(String[] args)
            throws IOException, URISyntaxException, InterruptedException, ExecutionException {
        Config config = ConfigSingleton.getInstance();

        // Check so we'll fatally exit if the environment isn't set
        if (Config.LIVY_HOST == null) {
            logger.error("LIVY_HOST not set -- update your .env and run source .env");
            System.exit(-1);
        }

        String livy = SparkJob.getLivyUrl(args);
        FlexibleLogger logger = new FlexibleLogger(null, false, false);
        System.out.println("LIVY_HOST: " + livy);

        List<SerializablePair<String, Double>> backlinksResult = callLivy(livy,
                logger, config);

        System.out.println("With backlinks: " + backlinksResult);
        try (PrintStream out = new PrintStream(new FileOutputStream("socialrank-livy-backlinks.csv"))) {
            for (SerializablePair<String, Double> item : backlinksResult) {
                out.println(item.getLeft() + "," + item.getRight());
            }
        } catch (Exception e) {
            logger.error("Error writing to file: " + e.getMessage());
        }

    }

}
