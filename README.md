# LlamaView

A lightweight web interface for chatting with Ollama and locally installed models.

## Project Overview

LlamaView was built to provide a clean, minimal browser UI for local Ollama instances without requiring external npm packages, build tools, or manual CORS configuration on Ollama. A small Node.js HTTP server serves the frontend and proxies API requests to the local Ollama on the same origin. This keeps the setup self-contained and easy to launch, and light on resources alongside the running model.

- **Model Selection:** Automatically fetches installed models from Ollama (`/api/tags`) and lets you switch or refresh the list from the header.
- **Streaming Chat Responses:** Streams responses token-by-token over NDJSON using the browser `ReadableStream` API and maintains in-memory conversation history.
- **Thinking Toggle:** Includes an **Enable Thinking** checkbox that passes `think: true` or `think: false` to `/api/chat`.
- **Reasoning Display Handling:** Displays `message.thinking` (and inline `<think>...</think>` blocks) inside a collapsible `<details>` section, and hides temporary pre-`</think>` output once the final answer arrives when thinking is disabled.
- **Markdown Rendering:** Renders headings, bold/italic text, blockquotes, lists, inline code, and fenced code blocks with HTML escaping to prevent raw tag injection.
- **CLI Support:** Can be launched globally with `llamaview`, with optional `--open`, `--port` / `-p`, and environment variable overrides.

## Tech Stack

| Component | Technology | Purpose |
| :--- | :--- | :--- |
| Backend Server & Proxy | Node.js (`http`, `fs`, `path`, `child_process`) | Serves static files from `public/` and proxies `/api/tags` and `/api/chat` to Ollama |
| Frontend Markup | HTML5 (`public/index.html`) | Page structure, model selector, controls, chat container, and prompt form |
| Styling | CSS3 (`public/styles.css`) | Dark theme layout, message bubbles, code blocks, and collapsible thinking box |
| Client Logic | Vanilla JavaScript (`public/app.js`) | Stream parsing, Markdown rendering, conversation state, and UI events |
| LLM Backend | Ollama | Local model runtime listening on `http://127.0.0.1:11434` |

## Getting Started

### Prerequisites

- **Node.js** (v18 or newer recommended)
- **Ollama** installed and running locally (`ollama serve`), with at least one model pulled (e.g., `ollama pull qwen3:4b`)

### Installation

1. Clone or navigate to the project directory:
   ```bash
   cd llamaview
   ```

2. Make the entry script executable and link it globally with npm:
   ```bash
   chmod +x server.js
   npm link
   ```

3. Start the server:
   ```bash
   llamaview
   ```
   Or start it and open your default browser automatically:
   ```bash
   llamaview --open
   ```

   Alternatively, you can run it without linking via `node server.js` or `npm start`.

### Configuration

LlamaView works out of the box.You can override defaults using CLI flags or environment variables:

| Option / Variable | Default | Description |
| :--- | :--- | :--- |
| `--port <num>`, `-p <num>`, `PORT` | `3456` | Port the LlamaView web server listens on |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` | Base URL of the target Ollama instance |
| `--open` | Off | Opens the UI URL in the default browser on startup |

Example with custom port and remote Ollama host:
```bash
OLLAMA_HOST=http://192.168.1.10:11434 llamaview -p 4000 --open
```

## Known Limitations & Future Improvements

- **In-Memory History Only:** Chat history is stored in a JavaScript array in the browser tab and resets on page reload or when clicking **Clear**. Adding `localStorage` persistence or JSON export would allow saving sessions.
- **Model-Specific `think: false` Behavior:** Some custom or older model templates ignore `think: false` and still emit reasoning text into `message.content` before a `</think>` tag. While the UI hides that pre-`</think>` text once the closing tag arrives, the model still spends tokens generating it.
- **Basic Markdown Parser:** The custom `renderMD` function covers common formatting (headings, lists, code blocks, emphasis) but does not support tables, nested lists, or syntax highlighting.
- **No Request Stop Button:** Currently, an in-flight stream can only be aborted by clicking **Clear** (which also clears the chat). A dedicated **Stop** button would let users cancel a generation without losing history.

## License

MIT License. Built for local experimentation with the Ollama REST API.

