import { ChromaClient } from 'chromadb';
var vectorStore = null;

// Dotenv reads the .env file and makes the environment variables available
import dotenv from 'dotenv';
dotenv.config()


/**
 * Get the shared ChromaDB wrapper, creating it on first use.
 */
function get_db_connection_singleton() {
    if (vectorStore) {
        return vectorStore;
    }

    console.log('Creating a new connection to the database');

    vectorStore = {
        client: null,

        get_client: async function () {
            if (this.client != null) {
                return this.client;
            }

            const host = process.env.CHROMADB_IP;
            const port = process.env.CHROMADB_PORT || process.env.CHROMADB_SERVER_PORT;
            const chroma_url = host && port ? `${host}:${port}` : 'http://chromadb:8005';

            console.log("ChromaDB at " + chroma_url);
            this.client = new ChromaClient({ path: chroma_url });

            return this.client;
        },

        create_table: async function (tableName) {
            return this.client.getOrCreateCollection({ name: tableName });
        },

        put_item_into_table: async function (tableName, key, embedding, item) {
            var collection = await this.client.getCollection({ name: tableName });

            return collection.add(
                {
                    ids: [key],
                    embeddings: [embedding],
                    documents: [JSON.stringify(item)]
                }
            );
        },

        get_item_from_table: async function (tableName, key) {
            var collection = await this.client.getCollection({ name: tableName });
            var data = await collection.get({
                ids: [key],
                include: ["embeddings", "documents", "metadatas"]
            })

            data.documents = [JSON.parse(data.documents[0])];
            return data;
        },

        get_items_from_table: async function (tableName, embedding, n_results) {
            var collection = await this.client.getCollection({ name: tableName });
            return collection.query({
                queryEmbeddings: [embedding],
                nResults: n_results
            })
        }

    };

    vectorStore.get_client().then((res) => {
        console.log("Connected to ChromaDB");
    }).catch((err) => {
        console.error(err);
        throw err;
    });

    return vectorStore;
}


export {
    get_db_connection_singleton
}

export default get_db_connection_singleton;
