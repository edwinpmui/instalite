import ChromaDB from './vector.js';

const chroma = ChromaDB();
const chromaDbName = process.env.CHROMA_DB_NAME;

/**
 * Find the five actors whose faces are closest to the given embedding.
 *
 * @returns list of { nconst, path, actor_name }
 */
export async function getTopKByEmbedding(embedding) {
    const paths = [];
    const chroma_res = await chroma.get_items_from_table(chromaDbName, embedding, 5);

    if (chroma_res.documents.length > 0) {
        for (const res_json_str of chroma_res.documents[0]) {
            let res_json = JSON.parse(res_json_str);

            // change path parsing at the very end just in case
            if (res_json.path.startsWith('imdb_crop/')) {
                res_json.path = res_json.path.replace('imdb_crop/', '');
            }

            paths.push(res_json);
        }
    }

    return paths;
}
