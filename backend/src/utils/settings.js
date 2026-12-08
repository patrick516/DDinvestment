const Setting = require("../models/Setting");

// The number used when no settings row has been saved yet
const DEFAULT_LOW_STOCK = 10;

// The shop-wide low stock level. Falls back to 10 before the first save.
exports.getLowStockThreshold = async () => {
  const doc = await Setting.findOne().select("lowStockThreshold");
  return doc ? doc.lowStockThreshold : DEFAULT_LOW_STOCK;
};
