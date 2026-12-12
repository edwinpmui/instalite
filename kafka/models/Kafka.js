import pkg from 'kafkajs';
const { Kafka, CompressionTypes, CompressionCodecs } = pkg;
import SnappyCodec from 'kafkajs-snappy';
import { get_db_connection } from './rdbms.js';
CompressionCodecs[CompressionTypes.Snappy] = SnappyCodec;

import dotenv from 'dotenv';
import process from 'process';
dotenv.config();

// Comma-separated host:port list, e.g. localhost:9092. KAFKA_BROKER is the old name.
const brokers = (process.env.KAFKA_BOOTSTRAP_SERVERS || process.env.KAFKA_BROKER || '')
    .split(',')
    .map(b => b.trim().replace(/^[a-z]+:\/\//i, ''))
    .filter(Boolean);
if (brokers.length === 0) {
    throw new Error('Set KAFKA_BOOTSTRAP_SERVERS, e.g. localhost:9092');
}

const kafka = new Kafka({
    clientId: 'my-app',
    brokers,
});

const consumer = kafka.consumer({
    groupId: process.env.KAFKA_GROUP_ID,
});
const producer = kafka.producer();

async function sendPost(post) {
    const topic = "FederatedPosts";
    await producer.connect();

    const message = {
        username: post.username,
        source_site: process.env.KAFKA_SOURCE_SITE,
        post_uuid_within_site: post.post_uuid_within_site,
        post_text: post.post_text,
        content_type: post.content_type,
        attach: post.attach || null,
    };

    await producer.send({
        topic,
        messages: [
            { value: JSON.stringify(message) },
        ],
    });

    console.log('Post sent:', message);

    await producer.disconnect();
};

let isConsumerSubscribed = false;

//two topics, FederatedPosts and Bluesky-Kafka
async function getPostsFederated(limit = 10) {
    const posts = [];
    const topic = "FederatedPosts";
    const db = get_db_connection();

    if (!isConsumerSubscribed) {
        await consumer.connect();
        console.log('Following Topic:', topic);

        await consumer.subscribe({
            topic: topic,
            fromBeginning: true,
            compression: CompressionTypes.Snappy,
        });

        console.log(`Subscribed to topic: ${topic}`);
        isConsumerSubscribed = true;
    }

    await new Promise((resolve, reject) => {
        consumer.run({
            eachMessage: async ({ topic, partition, message }) => {
                try {
                    const post = JSON.parse(message.value.toString());
                    console.log({
                        partition,
                        offset: message.offset,
                        post_json: post,
                    });

                    if (!post.username || !post.post_uuid_within_site || !post.post_text || !post.content_type) {
                        console.error('Invalid post structure:', post);
                    } else {
                        console.log('Valid post received:', post);
                        await db.connect();
                        await db.insert_items(
                            `INSERT INTO \`federated_posts_kafka\` (username, source_site, post_uuid_within_site, post_text, content_type, attach)
                                 VALUES (?, ?, ?, ?, ?, ?)`,
                            [
                                post.username,
                                post.source_site,
                                post.post_uuid_within_site,
                                post.post_text,
                                post.content_type,
                                post.attach || null,
                            ]
                        );
                        console.log('Post inserted into database:', post);
                        posts.push(post);

                        if (posts.length >= limit) {
                            resolve();
                        }
                    }
                } catch (err) {
                    console.error('Error parsing message:', err);
                    reject(err);
                }
            },
        });
    });
    consumer.disconnect();
    isConsumerSubscribed = false;
    return posts;
}

async function getPostsBluesky(limit = 10) {
    const posts = [];
    const db = get_db_connection();
    const topic = "Bluesky-Kafka";

    if (!isConsumerSubscribed) {
        await consumer.connect();
        console.log('Following Topic:', topic);

        await consumer.subscribe({
            topic: topic,
            fromBeginning: true,
            compression: CompressionTypes.Snappy,
        });

        console.log(`Subscribed to topic: ${topic}`);
        isConsumerSubscribed = true;
    }

    await new Promise((resolve, reject) => {
        consumer.run({
            eachMessage: async ({ topic, partition, message }) => {
                try {
                    const post = JSON.parse(message.value.toString());
                    console.log({
                        partition,
                        offset: message.offset,
                        post_json: post,
                    });

                    if (!post.source_site || !post.uri || !post.text || !post.created_at || !post.author) {
                        console.error('Invalid post structure:', post);
                    } else {
                        console.log('Valid post received:', post);
                        await db.connect();
                        await db.insert_items(
                            `INSERT INTO \`bluesky_posts_kafka\` (
                                source_site, uri, text, created_at, 
                                author_handle, author_display_name, author_avatar, 
                                likes, replies, reposts, embed_type, embed_data
                             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                            [
                                post.source_site,
                                post.uri,
                                post.text,
                                post.created_at,
                                post.author.handle,
                                post.author.displayName || null,
                                post.author.avatar || null,
                                post.likes || 0,
                                post.replies || 0,
                                post.reposts || 0,
                                post.embed_type || null,
                                post.embed_data || null,
                            ]
                        );
                        console.log('Post inserted into database:', post);
                        posts.push(post);

                        if (posts.length >= limit) {
                            resolve();
                        }
                    }
                } catch (err) {
                    console.error('Error parsing message:', err);
                    reject(err);
                }
            },
        });
    });
    consumer.disconnect();
    isConsumerSubscribed = false;
    return posts;
}

export { sendPost, getPostsFederated, getPostsBluesky, kafka };
