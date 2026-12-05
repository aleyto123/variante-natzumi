const { spawn } = require("node:child_process");
const children = [];
let stopping = false;

function shutdown(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
}

function start(file, cwd, env) {
  const child = spawn(process.execPath, [file], { cwd, env, stdio: "inherit" });
  children.push(child);
  child.on("error", () => shutdown(1));
  child.on("exit", () => shutdown(1));
}

process.on("SIGTERM", () => shutdown(0));
process.on("SIGINT", () => shutdown(0));
start("server.js", "/srv/api", { ...process.env, PORT: "8000" });
const { DATABASE_URL, JWT_SECRET, OWNER_PASSWORD, SELLER_PASSWORD, OPERATOR_PASSWORD, DEEPSEEK_API_KEY, ...webEnv } = process.env;
start("server.js", "/srv/web", webEnv);
