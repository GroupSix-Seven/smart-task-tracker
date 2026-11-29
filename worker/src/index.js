export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/health") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return Response.json({ error: "Method not allowed" }, {
          status: 405,
          headers: { Allow: "GET, HEAD" }
        });
      }

      const response = Response.json({ status: "ok", service: "smart-task-tracker" });
      return request.method === "HEAD"
        ? new Response(null, { headers: response.headers })
        : response;
    }

    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return Response.json({ error: "API route not found" }, { status: 404 });
    }

    return env.ASSETS.fetch(request);
  }
};
