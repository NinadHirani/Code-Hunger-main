// Vercel serverless entry. The Express app is bundled into api/_app.js at build time
// (see vercel.json buildCommand). Loading it lazily means a startup failure returns a
// readable JSON error and a log line instead of a bare FUNCTION_INVOCATION_FAILED.
let appModule = null;

async function loadApp() {
  if (!appModule) {
    appModule = import("./_app.js").catch((error) => {
      appModule = null;
      throw error;
    });
  }
  return appModule;
}

function sendError(res, message, error) {
  if (res.headersSent) return;
  res.statusCode = 500;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ message, error: String(error?.message || error), code: error?.code }));
}

export default async function handler(req, res) {
  let mod;
  try {
    mod = await loadApp();
  } catch (error) {
    console.error("[API load error]", error);
    return sendError(res, "API failed to load", error);
  }
  try {
    return await mod.default(req, res);
  } catch (error) {
    console.error("[API handler error]", error);
    return sendError(res, "API request failed", error);
  }
}
