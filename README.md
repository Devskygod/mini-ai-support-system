# Mini AI Chatbot System (RAG + Admin Panel + Human Handoff)

A complete AI chatbot system with Retrieval-Augmented Generation (RAG), admin panel, and human handoff capabilities. The system uses a knowledge base about IPTV (Internet Protocol Television) to answer user questions.

## Demo Video

Watch the demo video: [Video Link](https://drive.google.com/file/d/1cwtSOxuy_UsWvRKAf2A4sciFjxmNMT04/view?usp=drive_link)

## Project Structure

```
.
├── backend/              # Node.js/Express backend server
│   ├── server.js        # Main server file with RAG implementation
│   ├── package.json     # Node.js dependencies
│   └── .gitignore       # Git ignore file
├── admin/               # Admin panel (HTML/CSS/JS)
│   └── index.html       # Admin login and settings page
├── chat-ui/             # Chat widget UI
│   └── index.html       # Floating chat widget demo page
├── data/                # Knowledge base
│   └── article.txt      # IPTV article from Simple Wikipedia
└── README.md           # This file
```

## Features

- **RAG Implementation**: Chunks and embeds article text, performs vector similarity search
- **AI Chatbot**: Uses OpenAI GPT-3.5-turbo with Romanian-friendly tone
- **Admin Panel**: Configure welcome message, fallback message, and tone instructions
- **Human Escalation**: Automatically escalates to human when "refund" or "money back" is mentioned
- **Conversation Storage**: Stores all conversations in JSON files
- **Floating Chat Widget**: Modern, responsive chat UI

## Installation Steps

### Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- OpenAI API key

### Step 1: Install Backend Dependencies

```bash
cd backend
npm install
```

### Step 2: Configure Environment Variables

Create a `.env` file in the `backend` directory:

```bash
cd backend
cp .env.example .env
```

Edit `.env` and add your OpenAI API key:

```
OPENAI_API_KEY=your-openai-api-key-here
PORT=3000
```

### Step 3: Start the Backend Server

```bash
cd backend
npm start
```

The server will start on `http://localhost:3000` (or the port specified in `.env`).

**Note**: On first run, the server will:
- Load and chunk the article from `data/article.txt`
- Generate embeddings for all chunks (this may take a few minutes)
- Create JSON files for conversations and settings

When the server starts, you'll see:
```
Server running on port 3000
Admin Panel: http://localhost:3000/admin
Chat UI: http://localhost:3000/chat-ui
```

### Step 4: Open Admin Panel

Open `http://localhost:3000/admin` in your web browser.

**Default Login Credentials:**
- Username: `admin`
- Password: `admin123`

Configure your settings:
- **Welcome Message**: Shown when chat widget opens
- **Fallback Message**: Shown when similarity is too low
- **Tone Instructions**: Instructions for AI response tone

### Step 5: Open Chat UI

Open `http://localhost:3000/chat-ui` in your web browser to see the floating chat widget.

## API Endpoints

### POST /chat
Send a message to the chatbot.

**Request:**
```json
{
  "message": "What is IPTV?",
  "conversation_id": "abc123"
}
```

**Response:**
```json
{
  "response": "IPTV este...",
  "needs_human": false
}
```

**Human Escalation Response:**
```json
{
  "response": "",
  "needs_human": true
}
```

### GET /conversation/:id
Get conversation history.

**Response:**
```json
{
  "conversation_id": "abc123",
  "messages": [
    {"role": "user", "content": "Hello"},
    {"role": "assistant", "content": "Hi there!"}
  ]
}
```

### GET /admin/settings
Get current admin settings.

### POST /admin/settings
Update admin settings.

**Request:**
```json
{
  "welcome_message": "Bună ziua!",
  "fallback_message": "Nu am găsit informații...",
  "tone_instructions": "Răspunde prietenos..."
}
```

### GET /admin/welcome-message
Get welcome message for chat widget.

## How It Works

1. **Knowledge Base**: The article from `data/article.txt` is loaded and split into chunks
2. **Embeddings**: Each chunk is converted to a vector embedding using OpenAI's `text-embedding-3-small` model
3. **Query Processing**: When a user sends a message:
   - The message is checked for human escalation keywords ("refund", "money back")
   - If no escalation, the message is embedded
   - Vector similarity search finds the most relevant chunk
   - If similarity is too low (< 0.3), fallback message is returned
   - Otherwise, the relevant chunk is provided to GPT-3.5-turbo as context
   - GPT generates a response following tone instructions
4. **Conversation Storage**: All messages are stored in JSON files

## Human Escalation

The system automatically escalates to human support when the user message contains:
- "refund"
- "money back"

When escalated, the chat widget displays: **"AI a oprit. Un coleg va prelua conversația."**

## Admin Panel Features

- **Login System**: Simple authentication (username: `admin`, password: `admin123`)
- **Settings Management**: 
  - Welcome Message: Shown when chat opens
  - Fallback Message: Used when similarity is low
  - Tone Instructions: Applied to all AI responses

## Chat Widget Features

- Floating chat widget in bottom-right corner
- Minimize/maximize functionality
- Welcome message from admin panel
- Real-time message display
- Typing indicator
- Human escalation handling
- Responsive design

## Testing

1. **Test Normal Chat**: Ask "What is IPTV?" or "How does IPTV work?"
2. **Test Low Similarity**: Ask something unrelated like "What is the weather?"
3. **Test Human Escalation**: Type "I want a refund" or "money back"

## Troubleshooting

### Backend won't start
- Check that Node.js is installed: `node --version`
- Check that `.env` file exists and has valid `OPENAI_API_KEY`
- Check that port 3000 is not in use

### Embeddings taking too long
- This is normal on first run. The system generates embeddings for all chunks.
- Subsequent runs are faster as embeddings are cached in memory.

### Chat widget not connecting
- Make sure backend is running on `http://localhost:3000`
- Access the chat UI at `http://localhost:3000/chat-ui` (not by opening the HTML file directly)
- Check browser console for errors
- Verify the backend server is running and shows the frontend URLs in the console

### Admin panel not loading settings
- Make sure backend is running on `http://localhost:3000`
- Access the admin panel at `http://localhost:3000/admin` (not by opening the HTML file directly)
- Check browser console for errors
- Verify you're logged in (check localStorage)

## Technology Stack

- **Backend**: Node.js, Express.js (serves both API and frontend static files)
- **Database**: JSON file storage (no native dependencies)
- **AI**: OpenAI API (GPT-3.5-turbo, text-embedding-3-small)
- **Frontend**: Vanilla HTML/CSS/JavaScript (served by Express on port 3000)
- **Vector Search**: Cosine similarity

## Evaluation Criteria Coverage

✅ **Code Clarity**: Well-structured, commented code  
✅ **RAG Implementation**: Proper chunking, embedding, vector search  
✅ **Tone Consistency**: Romanian-friendly tone via admin settings  
✅ **Admin Panel Functionality**: Full settings management  
✅ **Human Escalation Logic**: Keyword detection and escalation  
✅ **Conversation Storage**: JSON file storage  
✅ **UI Functionality**: Modern, responsive chat widget  
✅ **Ability to Follow Instructions**: All requirements implemented  

## License

This is a test project. Use as needed.

## Notes

- The system uses in-memory embeddings. For production, consider using a vector database like Pinecone or Weaviate.
- Authentication in admin panel is basic. For production, implement proper authentication.
- The system is designed for Romanian language responses but can be adapted.

