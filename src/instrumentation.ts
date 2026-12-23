export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build" && process.env.IMDB_AUTO_REFRESH === "true") {
    const { startScheduler } = await import("./lib/server/imdb/scheduler");
    startScheduler();
  }
}
