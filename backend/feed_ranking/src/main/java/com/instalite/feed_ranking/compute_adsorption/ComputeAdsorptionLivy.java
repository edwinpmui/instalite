package com.instalite.feed_ranking.compute_adsorption;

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
import com.instalite.feed_ranking.AdsorptionJob;
import com.instalite.feed_ranking.config.Config;
import com.instalite.feed_ranking.config.ConfigSingleton;

import com.instalite.feed_ranking.spark.SparkJob;

/**
 * Submits {@link AdsorptionJob} to a Livy server and waits for the result. The
 * job itself writes the edge weights to the graph_edges table; a copy is also
 * saved to "adsorption-livy.csv".
 */
public class ComputeAdsorptionLivy {
    static Logger logger = LogManager.getLogger(ComputeAdsorptionLivy.class);

    public static List<SerializablePair<String, Double>> callLivy(String livy, FlexibleLogger logger, Config config)
            throws IOException, URISyntaxException, InterruptedException, ExecutionException {
        AdsorptionJob job = new AdsorptionJob(logger, config);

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

        List<SerializablePair<String, Double>> weights = callLivy(livy, logger, config);
        System.out.println("Adsorption weights: " + weights);
        try (PrintStream out = new PrintStream(new FileOutputStream("adsorption-livy.csv"))) {
            for (SerializablePair<String, Double> item : weights) {
                out.println(item.getLeft() + "," + item.getRight());
            }
        } catch (Exception e) {
            logger.error("Error writing to file: " + e.getMessage());
        }

    }

}
