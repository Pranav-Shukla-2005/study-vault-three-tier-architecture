/* Adds a CSRF header to cookie-authenticated state-changing requests. */
(() => {
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const method = String(init.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      return originalFetch(input, init);
    }
    const tokenResponse = await originalFetch("/api/csrf-token", { credentials: "same-origin" });
    if (!tokenResponse.ok) throw new Error("Unable to obtain request security token");
    const payload = await tokenResponse.json();
    const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
    headers.set("X-CSRF-Token", payload.csrf_token);
    return originalFetch(input, { ...init, headers, credentials: "same-origin" });
  };
})();
