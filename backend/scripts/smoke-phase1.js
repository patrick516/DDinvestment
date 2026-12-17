// Phase 1 + 2 end-to-end smoke test: batches, FIFO selling, stock take,
// purchases report, stock value, and selling by shots (open pool, bottle
// opening, exact shot costs), all over real HTTP against a throwaway
// database. The real database is never touched.
//
// Run it with:  npm run smoke   (from the backend folder)
const { spawn, execFileSync } = require("node:child_process");
const path = require("node:path");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const DB = "mongodb://127.0.0.1:27017/dk-liquior-smoke";
const PORT = 5099;
const BASE = `http://127.0.0.1:${PORT}/api`;
const ROOT = path.join(__dirname, "..");

const api = async (route, { method = "GET", token, body } = {}) => {
  const res = await fetch(BASE + route, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ...json };
};

const ok = (label) => console.log(`  ok  ${label}`);

const waitUntilHealthy = async () => {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/health`);
      if (res.ok) return;
    } catch {
      // server not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Server did not start");
};

const run = async () => {
  const server = spawn("node", ["server.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      MONGODB_URI: DB,
      PORT: String(PORT),
      JWT_SECRET: "smoke-test-secret",
      CORS_ORIGINS: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", () => {});
  server.stderr.on("data", (d) => process.stderr.write(d));

  try {
    await waitUntilHealthy();
    console.log("Server is up on the smoke database.");

    // --- owner account ---------------------------------------------------
    const setup = await api("/auth/setup", {
      method: "POST",
      body: {
        firstName: "Test",
        lastName: "Owner",
        email: "owner@smoke.test",
        password: "password1",
      },
    });
    assert.equal(setup.status, 201, "owner setup");
    const token = setup.token;
    ok("owner account created");

    // --- opening stock: 10 bottles at 30,000 ----------------------------
    const p1 = await api("/products", {
      method: "POST",
      token,
      body: {
        name: "Old Whisky",
        category: "Spirits",
        costPrice: 30000,
        sellingPrice: 40000,
        quantity: 10,
      },
    });
    assert.equal(p1.status, 201, `product created: ${JSON.stringify(p1)}`);
    const whisky = p1.data;
    assert.equal(whisky.currentStock, 10);
    ok("opening stock 10 pcs recorded");

    // --- sell 7, all from the opening batch -----------------------------
    const s1 = await api("/sales", {
      method: "POST",
      token,
      body: { items: [{ productId: whisky._id, quantity: 7 }] },
    });
    assert.equal(s1.status, 201, "first sale");
    assert.equal(s1.data[0].profit, 7 * (40000 - 30000), "profit of first 7");
    ok("sold 7 at the opening cost (profit MK 70,000)");

    // --- top up: 5 bottles at 33,000 ------------------------------------
    const in1 = await api("/stock-in", {
      method: "POST",
      token,
      body: { productId: whisky._id, quantity: 5, costPerBottle: 33000 },
    });
    assert.equal(in1.status, 201, "stock in");
    assert.equal(in1.data.currentStock, 8, "8 bottles after top up");
    ok("top-up 5 pcs at MK 33,000, stock now 8");

    // --- the shelf still knows both costs --------------------------------
    const list = await api("/products", { token });
    const row = list.data.find((p) => p._id === whisky._id);
    assert.equal(row.costPrice, 33000, "last cost follows the newest delivery");
    assert.equal(row.stockCost, 3 * 30000 + 5 * 33000, "stock valued by batch");
    ok("stock cost is 3x30,000 + 5x33,000 = MK 255,000");

    // --- sell 4: 3 from the old batch, 1 from the new -------------------
    const s2 = await api("/sales", {
      method: "POST",
      token,
      body: { items: [{ productId: whisky._id, quantity: 4 }] },
    });
    assert.equal(s2.status, 201, "second sale");
    const line = s2.data[0];
    assert.equal(line.costPrice, (3 * 30000 + 33000) / 4, "exact average cost");
    assert.equal(line.profit, 4 * 40000 - (3 * 30000 + 33000), "exact profit");
    assert.equal(line.allocations.length, 2, "two batches on one sale");
    assert.equal(line.allocations[0].quantity, 3);
    assert.equal(line.allocations[0].unitCost, 30000);
    assert.equal(line.allocations[1].quantity, 1);
    assert.equal(line.allocations[1].unitCost, 33000);
    ok("sold 4 across both batches: cost MK 30,750 each, profit MK 37,000");

    // --- not enough stock is refused, stock unchanged --------------------
    const bad = await api("/sales", {
      method: "POST",
      token,
      body: { items: [{ productId: whisky._id, quantity: 5 }] },
    });
    assert.equal(bad.status, 400, "oversell refused");
    const after = await api("/products", { token });
    assert.equal(
      after.data.find((p) => p._id === whisky._id).currentStock,
      4,
      "stock untouched after refused sale",
    );
    ok("overselling is refused and stock stays 4");

    // --- purchases report ------------------------------------------------
    const pur = await api("/reports/purchases?period=year", { token });
    assert.equal(pur.status, 200, "purchases endpoint");
    assert.equal(pur.data.length, 2, "two batches");
    const [b1, b2] = pur.data;
    assert.equal(b1.batchNo, 1);
    assert.equal(b1.quantity, 10);
    assert.equal(b1.costPerBottle, 30000);
    assert.equal(b1.remaining, 0, "first batch empty");
    assert.equal(b1.soldBottles, 10);
    assert.equal(b1.profit, 400000 - 300000, "first batch made 100,000");
    assert.equal(b2.batchNo, 2);
    assert.equal(b2.remaining, 4);
    assert.equal(b2.soldBottles, 1);
    assert.equal(b2.profit, 40000 - 33000, "second batch made 7,000 so far");
    ok("purchases report: batch 1 made MK 100,000, batch 2 MK 7,000 so far");

    // --- stock take: 1 missing, taken from the newest batch's cost -------
    const count1 = await api("/stock-count", {
      method: "POST",
      token,
      body: { productId: whisky._id, quantity: 3, note: "Broken" },
    });
    assert.equal(count1.status, 201, "stock take");
    assert.equal(count1.data.shortage, 1);
    assert.equal(count1.data.shortageCost, 33000, "missing piece at batch cost");
    ok("stock take: 1 missing costs MK 33,000 (that batch's real cost)");

    // --- stock take surplus becomes an adjustment batch ------------------
    const count2 = await api("/stock-count", {
      method: "POST",
      token,
      body: { productId: whisky._id, quantity: 4 },
    });
    assert.equal(count2.status, 201, "surplus count");
    const pur2 = await api("/reports/purchases?period=year", { token });
    const adj = pur2.data.find((b) => b.type === "adjustment");
    assert.ok(adj, "adjustment batch created");
    assert.equal(adj.quantity, 1);
    assert.equal(adj.costPerBottle, 33000, "adjustment at the latest cost");
    ok("surplus 1 became an adjustment batch at MK 33,000");

    // --- dashboard stock value is batch by batch -------------------------
    const dash = await api("/dashboard", { token });
    const whiskyRow = dash.stock;
    assert.equal(whiskyRow.pieces, 4, "4 pieces on the shelf");
    assert.equal(whiskyRow.cost, 3 * 33000 + 1 * 33000, "batch-by-batch cost");
    assert.equal(whiskyRow.value, 4 * 40000, "shelf value at selling price");
    ok("dashboard stock: cost MK 132,000, worth MK 160,000");

    // --- legacy item: migration script creates the opening batch ---------
    const legacy = await api("/products", {
      method: "POST",
      token,
      body: {
        name: "Legacy Rum",
        category: "Spirits",
        costPrice: 20000,
        sellingPrice: 25000,
        quantity: 5,
      },
    });
    assert.equal(legacy.status, 201);
    // Simulate stock from before batches existed
    await mongoose.connect(DB);
    await mongoose.connection
      .collection("stockbatches")
      .deleteMany({ product: legacy.data._id });
    await mongoose.disconnect();
    execFileSync("node", ["scripts/create-opening-batches.js"], {
      cwd: ROOT,
      env: { ...process.env, MONGODB_URI: DB },
      stdio: "pipe",
    });
    const pur3 = await api("/reports/purchases?period=year&productId=" + legacy.data._id, {
      token,
    });
    assert.equal(pur3.data.length, 1, "migration made one opening batch");
    assert.equal(pur3.data[0].type, "opening");
    assert.equal(pur3.data[0].quantity, 5);
    assert.equal(pur3.data[0].costPerBottle, 20000);
    ok("migration created the opening batch for old stock");

    // --- legacy item without migration: sale opens a batch by itself -----
    const auto = await api("/products", {
      method: "POST",
      token,
      body: {
        name: "Auto Gin",
        category: "Spirits",
        costPrice: 15000,
        sellingPrice: 20000,
        quantity: 4,
      },
    });
    assert.equal(auto.status, 201);
    await mongoose.connect(DB);
    await mongoose.connection
      .collection("stockbatches")
      .deleteMany({ product: auto.data._id });
    await mongoose.disconnect();
    const s3 = await api("/sales", {
      method: "POST",
      token,
      body: { items: [{ productId: auto.data._id, quantity: 2 }] },
    });
    assert.equal(s3.status, 201, "sale on un-migrated stock still works");
    assert.equal(s3.data[0].profit, 2 * (20000 - 15000), "cost never guessed");
    ok("un-migrated stock sells at its real cost, batch created on the fly");

    // --- attendants never see costs --------------------------------------
    await api("/auth/users", {
      method: "POST",
      token,
      body: {
        firstName: "Test",
        lastName: "Attendant",
        email: "attendant@smoke.test",
        role: "attendant",
      },
    });
    const login = await api("/auth/login", {
      method: "POST",
      body: { email: "attendant@smoke.test", password: "12345678" },
    });
    assert.equal(login.status, 200, "attendant login");
    // Everyone starts blocked until they leave the temporary password
    const change = await api("/auth/password", {
      method: "PUT",
      token: login.token,
      body: { newPassword: "smokepass1" },
    });
    assert.equal(change.status, 200, "attendant changes password");
    const attProducts = await api("/products", { token: login.token });
    assert.ok(
      Array.isArray(attProducts.data),
      `attendant products: ${JSON.stringify(attProducts)}`,
    );
    const attRow = attProducts.data.find((p) => p._id === whisky._id);
    assert.equal(attRow.costPrice, undefined, "cost hidden from attendant");
    assert.equal(attRow.stockCost, undefined, "stock cost hidden too");
    ok("attendant sees no costs");

    // --- selling by the shot -------------------------------------------
    const shotItem = await api("/products", {
      method: "POST",
      token,
      body: {
        name: "Vodka Shot",
        category: "Spirits",
        costPrice: 6000,
        sellingPrice: 8000,
        sellByShots: true,
        shotsPerBottle: 24,
        shotPrice: 400,
        quantity: 2,
      },
    });
    assert.equal(shotItem.status, 201, "shot item created");
    const vodka = shotItem.data;
    assert.equal(vodka.currentStock, 2);
    assert.equal(vodka.sellByShots, true, "shots flag saved");
    assert.equal(vodka.shotsPerBottle, 24);
    assert.equal(vodka.shotPrice, 400);
    assert.equal(vodka.openShots, 0, "pool starts empty");
    ok("shot item: 2 bottles, 24 shots each, MK 400 a shot");

    // 5 shots: the pool is empty, so the server opens a bottle by itself
    const s4 = await api("/sales", {
      method: "POST",
      token,
      body: { items: [{ productId: vodka._id, quantity: 5, unit: "shot" }] },
    });
    assert.equal(s4.status, 201, "first shot sale");
    assert.equal(s4.data[0].unit, "shot");
    assert.equal(s4.data[0].bottlesOpened, 1, "the sale records the bottle it opened");
    assert.equal(s4.data[0].costPrice, 6000 / 24, "cost per shot");
    assert.equal(s4.data[0].profit, 5 * 400 - 5 * 250, "shot profit");
    assert.equal(s4.data[0].allocations.length, 1, "one layer drawn");
    assert.equal(s4.data[0].allocations[0].quantity, 5, "5 shots drawn");
    const afterShots = await api("/products", { token });
    const vRow = afterShots.data.find((p) => p._id === vodka._id);
    assert.equal(vRow.currentStock, 1, "one bottle was opened");
    assert.equal(vRow.openShots, 19, "24 - 5 left in the pool");
    ok("5 shots poured: bottle opened itself, 19 left open");

    // A whole bottle still sells the ordinary way, pool or no pool
    const sb = await api("/sales", {
      method: "POST",
      token,
      body: { items: [{ productId: vodka._id, quantity: 1, unit: "bottle" }] },
    });
    assert.equal(sb.status, 201, "bottle sale on shot item");
    assert.equal(sb.data[0].profit, 8000 - 6000, "bottle profit");
    const afterBottle = (await api("/products", { token })).data.find(
      (p) => p._id === vodka._id,
    );
    assert.equal(afterBottle.currentStock, 0, "shelf now empty");
    assert.equal(afterBottle.openShots, 19, "bottle sale leaves pool alone");
    ok("one bottle sold the ordinary way (profit MK 2,000)");

    // 15 more shots come straight from the open pool
    const s5 = await api("/sales", {
      method: "POST",
      token,
      body: { items: [{ productId: vodka._id, quantity: 15, unit: "shot" }] },
    });
    assert.equal(s5.status, 201, "pool-only shot sale");
    assert.equal(s5.data[0].bottlesOpened, 0, "the pool needed no bottle");
    assert.equal(s5.data[0].profit, 15 * 150, "same profit per shot");
    const poolRow = (await api("/products", { token })).data.find(
      (p) => p._id === vodka._id,
    );
    assert.equal(poolRow.currentStock, 0, "no bottles left");
    assert.equal(poolRow.openShots, 4, "4 shots still open");
    ok("15 shots from the pool: 4 left, shelf empty");

    // The backfill rebuilds bottlesOpened for sales that predate the field
    await mongoose.connect(DB);
    await mongoose.connection
      .collection("sales")
      .updateMany(
        { product: new mongoose.Types.ObjectId(vodka._id), unit: "shot" },
        { $unset: { bottlesOpened: "" } },
      );
    await mongoose.disconnect();
    execFileSync("node", ["scripts/backfill-bottles-opened.js"], {
      cwd: ROOT,
      env: { ...process.env, MONGODB_URI: DB },
      stdio: "pipe",
    });
    await mongoose.connect(DB);
    const rebuilt = await mongoose.connection
      .collection("sales")
      .find({ product: new mongoose.Types.ObjectId(vodka._id), unit: "shot" })
      .toArray();
    await mongoose.disconnect();
    assert.deepEqual(
      rebuilt.map((s) => s.bottlesOpened).sort((a, b) => a - b),
      [0, 1],
      "backfill replays the pool: first sale opened 1, pool-only opened 0",
    );
    ok("backfill rebuilt bottlesOpened for the old shot sales");

    // The pool runs dry with no bottles on the shelf: refused, pool intact
    const dry = await api("/sales", {
      method: "POST",
      token,
      body: { items: [{ productId: vodka._id, quantity: 5, unit: "shot" }] },
    });
    assert.equal(dry.status, 400, "no shots, no bottles refused");
    const dryRow = (await api("/products", { token })).data.find(
      (p) => p._id === vodka._id,
    );
    assert.equal(dryRow.openShots, 4, "pool untouched after refusal");
    assert.equal(dryRow.currentStock, 0, "shelf untouched after refusal");
    ok("dry pool with no bottles is refused, pool stays 4");

    // The batch knows it was poured: both bottles gone, 20 shots sold
    const pur4 = await api(
      "/reports/purchases?period=year&productId=" + vodka._id,
      { token },
    );
    assert.equal(pur4.data.length, 1, "one opening batch");
    const vb = pur4.data[0];
    assert.equal(vb.quantity, 2, "started with 2 bottles");
    assert.equal(vb.remaining, 0, "both bottles fully poured");
    assert.equal(vb.soldBottles, 1, "one sold as a bottle");
    assert.equal(vb.soldShots, 20, "twenty sold as shots");
    assert.equal(vb.revenue, 8000 + 20 * 400, "bottle + shots money");
    assert.equal(vb.cogs, 6000 + 20 * 250, "bottle + shots costs");
    assert.equal(vb.profit, 5000, "the delivery made MK 5,000");
    ok("purchases report: 20 shots + 1 bottle, profit MK 5,000");

    // The open pool counts in the stock value, at cost and at price
    const dash2 = await api("/dashboard", { token });
    assert.equal(
      dash2.stock.pieces,
      11,
      "pieces counts bottles only, shots are not pieces",
    );
    assert.equal(
      dash2.stock.cost,
      4 * 33000 + 5 * 20000 + 2 * 15000 + 4 * 250,
      "shelf batches + 4 open shots at their real cost",
    );
    assert.equal(
      dash2.stock.value,
      4 * 40000 + 5 * 25000 + 2 * 20000 + 4 * 400,
      "shelf + 4 open shots at the shot price",
    );
    ok("dashboard: the 4 open shots cost MK 1,000 and are worth MK 1,600");

    // The dashboard breaks down today's shot sales per drink: what they
    // earned, and what those same bottles would have fetched whole
    assert.ok(Array.isArray(dash2.shotSales), "shot sales list is sent");
    assert.equal(dash2.shotSales.length, 1, "only the vodka sold shots");
    const vs = dash2.shotSales[0];
    assert.equal(vs.productId, vodka._id, "the vodka tops the shot list");
    assert.equal(vs.shots, 20, "20 shots sold today");
    assert.equal(vs.earned, 8000, "shots earned MK 8,000");
    assert.equal(
      Math.round(vs.asBottles),
      Math.round((20 / 24) * 8000),
      "20 shots as whole bottles would fetch MK 6,667",
    );
    assert.equal(
      Math.round(vs.difference),
      Math.round(8000 - (20 / 24) * 8000),
      "pouring earned MK 1,333 more than those bottles whole",
    );
    ok("shot breakdown: 20 shots earned MK 1,333 more than bottles");

    // --- a legacy item with no pool fields stored: shots still sell ----
    // Production items saved before the shots feature have no openShots
    // field at all, and {openShots: 0} does not match a missing field.
    const legacy2 = await api("/products", {
      method: "POST",
      token,
      body: {
        name: "Legacy Lager",
        category: "Beer",
        costPrice: 2500,
        sellingPrice: 3500,
        sellByShots: true,
        shotsPerBottle: 24,
        shotPrice: 200,
        quantity: 3,
      },
    });
    assert.equal(legacy2.status, 201, "legacy shot item created");
    await mongoose.connect(DB);
    await mongoose.connection.collection("products").updateOne(
      { _id: new mongoose.Types.ObjectId(legacy2.data._id) },
      { $unset: { openShots: "", shotLayers: "" } },
    );
    await mongoose.disconnect();
    const ls = await api("/sales", {
      method: "POST",
      token,
      body: {
        items: [{ productId: legacy2.data._id, quantity: 2, unit: "shot" }],
      },
    });
    assert.equal(
      ls.status,
      201,
      `legacy shot sale must work: ${JSON.stringify(ls)}`,
    );
    const lsRow = (await api("/products", { token })).data.find(
      (p) => p._id === legacy2.data._id,
    );
    assert.equal(lsRow.currentStock, 2, "one bottle opened");
    assert.equal(lsRow.openShots, 22, "pool created: 24 - 2");
    ok("legacy item with no stored pool sells shots (the production bug)");

    // --- back-dated stock take: yesterday's forgotten count --------------
    const yDate = new Date();
    yDate.setDate(yDate.getDate() - 1);
    const yKey = yDate.toLocaleDateString("en-CA");
    const d2Date = new Date();
    d2Date.setDate(d2Date.getDate() - 2);
    const d2Key = d2Date.toLocaleDateString("en-CA");
    const tDate = new Date();
    tDate.setDate(tDate.getDate() + 1);
    const tKey = tDate.toLocaleDateString("en-CA");

    // A drink that physically arrived yesterday, delivery recorded late
    const bd = await api("/products", {
      method: "POST",
      token,
      body: {
        name: "Backdated Brandy",
        category: "Spirits",
        costPrice: 30000,
        sellingPrice: 40000,
        quantity: 0,
      },
    });
    assert.equal(bd.status, 201, "brandy created");
    const brandy = bd.data;
    const bIn = await api("/stock-in", {
      method: "POST",
      token,
      body: {
        productId: brandy._id,
        quantity: 10,
        costPerBottle: 30000,
        date: yKey,
      },
    });
    assert.equal(bIn.status, 201, `back-dated delivery: ${JSON.stringify(bIn)}`);
    assert.equal(bIn.data.currentStock, 10, "10 on the shelf");
    ok("delivery entered today but dated yesterday");

    // Three bottles sold today, so the shelf holds 7
    const bSell = await api("/sales", {
      method: "POST",
      token,
      body: { items: [{ productId: brandy._id, quantity: 3 }] },
    });
    assert.equal(bSell.status, 201, "sale of 3 today");

    // The preview rebuilds yesterday's shelf: 7 now + 3 sold today = 10
    const exp = await api(
      `/stock-count/expected?productId=${brandy._id}&date=${yKey}`,
      { token },
    );
    assert.equal(exp.status, 200, `expected endpoint: ${JSON.stringify(exp)}`);
    assert.equal(exp.data.expected, 10, "yesterday rebuilt as 10");
    ok("preview rebuilds yesterday's stock as 10 (7 now + 3 sold today)");

    // She counted 8 yesterday: 2 went missing before today's sales
    const bCount = await api("/stock-count", {
      method: "POST",
      token,
      body: {
        productId: brandy._id,
        quantity: 8,
        date: yKey,
        note: "Broken",
      },
    });
    assert.equal(bCount.status, 201, `back-dated count: ${JSON.stringify(bCount)}`);
    assert.equal(bCount.data.expected, 10, "count compares against that day");
    assert.equal(bCount.data.shortage, 2, "2 missing yesterday");
    assert.equal(bCount.data.shortageCost, 60000, "2 at the batch's real cost");
    const bdList = await api("/products", { token });
    assert.equal(
      bdList.data.find((p) => p._id === brandy._id).currentStock,
      5,
      "today's shelf corrected by the difference: 7 - 2 = 5",
    );
    ok("yesterday's count of 8: shelf corrected 7 -> 5, 3 sold today stay sold");

    // A delivery dated before that count would be counted twice: refused
    const bIn2 = await api("/stock-in", {
      method: "POST",
      token,
      body: {
        productId: brandy._id,
        quantity: 5,
        costPerBottle: 29000,
        date: d2Key,
      },
    });
    assert.equal(bIn2.status, 400, "delivery before an existing count refused");
    ok("delivery dated before the count is refused (would double-count)");

    // Counts enter oldest first: an older day behind an existing count is refused
    const bOrder = await api("/stock-count", {
      method: "POST",
      token,
      body: { productId: brandy._id, quantity: 9, date: d2Key },
    });
    assert.equal(bOrder.status, 400, "out-of-order count refused");
    ok("counting an older day behind an existing count is refused");

    // Counting tomorrow is refused
    const bFuture = await api("/stock-count", {
      method: "POST",
      token,
      body: { productId: brandy._id, quantity: 5, date: tKey },
    });
    assert.equal(bFuture.status, 400, "future count refused");
    ok("count for a future day is refused");

    // Today's count still works after a back-dated one
    const bToday = await api("/stock-count", {
      method: "POST",
      token,
      body: { productId: brandy._id, quantity: 5 },
    });
    assert.equal(bToday.status, 201, `same-day count: ${JSON.stringify(bToday)}`);
    assert.equal(bToday.data.expected, 5, "same-day count sees the live shelf");
    assert.equal(bToday.data.shortage, 0, "nothing missing today");
    ok("same-day counting still works after a back-dated count");

    // The delivery history lists both deliveries of the whisky
    const hist = await api("/stock-in", { token });
    assert.equal(hist.status, 200, "history endpoint");
    assert.ok(
      hist.data.some((e) => e.product.name === "Old Whisky"),
      "history carries the whisky delivery",
    );
    ok("stock-in history lists recorded deliveries");

    // --- deleting a wrongly added drink ----------------------------------
    const wrong = await api("/products", {
      method: "POST",
      token,
      body: {
        name: "Wrong Lager",
        category: "Beer",
        costPrice: 1000,
        sellingPrice: 1500,
        quantity: 6,
        barcode: "999000111",
      },
    });
    assert.equal(wrong.status, 201, `wrong drink added: ${JSON.stringify(wrong)}`);
    const del = await api(`/products/${wrong.data._id}`, {
      method: "DELETE",
      token,
    });
    assert.equal(del.status, 200, `delete: ${JSON.stringify(del)}`);
    const afterDel = await api("/products", { token });
    assert.ok(
      !afterDel.data.some((p) => p._id === wrong.data._id),
      "deleted drink is gone from the list",
    );
    // Attendants may never delete
    const delAtt = await api(`/products/${wrong.data._id}`, {
      method: "DELETE",
      token: login.token,
    });
    assert.equal(delAtt.status, 403, "attendant cannot delete");
    ok("owner deletes a wrongly added drink, attendant is refused");

    // Re-adding the same name and barcode revives the record instead of
    // failing with "already exists"
    const again = await api("/products", {
      method: "POST",
      token,
      body: {
        name: "Wrong Lager",
        category: "Beer",
        costPrice: 1100,
        sellingPrice: 1600,
        quantity: 6,
        barcode: "999000111",
      },
    });
    assert.equal(
      again.status,
      201,
      `re-add after delete: ${JSON.stringify(again)}`,
    );
    assert.equal(again.data._id, wrong.data._id, "the same record came back");
    assert.equal(again.data.isActive, true, "active again");
    assert.equal(again.data.currentStock, 6, "fresh opening stock applied");
    assert.equal(again.data.sellingPrice, 1600, "the new price was saved");
    const pur5 = await api(
      `/reports/purchases?period=year&productId=${again.data._id}`,
      { token },
    );
    assert.equal(pur5.data.length, 2, "old voided batch + fresh opening batch");
    assert.equal(pur5.data[0].remaining, 0, "the old batch was voided");
    assert.equal(pur5.data[1].remaining, 6, "the fresh batch holds 6");
    ok("re-adding the same drink revives it with the new opening stock");

    // --- credit sales: goods on loan, payments, documents ---------------
    const loan = await api("/products", {
      method: "POST",
      token,
      body: {
        name: "Loan Rum",
        category: "Spirits",
        costPrice: 1000,
        sellingPrice: 2000,
        quantity: 10,
      },
    });
    assert.equal(loan.status, 201, `loan product: ${JSON.stringify(loan)}`);
    const rum = loan.data;

    // A loan without a valid phone is refused before stock moves — the
    // number is the buyer's identity, a name is never required
    const noPhone = await api("/sales", {
      method: "POST",
      token: login.token,
      body: {
        items: [{ productId: rum._id, quantity: 1 }],
        buyer: { firstName: "Jane", phone: "12" },
      },
    });
    assert.equal(noPhone.status, 400, "loan without a phone refused");
    const stockCheck = await api("/products", { token });
    assert.equal(
      stockCheck.data.find((p) => p._id === rum._id).currentStock,
      10,
      "a refused loan sells nothing",
    );
    ok("loan sales validate the buyer's phone before anything leaves the shelf");

    // A cash sale returns no credit block at all
    const cash = await api("/sales", {
      method: "POST",
      token,
      body: { items: [{ productId: rum._id, quantity: 1 }] },
    });
    assert.equal(cash.status, 201, "cash sale");
    assert.equal(cash.credit, null, "cash sales carry no credit");

    // The attendant records a loan: 4 pcs at MK 2,000 = MK 8,000 owed
    const l1 = await api("/sales", {
      method: "POST",
      token: login.token,
      body: {
        items: [{ productId: rum._id, quantity: 4 }],
        buyer: { firstName: "Jane", lastName: "Banda", phone: "0991234567" },
      },
    });
    assert.equal(l1.status, 201, `loan sale: ${JSON.stringify(l1)}`);
    assert.ok(l1.credit && l1.credit.id, "credit record returned");
    assert.equal(l1.total, 8000, "loan total is the sale total");
    const afterLoan = await api("/products", { token });
    assert.equal(
      afterLoan.data.find((p) => p._id === rum._id).currentStock,
      5,
      "loan goods left the shelf (10 - 1 cash - 4 on loan)",
    );
    ok("attendant records a loan: 4 pcs, MK 8,000 owed, stock down");

    // A second loan from the same person under another phone format
    const l2 = await api("/sales", {
      method: "POST",
      token,
      body: {
        items: [{ productId: rum._id, quantity: 3 }],
        buyer: {
          firstName: "Jane",
          lastName: "Banda",
          phone: "+265 991 234 567",
        },
      },
    });
    assert.equal(l2.status, 201, `second loan: ${JSON.stringify(l2)}`);

    // The debtors list groups both loans under one person
    const debts = await api("/credit-sales", { token: login.token });
    assert.equal(debts.status, 200, "attendant can open the debtors list");
    assert.equal(debts.data.length, 1, "one person owes");
    const jane = debts.data[0];
    assert.equal(jane.totalOwed, 14000, "both loans summed");
    assert.equal(jane.loanCount, 2, "two open loans");
    assert.equal(jane.phone, "265991234567", "phones normalized for wa.me");
    assert.ok(
      String(jane.reminderUrl).startsWith("https://wa.me/265991234567"),
      "reminder link targets the buyer",
    );
    assert.equal(debts.totals.owed, 14000, "totals carry the full sum");
    // The Sell screen's name chips: everyone who ever had a tab
    const knownJane = (debts.known || []).find(
      (k) => k.phone === "265991234567",
    );
    assert.ok(knownJane, "the chips list Jane");
    assert.equal(knownJane.owed, 14000, "the chip shows what she owes");
    ok("debtors list: Jane owes MK 14,000 across 2 loans");

    // Paying more than owed is refused
    const tooMuch = await api("/credit-sales/payments", {
      method: "POST",
      token: login.token,
      body: { phone: "0991234567", amount: 99999 },
    });
    assert.equal(tooMuch.status, 400, "overpayment refused");
    ok("paying more than they owe is refused");

    // MK 10,000 clears the oldest loan (MK 8,000) and spills MK 2,000
    // into the second one, leaving MK 4,000
    const pay1 = await api("/credit-sales/payments", {
      method: "POST",
      token: login.token,
      body: { phone: "0991 234 567", amount: 10000 },
    });
    assert.equal(pay1.status, 200, `partial payment: ${JSON.stringify(pay1)}`);
    assert.equal(pay1.data.balance, 4000, "MK 4,000 still owed");
    assert.equal(pay1.data.settled, false, "not settled yet");
    ok("partial payment: MK 10,000 received, MK 4,000 left");

    // The oldest loan is gone from the open list, the newer one remains
    const mid = await api("/credit-sales", { token });
    assert.equal(mid.data[0].totalOwed, 4000, "balance after the payment");
    assert.equal(mid.data[0].loanCount, 1, "the settled loan dropped out");
    assert.equal(
      mid.data[0].loans[0].paid,
      2000,
      "second loan: 2,000 of the 10,000 payment landed on it",
    );
    ok("settled loans leave the debtors list automatically");

    // Zero amounts and unknown numbers are refused
    const zero = await api("/credit-sales/payments", {
      method: "POST",
      token,
      body: { phone: "0991234567", amount: 0 },
    });
    assert.equal(zero.status, 400, "zero payment refused");
    const unknown = await api("/credit-sales/payments", {
      method: "POST",
      token,
      body: { phone: "0777000111", amount: 100 },
    });
    assert.equal(unknown.status, 400, "payment against no debt refused");
    ok("zero amounts and payments against no debt are refused");

    // The final payment settles the account completely
    const pay2 = await api("/credit-sales/payments", {
      method: "POST",
      token: login.token,
      body: { phone: "265991234567", amount: 4000 },
    });
    assert.equal(pay2.status, 200, `final payment: ${JSON.stringify(pay2)}`);
    assert.equal(pay2.data.settled, true, "account settled");
    assert.equal(pay2.data.balance, 0, "nothing left to pay");
    const afterSettle = await api("/credit-sales", { token });
    assert.equal(afterSettle.data.length, 0, "nobody owes anymore");
    assert.equal(afterSettle.totals.owed, 0, "the total is clear");
    // Settled people stay on the chips, with nothing owed any more
    const knownSettled = (afterSettle.known || []).find(
      (k) => k.phone === "265991234567",
    );
    assert.ok(knownSettled, "Jane is still one tap away on the chips");
    assert.equal(knownSettled.owed, 0, "her chip shows nothing owed");
    ok("final payment settles the account (invoice: paid in full)");

    // When PDFs could be uploaded, they land in the owner's archive and
    // attendants are kept out of it
    if (pay1.receiptUrl || pay2.invoiceUrl) {
      const docs = await api("/documents", { token });
      assert.equal(docs.status, 200, "owner opens documents");
      assert.ok(
        docs.data.some((d) => d.kind === "receipt"),
        "receipt archived",
      );
      assert.ok(
        docs.data.some((d) => d.kind === "invoice"),
        "invoice archived",
      );
      assert.ok(
        docs.data.some((d) => d.kind === "quotation"),
        "quotation archived",
      );
      const docsAtt = await api("/documents", { token: login.token });
      assert.equal(docsAtt.status, 403, "attendant cannot open documents");
      ok("quotation, receipts and invoice archived; attendant refused");
    } else {
      ok("documents skipped (PDF upload unavailable in this environment)");
    }

    // --- shop details for document footers ------------------------------
    const set1 = await api("/settings", {
      method: "PUT",
      token,
      body: {
        shop: {
          whatsappNumber: "0888 111 222",
          address: "Blantyre, Main Market",
          contactPhone: "0991 000 111",
        },
      },
    });
    assert.equal(set1.status, 200, `shop settings: ${JSON.stringify(set1)}`);
    assert.equal(set1.data.shop.whatsappNumber, "0888 111 222");
    const get1 = await api("/settings", { token: login.token });
    assert.equal(
      get1.data.shop.address,
      "Blantyre, Main Market",
      "attendant reads shop details",
    );
    // The old low-stock setting still saves on its own
    const set2 = await api("/settings", {
      method: "PUT",
      token,
      body: { lowStockThreshold: 7 },
    });
    assert.equal(set2.status, 200, "threshold save");
    assert.equal(set2.data.lowStockThreshold, 7, "threshold stored");
    assert.equal(
      set2.data.shop.whatsappNumber,
      "0888 111 222",
      "shop fields survive a threshold-only save",
    );
    // Attendants may never change settings
    const setAtt = await api("/settings", {
      method: "PUT",
      token: login.token,
      body: { shop: { whatsappNumber: "000" } },
    });
    assert.equal(setAtt.status, 403, "attendant cannot change settings");
    ok("shop details save, the old threshold still works, attendant refused");

    // --- the one-screen ending: paid now, later, or in between ---------
    // More than the total is refused, and a balance without a buyer is
    // refused too — both times the shelf is given back exactly
    const overPay = await api("/sales", {
      method: "POST",
      token,
      body: {
        items: [{ productId: rum._id, quantity: 1 }],
        received: 9999,
        buyer: { firstName: "Patrick", phone: "0777123456" },
      },
    });
    assert.equal(overPay.status, 400, "payment over the total refused");
    assert.match(overPay.message, /more than the total/i);
    const shortNoBuyer = await api("/sales", {
      method: "POST",
      token,
      body: { items: [{ productId: rum._id, quantity: 1 }], received: 1000 },
    });
    assert.equal(
      shortNoBuyer.status,
      400,
      "short sale without a buyer refused",
    );
    assert.match(shortNoBuyer.message, /buyer's details/i);
    const stockBefore = await api("/products", { token });
    assert.equal(
      stockBefore.data.find((p) => p._id === rum._id).currentStock,
      2,
      "a refused sale sells nothing",
    );
    ok("payment rules: over the total and short without a buyer refused");

    // The real ending: MK 4,000 drunk, MK 2,000 handed over now, MK 2,000
    // owed. Recorded with the number alone — no name needed anywhere.
    const part = await api("/sales", {
      method: "POST",
      token,
      body: {
        items: [{ productId: rum._id, quantity: 2 }],
        received: 2000,
        buyer: { phone: "0777123456" },
      },
    });
    assert.equal(part.status, 201, `partial sale: ${JSON.stringify(part)}`);
    assert.equal(part.total, 4000, "the whole total is recorded");
    assert.ok(part.credit && part.credit.id, "the debt came back");
    const afterPart = await api("/products", { token });
    assert.equal(
      afterPart.data.find((p) => p._id === rum._id).currentStock,
      0,
      "the part-paid goods left the shelf (2 - 2)",
    );
    ok("partial sale: MK 2,000 received of MK 4,000, stock down");

    // The recorded-today list carries every checkout, newest first
    const todayList = await api("/sales/today", { token: login.token });
    assert.equal(todayList.status, 200, "attendant opens today's list");
    const patrickRow = todayList.data.find(
      (r) => r.buyer && r.buyer.phone === "265777123456",
    );
    assert.ok(patrickRow, "Patrick's checkout is on the list");
    assert.equal(
      patrickRow.buyer.firstName,
      "",
      "recorded by number alone — no name needed",
    );
    assert.equal(patrickRow.total, 4000, "the total written down");
    assert.equal(patrickRow.paid, 2000, "the down payment arrived");
    assert.equal(patrickRow.balance, 2000, "the rest is still owed");
    assert.equal(patrickRow.status, "partial", "part paid");
    const cashRow = todayList.data.find((r) => r.status === "cash");
    assert.ok(cashRow, "cash checkouts are on the list");
    assert.equal(cashRow.paid, cashRow.total, "cash rows are fully paid");
    assert.equal(cashRow.balance, 0, "cash rows owe nothing");
    ok("recorded-today list: part-paid row keeps total, paid and balance");

    // A nameless drinker still lands on the Sell chips: number only
    const debtsNow = await api("/credit-sales", { token: login.token });
    const knownPat = (debtsNow.known || []).find(
      (k) => k.phone === "265777123456",
    );
    assert.ok(knownPat, "the chips list Patrick by number");
    assert.equal(knownPat.firstName, "", "his chip carries no name");
    ok("chips list a nameless drinker by number");

    // He comes back with MK 1,000: the balance drops to MK 1,000
    const patPay = await api("/credit-sales/payments", {
      method: "POST",
      token: login.token,
      body: { phone: "0777123456", amount: 1000 },
    });
    assert.equal(patPay.status, 200, `payment: ${JSON.stringify(patPay)}`);
    assert.equal(patPay.data.balance, 1000, "MK 1,000 still owed");
    assert.equal(patPay.data.settled, false, "not settled yet");
    ok("settling when they leave: MK 1,000 received, MK 1,000 left");

    // The attendant can never cross a balance out; the owner can
    const openNow = await api("/credit-sales", { token: login.token });
    assert.equal(openNow.data.length, 1, "Patrick still owes");
    const oweId = openNow.data[0].loans[0]._id;
    const waiveAtt = await api(`/credit-sales/${oweId}/waive`, {
      method: "POST",
      token: login.token,
      body: {},
    });
    assert.equal(waiveAtt.status, 403, "attendant cannot waive");
    const waiveOk = await api(`/credit-sales/${oweId}/waive`, {
      method: "POST",
      token,
      body: { reason: "Settled with a favour" },
    });
    assert.equal(waiveOk.status, 200, `waive: ${JSON.stringify(waiveOk)}`);
    assert.equal(waiveOk.data.waived, 1000, "the crossed-out amount");
    assert.equal(waiveOk.data.balance, 0, "nothing left to collect");
    const waiveAgain = await api(`/credit-sales/${oweId}/waive`, {
      method: "POST",
      token,
      body: {},
    });
    assert.equal(
      waiveAgain.status,
      400,
      "a waived loan cannot be waived twice",
    );
    const afterWaive = await api("/credit-sales", { token });
    assert.equal(afterWaive.data.length, 0, "the book is clear");
    assert.equal(afterWaive.totals.owed, 0, "nobody owes anymore");
    ok("owner waives what is left; the attendant is refused");

    // --- dashboard: profit with the loans and without ------------------
    // Jane settled her account and Patrick's remainder was waived, so
    // nothing is owed any more. Today's three loans still show: Jane's
    // two (MK 14,000) plus Patrick's part-paid one (MK 4,000) = MK 18,000.
    const dashC = await api("/dashboard", { token });
    assert.equal(dashC.status, 200, "owner dashboard");
    assert.ok(dashC.loans, "dashboard carries the credit book");
    assert.equal(dashC.loans.owed, 0, "nobody owes after the settlement");
    assert.equal(dashC.loans.people, 0, "no people owing");
    assert.equal(dashC.loans.open, 0, "no open loans");
    assert.equal(dashC.loans.today.revenue, 18000, "today's loan sales");
    assert.equal(dashC.loans.today.profit, 9000, "today's loan profit");
    assert.equal(typeof dashC.today.received, "number", "money received today");
    // The drawer counts cash sales plus every payment (MK 17,000 today)
    assert.ok(
      dashC.today.received >= 17000,
      `received ${dashC.today.received} covers cash + payments`,
    );
    assert.equal(typeof dashC.today.cashProfit, "number", "cash profit today");
    assert.equal(typeof dashC.today.loanProfit, "number", "loan profit today");
    // The two halves add up to the headline profit
    assert.equal(
      Math.round(dashC.today.cashProfit + dashC.today.loanProfit),
      Math.round(dashC.today.profit),
      "cash + loan profit = profit",
    );
    // Recent sales on the dashboard tell the same story as Recorded
    // today: Patrick's crossed-out checkout, and a cash one paid
    const patRecent = (dashC.recent || []).find(
      (r) => r.buyer && r.buyer.phone === "265777123456",
    );
    assert.ok(patRecent, "the dashboard shows Patrick's checkout");
    assert.equal(
      patRecent.status,
      "waived",
      "crossed out shows on the dashboard",
    );
    assert.equal(patRecent.balance, 0, "nothing left on it");
    const cashRecent = (dashC.recent || []).find((r) => r.status === "cash");
    assert.ok(cashRecent, "cash checkouts show as paid on the dashboard");
    // Attendants see who owes what, but never a profit number
    const dashAtt = await api("/dashboard", { token: login.token });
    assert.ok(dashAtt.loans, "attendant sees the credit book");
    assert.equal(dashAtt.loans.owed, 0, "attendant: nothing owed");
    assert.equal(
      typeof dashAtt.today.received,
      "number",
      "attendant sees the drawer count",
    );
    assert.equal(
      dashAtt.today.cashProfit,
      undefined,
      "no profit numbers for attendants",
    );
    ok("dashboard: money received, cash vs loan profit, who still owes");

    // --- the debtors report --------------------------------------------
    const cred = await api("/reports/credit?period=day", { token });
    assert.equal(cred.status, 200, `credit report: ${JSON.stringify(cred)}`);
    assert.equal(cred.period.loans, 3, "three loans in the period");
    assert.equal(cred.period.revenue, 18000, "loan sales counted");
    assert.equal(cred.period.cost, 9000, "cost of the loan goods");
    assert.equal(cred.period.profit, 9000, "profit on the loans");
    assert.equal(
      cred.period.paidInPeriod,
      17000,
      "every payment arrived, down payments included",
    );
    assert.equal(cred.totals.owed, 0, "the book is clear");
    assert.equal(cred.debtors.length, 0, "nobody on the debtors list");
    assert.equal(cred.allTime.lent, 18000, "all-time lent");
    assert.equal(cred.allTime.paid, 17000, "all-time paid back");
    assert.equal(
      cred.allTime.settled,
      2,
      "the two fully paid loans settled (waived is not paid)",
    );
    // The same as a downloadable PDF, and attendants are kept out
    const pdfRes = await fetch(BASE + "/reports/credit/pdf?period=day", {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(pdfRes.status, 200, "debtors PDF downloads");
    assert.match(
      pdfRes.headers.get("content-type") || "",
      /application\/pdf/,
      "the download is a PDF",
    );
    const pdfBytes = await pdfRes.arrayBuffer();
    assert.ok(pdfBytes.byteLength > 500, "the PDF has content");
    const credAtt = await api("/reports/credit?period=day", {
      token: login.token,
    });
    assert.equal(credAtt.status, 403, "attendant cannot open the credit report");
    ok(
      "debtors report: loans, payments, PDF download, attendant refused",
    );

    console.log("\nPhase 1 + 2 smoke test passed.");
  } finally {
    server.kill("SIGTERM");
    await mongoose.connect(DB);
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    console.log("Smoke database dropped.");
  }
};

run().catch((err) => {
  console.error("\nSMOKE TEST FAILED:", err);
  process.exit(1);
});
