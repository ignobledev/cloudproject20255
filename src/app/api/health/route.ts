import { NextResponse } from "next/server";
import { NIMBUS_CONFIG } from "@/config/nimbus.config";

export async function GET() {
  return NextResponse.json({
    roll_no: process.env.ROLL_NO || "2300320100000",
    problem: NIMBUS_CONFIG.problemNumber,
    commit:
      process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
      process.env.GIT_COMMIT_SHA?.slice(0, 7) ||
      "local-dev",
  });
}
