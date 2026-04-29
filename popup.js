const STORAGE_KEY = "comments";

let comments = [];

const search = document.querySelector("#search");
const list = document.querySelector("#list");
const count = document.querySelector("#count");
const statusEl = document.querySelector("#status");

document.querySelector("#reloadBtn").addEventListener("click", load);
document.querySelector("#exportBtn").addEventListener("click", exportAll);
document.querySelector("#clearBtn").addEventListener("click", clearAll);
document.querySelector("#testBtn").addEventListener("click", testSave);
search.addEventListener("input", render);

load();

function load() {
  chrome.storage.local.get({ [STORAGE_KEY]: [] }, (data) => {
    const error = chrome.runtime.lastError;
    if (error) {
      status(error.message, true);
      return;
    }
    comments = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
    render();
  });
}

function render() {
  const keyword = search.value.trim().toLowerCase();
  const visible = comments.filter((item) => {
    return `${item.text || ""} ${item.pageTitle || ""} ${item.pageUrl || ""}`.toLowerCase().includes(keyword);
  });

  count.textContent = `\u5171 ${comments.length} \u6761\uff0c\u5f53\u524d\u663e\u793a ${visible.length} \u6761`;
  list.innerHTML = "";

  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "\u8fd8\u6ca1\u6709\u4fdd\u5b58\u8bc4\u8bba\u3002\u5728\u7f51\u9875\u4e0a\u70b9\u201c\u4fdd\u5b58\u8bc4\u8bba\u201d\u6309\u94ae\u540e\uff0c\u8fd9\u91cc\u4f1a\u663e\u793a\u3002";
    list.appendChild(empty);
    return;
  }

  visible.forEach((item) => {
    const card = document.createElement("article");
    card.className = "item";
    card.innerHTML = `
      <div class="text">${escapeHtml(item.text || "")}</div>
      <div class="source" title="${escapeHtml(item.pageUrl || "")}">
        ${escapeHtml(formatTime(item.createdAt))} - ${escapeHtml(item.pageTitle || "\u672a\u77e5\u9875\u9762")}
      </div>
      <div class="actions">
        <button data-action="copy">\u590d\u5236</button>
        <button data-action="open" class="secondary">\u6765\u6e90</button>
        <button data-action="delete" class="danger">\u5220\u9664</button>
      </div>
    `;

    card.querySelector("[data-action='copy']").addEventListener("click", () => {
      navigator.clipboard.writeText(item.text || "");
      status("\u5df2\u590d\u5236\u3002");
    });
    card.querySelector("[data-action='open']").addEventListener("click", () => {
      if (item.pageUrl) chrome.tabs.create({ url: item.pageUrl });
    });
    card.querySelector("[data-action='delete']").addEventListener("click", () => remove(item.id));
    list.appendChild(card);
  });
}

function save(next, message) {
  chrome.storage.local.set({ [STORAGE_KEY]: comments }, () => {
    const error = chrome.runtime.lastError;
    if (error) status(error.message, true);
    else {
      render();
      if (message) status(message);
      if (next) next();
    }
  });
}

function testSave() {
  comments.unshift({
    id: `${Date.now()}-test`,
    text: "\u8fd9\u662f\u6d4b\u8bd5\u4fdd\u5b58\u3002\u5982\u679c\u80fd\u770b\u5230\u8fd9\u6761\uff0c\u8bf4\u660e\u63d2\u4ef6\u5b58\u50a8\u6b63\u5e38\u3002",
    pageTitle: "\u63d2\u4ef6\u6d4b\u8bd5",
    pageUrl: "",
    createdAt: Date.now()
  });
  save(null, "\u6d4b\u8bd5\u5df2\u4fdd\u5b58\u3002");
}

function remove(id) {
  comments = comments.filter((item) => item.id !== id);
  save(null, "\u5df2\u5220\u9664\u3002");
}

function clearAll() {
  if (!comments.length) return;
  if (!confirm("\u786e\u5b9a\u6e05\u7a7a\u5168\u90e8\u8bc4\u8bba\u5417\uff1f")) return;
  comments = [];
  save(null, "\u5df2\u6e05\u7a7a\u3002");
}

function exportAll() {
  if (!comments.length) {
    status("\u6ca1\u6709\u53ef\u5bfc\u51fa\u7684\u8bc4\u8bba\u3002", true);
    return;
  }

  const groups = groupByNote(comments);
  const text = groups.map((group, groupIndex) => {
    const lines = [
      `#${groupIndex + 1}`,
      `\u6765\u6e90\uff1a${group.title || "\u672a\u77e5\u9875\u9762"}`,
      `\u94fe\u63a5\uff1a`,
      group.url || "",
      "",
      `\u8bc4\u8bba\uff1a`
    ];

    group.items.forEach((item, itemIndex) => {
      lines.push(`${itemIndex + 1}. ${item.text || ""}`);
    });

    return lines.join("\n");
  }).join("\n\n--------------------\n\n");

  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `comments-${new Date().toISOString().slice(0, 10)}.txt`;
  link.click();
  URL.revokeObjectURL(url);
  status("\u5df2\u5bfc\u51fa\u3002");
}

function groupByNote(items) {
  const groups = [];
  const byKey = new Map();

  items.forEach((item) => {
    const normalized = normalizeUrl(item.pageUrl || "");
    const key = normalized || item.pageUrl || item.pageTitle || "\u672a\u77e5\u6765\u6e90";

    if (!byKey.has(key)) {
      const group = {
        key,
        url: normalized || item.pageUrl || "",
        title: item.pageTitle || "\u672a\u77e5\u9875\u9762",
        items: []
      };
      byKey.set(key, group);
      groups.push(group);
    }

    byKey.get(key).items.push(item);
  });

  return groups;
}

function normalizeUrl(value) {
  if (!value) return "";

  try {
    const url = new URL(value);
    const xhsExplore = url.pathname.match(/^\/explore\/([^/?#]+)/);
    if (xhsExplore) {
      return `${url.origin}/explore/${xhsExplore[1]}`;
    }

    url.hash = "";
    const keepParams = new URLSearchParams();
    ["id", "note_id", "noteId", "item_id", "aweme_id"].forEach((name) => {
      if (url.searchParams.has(name)) keepParams.set(name, url.searchParams.get(name));
    });
    url.search = keepParams.toString();
    return url.toString();
  } catch {
    return value.split("?")[0].split("#")[0];
  }
}

function status(message, isError = false) {
  statusEl.textContent = message;
  statusEl.style.color = isError ? "#c83737" : "#16794f";
  clearTimeout(status.timer);
  status.timer = setTimeout(() => {
    statusEl.textContent = "";
  }, 1800);
}

function formatTime(value) {
  const date = new Date(value || Date.now());
  const pad = (num) => String(num).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
