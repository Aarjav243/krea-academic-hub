import { NextResponse } from "next/server";
import { openModuleItem } from "@/data/modules";

// Opening a module item: records the view for a student, then goes to the thing itself (or back to the list when it is locked).
export async function GET(req: Request, ctx: RouteContext<"/courses/[id]/modules/items/[item]">) {
  const { id, item } = await ctx.params;
  const found = await openModuleItem(Number(id), Number(item));
  if (!found) return new Response("Not found", { status: 404 });
  return NextResponse.redirect(new URL(found.to, req.url));
}
