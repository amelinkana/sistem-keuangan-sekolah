import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try { return NextResponse.json({ setupRequired: (await prisma.user.count()) === 0 }); }
  catch (error) { return apiError(error); }
}
