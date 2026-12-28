// A module runs once per document, including across client-side navigation.
const registry = typeof navigator.modelContext?.registerTool === "function"
  ? navigator.modelContext
  : document.modelContext;

if (typeof registry?.registerTool === "function") {
  const paths = new Map([["overview", "/"], ["about", "/about"], ["services", "/services"]]);
  try {
    await registry.registerTool({
      name: "get_public_guide",
      description: "Read the SilentBot Ecosystem overview, publisher information, or public service directory.",
      inputSchema: {
        type: "object",
        properties: { page: { type: "string", enum: [...paths.keys()], default: "overview" } },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      async execute(input = {}) {
        if (!input || typeof input !== "object" || Array.isArray(input) ||
            Object.keys(input).some(key => key !== "page")) throw new Error("Expected an object with an optional page.");
        const path = paths.get(input.page === undefined ? "overview" : input.page);
        if (!path) throw new Error("Choose overview, about, or services.");
        const response = await fetch(path, {
          headers: { Accept: "text/markdown" }, credentials: "omit", redirect: "error",
        });
        if (!response.ok || response.headers.get("content-type")?.split(";")[0] !== "text/markdown") {
          throw new Error("The public guide is unavailable.");
        }
        return { content: [{ type: "text", text: await response.text() }] };
      },
    });
  } catch (error) {
    console.warn("WebMCP guide registration failed.", error);
  }
}
