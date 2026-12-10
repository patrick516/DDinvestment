const HIDDEN = new Set([
  "costPrice",
  "cost",
  "profit",
  "margin",
  "missingCost",
  "shortageCost",
  "recovery",
  // Batch costs and where each sale took its stock from
  "costPerBottle",
  "allocations",
  "unitCost",
  "cogs",
  "stockCost",
  "shotLayers",
]);

// Walk through the data and drop the secret fields
const strip = (v) => {
  if (Array.isArray(v)) return v.map(strip);
  if (v && typeof v === "object") {
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      if (!HIDDEN.has(k)) out[k] = strip(val);
    }
    return out;
  }
  return v;
};

// Owners get everything. Everyone else gets the data without cost and profit
exports.hideCost = (req, res, next) => {
  if (req.user?.role === "owner") return next();
  const send = res.json.bind(res);
  res.json = (body) => send(strip(JSON.parse(JSON.stringify(body))));
  next();
};
