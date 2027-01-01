import { compare } from "bcryptjs";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { takeGoogleLinkRequest } from "@/lib/google-link";
import { GOOGLE, googleCredentials, resolveGoogleSignIn } from "@/lib/google-sign-in";
import { getPrisma } from "@/lib/prisma";
import { checkAuthAttempt, getClientIpFromHeaders } from "@/lib/auth-rate-limit";
import { isPublicRegistrationEnabled } from "@/lib/registration";

const google = googleCredentials();

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt" },
  pages: { signIn: "/sign-in", error: "/sign-in" },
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
    ...(google ? [GoogleProvider(google)] : []),
  ],
  callbacks: {
    /** Returns true, or the page to show when Google's answer does not lead to an account here. */
    async signIn({ account, profile }) {
      if (account?.provider !== GOOGLE) return true;
      let linkUserId: string | null = null;
      try {
        linkUserId = await takeGoogleLinkRequest();
        const claims = profile as { email?: string; email_verified?: boolean; name?: string } | undefined;
        const result = await resolveGoogleSignIn(getPrisma(), {
          googleId: account.providerAccountId,
          email: claims?.email ?? null,
          emailVerified: claims?.email_verified === true,
          name: claims?.name ?? null,
        }, { linkUserId, registrationOpen: isPublicRegistrationEnabled() });
        if (result.ok) return true;
        return linkUserId ? `/dashboard/settings?google=${result.reason}#sign-in` : `/sign-in?error=google-${result.reason}`;
      } catch (error) {
        console.error("Google sign-in failed.", error instanceof Error ? error.name : "UnknownError");
        return linkUserId ? "/dashboard/settings?google=failed#sign-in" : "/sign-in?error=google-failed";
      }
    },
    async jwt({ token, user, account }) {
      if (!user) return token;
      if (account?.provider !== GOOGLE) return { ...token, sub: user.id, signedInAt: Date.now() };
      const identity = await getPrisma().signInIdentity.findUniqueOrThrow({
        where: { provider_providerAccountId: { provider: GOOGLE, providerAccountId: account.providerAccountId } },
        select: { user: { select: { id: true, email: true, name: true } } },
      });
      // The session belongs to the account here, which may use another email than the Google account.
      return { sub: identity.user.id, email: identity.user.email, name: identity.user.name, signedInAt: Date.now() };
    },
    async session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;
      session.signedInAt = token.signedInAt;
      return session;
    },
  },
};
