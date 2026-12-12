package com.instalite.feed_ranking;

import scala.Tuple2; // tuple2s
import com.instalite.feed_ranking.utils.FlexibleLogger; // logging
import com.instalite.feed_ranking.utils.SerializablePair; // from hw3ms2
import com.instalite.feed_ranking.config.Config;
import com.instalite.feed_ranking.spark.SparkJob; // spark job base class

// java imports
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.function.BiFunction;
import java.util.stream.Collectors;
import java.util.stream.StreamSupport;
import java.io.IOException;

// spark imports
import org.apache.spark.api.java.JavaPairRDD;
import org.apache.spark.api.java.JavaRDD;
import org.apache.spark.sql.Dataset;
import org.apache.spark.sql.Row;
import org.apache.spark.sql.RowFactory;
import org.apache.spark.sql.types.DataTypes;
import org.apache.spark.sql.types.StructField;
import org.apache.spark.sql.types.StructType;

// livy imports
import org.apache.livy.JobContext;

public class AdsorptionJob extends SparkJob<List<SerializablePair<String, Double>>> {
        private final double threshold = 0.01; // threshold for convergence, same as hw3ms2
        private final int maxIter = 15; // stop as 15 iters maximum

        // constructor with logger and config
        public AdsorptionJob(FlexibleLogger logger, Config config) {
                super(logger, config, false, false);
        }

        public List<SerializablePair<String, Double>> run(boolean debug) throws IOException, InterruptedException {
                // build graph
                JavaPairRDD<SerializablePair<String, String>, Double> graph = buildGraph();

                // get all user‐nodes distinct
                List<String> users = graph
                                .keys()
                                .map(p -> p.getLeft())
                                .filter(n -> n.startsWith("user:"))
                                .distinct(Config.PARTITIONS)
                                .collect();

                // for each user run adsorption seeded at that user
                boolean first = true;
                for (String userStart : users) {
                        String writeMode = first ? "overwrite" : "append"; // overwrite for the first user
                        adsorption(graph, userStart, writeMode);
                        first = false;
                }

                List<SerializablePair<String, Double>> result = graph
                                .mapToPair(tuple -> new Tuple2<>(tuple._1().getLeft(), tuple._2()))
                                .map(tuple -> new SerializablePair<>(tuple._1, tuple._2))
                                .collect();

                return result;
        }

        // running the algo
        public JavaPairRDD<SerializablePair<String, String>, Double> buildGraph() {
                // loading the tables using jdbc
                // this is the user-hashtags
                Dataset<Row> uhDF = readTable("user_follows_hashtag");

                // this is the post-hashtag
                Dataset<Row> phDF = readTable("post_has_hashtag");

                // this is the post-userlikes
                Dataset<Row> plDF = readTable("post_likes");

                // this is user-user
                Dataset<Row> frDF = readTable("friends");

                // turn each into JavaPairRDD<src, dst> edge also all edges go both ways
                // according to documentation
                // user-hash
                JavaPairRDD<String, String> uh = uhDF.javaRDD()
                                .flatMapToPair(r -> {
                                        String u = "user:" + r.getInt(0);
                                        String h = "hashtag:" + r.getString(1);
                                        return Arrays.asList(
                                                        new Tuple2<>(u, h),
                                                        new Tuple2<>(h, u)).iterator();
                                });
                // post-hash
                JavaPairRDD<String, String> ph = phDF.javaRDD()
                                .flatMapToPair(r -> {
                                        String p = "post:" + r.getInt(0);
                                        String h = "hashtag:" + r.getString(1);
                                        return Arrays.asList(
                                                        new Tuple2<>(h, p),
                                                        new Tuple2<>(p, h)).iterator();
                                });
                // post-user
                JavaPairRDD<String, String> pl = plDF.javaRDD()
                                .flatMapToPair(r -> {
                                        String p = "post:" + r.getInt(0);
                                        String u = "user:" + r.getInt(1);
                                        return Arrays.asList(
                                                        new Tuple2<>(u, p),
                                                        new Tuple2<>(p, u)).iterator();
                                });
                // user-user
                JavaPairRDD<String, String> fr = frDF.javaRDD()
                                .flatMapToPair(r -> {
                                        String u1 = "user:" + r.getInt(0);
                                        String u2 = "user:" + r.getInt(1);
                                        // undirected, assume both directions bc that is what the readme says to assume
                                        return Arrays.asList(
                                                        new Tuple2<>(u1, u2),
                                                        new Tuple2<>(u2, u1)).iterator();
                                });

                // helper that normalize outgoing edges for a given weight total
                // a bifunction takes in two inputs and returns output, so pairrdd & double to a
                // pair rdd
                // takes in edge list and total weight and makes it into edge list with
                // normalized weight
                BiFunction<JavaPairRDD<String, String>, Double, JavaPairRDD<SerializablePair<String, String>, Double>> normalize = (
                                pairs, weight) -> {
                        // group by src
                        // partitioned as well into workers
                        JavaPairRDD<String, Iterable<String>> bySrc = pairs.groupByKey(Config.PARTITIONS);

                        // (src, list of dst) pair
                        return bySrc.flatMapToPair(pair -> {
                                String src = pair._1(); // source is the first one in the pair
                                // this is the list of dests for each source, makes the iterator into a list
                                List<String> dsts = StreamSupport.stream(pair._2().spliterator(), false)
                                                .collect(Collectors.toList());
                                // the weight should be split amongst all outgoing edges
                                double w = weight / dsts.size();
                                // output list
                                List<Tuple2<SerializablePair<String, String>, Double>> list = new ArrayList<>();
                                // for each dest
                                for (String dst : dsts) {
                                        // add a new tuple2 of the edge, and the weight
                                        list.add(new Tuple2<>(new SerializablePair<>(src, dst), w));
                                }
                                // return the list
                                return list.iterator();
                        });
                };

                // forward edges
                // user->hash
                JavaPairRDD<String, String> userToH = uhDF.javaRDD()
                                .mapToPair(r -> new Tuple2<>("user:" + r.getInt(0), "hashtag:" + r.getString(1)));
                // user->post
                JavaPairRDD<String, String> userToP = plDF.javaRDD()
                                .mapToPair(r -> new Tuple2<>("user:" + r.getInt(1), "post:" + r.getInt(0)));
                // user->user
                JavaPairRDD<String, String> userToU = frDF.javaRDD().flatMapToPair(r -> {
                        String u1 = "user:" + r.getInt(0), u2 = "user:" + r.getInt(1);
                        return Arrays.asList(
                                        new Tuple2<>(u1, u2), new Tuple2<>(u2, u1)).iterator();
                }).distinct(); // incase there are dupes for u->u

                // backward edges
                JavaPairRDD<String, String> hToUser = userToH.mapToPair(t -> t.swap()); // swap so that its hash->user
                JavaPairRDD<String, String> pToUser = userToP.mapToPair(t -> t.swap()); // swap so its post->user
                JavaPairRDD<String, String> pToH = phDF.javaRDD()
                                .mapToPair(r -> new Tuple2<>("post:" + r.getInt(0), "hashtag:" + r.getString(1))); // post->hash
                JavaPairRDD<String, String> hToP = pToH.mapToPair(t -> t.swap()); // swap so its hash->post

                // now normalize using helper func
                JavaPairRDD<SerializablePair<String, String>, Double> u2h = normalize.apply(userToH, 0.3); // user to
                                                                                                           // hash
                                                                                                           // should sum
                                                                                                           // to .3
                JavaPairRDD<SerializablePair<String, String>, Double> u2p = normalize.apply(userToP, 0.4); // user to
                                                                                                           // post
                                                                                                           // should sum
                                                                                                           // to .4
                JavaPairRDD<SerializablePair<String, String>, Double> u2u = normalize.apply(userToU, 0.3); // user to
                                                                                                           // user
                                                                                                           // should sum
                                                                                                           // to .3

                // for hashtag nodes, union everything going out of it
                JavaPairRDD<String, String> hToAll = hToUser.union(hToP).distinct(); // bot h->u and h->p
                JavaPairRDD<SerializablePair<String, String>, Double> h2all = normalize.apply(hToAll, 1.0); // all out
                                                                                                            // of h sums
                                                                                                            // to 1
                // fr post nodes, union everything going out of it
                JavaPairRDD<String, String> pToAll = pToUser.union(pToH).distinct();
                JavaPairRDD<SerializablePair<String, String>, Double> p2all = normalize.apply(pToAll, 1.0); // all out
                                                                                                            // of p sums
                                                                                                            // to 1

                // union everything
                JavaPairRDD<SerializablePair<String, String>, Double> allEdges = u2h.union(u2p).union(u2u) // all out of
                                                                                                           // user
                                .union(h2all) // all out of hashtags
                                .union(p2all) // all out of posts
                                .reduceByKey(Double::sum, Config.PARTITIONS);

                return allEdges;

        }

        // now do the adsorption algo
        public void adsorption(JavaPairRDD<SerializablePair<String, String>, Double> allEdges, String userStart,
                        String writeMode) {
                // get all the nodes by unioning distinct srcs and dsts
                JavaRDD<String> srcs = allEdges.keys().map(p -> p.getLeft());
                JavaRDD<String> dsts = allEdges.keys().map(p -> p.getRight());
                JavaRDD<String> nodes = srcs.union(dsts).distinct(Config.PARTITIONS); // removes dupes and then
                                                                                      // repartitions
                                                                                      // into the workers

                // init ranks, give start user 1 and everything else 0
                JavaPairRDD<String, Double> ranks = nodes
                                .mapToPair(n -> new Tuple2<>(n, n.equals(userStart) ? 1.0 : 0.0));

                // iterate, max of 15
                for (int iter = 1; iter <= maxIter; iter++) {
                        // join edges with current ranks
                        JavaPairRDD<String, Tuple2<Tuple2<String, Double>, Double>> joined = allEdges
                                        .mapToPair(e -> new Tuple2<>(e._1().getLeft(),
                                                        new Tuple2<>(e._1().getRight(), e._2())))
                                        .join(ranks);

                        // find how much of src gets sent to dst
                        JavaPairRDD<String, Double> contribs = joined.mapToPair(t -> {
                                String dst = t._2()._1()._1(); // this is the dst
                                double w = t._2()._1()._2(); // this is the weight
                                double old = t._2()._2(); // the old rank
                                return new Tuple2<>(dst, old * w); // return new tuple with the destination and how much
                                                                   // flow it got
                        });

                        // sum to get new ranks
                        JavaPairRDD<String, Double> newRanks = contribs.reduceByKey(Double::sum,
                                        Config.PARTITIONS);

                        // converge check
                        // find abs value of old and new
                        JavaRDD<Double> diffs = ranks.join(newRanks).map(t -> Math.abs(t._2()._1() - t._2()._2));

                        // incase that diffs is empty, set to 0
                        double maxDiff;
                        if (diffs.isEmpty()) {
                                maxDiff = 0.0;
                        } else { // else, find the max change across all the diffs
                                maxDiff = diffs.reduce((a, b) -> a > b ? a : b);
                        }

                        logger.info("iter " + iter + " diff = " + maxDiff);
                        ranks = newRanks; // update ranks
                        if (maxDiff < threshold)
                                break; // if the max diff is less than the convergence thresh
                }

                // update all the graph edges in rds
                // JavaRDD<Row> from allEdges
                JavaRDD<Row> rowRDD = allEdges.map(tuple -> {
                        String src = tuple._1().getLeft();
                        String dst = tuple._1().getRight();
                        Double weight = tuple._2();
                        return RowFactory.create(src, dst, weight, userStart); // row object!!
                });

                // make a data frame schema with spark
                StructType schema = DataTypes.createStructType(new StructField[] {
                                DataTypes.createStructField("src", DataTypes.StringType, false), // corresponds to our
                                                                                                 // rds src column
                                DataTypes.createStructField("dst", DataTypes.StringType, false), // corrs to rds dst col
                                DataTypes.createStructField("weight", DataTypes.DoubleType, false), // corrs to rds
                                                                                                    // weight col
                                DataTypes.createStructField("user_start", DataTypes.StringType, false) // start user
                });

                // make the spark dataframe with the rows and the column schema
                Dataset<Row> edgesDF = spark.createDataFrame(rowRDD, schema);

                // write over the graph_edges rds table with the new weights and edges with jdbc
                writeTable(edgesDF, "graph_edges", writeMode); // only overwrite for the first user
        }

        @Override
        public List<SerializablePair<String, Double>> call(JobContext arg0) throws Exception {
                initialize();
                List<SerializablePair<String, Double>> raw = run(false);

                // u gotta process this before returning apparently??
                return new java.util.ArrayList<>(raw);
        }
}
