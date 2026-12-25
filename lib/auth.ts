import { compare } from "bcryptjs";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { getPrisma } from "@/lib/prisma";
import { checkAuthAttempt, getClientIpFromHeaders } from "@/lib/auth-rate-limit";

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt" },
  pages: { signIn: "/sign-in" },
  providers: [
    CredentialsProvider({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        if (!email || !password || !process.env.DATABASE_URL) return null;
        const clientIp = getClientIpFromHeaders(request.headers);
        try {
          if (!(await checkAuthAttempt({ kind: "login", email, clientIp }))) return null;
        } catch (error) {
          console.error(
            "Credential sign-in rate limiting is unavailable.",
            error instanceof Error ? error.name : "UnknownError",
          );
          throw new Error("Authentication is temporarily unavailable.");
        }

        const user = await getPrisma().user.findUnique({
          where: { email },
          select: { id: true, email: true, name: true, passwordHash: true },
        });
        if (!user?.passwordHash || !(await compare(password, user.passwordHash))) return null;

        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.sub = user.id;
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;
      return session;
    },
  },
};
