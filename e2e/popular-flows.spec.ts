import { expect, test } from "@playwright/test";

test.describe("Popular Moviepedia flows", () => {
  test("home page shows discovery rails and title links", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Moviepedia/);
    await expect(page.getByRole("link", { name: "MOVIEPEDIA" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "This Week Radar" })).toBeVisible();
    await expect(page.locator('a[href^="/title/"]').first()).toBeVisible();
  });

  test("header search suggests titles and opens a detail page", async ({ page }) => {
    await page.goto("/");
    const search = page.getByPlaceholder("Search movies...");
    await search.fill("batman");
    const suggestion = page.locator("header button").filter({ hasText: /batman/i }).first();
    await expect(suggestion).toBeVisible({ timeout: 15_000 });
    await suggestion.click();
    await expect(page).toHaveURL(/\/title\/(movie|tv)\/\d+/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("browse search returns Batman results", async ({ page }) => {
    await page.goto("/browse?type=movie");
    await expect(page.getByRole("heading", { name: "Browse Movies" })).toBeVisible();
    await page.getByPlaceholder("Search movies or series").fill("batman");
    await expect(page.getByText('Search results for "batman"')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('a[href^="/title/"]').first()).toBeVisible();
  });

  test("browse discover modes switch movies, series, and kids", async ({ page }) => {
    await page.goto("/browse?type=movie");
    await page.getByRole("button", { name: "Discover Series" }).click();
    await expect(page.getByRole("heading", { name: "Browse Series" })).toBeVisible();
    await expect(page.locator('a[href^="/title/"]').first()).toBeVisible({ timeout: 15_000 });

    await page.getByRole("button", { name: "Discover Kids" }).click();
    await expect(page.getByRole("heading", { name: "Browse Kids" })).toBeVisible();
    await expect(page.locator('a[href^="/title/"]').first()).toBeVisible({ timeout: 15_000 });

    await page.getByRole("button", { name: "Discover Movies" }).click();
    await expect(page.getByRole("heading", { name: "Browse Movies" })).toBeVisible();
    await expect(page.locator('a[href^="/title/"]').first()).toBeVisible({ timeout: 15_000 });
  });

  test("opening a browse result shows title details", async ({ page }) => {
    await page.goto("/browse?type=movie");
    const firstTitle = page.locator('a[href^="/title/"]').first();
    await expect(firstTitle).toBeVisible({ timeout: 15_000 });
    await firstTitle.click();
    await expect(page).toHaveURL(/\/title\/(movie|tv)\/\d+/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Top Cast" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Play trailer" })).toBeVisible();
  });

  test("Movies, Series, and Kids nav routes land on browse", async ({ page }) => {
    await page.goto("/movies");
    await expect(page).toHaveURL(/\/browse\?type=movie/);
    await page.goto("/series");
    await expect(page).toHaveURL(/\/browse\?type=tv/);
    await page.goto("/kids");
    await expect(page).toHaveURL(/\/browse\?type=kids/);
  });

  test("sign-in page offers TMDB connect and defers Google SSO", async ({ page }) => {
    await page.goto("/auth/sign-in");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await page.getByRole("button", { name: "Continue with Google" }).click();
    await expect(page.getByText("Google SSO is coming soon in Phase 2.")).toBeVisible();
  });

  test("library asks the visitor to connect TMDB first", async ({ page }) => {
    await page.goto("/library");
    await expect(page.getByRole("heading", { name: "My Library" })).toBeVisible();
    await expect(page.getByText("Connect TMDB from Sign in first, then reload this library.")).toBeVisible();
  });
});
