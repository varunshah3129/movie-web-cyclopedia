import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/auth";

const nextAuthSecret = process.env.NEXTAUTH_SECRET;
const handler = nextAuthSecret ? NextAuth(authOptions) : null;

function inert() {
  return NextResponse.json({ error: "Request failed" }, { status: 404 });
}

export const GET = handler ?? inert;
export const POST = handler ?? inert;
