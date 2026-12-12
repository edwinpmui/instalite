import { ChatOpenAI } from '@langchain/openai';
import { queryDatabase } from '../helpers/query.js';

// Ask the model for a SELECT statement, retrying when the output is unusable
async function tryGenerateQuery(llm, prompt, maxRetries = 5) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const structuredOutput = llm.withStructuredOutput({ query: String });
      const result = await structuredOutput.invoke(prompt);
      if (result && typeof result.query === "string" && result.query.trim().toUpperCase().startsWith("SELECT")) {
        return result;
      }
    } catch (e) {
      console.warn("Attempt failed:", e.message);
    }
  }
  return null;
}

// POST /:username/chatbot: question -> SQL -> rows -> plain-English answer
export async function postChatbot(req, res) {
  const question = req.body.question;
  if (!question) return res.status(400).json({ error: "missing question" });

  const question2 = question.toLowerCase();

  if (question2.includes("password") || question2.includes("email") || question2.includes("birthday") || question2.includes("bday")) {
    return res.status(200).send({ message: "I'm sorry, I cannot assist with that." });
  }

  try {
    const llm = new ChatOpenAI({ temperature: 0, modelName: "gpt-4" });
    const [tables] = await queryDatabase("SHOW TABLES");
    const tableNames = tables.map(row => Object.values(row)[0]);

    const allowed = {
      users: ["user_id", "username"],
      posts: ["post_id", "title", "content, author_id"],
      post_likes: ["post_id", "user_id"],
      post_has_hashtag: ["post_id", "hashtag_id"],
      user_follows_hashtag: ["user_id", "hashtag_id"],
      hashtags: ["hashtag_id"],
      federated_posts_kafka: ["post_text, source_site"],
      bluesky_posts_kafka: ["text", "source_site"],
      titles: ["tconst", "titleType", "primaryTitle", "startYear", "runtimeMinutes"],
      ratings: ["tconst", "averageRating", "numVotes"],
      principals: ["tconst", "nconst", "category", "job", "characters"],
      names: ["nconst", "primaryName", "birthYear", "deathYear"]
    }

    const table_info = tableNames
      .filter(tbl => allowed[tbl]) // only allowed
      .map(tbl => `${tbl}(${allowed[tbl].join(", ")})`)
      .join("\n");

    const queryTemplate = {
      invoke: ({ dialect, top_k, table_info, input }) => {
        return `
        Given an input question, create a syntactically correct ${dialect} query to run to help find the answer. You can order the results by a relevant column to return the most interesting examples in the database.
        
        The main task is to retrieve all the parts, across tables, that might be relavant to the question, so that another agent can determine the answer. 
        
        Pay attention to use only the column names that you can see in the schema description. Be careful to not query for columns that do not exist. Also, pay attention to which column is in which table.
        
        DO NOT make any DML statements (INSERT, UPDATE, DELETE, DROP etc.) to the database.

        IMPORTANTLY, limit length of the results to ${top_k} if the user doesn't specify. 
        
        If the question involves asking about content inside posts, it is better to get the posts, retreive their contents, and let the second agent handle the relevance.
        
        REMEMBER, that  most queries will be about posts. If user asks very general questions, it would be contained in post and post contents. 

        Only use the following tables:
        ${table_info}
  
        Question: ${input}
      `;
      }
    };

    const prompt = queryTemplate.invoke({
      dialect: "MySQL",
      top_k: 5,
      table_info,
      input: question,
    });

    const sqlResult = await tryGenerateQuery(llm, prompt);
    if (!sqlResult) {
      return res.status(400).json({ error: "Failed to generate SQL after retrying. Please rephrase your question." });
    }

    const query = sqlResult.query;

    const result = await queryDatabase(query);

    const answerPrompt = `
      Given the following user question, and SQL result, answer the user question:

      Question: ${question}
      SQL Result: ${JSON.stringify(result)}

      Do not mention whether or not the query contained sensitive information.
      Remember, you are speaking directly to the user. Do not mention "SQL".
    `;

    const answer = await llm.invoke(answerPrompt);

    res.status(200).send({ message: answer.content });
  } catch (error) {
    console.error(error);
    res.status(500).send({ error: "failed to process question." });
  }
}
