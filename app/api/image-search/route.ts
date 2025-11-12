import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const key = process.env.GOOGLE_API_KEY;
  const cx  = process.env.GOOGLE_CSE_CX;
  const q   = req.nextUrl.searchParams.get("q")?.trim();
  const debug = req.nextUrl.searchParams.get("debug") === "1";
  const safeParam = req.nextUrl.searchParams.get("safe") ?? "active"; // try "off" later

  if (!q)   return NextResponse.json({ error: "Missing q" }, { status: 400 });
  if (!key) return NextResponse.json({ error: "Missing GOOGLE_API_KEY" }, { status: 500 });
  if (!cx)  return NextResponse.json({ error: "Missing GOOGLE_CSE_CX" }, { status: 500 });

  try {
    const url = new URL("https://www.googleapis.com/customsearch/v1");
    url.searchParams.set("key", key);
    url.searchParams.set("cx", cx);
    url.searchParams.set("q", q);
    url.searchParams.set("searchType", "image");
    url.searchParams.set("num", "5");             // try a few
    url.searchParams.set("safe", safeParam);      // "active" | "off"
    // Optional: url.searchParams.set("imgSize", "large");

    const r = await fetch(url.toString());
    const data = await r.json().catch(() => ({} as any));

    if (!r.ok) {
      console.error("[image-search] http error", r.status, data?.error || data);
      return NextResponse.json(
        { url: null, error: data?.error?.message || `HTTP ${r.status}` },
        { status: 200 } // keep 200 so client code path stays the same
      );
    }

    const items = Array.isArray((data as any)?.items) ? (data as any).items : [];
    const candidates: string[] = [];

    for (const item of items) {
      if (item?.link) candidates.push(item.link);
      if (item?.image?.thumbnailLink) candidates.push(item.image.thumbnailLink);
      if (item?.pagemap?.cse_image?.[0]?.src) candidates.push(item.pagemap.cse_image[0].src);
      if (item?.pagemap?.cse_thumbnail?.[0]?.src) candidates.push(item.pagemap.cse_thumbnail[0].src);
    }

    const first = candidates.find(Boolean) ?? null;

    if (!first) {
      console.warn("[image-search] No image found for:", q, "items:", items.length);
    }

    if (debug) {
      return NextResponse.json({
        url: first,
        itemsCount: items.length,
        sampleItem: items[0] ?? null,
      }, { status: 200 });
    }

    return NextResponse.json({ url: first }, { status: 200 });
  } catch (e: any) {
    console.error("[image-search] exception", e);
    return NextResponse.json({ url: null, error: e?.message || "exception" }, { status: 200 });
  }
}
