import NextAuth, { type DefaultSession } from "next-auth";
import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import { getUserById, upsertOAuthUser } from "./lib/repository";
import type { UserRole } from "./lib/types";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      handle: string;
      provider: string;
      role: UserRole;
    } & DefaultSession["user"];
  }
}

export interface AuthProviderStatus {
  github: boolean;
  demo: boolean;
}

export function getAuthProviderStatus(): AuthProviderStatus {
  const github = Boolean(
    process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET,
  );
  const demo =
    process.env.ENABLE_DEMO_AUTH === "true" ||
    (process.env.NODE_ENV !== "production" && !github);

  return { github, demo };
}

function buildProviders(): Provider[] {
  const status = getAuthProviderStatus();
  const providers: Provider[] = [];

  if (status.github) {
    providers.push(
      GitHub({
        clientId: process.env.AUTH_GITHUB_ID!,
        clientSecret: process.env.AUTH_GITHUB_SECRET!,
      }),
    );
  }

  if (status.demo) {
    providers.push(
      Credentials({
        id: "demo",
        name: "Preview Handle",
        credentials: {
          handle: { label: "Handle", type: "text" },
          name: { label: "Display Name", type: "text" },
        },
        async authorize(credentials) {
          const rawHandle = String(credentials?.handle ?? "").trim();
          const rawName = String(credentials?.name ?? "").trim();
          const cleaned = rawHandle.replace(/^@+/, "").slice(0, 24);
          if (cleaned.length < 2) return null;
          return {
            id: `demo:${cleaned.toLowerCase()}`,
            name: rawName || cleaned,
            email: `${cleaned.toLowerCase()}@preview.local`,
            image: `https://api.dicebear.com/9.x/glass/svg?seed=${encodeURIComponent(cleaned.toLowerCase())}`,
          };
        },
      }),
    );
  }

  return providers;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET || "vibedrop-local-fallback-secret",
  trustHost: true,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/signin",
  },
  providers: buildProviders(),
  callbacks: {
    async jwt({ token, user, account, profile }) {
      if (account && user) {
        const provider = account.provider;
        const providerAccountId = account.providerAccountId || user.id || "unknown";
        const preferredHandle =
          provider === "github" && profile && "login" in profile
            ? String(profile.login)
            : provider === "demo"
              ? providerAccountId.replace(/^demo:/, "")
              : null;

        const dbUser = await upsertOAuthUser({
          provider,
          providerAccountId,
          name: user.name || preferredHandle || "Vibe Coder",
          email: user.email ?? null,
          avatarUrl: user.image ?? null,
          preferredHandle,
        });

        token.appUserId = dbUser.id;
        token.handle = dbUser.handle;
        token.provider = dbUser.provider;
        token.role = dbUser.role;
        token.picture = dbUser.avatarUrl;
        token.name = dbUser.name;
      } else if (typeof token.appUserId === "string") {
        const currentUser = await getUserById(token.appUserId);
        if (currentUser) {
          token.role = currentUser.role;
          token.handle = currentUser.handle;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.appUserId ?? token.sub ?? "");
        session.user.handle = String(token.handle ?? "vibecoder");
        session.user.provider = String(token.provider ?? "github");
        session.user.role = token.role === "admin" ? "admin" : "user";
        if (typeof token.picture === "string") {
          session.user.image = token.picture;
        }
      }
      return session;
    },
  },
});
