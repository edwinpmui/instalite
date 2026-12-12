package com.instalite.feed_ranking;

import com.instalite.feed_ranking.config.Config;
import com.instalite.feed_ranking.config.ConfigSingleton;
import org.apache.logging.log4j.Level;
import org.apache.logging.log4j.core.config.Configurator;

import java.sql.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;

public class FeedRanking { // this does the actual ranking of the posts from all the sources and combines
                           // them for each user

    private static class Edge { // helper edge class user -> post & weight
        final int userId;
        final int postId;
        final double weight;

        Edge(int userId, int postId, double weight) {
            this.userId = userId;
            this.postId = postId;
            this.weight = weight;
        }
    }

    private static class Feed { // helper feed class user -> post & source
        final int userId;
        final int postId;
        final String source;

        Feed(int userId, int postId, String source) {
            this.userId = userId;
            this.postId = postId;
            this.source = source;
        }
    }

    // main method to run the algo
    public static void main(String[] args) {
        Configurator.setLevel("org.apache.spark", Level.WARN);
        Configurator.setLevel("org.spark-project", Level.WARN);
        Config cfg = ConfigSingleton.getInstance();
        try {
            selectFeeds(cfg);
        } catch (Throwable t) {
            System.err.println("Feed ranking failed: " + t);
            t.printStackTrace();
            System.exit(1);
        }
    }

    // do the feeds for each user
    public static void selectFeeds(Config cfg) throws SQLException {
        try (Connection c = DriverManager.getConnection(Config.DATABASE_CONNECTION, Config.DATABASE_USERNAME,
                Config.DATABASE_PASSWORD)) {

            c.setAutoCommit(false); // dont commit until the end

            // store node weights and store in db using graph_edges output
            try (Statement st = c.createStatement()) {
                // truncate the node weight table to replace it from last iteration
                st.executeUpdate("TRUNCATE TABLE adsorption_node_weights");

                // SQL query over graph_edges to sum all the weights incoming to the nodes and
                // putting it into the correct table
                st.executeUpdate(
                        "INSERT INTO adsorption_node_weights(user_id, node, weight) " +
                                "SELECT CAST(SUBSTRING(user_start, 6) AS UNSIGNED), dst, SUM(weight) " + // make sure to
                                                                                                         // cast the num
                                                                                                         // substring to
                                                                                                         // int
                                "FROM graph_edges " +
                                "GROUP BY user_start, dst");
            }

            // load all users helper func
            List<Integer> allUsers = loadAllUsers(c);

            // put sum of all edge weights from graph_edges for node weights in tbl
            // adsorption_node_weights
            try (Statement st = c.createStatement()) {
                st.executeUpdate("TRUNCATE TABLE adsorption_node_weights"); // clear everything from befre
                st.executeUpdate( // repopulate by sum up every user -> node incoming edge weight
                        "INSERT INTO adsorption_node_weights(user_id, node, weight) " +
                                "SELECT CAST(SUBSTRING(user_start,6) AS UNSIGNED), dst, SUM(weight) " + // put the sum
                                                                                                        // of all the
                                                                                                        // weights
                                                                                                        // goinbg in
                                "FROM graph_edges GROUP BY user_start, dst");
            }

            // ld history
            Map<Integer, Set<Integer>> past = loadPairSet(c, "user_past_feeds"); // get the past user -> post
            Map<Integer, Set<Integer>> current = loadPairSet(c, "user_current_feeds"); // get curr user -> post

            // combine seen = past ∪ current
            Map<Integer, Set<Integer>> seen = new HashMap<>();
            for (int u : allUsers) { // for every usr
                Set<Integer> s = new HashSet<>();
                s.addAll(past.getOrDefault(u, Collections.emptySet())); // add everything form past
                s.addAll(current.getOrDefault(u, Collections.emptySet())); // add evrything from curr
                seen.put(u, s); // store union sets in key user
            }

            // remove all data from curr feeds table so we can redo them, since they ahve
            // alr been stored
            try (Statement st = c.createStatement()) {
                st.executeUpdate("TRUNCATE TABLE user_current_feeds");
            }

            // load sources using all the helper funcs
            Map<Integer, List<Edge>> edgesByUser = loadEdges(c); // get all the edges for user
            Map<Integer, Set<Integer>> liked = loadPairSet(c, "post_likes"); // user -> posts they liked
            Map<Integer, List<Integer>> postsByAuth = loadPostsByAuthor(c); // user -> posts they made
            Map<Integer, List<Integer>> friendPosts = computeFriendPosts(c, postsByAuth); // user -> posts their friends
                                                                                          // made
            Map<Integer, List<Integer>> socFriend = computeSocFriendPosts(c, postsByAuth); // user -> posts from top 2
                                                                                           // social rankers
            List<Integer> bskyPosts = loadGlobalPostList(c, "bluesky_posts_kafka"); // all bluesky posts
            List<Integer> fedPosts = loadGlobalPostList(c, "federated_posts_kafka"); // all federated

            // build feeds
            List<Feed> allFeeds = new ArrayList<>();
            for (int uid : allUsers) { // for all users
                // own: skip if alr seen
                for (int pid : postsByAuth.getOrDefault(uid, Collections.emptyList())) {
                    if (!seen.getOrDefault(uid, Collections.emptySet()).contains(pid)) { // not seen
                        allFeeds.add(new Feed(uid, pid, "own")); // name the source own
                    }
                }
                // friend
                for (int pid : friendPosts.getOrDefault(uid, List.of())) {
                    if (!seen.get(uid).contains(pid) && !liked.getOrDefault(uid, Set.of()).contains(pid)) { // not seen
                                                                                                            // and not
                                                                                                            // liked
                        allFeeds.add(new Feed(uid, pid, "friend")); // name friends
                    }
                }
                // soc_friend
                for (int pid : socFriend.getOrDefault(uid, List.of())) {
                    if (!seen.get(uid).contains(pid) && !liked.getOrDefault(uid, Set.of()).contains(pid)) { // not seen
                                                                                                            // or liked
                        allFeeds.add(new Feed(uid, pid, "soc_friend")); // named soc_friend
                    }
                }

                // algorithm posts: the ones from adsoroption
                edgesByUser.getOrDefault(uid, List.of()).stream() // stream of all the edges for users
                        .filter(e -> !seen.get(uid).contains(e.postId)) // remove seen posts
                        .filter(e -> !liked.getOrDefault(uid, Set.of()).contains(e.postId)) // remove liked posts
                        .sorted((a, b) -> Double.compare(b.weight, a.weight)) // compare the weights and sort decending
                                                                              // so highest weighted on top
                        .limit(4) // i limit the adsorption posts to 4 recced
                        .forEach(e -> allFeeds.add(new Feed(uid, e.postId, "algorithm"))); // named the soruce algorithm

                // bluesky
                bskyPosts.stream() // all blueksy posts
                        .filter(pid -> !seen.get(uid).contains(pid)) // remove seen
                        .filter(pid -> !liked.getOrDefault(uid, Set.of()).contains(pid)) // remove liked
                        .limit(3) // i limit it to 3 blueksy posts
                        .forEach(pid -> allFeeds.add(new Feed(uid, pid, "bluesky")));
                // federated
                fedPosts.stream()
                        .filter(pid -> !seen.get(uid).contains(pid)) // not seen or liked
                        .filter(pid -> !liked.getOrDefault(uid, Set.of()).contains(pid))
                        .limit(3) // i limit to 3 as wel;l
                        .forEach(pid -> allFeeds.add(new Feed(uid, pid, "federated"))); // source is federated
            } // did this for all users

            // remove dupes
            var unique = new LinkedHashMap<String, Feed>();
            for (Feed f : allFeeds)
                unique.putIfAbsent(f.userId + ":" + f.postId, f);
            List<Feed> deduped = new ArrayList<>(unique.values());

            // put the new feed into table
            try (PreparedStatement ins = c
                    .prepareStatement("INSERT INTO user_current_feeds(user_id, post_id, source,ord) VALUES(?,?,?,?)")) {
                Map<Integer, Integer> ordering = new HashMap<>(); // user id, # posts recced so far
                for (Feed f : deduped) {
                    int ord = ordering.getOrDefault(f.userId, 0) + 1; // returns count if there, else, start at 0, add 1
                                                                      // to continue
                    ordering.put(f.userId, ord); // update count in map with new ord
                    ins.setInt(1, f.userId); // first ? = userid col in user_curr feeds
                    ins.setInt(2, f.postId); // 2nd ? = postid, which is the recced post
                    ins.setString(3, f.source); // 3rd? = source string
                    ins.setInt(4, ord); // 4th ? = curr order
                    ins.addBatch(); // add to jdbc
                }
                ins.executeBatch(); // execute batch
            }

            // put into past feed history
            try (PreparedStatement ins = c
                    .prepareStatement("INSERT INTO user_past_feeds(user_id,post_id,source) VALUES(?,?,?)")) {
                Set<String> done = new HashSet<>();
                for (Feed f : deduped) {
                    String key = f.userId + ":" + f.postId; // user:post pair
                    if (!past.getOrDefault(f.userId, Collections.emptySet()).contains(f.postId) && done.add(key)) { // if
                                                                                                                    // post
                                                                                                                    // alr
                                                                                                                    // isnt
                                                                                                                    // in
                                                                                                                    // past
                                                                                                                    // map
                                                                                                                    // for
                                                                                                                    // the
                                                                                                                    // user,
                                                                                                                    // and
                                                                                                                    // add
                                                                                                                    // it
                                                                                                                    // to
                                                                                                                    // done
                        ins.setInt(1, f.userId); // first is user id
                        ins.setInt(2, f.postId); // then post
                        ins.setString(3, f.source); // then the source
                        // the time stamp is auto matic
                        ins.addBatch();
                    }
                }
                ins.executeBatch(); // execute
            }

            c.commit(); //
        }
    }

    // load all users helper func to get all the users, regardless if they have
    // adsorption output
    // there used to be an issue where some users with no connections had nothing in
    // their adsorption output so this is made
    private static List<Integer> loadAllUsers(Connection c) throws SQLException {
        List<Integer> list = new ArrayList<>();
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery("SELECT user_id FROM users")) {
            while (rs.next()) { // keep on iterating through all the users
                list.add(rs.getInt(1));
            }
        }
        return list;
    }

    // helper func to get all the edges that have dst post from graph_edges
    private static Map<Integer, List<Edge>> loadEdges(Connection c) throws SQLException {
        String sql = "SELECT user_start, dst, weight FROM graph_edges WHERE dst LIKE 'post:%'"; // dst includes post:
        Map<Integer, List<Edge>> map = new HashMap<>();
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery(sql)) {
            while (rs.next()) {
                int uid = Integer.parseInt(rs.getString("user_start").substring(5)); // substring starting at index 5 to
                                                                                     // get rid of user:
                int pid = Integer.parseInt(rs.getString("dst").substring(5)); // substring starting at index 5 go get
                                                                              // rid of post:
                double w = rs.getDouble("weight"); // get the weight
                map.computeIfAbsent(uid, k -> new ArrayList<>()).add(new Edge(uid, pid, w)); // add to new array list
            }
        }
        return map;
    }

    // helper function to put the user, post pairs from a table into a map
    // used for getting the user_feed curr and history, to update the history at
    // each iter, and to get the user likes from a post
    private static Map<Integer, Set<Integer>> loadPairSet(Connection c, String table) throws SQLException { // takes in
                                                                                                            // table to
                                                                                                            // get from
        Map<Integer, Set<Integer>> map = new HashMap<>();
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery("SELECT user_id,post_id FROM " + table)) {
            while (rs.next()) { // iterate thru results
                map.computeIfAbsent(rs.getInt(1), k -> new HashSet<>()).add(rs.getInt(2)); // if map does not contain
                                                                                           // user id yet, make new
                                                                                           // hashset
                // return the set for user
                // reads col 2 post_id and add post id to set
            }
        }
        return map;
    }

    // helper function to get all the userid -> list of posts they made
    private static Map<Integer, List<Integer>> loadPostsByAuthor(Connection c) throws SQLException {
        Map<Integer, List<Integer>> map = new HashMap<>();
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery("SELECT author_id,post_id FROM posts")) { // get
                                                                                                                        // the
                                                                                                                        // author
                                                                                                                        // and
                                                                                                                        // post
                                                                                                                        // id
                                                                                                                        // from
                                                                                                                        // the
                                                                                                                        // posts
                                                                                                                        // table
            while (rs.next()) {
                map.computeIfAbsent(rs.getInt(1), k -> new ArrayList<>()).add(rs.getInt(2));
            }
        }
        return map;
    }

    // helper to get user -> list of postids from their friends
    private static Map<Integer, List<Integer>> computeFriendPosts(Connection c, Map<Integer, List<Integer>> postsByAuth)
            throws SQLException {
        Map<Integer, List<Integer>> map = new HashMap<>();
        try (Statement s = c.createStatement();
                ResultSet rs = s.executeQuery("SELECT user1_id,user2_id FROM friends")) {
            while (rs.next()) {
                int u1 = rs.getInt(1);
                int u2 = rs.getInt(2); // get the two uesrs
                for (int pid : postsByAuth.getOrDefault(u2, List.of())) { // for post id in posts by auth
                    map.computeIfAbsent(u1, k -> new ArrayList<>()).add(pid); // add post that the friend made into set
                }
                for (int pid : postsByAuth.getOrDefault(u1, List.of())) { // do the same but for the other user and
                                                                          // flipped
                    map.computeIfAbsent(u2, k -> new ArrayList<>()).add(pid);
                }
            }
        }
        return map;
    }

    // helper to get the social rank posts
    private static Map<Integer, List<Integer>> computeSocFriendPosts(Connection c,
            Map<Integer, List<Integer>> postsByAuth) throws SQLException {

        Map<Integer, List<Map.Entry<Integer, Double>>> tmp = new HashMap<>();
        try (Statement s = c.createStatement();
                ResultSet rs = s.executeQuery("SELECT user_id, score FROM social_rank")) { // get all the social rank
                                                                                           // rows
            while (rs.next()) {
                tmp.computeIfAbsent(rs.getInt(1), k -> new ArrayList<>())
                        .add(Map.entry(rs.getInt(1), rs.getDouble(2))); // user and then weight
            }
        }
        Map<Integer, List<Integer>> out = new HashMap<>();
        for (var e : tmp.entrySet()) {
            e.getValue().stream()
                    .sorted((a, b) -> Double.compare(b.getValue(), a.getValue())) // compare the two weights and sort
                                                                                  // descending
                    .limit(2) // limiting it to 2 social rank users
                    .map(Map.Entry::getKey) // gets all the users
                    .forEach(fid -> out.computeIfAbsent(e.getKey(), k -> new ArrayList<>())
                            .addAll(postsByAuth.getOrDefault(fid, List.of()))); // output is user -> posts from the top
                                                                                // 2 social rank users in platform
        }
        return out;
    }

    // helper to get all the post ids from the bluesky and federated posts
    private static List<Integer> loadGlobalPostList(Connection c, String table) throws SQLException {
        List<Integer> list = new ArrayList<>();
        String sql = "SELECT id FROM " + table + " WHERE source_site <> 'whenisthefinal' ORDER BY created_at DESC"; // order by descending time created
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery(sql)) {
            while (rs.next()) {
                list.add(rs.getInt(1)); // put id
            }
        }
        return list;
    }
}
