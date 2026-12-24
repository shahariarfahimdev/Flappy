import { check } from "./security.mjs";

// Only the server constructs this registry. No model output is ever dispatched.
export function integrations(engine) {
  const handlers = new Map();
  function register(name, handler) {
    check(
      !handlers.has(name) && typeof handler === "function",
      "Invalid integration",
    );
    handlers.set(name, handler);
  }
  async function run(name, ...args) {
    engine.permitLocal();
    check(handlers.has(name), "Integration unavailable", 403);
    return handlers.get(name)(...args);
  }
  return { register, run };
}
