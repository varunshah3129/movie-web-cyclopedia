import { expect, test } from "@playwright/test";

test.describe("TMDB page cache", () => {
  test("home page is served from the hourly cache", async ({ request }) => {
    const first = await request.get("/");
    expect(first.ok()).toBeTruthy();
    expect(first.headers()["cache-control"]).toContain("s-maxage=3600");

    const second = await request.get("/");
    expect(second.ok()).toBeTruthy();
    expect(second.headers()["x-nextjs-cache"]).toBe("HIT");
  });

  test("title pages become cache hits after the first visit", async ({ page, request }) => {
    await page.goto("/browse?type=movie");
    const href = await page.locator('a[href^="/title/"]').first().getAttribute("href");
    expect(href).toBeTruthy();

    const first = await request.get(href!);
    expect(first.ok()).toBeTruthy();
    expect(first.headers()["cache-control"]).toContain("s-maxage=3600");

    const second = await request.get(href!);
    expect(second.ok()).toBeTruthy();
    expect(second.headers()["x-nextjs-cache"]).toBe("HIT");
  });
});
