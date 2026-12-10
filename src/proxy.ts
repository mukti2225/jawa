import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";

const authMiddleware = auth.middleware({
  loginUrl: "/auth/sign-in",
  publicRoutes: ["/auth/sign-in"],
});

export default function proxy(request: NextRequest, event: unknown) {
  // Exact scheduler endpoint uses Bearer CRON_SECRET instead of interactive session cookies.
  if (request.nextUrl.pathname === "/api/cron/dispatch") {
    return NextResponse.next();
  }

  return (authMiddleware as (req: NextRequest, evt: unknown) => unknown)(
    request,
    event
  );
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|icons/).*)",
  ],
};
