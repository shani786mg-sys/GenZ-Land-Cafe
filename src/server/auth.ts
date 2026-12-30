import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { ApiError } from "@/server/http";
import { clearRateLimit, clientIp, rateLimit } from "@/server/rate-limit";

/**
 * Staff sign-in. There is no public sign-up: the first account comes from
 * `npm run admin:create` and a Super Admin adds the rest. Passwords are hashed
 * with scrypt.
 */
const signInAttempts = (request: Request, body: unknown) => {
  const email = (body as { email?: unknown } | undefined)?.email;
  return {
    action: "sign-in",
    subject: `${clientIp(request)}|${typeof email === "string" ? email.trim().toLowerCase() : ""}`,
  };
};

const create = () =>
  betterAuth({
    appName: "GenZ Land Café",
    baseURL: env().NEXT_PUBLIC_SITE_URL,
    basePath: "/api/auth",
    secret: env().BETTER_AUTH_SECRET,
    database: prismaAdapter(db(), { provider: "postgresql" }),
    user: {
      modelName: "adminUser",
      additionalFields: {
        roleKey: { type: "string", required: true, input: false },
        active: { type: "boolean", required: false, defaultValue: true, input: false },
      },
    },
    account: { modelName: "adminAccount" },
    verification: { modelName: "adminVerification" },
    session: {
      modelName: "adminSession",
      expiresIn: 60 * 60 * 12,
      updateAge: 60 * 60,
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    disabledPaths: ["/sign-up/email", "/update-user", "/change-email", "/delete-user"],
    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "authRateLimit",
      window: 60,
      max: 60,
      customRules: {
        // The whole café shares one address, so this only stops floods. Guessing
        // is stopped per account, below.
        "/sign-in/email": { window: 300, max: 60 },
        "/change-password": { window: 300, max: 10 },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email" || !ctx.request) return;
        try {
          await rateLimit({ ...signInAttempts(ctx.request, ctx.body), max: 5, windowSeconds: 300 });
        } catch (error) {
          if (!(error instanceof ApiError)) throw error;
          throw new APIError("TOO_MANY_REQUESTS", { message: error.message }, error.headers);
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-in/email" && ctx.request && ctx.context.newSession)
          await clearRateLimit(signInAttempts(ctx.request, ctx.body));
      }),
    },
    advanced: {
      cookiePrefix: "genz-staff",
      useSecureCookies: env().NEXT_PUBLIC_SITE_URL.startsWith("https://"),
      ipAddress: { ipAddressHeaders: [env().CLIENT_IP_HEADER] },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const user = await db().adminUser.findUnique({ where: { id: session.userId } });
            // The same answer as a wrong password, so it reveals nothing.
            if (!user?.active)
              throw new APIError("UNAUTHORIZED", { message: "Invalid email or password" });
          },
        },
      },
    },
  });

let instance: ReturnType<typeof create> | undefined;
export const auth = () => (instance ??= create());
