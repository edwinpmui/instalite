import ChromaDB from './helpers/vector.js';
import S3KeyValueStore from './helpers/s3.js';
import FaceEmbed from './algorithms/face_embed.js';
import fs from 'fs'
import dotenv from 'dotenv';
dotenv.config();

const userid = process.env.USER_ID;
const max = process.env.MAX;
const chromaDbName = process.env.CHROMA_DB_NAME;

if (!userid) {
    console.error("Please set your user ID in the USER_ID environment variable in .env");
    process.exit(1);
}

const chroma = ChromaDB();
const s3 = new S3KeyValueStore('nets2120-images', "default");

const face = new FaceEmbed();

/**
 * This is an important helper function: it takes the path to a file on S3,
 * downloads it, and returns its embedding as a vector (array).
 * 
 * @param {*} fileName 
 * @returns 
 */
async function getCurrentEmbedding(fileName) {
    if (fileName.startsWith('imdb_crop/')) {
        fileName = fileName.replace('imdb_crop/', '');
    }
    fileName = fileName.trim();
    fileName = fileName.replace(/\n/g, '');
    const file_obj = await s3.fetchFileBinary(fileName);
    const embeddings = await face.getEmbeddingsFromBuffer(file_obj);

    return embeddings[0];
}

/**
 * Read merged_imdb_data.csv and store one face embedding per actor in ChromaDB,
 * keyed by the CSV row ID. Rows whose image is missing or has no face are skipped.
 */
async function add_rows_to_vector_store(MAX) {
    const data = fs.readFileSync('merged_imdb_data.csv', 'utf8');
    const rows = data.split('\n');
    let count = 0;
    let used_nconsts = new Set();
    for (const row of rows) {
        // columns: row id, nconst, name, birth year, death year, image path
        let rowSplit = row.split(",");
        let row_id = rowSplit[0];
        let row_nconst = rowSplit[1];
        let row_primary_name = rowSplit[2];
        let row_path = rowSplit[5];

        // skip header
        if (row_id == "") {
            continue;
        }

        // if we already put actor in the table, skip over it (unique nconsts only)
        if (used_nconsts.has(row_nconst)) {
            continue;
        } else {
            used_nconsts.add(row_nconst);
        }

        // get embedding and skip if invalid
        try {
            let chroma_embedding = await getCurrentEmbedding(row_path);
            if (chroma_embedding == undefined) {
                continue;
            }
            // put item into chroma table
            let chroma_item = { nconst: row_nconst, path: row_path, actor_name: row_primary_name };
            await chroma.put_item_into_table(chromaDbName, row_id, chroma_embedding, chroma_item)

            count++;
            if (count > MAX)
                break;
        } catch (e) {
            console.error("Error getting embedding for " + row_path + ": " + e);
            continue;
        }

    }
    console.log('finished adding rows to vector store');
    return count;
}


await chroma.create_table(chromaDbName);

await face.loadModel();
console.log("FaceAPI loaded.");
await add_rows_to_vector_store(max);
