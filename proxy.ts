import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  const user = process.env.APP_USER;
  const password = process.env.APP_PASSWORD;
  if (!user || !password)
    return new NextResponse("APP_USER and APP_PASSWORD must be configured", {
      status: 503,
    });
  const auth = request.headers.get("authorization");
  const expected = `Basic ${btoa(`${user}:${password}`)}`;
  if (auth !== expected) {
    return new NextResponse("Login required", {
      status: 401,
      headers: {
        "WWW-Authenticate": 'Basic realm="Modulos Visibility Tracker"',
      },
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/ingest).*)"],
};
