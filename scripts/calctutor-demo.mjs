/**
 * Records CalcTutor demos against a running dev stack seeded by
 * `calctutor/seed.sh`: a made-up student's work is put on the board (typed
 * items through the board's own operations, handwriting with the mouse),
 * then the student asks CalcTutor, and the page is filmed and photographed.
 *
 *   node media-scripts/calctutor-demo.mjs chain-rule  OUT=/tmp/shots
 *   node media-scripts/calctutor-demo.mjs riemann
 *   node media-scripts/calctutor-demo.mjs sketch
 *
 * Every person is invented (`*@example.edu`). Needs a model key in
 * wsfs-aitutor/backend/.env; uses wsfs-aitutor's e2e helpers and Chromium.
 */
import fs from "node:fs";
import { launch, APP } from "../wsfs-aitutor/e2e/browser/agent.mjs";

const scenario = process.argv[2] ?? "chain-rule";
const OUT = process.env.OUT ?? "/tmp/calctutor-media";
const VIEW = { width: 1500, height: 940 };
fs.mkdirSync(`${OUT}/video`, { recursive: true });

const SCENARIOS = {
  "chain-rule": {
    activity: "calc-chain-rule",
    email: process.env.EMAIL ?? "calc.student1@example.edu",
    items: [
      {
        kind: "steps",
        x: 40,
        y: 40,
        steps: [
          { latex: "3(x^2+1)^2\\cdot 2x", why: "chain rule" },
          { latex: "6x(x^2+1)^2", why: "simplify" },
          { latex: "6x(x^4+1)", why: "expand" },
          { latex: "6x^5+6x", why: "distribute" },
        ],
      },
      { kind: "math", x: 520, y: 50, latex: "f'(1)=12" },
      { kind: "math", x: 520, y: 130, latex: "y-8=12(x-1)" },
    ],
    ink: { kind: "underline", x: 515, y: 195, w: 250 },
    questions: [
      "When I graph my tangent line it doesn't touch the curve at x = 1. Where did I go wrong?",
      "Can you show me on a graph?",
    ],
  },
  riemann: {
    activity: "calc-riemann-sums",
    email: process.env.EMAIL ?? "calc.student1@example.edu",
    items: [
      {
        kind: "steps",
        x: 40,
        y: 40,
        steps: [
          { latex: "\\frac{1}{2}\\left(0^2+0.5^2+1^2+1.5^2\\right)", why: "left endpoints" },
          { latex: "\\frac{1}{2}\\cdot 3.5", why: "add" },
          { latex: "1.75", why: "multiply" },
        ],
      },
      {
        kind: "steps",
        x: 520,
        y: 40,
        steps: [
          { latex: "\\frac{1}{2}\\left(0.5^2+1^2+1.5^2+2^2\\right)", why: "right endpoints" },
          { latex: "\\frac{1}{2}\\cdot 7.5", why: "add" },
          { latex: "3.75", why: "multiply" },
        ],
      },
    ],
    questions: [
      "I got L4 = 1.75 and R4 = 3.75. What happens as the number of rectangles grows? Can you show me, with a graph of the rectangles and the numbers?",
    ],
  },
  sketch: {
    activity: "calc-sketching-derivatives",
    email: process.env.EMAIL ?? "calc.student1@example.edu",
    items: [
      {
        kind: "desmos",
        x: 40,
        y: 30,
        w: 520,
        h: 300,
        title: "f(x) = x^3 - 3x",
        expressions: [{ id: "f", latex: "f(x)=x^3-3x" }],
        viewport: { xmin: -3, xmax: 3, ymin: -4, ymax: 4 },
      },
      { kind: "text", x: 40, y: 350, text: "my sketch of f'(x):" },
    ],
    ink: { kind: "parabola", x: 60, y: 400, w: 480, h: 230 },
    questions: ["Here's my hand sketch of f' under the graph of f. Is it right?"],
  },
};

const s = SCENARIOS[scenario];
if (!s) throw new Error(`no scenario ${scenario}: one of ${Object.keys(SCENARIOS)}`);

const browser = await launch({ args: ["--force-device-scale-factor=1"] });
const context = await browser.newContext({
  viewport: VIEW,
  ignoreHTTPSErrors: true,
  recordVideo: { dir: `${OUT}/video`, size: VIEW },
});
const page = await context.newPage();
const route = encodeURIComponent(`/app/?activity=${s.activity}`);
await page.goto(`${APP}/backend/dev/session?email=${encodeURIComponent(s.email)}&route=${route}`, {
  waitUntil: "domcontentloaded",
  timeout: 90_000,
});
await page.locator(".tl-canvas").first().waitFor({ timeout: 120_000 });
await page.waitForTimeout(3000);
// Fold the problem statement away so the board has its room (it is one
// click to open again), and close tldraw's style panel.
await page.locator("button", { hasText: /the problem/i }).first().click({ timeout: 3000 }).catch(() => {});
await page.waitForTimeout(800);
await page.keyboard.press("Escape");

// The board the tutor's tools act on, reached the same way: its registry.
const added = await page.evaluate(async (items) => {
  const { boards } = await import("/src/lib/editors/whiteboard/registry.svelte.ts");
  const board = boards.current;
  if (!board) throw new Error("no board open");
  const made = [];
  for (const item of items) {
    made.push(...(await board.add([item], "student")));
    await new Promise((r) => setTimeout(r, 900));
  }
  return made;
}, s.items);
console.log("added", added.map((a) => `${a.kind}@${Math.round(a.x)},${Math.round(a.y)}`).join(" "));
await page.waitForTimeout(1500);

// Handwriting, with the pen, in page coordinates of the board's canvas.
if (s.ink) {
  const canvas = await page.locator(".tl-canvas").first().boundingBox();
  const at = (x, y) => [canvas.x + x, canvas.y + y];
  // Deselect, then pick the pen from the toolbar (a selected text shape
  // would take the "d" key as typing).
  await page.keyboard.press("Escape");
  await page.mouse.click(canvas.x + canvas.width - 80, canvas.y + canvas.height - 140);
  await page.locator('[data-testid="tools.draw"]').first().click();
  const stroke = async (points) => {
    await page.mouse.move(...at(...points[0]));
    await page.mouse.down();
    for (const p of points.slice(1)) await page.mouse.move(...at(...p), { steps: 2 });
    await page.mouse.up();
  };
  const { kind, x, y, w, h } = s.ink;
  if (kind === "underline") {
    const pts = [];
    for (let i = 0; i <= 30; i++) pts.push([x + (w * i) / 30, y + Math.sin(i / 3) * 2]);
    await stroke(pts);
    await stroke(pts.map(([px, py]) => [px, py + 8]));
    // A question mark beside it.
    await stroke([[x + w + 20, y - 40], [x + w + 30, y - 52], [x + w + 46, y - 50], [x + w + 50, y - 36], [x + w + 38, y - 24], [x + w + 34, y - 10]]);
    await stroke([[x + w + 34, y + 4], [x + w + 35, y + 7]]);
  } else if (kind === "parabola") {
    // Axes, then f'(x) = 3x^2 - 3 roughly: zeros at x = ±1 (of ±3 across w).
    await stroke([[x, y + h * 0.62], [x + w, y + h * 0.62]]);
    await stroke([[x + w / 2, y], [x + w / 2, y + h]]);
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const u = -2.1 + (4.2 * i) / 40; // f' domain shown
      const v = 3 * u * u - 3; // -3 .. 10
      pts.push([x + w / 2 + (u / 3) * (w / 2) + Math.sin(i) * 1.5, y + h * 0.62 - v * (h * 0.06)]);
    }
    await stroke(pts);
  }
  await page.keyboard.press("v");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1200);
}

await page.screenshot({ path: `${OUT}/${scenario}-1-work.png` });

// Let CalcTutor change the board without asking, so its hints and graphs
// land on the board at once ("Asks first" -> "Edits on").
const consent = page.getByText("Asks first").first();
if (await consent.isVisible().catch(() => false)) await consent.click();
await page.waitForTimeout(600);

const panel = page.locator('section[data-region="assistant"]');
for (const [i, question] of s.questions.entries()) {
  const box = panel.locator("textarea").first();
  await box.click();
  await page.keyboard.type(question, { delay: 12 });
  const submit = panel.getByRole("button", { name: "Submit" });
  await submit.click();
  const deadline = Date.now() + 240_000;
  let last = -1;
  const before = (await panel.innerText()).length;
  while (Date.now() < deadline) {
    await page.waitForTimeout(2000);
    const text = await panel.innerText();
    const ready = await submit.isVisible().catch(() => false);
    if (ready && text.length > before + 40 && text.length === last) break;
    last = text.length;
  }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${scenario}-${i + 2}-answer.png` });
  const text = await panel.innerText();
  console.log(`--- answer ${i + 1} ---\n${text.slice(text.lastIndexOf(question.slice(0, 30))).slice(0, 1800)}`);
}

// Zoom the board to fit everything for a last look.
{
  const c = await page.locator(".tl-canvas").first().boundingBox();
  await page.mouse.click(c.x + c.width - 60, c.y + c.height - 120);
}
await page.keyboard.press("Shift+1");
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/${scenario}-9-final.png` });
const video = page.video();
await context.close();
const saved = await video.path();
fs.renameSync(saved, `${OUT}/video/${scenario}.webm`);
console.log("video", `${OUT}/video/${scenario}.webm`);
await browser.close();
