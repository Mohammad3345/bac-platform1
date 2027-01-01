import { NextResponse } from "next/server";
import { loginUser, toPublicUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: string; password?: string };
    const result = await loginUser(String(body.email ?? ""), String(body.password ?? ""));
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error, field: result.field }, { status: 401 });
    }
    return NextResponse.json({
      ok: true,
      user: toPublicUser(result.user),
      redirect: result.user.role === "admin" ? "/admin" : "/dashboard",
    });
  } catch (error) {
    console.error("[login]", error);
    return NextResponse.json({ ok: false, error: "حدث خطأ غير متوقع، حاول مرة أخرى" }, { status: 500 });
  }
}
