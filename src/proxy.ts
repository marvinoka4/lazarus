import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes the Supabase session on every request so server components
 * always see a valid, up-to-date auth cookie.
 */
export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          );
        },
      },
    }
  );

  // Do not add code between createServerClient and auth.getUser().
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Gate the app areas for signed-out visitors.
  const { pathname } = request.nextUrl;

  const redirectResponse = (url: string) => {
    const redirect = NextResponse.redirect(new URL(url, request.url));
    // Carry the refreshed session cookies onto the redirect response.
    supabaseResponse.cookies.getAll().forEach(({ name, value, ...options }) =>
      redirect.cookies.set(name, value, options)
    );
    return redirect;
  };

  if (
    !user &&
    (pathname.startsWith("/patient") ||
      pathname.startsWith("/doctor") ||
      pathname.startsWith("/consult"))
  ) {
    return redirectResponse("/auth/sign-in");
  }

  // Signed-in users skip the auth screens and land on the patient area.
  if (user && pathname.startsWith("/auth")) {
    return redirectResponse("/patient");
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    // Skip Next.js internals and static assets.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
