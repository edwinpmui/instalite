package com.instalite.feed_ranking;

import com.instalite.feed_ranking.utils.FlexibleLogger;
import com.instalite.feed_ranking.utils.SerializablePair;
import com.instalite.feed_ranking.config.Config;
import com.instalite.feed_ranking.spark.SparkJob;

import scala.Tuple2;
import java.io.IOException;
import java.util.List;
import java.util.stream.Collectors;

import org.apache.spark.api.java.JavaPairRDD;
import org.apache.spark.api.java.JavaRDD;
import org.apache.spark.sql.Dataset;
import org.apache.spark.sql.Row;
import org.apache.spark.sql.RowFactory;
import org.apache.spark.sql.types.DataTypes;
import org.apache.spark.sql.types.StructField;
import org.apache.spark.sql.types.StructType;

import org.apache.livy.JobContext;

public class SocialRankJob extends SparkJob<List<SerializablePair<String, Double>>> {
    private final int maxIter = 15;
    private final double threshold = 0.01;
    private final double decay = 0.15;

    public SocialRankJob(boolean isLocal, boolean debug, FlexibleLogger logger, Config config) {
        super(logger, config, isLocal, debug);
    }

    // runs social rank
    public List<SerializablePair<String, Double>> run(boolean debug) throws IOException, InterruptedException {
        final int partitions = Config.PARTITIONS;
        final double decay2 = decay;
        // helper function to load edges (just the friend network)
        JavaPairRDD<String, String> edges = loadEdges();
        // find all the distinct users in this graph
        JavaRDD<String> nodes = edges.keys().union(edges.values()).distinct(partitions);
        // make all the ranks 1 as initialization
        JavaPairRDD<String, Double> ranks = nodes.mapToPair(n -> new Tuple2<>(n, 1.0));
        // get the sum of all the out degrees for each node
        JavaPairRDD<String, Integer> outDegs = edges.mapToPair(e -> new Tuple2<>(e._1(), 1)).reduceByKey(Integer::sum);

        // actual social rank algo, up to 15 iterations
        for (int iter = 1; iter <= maxIter; iter++) {
            JavaPairRDD<String, Tuple2<String, Double>> joined = edges.join(ranks);
            JavaPairRDD<String, Tuple2<Tuple2<String, Double>, Integer>> joinedDegs = joined.join(outDegs);

            JavaPairRDD<String, Double> contribs = joinedDegs.mapToPair(t -> {
                String dst = t._2()._1()._1();
                double rank = t._2()._1()._2();
                int outDeg = t._2()._2();
                return new Tuple2<>(dst, rank / outDeg);
            });

            JavaPairRDD<String, Double> newRanks = contribs.reduceByKey(Double::sum, partitions)
                    .mapToPair(p -> new Tuple2<>(p._1(), decay2 + (1 - decay2) * p._2()));
            // calc new ranks with decay

            JavaPairRDD<String, Double> defaultRanks = nodes.mapToPair(n -> new Tuple2<>(n, decay2));
            // if ranks are different change it
            newRanks = newRanks.union(defaultRanks).reduceByKey((a, b) -> a.equals(decay2) ? b : a);

            // find the differences betweene new and old ranks for convergence check
            JavaRDD<Double> diffs = ranks.join(newRanks).map(p -> Math.abs(p._2()._1() - p._2()._2()));
            // if there was an issue and the difference is empty, set to 0 to avoid errors
            double maxDiff = diffs.isEmpty() ? 0.0 : diffs.reduce(Double::max);
            logger.info("Iteration " + iter + " diff = " + maxDiff);

            // update ranks
            ranks = newRanks;
            // converge chekc
            if (maxDiff < threshold)
                break;
        }

        writeToDB(ranks);

        List<Tuple2<String, Double>> finalRanks = ranks.collect();
        List<SerializablePair<String, Double>> sortedRanks = finalRanks.stream()
                .sorted((a, b) -> Double.compare(b._2, a._2))
                .map(pair -> new SerializablePair<>(pair._1, pair._2))
                .collect(Collectors.toList());
        return sortedRanks;
    }

    // helper to load edges
    private JavaPairRDD<String, String> loadEdges() {
        final int partitions = Config.PARTITIONS;

        Dataset<Row> df = readTable("friends");
        // edges are user1-user2 both ways
        return df.javaRDD().flatMapToPair(r -> {
            String u1 = "user:" + r.getInt(0);
            String u2 = "user:" + r.getInt(1);
            return List.of(
                    new Tuple2<>(u1, u2),
                    new Tuple2<>(u2, u1)).iterator();
        }).distinct(partitions);
    }

    // write to db
    private void writeToDB(JavaPairRDD<String, Double> ranks) {
        JavaRDD<Row> rowRDD = ranks.map(t -> {
            String userStr = t._1(); // this is the user:___
            if (!userStr.startsWith("user:"))
                return null; // if it doesnt start with user dont add
            try {
                int userId = Integer.parseInt(userStr.substring(5)); // get the id
                return RowFactory.create(userId, t._2()); // change to correct format for the row user, score
            } catch (NumberFormatException e) {
                return null;
            }
        }).filter(r -> r != null); // dont include null

        // make schema
        StructType schema = DataTypes.createStructType(new StructField[] {
                DataTypes.createStructField("user_id", DataTypes.IntegerType, false),
                DataTypes.createStructField("score", DataTypes.DoubleType, false)
        });

        // make the df from schema and rows
        Dataset<Row> socialRankDF = this.spark.createDataFrame(rowRDD, schema);

        writeTable(socialRankDF, "social_rank", "overwrite");
    }

    @Override
    public List<SerializablePair<String, Double>> call(JobContext arg0) throws Exception {
        initialize();
        return run(false);
    }
}
