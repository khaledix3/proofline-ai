import { expect, test, type Page } from "@playwright/test";

const incident = {
  id: "case-one",
  run_id: "run-one",
  incident_type: "DUPLICATE_RECORDS",
  stage: "reporting",
  affected_count: 2,
  detected_at: "2026-11-28T19:50:00Z",
  evidence: { affected_order_ids: ["ORD-102", "ORD-105"] },
  source_kind: "local_demo",
};
const run = {
  id: "run-one",
  source_name: "upload: proofline-example.csv",
  status: "completed",
  started_at: incident.detected_at,
  finished_at: incident.detected_at,
  error_code: null,
  counts: {
    source_count: 5,
    accepted_count: 2,
    rejected_count: 3,
    duplicate_count: 1,
  },
};
const upload = {
  ...run,
  raw_orders: [
    { id: 1, row_number: 1, data: { order_id: "ORD-001" } },
    { id: 2, row_number: 2, data: { order_id: "ORD-002" } },
    { id: 3, row_number: 3, data: { order_id: "ORD-001" } },
    { id: 4, row_number: 4, data: { order_id: "ORD-003" } },
    { id: 5, row_number: 5, data: { order_id: "ORD-004" } },
  ],
  rejected_orders: [
    {
      raw_order_id: 3,
      reason_code: "DUPLICATE_ORDER_ID",
      duplicate_of_raw_id: 1,
    },
    {
      raw_order_id: 4,
      reason_code: "INVALID_CUSTOMER_ID",
      duplicate_of_raw_id: null,
    },
    {
      raw_order_id: 5,
      reason_code: "INVALID_QUANTITY",
      duplicate_of_raw_id: null,
    },
  ],
};

async function mockApi(page: Page) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, "");
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, json: body });
    if (path === "/health")
      return json({ status: "ok", service: "proofline-ai" });
    if (path === "/data-health/anomalies")
      return json({
        enough_history: true,
        run_count: 8,
        min_history: 5,
        items: [
          {
            run_id: "run-7",
            source_name: "upload: shop-orders-monday.csv",
            metric: "source_count",
            value: 20,
            typical: 100.5,
            direction: "lower",
          },
        ],
      });
    if (path === "/assistant/chat")
      return json({
        mode: "ai",
        reply:
          "هاي مشكلة «سجلات مكررة»: نفس الطلب انسجّل مرتين، زي لما الكاشير يمرّر نفس الغرض مرتين. هاد بيخلي المبيعات تطلع أكبر من الحقيقة. الحل: خلّي نسخة وحدة من كل طلب. بتقدر تجرّب الإصلاح بأمان من تاب «صلّحها بأمان».",
      });
    if (path === "/smart-import/preview")
      return json({
        columns: [
          "order_id",
          "customer_id",
          "quantity",
          "unit_price",
          "order_date",
        ],
        row_count: 5,
        method: "rules",
        mapping: {
          order_id: "order_id",
          customer_id: "customer_id",
          quantity: "quantity",
          unit_price: "unit_price",
          order_date: "order_date",
        },
      });
    if (path === "/smart-import/check") return json(upload);
    if (path === "/assistant/file-summary")
      return json({
        mode: "ai",
        summary:
          "ملفك فيه 5 طلبات: 2 سليمين و3 فيهم مشاكل.\n• أهم مشكلة: طلب مكرر (ORD-001)، وهاد بيكبّر المبيعات.\n• طلب بدون رقم زبون، وطلب كميته صفر.\nالخطوة الجاية: نزّل الملف النظيف، وصلّح السطور 5 و6.",
      });
    if (path === "/pipeline-runs")
      return json({ items: [run], total: 1, limit: 20, offset: 0 });
    if (path === "/incidents")
      return json({ items: [incident], limit: 20, offset: 0 });
    return json({ detail: "not mocked" }, 404);
  });
}

for (const theme of ["dark", "light"] as const) {
  for (const language of ["en", "ar"] as const) {
    test(`home renders (${theme}, ${language})`, async ({ page }, info) => {
      await page.addInitScript(
        ([t, l]) => {
          localStorage.setItem("proofline-theme", t);
          localStorage.setItem("proofline-language", l);
        },
        [theme, language],
      );
      await mockApi(page);
      await page.goto("/");
      await expect(page.locator(".intro h2")).toBeVisible();
      await expect(page.locator(".plain")).toBeVisible();
      await expect(page.locator(".incident-card").first()).toBeVisible();
      await page.screenshot({
        path: `e2e-results/shots/${info.project.name}-${theme}-${language}.jpg`,
        type: "jpeg",
        quality: 60,
        fullPage: true,
      });
    });
  }
}

test("one-click example shows results and rejected lines", async ({
  page,
}, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("proofline-language", "en"),
  );
  await mockApi(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Try with an example" }).click();
  await expect(page.locator(".try-result")).toContainText("Checked 5 orders");
  const rows = page.locator(".try-rejected tbody tr");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("Same order number appears twice");
  await page
    .locator(".try")
    .screenshot({
      path: `e2e-results/shots/${info.project.name}-upload.jpg`,
      type: "jpeg",
      quality: 60,
    });
});

for (const slug of ["runs", "audits", "health", "lab"]) {
  test(`page help on #/${slug}`, async ({ page }, info) => {
    await page.addInitScript(() =>
      localStorage.setItem("proofline-language", "ar"),
    );
    await mockApi(page);
    await page.goto(`/#/${slug}`);
    await expect(page.locator(".page-help")).toBeVisible();
    await page.screenshot({
      path: `e2e-results/shots/${info.project.name}-page-${slug}.jpg`,
      type: "jpeg",
      quality: 60,
    });
  });
}

test("help chat answers about the open problem", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("proofline-language", "ar"),
  );
  await mockApi(page);
  await page.goto("/");
  await page.getByRole("button", { name: "ساعدني" }).click();
  await page.screenshot({
    path: `e2e-results/shots/${info.project.name}-chat-open.jpg`,
    type: "jpeg",
    quality: 60,
  });
  await page
    .getByRole("button", { name: "اشرحلي المشكلة المفتوحة ببساطة" })
    .click();
  await expect(
    page.locator(".assistant-msg.from-assistant").last(),
  ).toContainText("سجلات مكررة");
  await page.screenshot({
    path: `e2e-results/shots/${info.project.name}-chat-answer.jpg`,
    type: "jpeg",
    quality: 60,
  });
});

test("any file: columns are read and can be corrected, then clean file is offered", async ({
  page,
}, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("proofline-language", "ar"),
  );
  await mockApi(page);
  await page.route("**/api/smart-import/preview", (route) =>
    route.fulfill({
      json: {
        columns: [
          "رقم الطلب",
          "اسم الزبون",
          "العدد",
          "سعر الحبة",
          "يوم الطلب",
          "ملاحظات",
        ],
        row_count: 120,
        method: "ai",
        mapping: {
          order_id: "رقم الطلب",
          customer_id: "اسم الزبون",
          quantity: "العدد",
          unit_price: "سعر الحبة",
          order_date: "يوم الطلب",
        },
      },
    }),
  );
  await page.goto("/");
  await page
    .locator('input[type="file"]')
    .setInputFiles({
      name: "طلبات-المحل.xlsx",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("PK fake"),
    });
  await expect(page.locator(".try-mapping")).toContainText("الذكاء الاصطناعي");
  await page
    .locator(".try")
    .screenshot({
      path: `e2e-results/shots/${info.project.name}-smart-mapping.jpg`,
      type: "jpeg",
      quality: 60,
    });
  await page.getByRole("button", { name: "افحص بياناتي" }).click();
  await expect(
    page.getByRole("button", { name: /نزّل الملف النظيف/ }),
  ).toBeVisible();
  await page
    .locator(".try")
    .screenshot({
      path: `e2e-results/shots/${info.project.name}-smart-result.jpg`,
      type: "jpeg",
      quality: 60,
    });
});
