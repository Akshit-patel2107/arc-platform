(function () {
  var script = document.currentScript;
  if (!script) return;
  var slug = script.getAttribute("data-arc-slug");
  if (!slug) return;

  var origin = script.getAttribute("data-arc-origin") || new URL(script.src).origin;
  var accessToken = script.getAttribute("data-arc-token") || "";

  var container = document.createElement("div");
  container.id = "arc-widget-root-" + slug;
  container.style.position = "fixed";
  container.style.zIndex = "2147483000";
  container.style.bottom = "20px";
  container.style.right = "20px";
  container.style.fontFamily = "Inter, system-ui, -apple-system, sans-serif";
  document.body.appendChild(container);

  var historyKey = "arc_widget_history_" + slug;
  var history = [];
  try {
    history = JSON.parse(sessionStorage.getItem(historyKey) || "[]");
  } catch (e) {
    history = [];
  }

  var config = {
    accentColor: "#C9B8A7",
    title: "ARC Assistant",
    welcomeMessage: "Hello! How can I help you today?",
    position: "bottom-right",
  };

  fetch(origin + "/api/public/chat/" + encodeURIComponent(slug))
    .then(function (r) {
      return r.json();
    })
    .then(function (data) {
      if (data && data.deployment && data.deployment.widgetConfig) {
        config = Object.assign(config, data.deployment.widgetConfig);
        if (config.position === "bottom-left") {
          container.style.right = "auto";
          container.style.left = "20px";
        }
        render();
      }
    })
    .catch(function () {});

  var isOpen = false;
  var isSending = false;
  var errorMsg = "";

  function saveHistory() {
    try {
      sessionStorage.setItem(historyKey, JSON.stringify(history.slice(-20)));
    } catch (e) {}
  }

  function render() {
    container.innerHTML = "";

    var btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", "Open " + config.title);
    btn.style.width = "56px";
    btn.style.height = "56px";
    btn.style.borderRadius = "9999px";
    btn.style.border = "1px solid rgba(232,226,220,0.18)";
    btn.style.background = config.accentColor || "#C9B8A7";
    btn.style.color = "#242321";
    btn.style.fontWeight = "700";
    btn.style.fontSize = "14px";
    btn.style.cursor = "pointer";
    btn.style.boxShadow = "0 14px 36px rgba(0,0,0,0.45)";
    btn.textContent = isOpen ? "✕" : "ARC";
    btn.onclick = function () {
      isOpen = !isOpen;
      render();
    };

    if (isOpen) {
      var panel = document.createElement("div");
      panel.style.width = "min(370px, calc(100vw - 32px))";
      panel.style.height = "min(520px, calc(100vh - 100px))";
      panel.style.marginBottom = "12px";
      panel.style.borderRadius = "16px";
      panel.style.overflow = "hidden";
      panel.style.display = "flex";
      panel.style.flexDirection = "column";
      panel.style.background = "#2B2928";
      panel.style.color = "#F1ECE7";
      panel.style.border = "1px solid rgba(232,226,220,0.12)";
      panel.style.boxShadow = "0 24px 60px rgba(0,0,0,0.45)";

      var header = document.createElement("div");
      header.style.padding = "14px 16px";
      header.style.background = "#242321";
      header.style.borderBottom = "1px solid rgba(232,226,220,0.08)";
      header.style.display = "flex";
      header.style.justifyContent = "space-between";
      header.style.alignItems = "center";

      var title = document.createElement("div");
      title.style.fontWeight = "600";
      title.style.fontSize = "14px";
      title.textContent = config.title;
      header.appendChild(title);

      var badge = document.createElement("span");
      badge.style.fontSize = "11px";
      badge.style.color = config.accentColor;
      badge.textContent = "Powered by ARC";
      header.appendChild(badge);
      panel.appendChild(header);

      var body = document.createElement("div");
      body.style.flex = "1";
      body.style.overflowY = "auto";
      body.style.padding = "14px";
      body.style.display = "flex";
      body.style.flexDirection = "column";
      body.style.gap = "10px";

      var welcome = document.createElement("div");
      welcome.style.padding = "10px 12px";
      welcome.style.borderRadius = "12px";
      welcome.style.background = "rgba(244,245,248,0.06)";
      welcome.style.fontSize = "13px";
      welcome.style.lineHeight = "1.45";
      welcome.textContent = config.welcomeMessage;
      body.appendChild(welcome);

      history.forEach(function (msg) {
        var bubble = document.createElement("div");
        bubble.style.padding = "10px 12px";
        bubble.style.borderRadius = "12px";
        bubble.style.fontSize = "13px";
        bubble.style.lineHeight = "1.45";
        bubble.style.maxWidth = "86%";
        bubble.style.whiteSpace = "pre-wrap";
        if (msg.role === "user") {
          bubble.style.alignSelf = "flex-end";
          bubble.style.background = config.accentColor;
          bubble.style.color = "#242321";
          bubble.style.fontWeight = "500";
        } else {
          bubble.style.alignSelf = "flex-start";
          bubble.style.background = "rgba(232,226,220,0.08)";
          bubble.style.color = "#F1ECE7";
        }
        bubble.textContent = msg.content;
        body.appendChild(bubble);
      });

      if (isSending) {
        var loading = document.createElement("div");
        loading.style.fontSize = "12px";
        loading.style.color = "#C0B8B2";
        loading.textContent = "Thinking...";
        body.appendChild(loading);
      }

      if (errorMsg) {
        var errBox = document.createElement("div");
        errBox.style.padding = "8px 10px";
        errBox.style.borderRadius = "8px";
        errBox.style.background = "rgba(216,165,184,0.16)";
        errBox.style.color = "#D8A5B8";
        errBox.style.fontSize = "12px";
        errBox.textContent = errorMsg;
        body.appendChild(errBox);
      }

      panel.appendChild(body);
      setTimeout(function () {
        body.scrollTop = body.scrollHeight;
      }, 0);

      var form = document.createElement("form");
      form.style.padding = "10px";
      form.style.borderTop = "1px solid rgba(232,226,220,0.08)";
      form.style.display = "flex";
      form.style.gap = "8px";

      var input = document.createElement("input");
      input.type = "text";
      input.placeholder = "Type a message...";
      input.style.flex = "1";
      input.style.padding = "9px 12px";
      input.style.borderRadius = "10px";
      input.style.border = "1px solid rgba(232,226,220,0.14)";
      input.style.background = "#242321";
      input.style.color = "#F1ECE7";
      input.style.fontSize = "13px";

      var send = document.createElement("button");
      send.type = "submit";
      send.textContent = "Send";
      send.disabled = isSending;
      send.style.padding = "0 14px";
      send.style.borderRadius = "10px";
      send.style.border = "none";
      send.style.background = config.accentColor;
      send.style.color = "#242321";
      send.style.fontWeight = "600";
      send.style.fontSize = "13px";
      send.style.cursor = "pointer";

      form.onsubmit = function (e) {
        e.preventDefault();
        var text = input.value.trim();
        if (!text || isSending) return;
        errorMsg = "";
        history.push({ role: "user", content: text });
        saveHistory();
        isSending = true;
        render();

        fetch(origin + "/api/public/chat/" + encodeURIComponent(slug), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: history.slice(0, -1),
            accessToken: accessToken || undefined,
          }),
        })
          .then(function (r) {
            return r.json().then(function (d) {
              return { ok: r.ok, data: d };
            });
          })
          .then(function (res) {
            isSending = false;
            if (!res.ok) {
              errorMsg = res.data.error || "Unable to get response.";
            } else {
              history.push({ role: "assistant", content: res.data.reply });
              saveHistory();
            }
            render();
          })
          .catch(function () {
            isSending = false;
            errorMsg = "Network error communicating with assistant.";
            render();
          });
      };

      form.appendChild(input);
      form.appendChild(send);
      panel.appendChild(form);
      container.appendChild(panel);
    }

    container.appendChild(btn);
  }

  render();
})();
