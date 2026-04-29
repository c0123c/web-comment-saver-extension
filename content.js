(() => {
  const BUTTON_ID = "__comment_saver_v3_button__";
  const TOAST_ID = "__comment_saver_v3_toast__";
  const STORAGE_KEY = "comments";

  document.getElementById(BUTTON_ID)?.remove();
  document.getElementById(TOAST_ID)?.remove();

  let currentText = "";
  let currentElement = null;

  const button = document.createElement("button");
  button.id = BUTTON_ID;
  button.type = "button";
  button.textContent = "\u4fdd\u5b58\u8bc4\u8bba v3";
  button.style.cssText = [
    "position:fixed",
    "z-index:2147483647",
    "display:none",
    "height:30px",
    "border:0",
    "border-radius:6px",
    "padding:0 10px",
    "background:#0f8b8d",
    "color:#fff",
    "font:13px Microsoft YaHei,Segoe UI,Arial,sans-serif",
    "box-shadow:0 6px 18px rgba(0,0,0,.25)",
    "cursor:pointer"
  ].join(";");

  const toast = document.createElement("div");
  toast.id = TOAST_ID;
  toast.style.cssText = [
    "position:fixed",
    "left:50%",
    "bottom:28px",
    "z-index:2147483647",
    "display:none",
    "transform:translateX(-50%)",
    "border-radius:8px",
    "padding:10px 14px",
    "background:rgba(23,32,42,.94)",
    "color:#fff",
    "font:14px Microsoft YaHei,Segoe UI,Arial,sans-serif",
    "box-shadow:0 8px 24px rgba(0,0,0,.24)"
  ].join(";");

  document.documentElement.append(button, toast);

  document.addEventListener("mousemove", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.id === BUTTON_ID || event.target.id === TOAST_ID) return;
    if (event.target.closest("input,textarea,select,option,[contenteditable='true']")) return;

    const result = findText(event.target);
    if (!result.text) return;

    currentText = result.text;
    currentElement = result.element;
    showButtonAtPointer(event.clientX, event.clientY);
  }, true);

  document.addEventListener("click", async (event) => {
    if (!event.altKey) return;
    if (!(event.target instanceof Element)) return;

    const result = findText(event.target);
    if (!result.text) {
      showToast("\u6ca1\u627e\u5230\u6587\u5b57", true);
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    currentText = result.text;
    currentElement = result.element;
    await saveCurrent();
  }, true);

  button.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });

  button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    await saveCurrent();
  });

  function findText(start) {
    const candidates = [];
    let node = start;
    let depth = 0;

    while (node && node !== document.body && depth < 8) {
      const text = clean(node.innerText || node.textContent || "");
      if (isValid(text)) {
        candidates.push({ element: node, text, score: score(node, text) });
      }
      node = node.parentElement;
      depth += 1;
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates[0] || { element: start, text: "" };
  }

  function score(element, text) {
    let value = 1000 - Math.abs(text.length - 60);
    const mark = `${element.tagName} ${element.className || ""} ${element.id || ""}`;
    if (/comment|reply|content|text|desc|message/i.test(mark)) value += 500;
    if (["P", "SPAN"].includes(element.tagName)) value += 150;
    if (text.length > 350) value -= 600;
    if (/^\s*(\u4fdd\u5b58\u8bc4\u8bba|\u590d\u5236|\u70b9\u8d5e|\u56de\u590d|\u5206\u4eab|copy|like|reply|share)\s*$/i.test(text)) value -= 2000;
    return value;
  }

  function isValid(text) {
    return text.length > 0 && text.length <= 2000 && /[a-zA-Z0-9\u4e00-\u9fa5]/.test(text);
  }

  function clean(value) {
    return String(value)
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function showButtonAtPointer(x, y) {
    button.textContent = "\u4fdd\u5b58\u8bc4\u8bba v3";
    button.style.left = `${Math.max(8, Math.min(window.innerWidth - 104, x + 10))}px`;
    button.style.top = `${Math.max(8, Math.min(window.innerHeight - 38, y + 10))}px`;
    button.style.display = "block";
  }

  async function saveCurrent() {
    const text = clean(currentText || "");
    if (!isValid(text)) {
      showToast("\u6ca1\u6709\u53ef\u4fdd\u5b58\u7684\u8bc4\u8bba", true);
      return;
    }

    try {
      await copy(text);
      await save(text);
      button.textContent = "\u5df2\u4fdd\u5b58";
      showToast("v3 \u5df2\u4fdd\u5b58\u5230\u63d2\u4ef6");
    } catch (error) {
      showToast(error.message || "\u4fdd\u5b58\u5931\u8d25", true);
    }
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
  }

  function save(text) {
    const item = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      text,
      pageTitle: document.title || "",
      pageUrl: location.href,
      createdAt: Date.now()
    };

    return new Promise((resolve, reject) => {
      chrome.storage.local.get({ [STORAGE_KEY]: [] }, (data) => {
        const firstError = chrome.runtime.lastError;
        if (firstError) {
          reject(new Error(firstError.message));
          return;
        }

        const comments = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
        comments.unshift(item);

        chrome.storage.local.set({ [STORAGE_KEY]: comments.slice(0, 1000) }, () => {
          const secondError = chrome.runtime.lastError;
          if (secondError) reject(new Error(secondError.message));
          else resolve();
        });
      });
    });
  }

  function showToast(message, isError = false) {
    toast.textContent = message;
    toast.style.background = isError ? "rgba(190,48,48,.96)" : "rgba(23,32,42,.94)";
    toast.style.display = "block";
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => {
      toast.style.display = "none";
    }, 1800);
  }
})();
