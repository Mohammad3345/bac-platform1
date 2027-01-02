import { NextResponse } from "next/server";
import { isAdminUser, registerUser, toPublicUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      email?: string;
      password?: string;
      track?: string;
    };

    const result = await registerUser({
      name: String(body.name ?? ""),
      email: String(body.email ?? ""),
      password: String(body.password ?? ""),
      track: String(body.track ?? ""),
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error, field: result.field },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      user: toPublicUser(result.user),
      redirect: isAdminUser(result.user) ? "/admin" : "/dashboard",
    });
  } catch (error) {
    console.error("[register]", error);
    return NextResponse.json({ ok: false, error: "حدث خطأ غير متوقع، حاول مرة أخرى" }, { status: 500 });
  }
}
