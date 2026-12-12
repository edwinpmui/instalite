import express from 'express';
import { sendPost, getPostsFederated, getPostsBluesky } from './models/Kafka.js';

import dotenv from 'dotenv';
import process from 'process';
dotenv.config();

const app = express();
const PORT = process.env.PORT || 9093;

app.use(express.json());

// Route to send a post
app.post('/sendPost', async (req, res) => {
    try {
        const post = req.body;
        await sendPost(post);
        res.status(200).send({ message: 'Post sent successfully' });
    } catch (error) {
        console.error('Error in sendPost:', error);
        res.status(500).send({ error: 'Failed to send post' });
    }
});

// Route to get posts from FederatedPosts topic
app.get('/getPostsFederated', async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const posts = await getPostsFederated(limit);
        res.status(200).send(posts);
    } catch (error) {
        console.error('Error in getPostsFederated:', error);
        res.status(500).send({ error: 'Failed to fetch posts from FederatedPosts' });
    }
});

// Route to get posts from Bluesky-Kafka topic
app.get('/getPostsBluesky', async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const posts = await getPostsBluesky(limit);
        res.status(200).send(posts);
    } catch (error) {
        console.error('Error in getPostsBluesky:', error);
        res.status(500).send({ error: 'Failed to fetch posts from Bluesky-Kafka' });
    }
});

// Start the server
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});