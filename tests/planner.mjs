import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";

const origin = process.env.LAKBAY_TEST_ORIGIN || "http://127.0.0.1:5173";
const execPath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
const browser = execPath
  ? await chromium.launch({ executablePath: execPath, headless: true })
  : await chromium
      .launch({ channel: "chrome", headless: true })
      .catch(() => chromium.launch({ headless: true }));
await mkdir("work/manual-planner", { recursive: true });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
      acceptDownloads: true,
    });
    const errors = [],
      requests = [];
    let providerFails = false;
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/account/session", (route) =>
      route.fulfill({ json: { enabled: false, user: null } }),
    );
    await page.route("**/api/generate", async (route) => {
      const body = route.request().postDataJSON();
      requests.push(body);
      if (body.action === "rank-stops") {
        return route.fulfill(
          providerFails
            ? { status: 503, json: { error: "Fixture unavailable" } }
            : { json: { ids: body.ids, assisted: true } },
        );
      }
      const response = await route.fetch();
      return route.fulfill({ response });
    });

    async function addCustom(kindLabel, name, time = "", duration = "", cost = "") {
      await page
        .getByRole("button", { name: kindLabel, exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Activity name").fill(name);
      if (time) await dialog.getByLabel("Start time (optional)").fill(time);
      if (duration)
        await dialog.getByLabel("Visit length in minutes").fill(duration);
      if (cost) await dialog.getByLabel("Group cost (₱)").fill(cost);
      await dialog.getByRole("button", { name: "Save activity" }).click();
    }

    async function addFreeBlock(start, end) {
      await page.getByRole("button", { name: "Free time", exact: true }).click();
      const modal = page.getByRole("dialog");
      await modal.getByLabel("Start time").fill(start);
      await modal.getByLabel("End time").fill(end);
      await modal.getByRole("button", { name: "Save free time" }).click();
    }

    const dayTab = (n) =>
      page
        .getByRole("tablist", { name: "Itinerary days" })
        .getByRole("tab")
        .nth(n);

    // 1. Validation, live route preview, multi-base connection day, and Discover incoming link.
    await page.goto(origin + "/planner");
    const steps = page.getByRole("navigation", { name: "Trip planning steps" });
    await expect(steps.getByRole("button")).toHaveCount(3);
    await expect(
      page.getByRole("button", { name: "El Nido", exact: true }),
    ).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: "Plan my days" }).click();
    await expect(
      page.locator(".planner-paper").getByRole("alert"),
    ).toContainText("Choose at least one place to stay.");

    await page.getByRole("button", { name: "El Nido", exact: true }).click();
    await page.getByLabel("Number of days").fill("5");
    await expect(
      page.getByLabel("Trip day layout preview").locator("li"),
    ).toHaveCount(5);

    await page.getByRole("button", { name: "Plan my days" }).click();
    const tripPlaces = page.getByRole("region", {
      name: "Places for this day",
    });
    await expect(
      tripPlaces.getByRole("heading", { name: "Places in El Nido" }),
    ).toBeVisible();
    const directory = await (
      await page.request.get(origin + "/data/lakbay-locations.json")
    ).json();
    const count = (base) =>
      directory.filter((place) => place.itinerary_base_slug === base).length;
    await expect(tripPlaces.getByRole("status")).toHaveText(
      `${count("el-nido")} places`,
    );
    await tripPlaces.getByRole("searchbox").fill("Plaza Cuartel");
    await expect(tripPlaces.getByRole("status")).toHaveText(
      "No places found in El Nido.",
    );
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(tripPlaces.getByRole("status")).toHaveText(
      `${count("el-nido")} places`,
    );

    await steps.getByRole("button", { name: "The basics" }).click();
    await page
      .getByRole("button", { name: "Puerto Princesa", exact: true })
      .click();
    await page.getByRole("button", { name: "Plan my days" }).click();
    await dayTab(2).click();
    await expect(
      page.getByText(/This day is set aside for travel/),
    ).toBeVisible();
    await expect(tripPlaces).toHaveCount(0);
    await dayTab(3).click();
    await expect(tripPlaces.getByRole("status")).toHaveText(
      `${count("puerto-princesa")} places`,
    );
    await page.reload();
    await expect(dayTab(3)).toHaveAttribute("aria-selected", "true");
    await expect(
      tripPlaces.getByRole("heading", {
        name: "Places in Puerto Princesa",
      }),
    ).toBeVisible();

    await dayTab(0).click();
    await page.goto(origin + "/planner?place=puerto-princesa-plaza-cuartel");
    const visitDay = page
      .getByRole("dialog")
      .getByRole("combobox", { name: "Day for this visit" });
    await expect(visitDay.locator("option")).toHaveCount(2);
    await expect(visitDay).toHaveValue("3");
    await page.keyboard.press("Escape");

    // Resume legacy step > 1 directly on Review & save.
    await page.evaluate(() => {
      const key = "lakbay:manual-planner";
      const saved = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(
        key,
        JSON.stringify({ ...saved, step: 4, group: "All destinations" }),
      );
    });
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Review & save", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".manual-review li")).toHaveCount(5);

    await page.evaluate(() => {
      localStorage.removeItem("lakbay:draft");
      localStorage.removeItem("lakbay:manual-planner");
    });

    // 2. Manual planning with 1-click add, quick custom items, map tab, undo, and date shortening.
    await page.goto(origin + "/planner?destinations=baguio&days=5");
    await expect(page.getByLabel("Number of days")).toHaveValue("5");
    await page.getByLabel("Start date").fill("2026-12-10");
    await page.getByRole("button", { name: "Plan my days" }).click();
    await expect(
      page.getByRole("tablist", { name: "Itinerary days" }).getByRole("tab"),
    ).toHaveCount(5);

    const catalog = page.locator(".manual-catalog");
    const search = catalog.getByRole("searchbox", { name: "Search places" });
    await search.fill("Burnham Park");
    await catalog.getByRole("button", { name: "Add to Day 1" }).first().click();
    await expect(page.locator(".manual-items")).toContainText("Burnham Park");
    await expect(page.locator(".manual-status-bar")).toContainText(
      "Added Burnham Park",
    );

    // Check Day map tab renders cleanly without errors.
    await page.getByRole("tab", { name: /Day map/ }).click();
    await expect(page.getByLabel("Interactive destination map")).toBeVisible();
    await page.getByRole("tab", { name: /Browse places/ }).click();

    await dayTab(1).click();
    await addCustom("Booking", "Dinner booking", "18:00", "90", "800");
    await expect(page.locator(".manual-items")).toContainText("Fixed");

    await dayTab(2).click();
    await addCustom("Meal", "Lunch with friends", "", "60", "500");

    await dayTab(3).click();
    await addCustom("Custom activity", "Hotel rest");

    await dayTab(4).click();
    await addCustom("Custom activity", "Checkout", "10:00", "30", "0");

    // Shortening trip keeps displaced day visible so user can move Checkout.
    await steps.getByRole("button", { name: "The basics" }).click();
    await page.getByLabel("Number of days").fill("4");
    await page.getByRole("button", { name: "Plan my days" }).click();
    await expect(page.locator(".manual-items")).toContainText("Checkout");
    await expect(
      page.getByText(/This day is outside your trip dates/),
    ).toBeVisible();
    await page.getByLabel("Move Checkout to day").selectOption("3");

    await steps.getByRole("button", { name: "The basics" }).click();
    await page.getByLabel("Number of days").fill("5");
    await page.getByRole("button", { name: "Plan my days" }).click();
    await dayTab(4).click();
    await addCustom("Custom activity", "Departure");

    // Test 1-click AI Assist on Day 1 + protected free time + undo + failure fallback.
    await dayTab(0).click();
    await addFreeBlock("13:00", "14:00");
    await page.getByRole("button", { name: "AI Assist", exact: true }).click();
    const assist = page.getByRole("region", { name: "AI Assist for Day 1" });
    await expect(
      assist.getByRole("button", { name: "Add to Day 1" }).first(),
    ).toBeVisible();
    await assist.getByRole("button", { name: "Add to Day 1" }).first().click();
    await expect(page.locator(".manual-items li")).toHaveCount(2);
    await assist.getByRole("button", { name: "Undo last addition" }).click();
    await expect(page.locator(".manual-items li")).toHaveCount(1);

    providerFails = true;
    await assist.getByRole("button", { name: "Food & cafés" }).click();
    await expect(assist).toContainText(/AI ranking was unavailable/);
    providerFails = false;
    await assist.getByRole("button", { name: "Close AI Assist" }).click();

    await page.screenshot({
      path: `work/manual-planner/itinerary-${width}.png`,
    });

    // Save & verify exported JSON.
    await page.getByRole("button", { name: "Review trip" }).click();
    await page.getByLabel("Trip name").fill("Baguio family escape");
    await page.getByRole("button", { name: "Save my itinerary" }).click();
    await expect(
      page.getByRole("heading", { name: "Baguio family escape", exact: true }),
    ).toBeVisible();

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export backup" }).click();
    const backup = JSON.parse(
      await readFile(await (await download).path(), "utf8"),
    );
    assert.equal(backup.mode, "manual");
    assert.deepEqual(
      backup.days.map((day) => day.activities.map((a) => a.name)),
      [
        ["Burnham Park"],
        ["Dinner booking"],
        ["Lunch with friends"],
        ["Hotel rest", "Checkout"],
        ["Departure"],
      ],
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );

    // 3. Test "Draft plan with AI" flow from Step 1 (confirm replace -> editable itinerary -> save).
    await page.goto(origin + "/planner");
    await steps.getByRole("button", { name: "The basics" }).click();
    await page.getByRole("button", { name: "Draft plan with AI" }).click();
    await page
      .getByRole("dialog", {
        name: "Replace your current stops with an AI draft?",
      })
      .getByRole("button", { name: "Generate new draft" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Your itinerary", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".manual-items li").first()).toBeVisible();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );

    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(
    "Revamped planner passed at desktop/mobile: route preview, AI draft flow, visual day tabs, 1-click catalog add, day map, AI Assist, undo, failure fallback, and export.",
  );
} finally {
  await browser.close();
}
