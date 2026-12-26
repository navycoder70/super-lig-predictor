const { chromium } = require("playwright-core"),
  fs = require("fs"),
  http = require("http"),
  assert = require("node:assert/strict");
(async () => {
  const live = process.argv[2],
    server = http.createServer((req, res) => {
      const name = req.url === "/" ? "index.html" : req.url.slice(1);
      if (
        !/^[a-z]+\.(css|html|js|json)$/.test(name) ||
        !fs.existsSync("docs/" + name)
      )
        return res.writeHead(404).end();
      res.setHeader(
        "Content-Type",
        {
          css: "text/css",
          html: "text/html",
          js: "text/javascript",
          json: "application/json",
        }[name.split(".")[1]],
      );
      res.end(fs.readFileSync("docs/" + name));
    });
  if (!live) await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const b = await chromium.launch({ channel: process.env.BROWSER || "msedge" });
  try {
    const p = await b.newPage({ viewport: { width: 1360, height: 1000 } });
    p.setDefaultTimeout(16000);
    p.on("pageerror", (e) => console.log(e.message.slice(0, 500)));
    p.on("console", (e) => {
      if (e.type() === "error") console.log(e.text().slice(0, 450));
    });
    await p.goto(live || "http://127.0.0.1:" + server.address().port);
    await p.waitForSelector(".big");
    console.log(await p.innerText(".big"));
    if (!live) await p.screenshot({ path: "preview.png" });
    const { games } = require("./docs/data.json");
    const remaining = games.filter((g) => g.length === 3);
    const weeks = new Set(remaining.map((g) => g[0])).size;
    const checkCount = async (count) => {
      await p.click(".season summary");
      assert(
        (await p.innerText(".season details")).includes(
          (count * 100000).toLocaleString("tr-TR") + " maç simülasyonu",
        ),
      );
      await p.click(".season summary");
    };
    assert(
      (await p.innerText(".weeks")).includes(34 - weeks + " hafta tamamlandı"),
    );
    assert((await p.innerText(".weeks")).includes(weeks + " hafta kaldı"));
    assert(
      (await p.innerText(".season")).includes(
        "%" +
          Math.round((100 * (games.length - remaining.length)) / games.length),
      ),
    );
    await checkCount(remaining.length);
    const click = (t) => p.getByRole("button", { name: t }).first().click();
    await click("Senaryo kur");
    await p.locator(".match select").first().selectOption({ label: "3" });
    await p.locator(".match select").nth(1).selectOption({ label: "2" });
    await click("Hesapla");
    await p.waitForSelector(".note");
    await checkCount(remaining.length - 1);
    assert.match(await p.innerText(".note"), /1 sabit/);
    await click("Senaryo kur");
    await p
      .locator("label select")
      .first()
      .selectOption({ label: "Fenerbahçe" });
    await click("kalan tüm");
    await click("Hesapla");
    await p.waitForSelector(".note");
    assert.equal(await p.innerText("h1"), "Fenerbahçe");
    await click("Gerçek sonuçlara dön");
    await p.setViewportSize({ width: 360, height: 800 });
    await checkCount(remaining.length);
    for (const s of [
      "Tahminler",
      "Puan durumu",
      "Takım analizi",
      "Arşiv",
      "Model raporu",
      "Senaryo kur",
    ]) {
      await click(s);
      if (s === "Takım analizi") await p.waitForSelector("canvas");
      if (s === "Arşiv") {
        await p.locator("select").first().selectOption({ label: "2010–2011" });
        assert.equal(await p.locator(".line").count(), 306);
      }
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        s,
      );
    }
    console.log("Browser OK", live || "local");
  } finally {
    await b.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
