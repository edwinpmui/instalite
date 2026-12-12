import { queryDatabase } from '../helpers/query.js';
import S3KeyValueStore from '../helpers/s3.js';
import { getTopKByEmbedding } from '../helpers/face_match.js';
import FaceEmbed from '../algorithms/face_embed.js';

const photoStore = new S3KeyValueStore('nets2120-face-chroma-whenisthefinal-2', 'user');

// Loaded once at startup: the models are large and every upload needs them.
const face = new FaceEmbed();
await face.loadModel();

// Fetch an image from S3 and return the embedding of the first face found in it
async function fetchAndGetEmbedding(s3_object, fileName) {
  const file_obj = await s3_object.fetchFileBinary(fileName);
  const embeddings = await face.getEmbeddingsFromBuffer(file_obj);

  return embeddings[0];
}

// PUT /:username/uploadProfilePhoto: store the photo, then refresh the actors this user resembles
export async function uploadProfilePhoto(req, res) {
  if (!req.session.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }

  // Check that a file was sent before uploading to S3
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: "Invalid input." });
  }

  const uploadPath = await photoStore.uploadFromMemory(file, "profile_pictures");
  if (uploadPath == null) {
    console.error("S3 upload error");
    return res.status(500).json({ error: "Error accessing s3." });
  }

  // update the profile picture in our db
  await queryDatabase(
    `UPDATE users SET image = ? WHERE user_id = ?`,
    [uploadPath, req.session.user_id]
  );

  // create embedding and update the actors available for this person
  let cur_chroma_embedding;
  try {
    cur_chroma_embedding = await fetchAndGetEmbedding(photoStore, uploadPath);
  } catch (err) {
    console.error("Failed to embed profile photo:", err);
    return res.status(500).json({ error: "Error converting image to embedding." });
  }

  if (cur_chroma_embedding === null || cur_chroma_embedding === undefined) {
    console.error("No face found in profile photo.");
    return res.status(500).json({ error: "Error converting image to embedding." });
  }

  try {
    // query chromaDB
    const paths = await getTopKByEmbedding(cur_chroma_embedding);

    // use these paths to get the names of everyone to add
    // SIMILARACTORS FORMAT:
    //   {
    //     "people": [
    //         {
    //             "nconst": "nm0000076",
    //             "path": "76/nm0000076_rm1079950080_1932-2-6_1978.jpg",
    //             "actor_name": "François Truffaut"
    //         },
    //         {
    //             "nconst": "nm0000115",
    //             "path": "15/nm0000115_rm0757248_1964-1-7_1990.jpg",
    //             "actor_name": "Nicolas Cage"
    //         }
    //     ]
    //   }

    // update the similar actors for user to select in our db
    await queryDatabase(
      `UPDATE users SET similaractors = ? WHERE user_id = ?`,
      [JSON.stringify({ "people": paths }), req.session.user_id]
    );

    return res.status(201).json({ message: "File uploaded & embedding updated." });
  } catch (err) {
    console.error("Error getting and updating topK with embedding:", err);
    return res.status(500).json({ error: "Error getting and updating topK with embedding." });
  }
}

// PUT /uploadPostPhoto?post_id=
export async function uploadPostPhoto(req, res) {
  if (!req.session.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }

  const file = req.file;
  const { post_id } = req.query;

  if (!file || !post_id) {
    return res.status(400).json({ error: "Missing file or post_id." });
  }

  try {
    // Upload to S3 under post_images/
    const uploadPath = await photoStore.uploadFromMemory(file, "post_images");
    if (!uploadPath) {
      console.error("S3 upload failed");
      return res.status(500).json({ error: "S3 upload failed." });
    }

    // Update DB with just the filename (not full path)
    const filename = uploadPath.split('/').pop();
    await queryDatabase(
      `UPDATE posts SET image = ? WHERE post_id = ?`,
      [filename, post_id]
    );

    return res.status(200).json({ message: "Image uploaded." });
  } catch (err) {
    console.error("Error uploading post photo:", err);
    return res.status(500).json({ error: "Failed to upload photo." });
  }
}
