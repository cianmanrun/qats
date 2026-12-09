(() => {
  const endpoint = "https://raw.githubusercontent.com/cianmanrun/qats/ca-live/ca.json";
  let revision = -1;
  let pending = false;
  let timer;
  const listeners = new Set();
  let address = null;

  window.qatsMint = {
    subscribe(callback) {
      listeners.add(callback);
      if (revision >= 0) callback(address);
      return () => listeners.delete(callback);
    }
  };

  function accept(record) {
      if (!Number.isSafeInteger(record.revision) || record.revision <= revision) return;
      if (record.ca !== "TBA" && !(typeof record.ca === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(record.ca))) return;
      revision = record.revision;
      address = record.ca === "TBA" ? null : record.ca;
      for (const callback of listeners) callback(address);
  }

  // Notifications contain no trusted configuration. Read the protected record again.
  const api = "https://api.github.com/repos/cianmanrun/qats/contents/ca.json?ref=ca-live";
  let checking = false;
  let lastCheck = 0;
  async function readBranch() {
    if (document.hidden || checking || Date.now() - lastCheck < 1500) return;
    checking = true;
    lastCheck = Date.now();
    try {
      const response = await fetch(api + "&t=" + Date.now(), {
        cache: "no-store", signal: AbortSignal.timeout(12000)
      });
      if (response.ok) accept(JSON.parse(atob((await response.json()).content)));
    } catch {
      // The public raw feed remains active when the API is unavailable.
    } finally {
      checking = false;
    }
  }

  readBranch();
  setInterval(readBranch, 90000);
  const notifications = new EventSource("https://ntfy.sh/qats-ca-cianmanrun-v1/sse");
  notifications.onmessage = readBranch;
  notifications.onopen = readBranch;
  document.addEventListener("visibilitychange", () => { if (!document.hidden) readBranch(); });

  async function refresh() {
    if (pending || document.hidden) return;
    pending = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(endpoint + "?t=" + Math.floor(Date.now() / 1000), {
        signal: controller.signal, cache: "no-store"
      });
      if (!response.ok) return;
      const record = await response.json();
      accept(record);
    } catch {
      // Keep the last accepted record until the connection recovers.
    } finally {
      clearTimeout(timeout);
      pending = false;
    }
  }

  function resume() {
    clearInterval(timer);
    if (document.hidden) return;
    refresh();
    timer = setInterval(refresh, 1000);
  }

  document.addEventListener("visibilitychange", resume);
  window.addEventListener("online", refresh);
  resume();

  class QatsAddress extends HTMLElement {
    connectedCallback() {
      const root = this.shadowRoot || this.attachShadow({mode: "open"});
      root.textContent = "CA: Loading...";
      this.unsubscribe = window.qatsMint.subscribe(mint => {
        if (!mint) {
          root.textContent = "CA: TBA";
          return;
        }
        const link = document.createElement("a");
        link.textContent = mint;
        link.title = mint;
        link.href = "https://solscan.io/token/" + mint;
        link.target = "_blank";
        link.rel = "noreferrer";
        link.style.cssText = "color:#50f808;overflow-wrap:anywhere";
        root.replaceChildren("CA: ", link);
      });
    }
    disconnectedCallback() { this.unsubscribe?.(); }
  }
  customElements.define("qats-address", QatsAddress);
})();
