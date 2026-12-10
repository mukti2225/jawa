import { createNeonAuth } from "@neon/auth/next/server";

type NeonAuthInstance = ReturnType<typeof createNeonAuth>;

let cachedAuth: NeonAuthInstance | null = null;

function getNeonAuth(): NeonAuthInstance {
  if (cachedAuth) return cachedAuth;
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
  const secret = process.env.NEON_AUTH_COOKIE_SECRET?.trim();
  if (!baseUrl || !secret) {
    throw new Error(
      "Missing NEON_AUTH_BASE_URL or NEON_AUTH_COOKIE_SECRET environment variable."
    );
  }
  cachedAuth = createNeonAuth({
    baseUrl,
    cookies: { secret },
  });
  return cachedAuth;
}

export const auth: NeonAuthInstance = new Proxy({} as NeonAuthInstance, {
  get(_target, prop, receiver) {
    if (prop === "handler") {
      return () => {
        const makeMethod =
          (method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH") =>
          (...args: Parameters<ReturnType<NeonAuthInstance["handler"]>["GET"]>) =>
            getNeonAuth().handler()[method](...args);

        return {
          GET: makeMethod("GET"),
          POST: makeMethod("POST"),
          PUT: makeMethod("PUT"),
          DELETE: makeMethod("DELETE"),
          PATCH: makeMethod("PATCH"),
        };
      };
    }

    if (prop === "middleware") {
      return (options: Parameters<NeonAuthInstance["middleware"]>[0]) => {
        let cachedMw: ReturnType<NeonAuthInstance["middleware"]> | null = null;
        return (
          ...args: Parameters<ReturnType<NeonAuthInstance["middleware"]>>
        ) => {
          cachedMw ??= getNeonAuth().middleware(options);
          return cachedMw(...args);
        };
      };
    }

    const instance = getNeonAuth();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
