const DeviceStatus = (() => {
  let version = "indisponible";
  let prepared = false;

  function show() {
    const status = document.querySelector("#device-status");
    if (!status) return;
    const network = navigator.onLine ? "Réseau disponible" : "Hors ligne";
    const cache = prepared ? "application prête hors ligne" : "cache hors ligne non confirmé";
    status.textContent = "Version " + version + " · " + network + " · " + cache;
  }

  async function inspect() {
    try {
      // The active worker serves the manifest of its pinned release.
      const response = await fetch("release-files.json");
      if (!response.ok) return;
      const hash = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
      version = Array.from(new Uint8Array(hash).slice(0, 6),
        (byte) => byte.toString(16).padStart(2, "0")).join("");
      prepared = Boolean(navigator.serviceWorker?.controller);
      show();
    } catch {
      show();
    }
  }

  window.addEventListener("online", show);
  window.addEventListener("offline", show);
  return { show, inspect };
})();
