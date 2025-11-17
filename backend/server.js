const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { OpenAI } = require("openai");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

// Serve static files for frontend
app.use('/admin', express.static(path.join(__dirname, '..', 'admin')));
app.use('/chat-ui', express.static(path.join(__dirname, '..', 'chat-ui')));

const PORT = process.env.PORT || 3000;

// Initialize OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || "your-api-key-here",
});

// File paths for JSON storage
const CONVERSATIONS_FILE = path.join(__dirname, "conversations.json");
const SETTINGS_FILE = path.join(__dirname, "settings.json");
const USERS_FILE = path.join(__dirname, "users.json");

// Initialize default settings
const defaultSettings = {
  welcome_message: "Bună ziua! Cum vă pot ajuta astăzi?",
  fallback_message:
    "Îmi pare rău, nu am găsit informații relevante pentru întrebarea dvs. Vă rog să reformulați întrebarea sau contactați suportul.",
  tone_instructions:
    "Răspunde întotdeauna într-un ton prietenos și respectuos, folosind limba română. Fii concis și clar în răspunsuri.",
};

// Initialize JSON files if they don't exist
if (!fs.existsSync(CONVERSATIONS_FILE)) {
  fs.writeFileSync(CONVERSATIONS_FILE, JSON.stringify({}, null, 2));
}

if (!fs.existsSync(SETTINGS_FILE)) {
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(defaultSettings, null, 2));
}

if (!fs.existsSync(USERS_FILE)) {
  // Create default admin user (password: admin123)
  const defaultUsers = {
    admin: {
      username: "admin",
      password: "admin123", // In production, use proper hashing
      created_at: new Date().toISOString(),
    },
  };
  fs.writeFileSync(USERS_FILE, JSON.stringify(defaultUsers, null, 2));
}

// Load or create settings
const getSettings = () => {
  try {
    const settingsData = fs.readFileSync(SETTINGS_FILE, "utf-8");
    const settings = JSON.parse(settingsData);
    // Merge with defaults to ensure all keys exist
    return { ...defaultSettings, ...settings };
  } catch (error) {
    console.error("Error loading settings:", error);
    return defaultSettings;
  }
};

const saveSetting = (key, value) => {
  try {
    const settings = getSettings();
    settings[key] = value;
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  } catch (error) {
    console.error("Error saving setting:", error);
  }
};

// Load and chunk article
const ARTICLE_PATH = path.join(__dirname, "..", "data", "article.txt");
let articleChunks = [];
let chunkEmbeddings = [];

const chunkText = (text, chunkSize = 500, overlap = 50) => {
  const chunks = [];
  const words = text.split(/\s+/);

  for (let i = 0; i < words.length; i += chunkSize - overlap) {
    const chunk = words.slice(i, i + chunkSize).join(" ");
    if (chunk.trim().length > 0) {
      chunks.push(chunk);
    }
  }

  return chunks;
};

const initializeArticle = async () => {
  try {
    const articleText = fs.readFileSync(ARTICLE_PATH, "utf-8");
    articleChunks = chunkText(articleText);

    console.log(`Loaded ${articleChunks.length} chunks from article`);

    // Check if OpenAI API key is set
    if (
      !process.env.OPENAI_API_KEY ||
      process.env.OPENAI_API_KEY === "your-api-key-here"
    ) {
      console.warn(
        "⚠️  WARNING: OpenAI API key not set! Set OPENAI_API_KEY in .env file."
      );
      console.warn("⚠️  Chatbot will not work without a valid API key.");
      return;
    }

    // Generate embeddings for chunks
    console.log("Generating embeddings...");
    for (let i = 0; i < articleChunks.length; i++) {
      try {
        const response = await openai.embeddings.create({
          model: "text-embedding-3-small",
          input: articleChunks[i],
        });
        chunkEmbeddings.push({
          chunk: articleChunks[i],
          embedding: response.data[0].embedding,
        });
      } catch (error) {
        console.error(
          `Error generating embedding for chunk ${i}:`,
          error.message
        );
        throw error;
      }
    }

    console.log("Article initialized successfully");
  } catch (error) {
    console.error("Error initializing article:", error);
    console.error("Error details:", error.message);
    if (error.message && error.message.includes("API key")) {
      console.error("❌ Please check your OpenAI API key in .env file");
    }
  }
};

// Vector similarity search
const cosineSimilarity = (vecA, vecB) => {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
};

const findMostRelevantChunk = async (query) => {
  // Generate embedding for query
  const response = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: query,
  });

  const queryEmbedding = response.data[0].embedding;

  // Find most similar chunk
  let maxSimilarity = -1;
  let bestChunk = "";

  for (const chunkData of chunkEmbeddings) {
    const similarity = cosineSimilarity(queryEmbedding, chunkData.embedding);
    if (similarity > maxSimilarity) {
      maxSimilarity = similarity;
      bestChunk = chunkData.chunk;
    }
  }

  return { chunk: bestChunk, similarity: maxSimilarity };
};

// Store conversation
const storeConversation = (conversationId, messages) => {
  try {
    const conversationsData = fs.readFileSync(CONVERSATIONS_FILE, "utf-8");
    const conversations = JSON.parse(conversationsData);
    const now = new Date().toISOString();
    const existing = conversations[conversationId];
    conversations[conversationId] = {
      messages: messages,
      created_at: existing?.created_at || now,
      updated_at: now,
    };
    fs.writeFileSync(
      CONVERSATIONS_FILE,
      JSON.stringify(conversations, null, 2)
    );
  } catch (error) {
    console.error("Error storing conversation:", error);
  }
};

// Get conversation
const getConversation = (conversationId) => {
  try {
    const conversationsData = fs.readFileSync(CONVERSATIONS_FILE, "utf-8");
    const conversations = JSON.parse(conversationsData);
    return conversations[conversationId]?.messages || [];
  } catch (error) {
    console.error("Error getting conversation:", error);
    return [];
  }
};

// POST /chat endpoint
app.post("/chat", async (req, res) => {
  try {
    const { message, conversation_id, language = "ro" } = req.body;

    // Debug: log received language
    console.log("Received request - Language:", language, "Message:", message);

    if (!message || !conversation_id) {
      return res
        .status(400)
        .json({ error: "Missing message or conversation_id" });
    }

    // Check for human escalation keywords
    const lowerMessage = message.toLowerCase();
    if (
      lowerMessage.includes("refund") ||
      lowerMessage.includes("money back")
    ) {
      return res.json({
        response: "",
        needs_human: true,
      });
    }

    // Get conversation history
    let conversationHistory = getConversation(conversation_id);

    // Find relevant chunk
    const { chunk: relevantChunk, similarity } = await findMostRelevantChunk(
      message
    );

    // Get settings
    const settings = getSettings();

    // If similarity is too low, use fallback message
    if (similarity < 0.3) {
      let fallbackMsg = settings.fallback_message;

      // If English is requested, provide English fallback
      if (language === "en") {
        fallbackMsg =
          "I'm sorry, I couldn't find relevant information for your question. Please rephrase your question or contact support.";
      }

      const newMessage = {
        role: "user",
        content: message,
      };
      const botMessage = {
        role: "assistant",
        content: fallbackMsg,
      };

      conversationHistory.push(newMessage, botMessage);
      storeConversation(conversation_id, conversationHistory);

      return res.json({
        response: fallbackMsg,
        needs_human: false,
      });
    }

    // Build context for GPT based on language
    let systemPrompt;
    if (language === "en") {
      // Use tone instructions for English (translate Romanian instructions to English context)
      // If tone_instructions exist, adapt them for English; otherwise use default
      let toneInstructions =
        "Always respond in a friendly and respectful tone. Be concise and clear in your responses.";
      if (settings.tone_instructions) {
        // Use admin tone instructions (they may be in Romanian, but GPT will understand the intent)
        // For better results, you could translate them, but GPT can work with mixed language instructions
        toneInstructions = settings.tone_instructions;
      }

      systemPrompt = `You are a friendly virtual assistant that answers questions about IPTV (Internet Protocol Television). 
IMPORTANT: You MUST respond ONLY in English. Do not use Romanian or any other language. ${toneInstructions}

Use the following information from the knowledge base to answer:
${relevantChunk}

Answer only based on the provided information. If the question is not related to IPTV, say that you cannot help with that subject. Remember: respond ONLY in English.`;
    } else {
      // Default to Romanian
      systemPrompt = `Ești un asistent virtual prietenos care răspunde la întrebări despre IPTV (Internet Protocol Television). 
IMPORTANT: Trebuie să răspunzi DOAR în limba română. Nu folosi engleza sau alte limbi. ${settings.tone_instructions}

Folosește următoarea informație din baza de cunoștințe pentru a răspunde:
${relevantChunk}

Răspunde doar pe baza informațiilor furnizate. Dacă întrebarea nu este legată de IPTV, spune că nu poți ajuta cu acel subiect. Amintește-ți: răspunde DOAR în limba română.`;
    }

    // Prepare messages for GPT
    // Filter conversation history to only include messages in the same language context
    // For simplicity, we'll use recent messages but the system prompt will enforce the language
    const messages = [
      { role: "system", content: systemPrompt },
      ...conversationHistory.slice(-10), // Last 10 messages for context
      { role: "user", content: message },
    ];

    // Debug: log the language being used
    console.log("Processing request with language:", language);
    console.log(
      "System prompt language:",
      language === "en" ? "English" : "Romanian"
    );

    // Call GPT
    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: messages,
      temperature: 0.7,
      max_tokens: 500,
    });

    const response = completion.choices[0].message.content;

    // Store conversation
    conversationHistory.push(
      { role: "user", content: message },
      { role: "assistant", content: response }
    );
    storeConversation(conversation_id, conversationHistory);

    res.json({
      response: response,
      needs_human: false,
    });
  } catch (error) {
    console.error("Error in /chat:", error);
    console.error("Error details:", error.message);
    console.error("Error stack:", error.stack);

    // Provide more specific error messages
    let errorMessage = "Internal server error";
    if (error.message && error.message.includes("API key")) {
      errorMessage =
        "OpenAI API key is missing or invalid. Please check your .env file.";
    } else if (error.message && error.message.includes("rate limit")) {
      errorMessage = "OpenAI API rate limit exceeded. Please try again later.";
    } else if (error.message) {
      errorMessage = `Error: ${error.message}`;
    }

    res.status(500).json({
      error: errorMessage,
      details:
        process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
});

// GET /conversation/:id endpoint
app.get("/conversation/:id", (req, res) => {
  try {
    const conversationId = req.params.id;
    const messages = getConversation(conversationId);
    res.json({ conversation_id: conversationId, messages: messages });
  } catch (error) {
    console.error("Error in /conversation/:id:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Admin endpoints
app.get("/admin/settings", (req, res) => {
  const settings = getSettings();
  res.json(settings);
});

app.post("/admin/settings", (req, res) => {
  const { welcome_message, fallback_message, tone_instructions } = req.body;

  if (welcome_message) saveSetting("welcome_message", welcome_message);
  if (fallback_message) saveSetting("fallback_message", fallback_message);
  if (tone_instructions) saveSetting("tone_instructions", tone_instructions);

  res.json({ success: true, settings: getSettings() });
});

app.get("/admin/welcome-message", (req, res) => {
  const settings = getSettings();
  res.json({ welcome_message: settings.welcome_message });
});

// User management endpoints
const getUsers = () => {
  try {
    const usersData = fs.readFileSync(USERS_FILE, "utf-8");
    return JSON.parse(usersData);
  } catch (error) {
    console.error("Error loading users:", error);
    return {};
  }
};

const saveUsers = (users) => {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
  } catch (error) {
    console.error("Error saving users:", error);
  }
};

// POST /admin/register
app.post("/admin/register", (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res
        .status(400)
        .json({ error: "Username and password are required" });
    }

    if (username.length < 3) {
      return res
        .status(400)
        .json({ error: "Username must be at least 3 characters" });
    }

    if (password.length < 6) {
      return res
        .status(400)
        .json({ error: "Password must be at least 6 characters" });
    }

    const users = getUsers();

    if (users[username]) {
      return res.status(400).json({ error: "Username already exists" });
    }

    users[username] = {
      username: username,
      password: password, // In production, use bcrypt or similar
      created_at: new Date().toISOString(),
    };

    saveUsers(users);

    res.json({ success: true, message: "User registered successfully" });
  } catch (error) {
    console.error("Error in /admin/register:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /admin/login
app.post("/admin/login", (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res
        .status(400)
        .json({ error: "Username and password are required" });
    }

    const users = getUsers();
    const user = users[username];

    if (!user || user.password !== password) {
      return res.status(401).json({ error: "Invalid username or password" });
    }

    // In production, generate JWT token here
    res.json({
      success: true,
      message: "Login successful",
      username: username,
    });
  } catch (error) {
    console.error("Error in /admin/login:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /admin/users (list all users - for testing)
app.get("/admin/users", (req, res) => {
  try {
    const users = getUsers();
    // Don't send passwords
    const userList = Object.keys(users).map((username) => ({
      username: users[username].username,
      created_at: users[username].created_at,
    }));
    res.json({ users: userList });
  } catch (error) {
    console.error("Error in /admin/users:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /admin/conversations (list all conversations)
app.get("/admin/conversations", (req, res) => {
  try {
    const conversationsData = fs.readFileSync(CONVERSATIONS_FILE, "utf-8");
    const conversations = JSON.parse(conversationsData);

    // Convert to array format with metadata
    const conversationList = Object.keys(conversations).map((id) => ({
      id: id,
      messages: conversations[id].messages || [],
      created_at: conversations[id].created_at || new Date().toISOString(),
      updated_at:
        conversations[id].updated_at ||
        conversations[id].created_at ||
        new Date().toISOString(),
    }));

    // Sort by updated_at (most recent first)
    conversationList.sort(
      (a, b) => new Date(b.updated_at) - new Date(a.updated_at)
    );

    res.json({ conversations: conversationList });
  } catch (error) {
    console.error("Error in /admin/conversations:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /translate - Translate text to target language
app.post("/translate", async (req, res) => {
  try {
    const { text, target_language } = req.body;

    if (!text || !target_language) {
      return res.status(400).json({ error: "Missing text or target_language" });
    }

    // Determine source and target languages
    const targetLang = target_language === "en" ? "English" : "Romanian";
    const sourceLang = target_language === "en" ? "Romanian" : "English";

    // Use GPT for translation
    const translationPrompt = `Translate the following text from ${sourceLang} to ${targetLang}. 
Only provide the translation, do not add any explanations or comments.
Keep the same tone and style as the original text.

Text to translate:
${text}`;

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "system",
          content: `You are a professional translator. Translate accurately and maintain the original meaning and tone.`,
        },
        { role: "user", content: translationPrompt },
      ],
      temperature: 0.3,
      max_tokens: 1000,
    });

    const translatedText = completion.choices[0].message.content.trim();

    res.json({
      translated_text: translatedText,
      original_text: text,
      target_language: target_language,
    });
  } catch (error) {
    console.error("Error in /translate:", error);
    res.status(500).json({
      error: "Translation failed",
      details: error.message,
    });
  }
});

// Serve index.html for admin and chat-ui routes
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'admin', 'index.html'));
});

app.get('/chat-ui', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'chat-ui', 'index.html'));
});

// Initialize and start server
initializeArticle().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Admin Panel: http://localhost:${PORT}/admin`);
    console.log(`Chat UI: http://localhost:${PORT}/chat-ui`);
  });
});
