const modelSelect = document.getElementById("modelSelect");
const refreshBtn = document.getElementById("refreshBtn");
const enableThink = document.getElementById("enableThink");
const clearBtn = document.getElementById("clearBtn");
const statusEl = document.getElementById("status");
const chat = document.getElementById("chat");
const form = document.getElementById("form");
const promptEl = document.getElementById("prompt");
const sendBtn = document.getElementById("sendBtn");

let history = [];
let controller = null;

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderMD(raw) {
  let s = escapeHtml(raw);
  const blocks = [];
  s = s.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    blocks.push("<pre><code>" + code + "</code></pre>");
    return "\x00BLOCK" + (blocks.length - 1) + "\x00";
  });
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/^### (.*)$/gm, "<h3>$1</h3>");
  s = s.replace(/^## (.*)$/gm, "<h2>$1</h2>");
  s = s.replace(/^# (.*)$/gm, "<h1>$1</h1>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  s = s.replace(/^&gt; (.*)$/gm, "<blockquote>$1</blockquote>");
  s = s.replace(/^\s*[-*] (.*)$/gm, "<li>$1</li>");
  s = s.replace(/(<li>.*<\/li>\n?)+/g, (m) => "<ul>" + m + "</ul>");
  s = s.replace(/\n{2,}/g, "</p><p>");
  s = s.replace(/\n/g, "<br>");
  s = "<p>" + s + "</p>";
  s = s.replace(/<p><\/p>/g, "");
  s = s.replace(/\x00BLOCK(\d+)\x00/g, (_, i) => blocks[Number(i)]);
  return s;
}

async function loadModels() {
  statusEl.textContent = "Loading models...";
  try {
    const res = await fetch("/api/tags");
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const models = (data.models || []).map((m) => m.name);
    const prev = modelSelect.value;
    modelSelect.innerHTML = "";
    if (!models.length) {
      modelSelect.innerHTML = '<option value="">No models found</option>';
      statusEl.textContent = "No models installed";
      return;
    }
    for (const name of models) {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = name;
      modelSelect.appendChild(opt);
    }
    if (models.includes(prev)) modelSelect.value = prev;
    statusEl.textContent = models.length + " model(s)";
  } catch (err) {
    statusEl.textContent = "Ollama unreachable";
    modelSelect.innerHTML = '<option value="">Offline</option>';
  }
}

refreshBtn.addEventListener("click", loadModels);
clearBtn.addEventListener("click", () => {
  if (controller) controller.abort();
  history = [];
  chat.innerHTML = "";
});

promptEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    form.requestSubmit();
  }
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const model = modelSelect.value;
  const text = promptEl.value.trim();
  if (!model || !text) return;

  promptEl.value = "";
  sendBtn.disabled = true;

  const userDiv = document.createElement("div");
  userDiv.className = "msg user";
  userDiv.innerHTML = '<div class="role">You</div><div class="bubble"></div>';
  userDiv.querySelector(".bubble").textContent = text;
  chat.appendChild(userDiv);

  const botDiv = document.createElement("div");
  botDiv.className = "msg assistant";
  botDiv.innerHTML =
    '<div class="role">' + escapeHtml(model) + '</div>' +
    '<details class="think-box" style="display:none"><summary>Thinking</summary><pre></pre></details>' +
    '<div class="content"></div>';
  const thinkBox = botDiv.querySelector(".think-box");
  const thinkPre = thinkBox.querySelector("pre");
  const contentDiv = botDiv.querySelector(".content");
  chat.appendChild(botDiv);
  chat.scrollTop = chat.scrollHeight;

  history.push({ role: "user", content: text });
  controller = new AbortController();

  let thinkText = "";
  let answerText = "";
  let rawBuffer = "";
  let sawEndThink = false;

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: history,
        stream: true,
        think: enableThink.checked
      })
    });

    if (!res.ok) throw new Error("Ollama returned HTTP " + res.status);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let lineBuf = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      lineBuf += decoder.decode(value, { stream: true });
      const lines = lineBuf.split("\n");
      lineBuf = lines.pop();

      for (const line of lines) {
        if (!line.trim()) continue;
        const data = JSON.parse(line);
        const msg = data.message || {};

        if (msg.thinking && enableThink.checked) {
          thinkText += msg.thinking;
          thinkBox.style.display = "";
          thinkBox.open = true;
          thinkPre.textContent = thinkText;
        }
        if (msg.content) {
          // Fallback for models that emit inline <think>...</think> or a standalone </think> tag
          rawBuffer += msg.content;
          const m = rawBuffer.match(/^(?:<think>)?([\s\S]*?)<\/think>([\s\S]*)$/);
          if (m) {
            sawEndThink = true;
            thinkText = m[1].trim();
            answerText = m[2].trimStart();
            if (thinkText && enableThink.checked) {
              thinkBox.style.display = "";
              thinkPre.textContent = thinkText;
            } else {
              thinkBox.style.display = "none";
            }
            contentDiv.innerHTML = renderMD(answerText);
          } else if (enableThink.checked) {
            if (rawBuffer.trimStart().startsWith("<think>")) {
              thinkBox.style.display = "";
              thinkBox.open = true;
              thinkPre.textContent = rawBuffer.trimStart().slice(7);
            } else {
              answerText = rawBuffer;
              contentDiv.innerHTML = renderMD(answerText);
            }
          } else {
            // While thinking is disabled, keep unclosed pre-</think> output in the muted think box
            thinkBox.style.display = "";
            thinkBox.open = true;
            thinkPre.textContent = rawBuffer.trimStart().replace(/^<think>/, "");
          }
        }
        chat.scrollTop = chat.scrollHeight;
      }
    }
    if (!enableThink.checked && !sawEndThink && rawBuffer) {
      thinkBox.style.display = "none";
      answerText = rawBuffer;
      contentDiv.innerHTML = renderMD(answerText);
    }
    history.push({ role: "assistant", content: answerText });
  } catch (err) {
    if (err.name !== "AbortError") {
      contentDiv.innerHTML = "<p><strong>Error:</strong> " + escapeHtml(err.message) + "</p>";
    }
  } finally {
    sendBtn.disabled = false;
    controller = null;
    promptEl.focus();
  }
});

loadModels();

