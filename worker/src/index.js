
export default {
  fetch(request) {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/health") {
      if (request.method !== "GET") {
        return Response.json(
          { error: "Method not allowed" },
          { status: 405, headers: { Allow: "GET" } },
        );
      }
      return Response.json({ status: "ok" });
    }

    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    // The platform serves matching frontend assets before reaching this handler.
    return new Response("Not found", { status: 404 });
  },
};
