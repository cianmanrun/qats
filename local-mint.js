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
      callback(address);
      return () => listeners.delete(callback);
    }
  };

  async function refresh() {
    if (pending || document.hidden) return;
    pending = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch(endpoint + "?t=" + Math.floor(Date.now() / 1000), {
        signal: controller.signal, cache: "no-store"
      });
      if (!response.ok) return;
      const record = await response.json();
      if (!Number.isSafeInteger(record.revision) || record.revision <= revision) return;
      if (record.ca !== "TBA" && !(typeof record.ca === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(record.ca))) return;
      revision = record.revision;
      address = record.ca === "TBA" ? null : record.ca;
      for (const callback of listeners) callback(address);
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
})();
