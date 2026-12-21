// Annotate the hosted check with the failed assertion from synthetic
// browser fixtures. The monitor leaves Node's normal exit behavior intact.
process.on("uncaughtExceptionMonitor", (error) => {
    const detail = String(error.stack || error)
        .slice(0, 1500)
        .replaceAll("%", "%25")
        .replaceAll("\r", "%0D")
        .replaceAll("\n", "%0A");
    console.error("::error::" + detail);
});
