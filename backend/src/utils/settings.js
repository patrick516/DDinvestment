const Setting = require("../models/Setting");

// The number used when no settings row has been saved yet
const DEFAULT_LOW_STOCK = 10;

// The shop-wide low stock level. Falls back to 10 before the first save.
exports.getLowStockThreshold = async () => {
  const doc = await Setting.findOne().select("lowStockThreshold");
  return doc ? doc.lowStockThreshold : DEFAULT_LOW_STOCK;
};

// The shop's contact details for document footers. Empty strings before
// the owner fills them in, so documents still generate.
exports.getShop = async () => {
  const doc = await Setting.findOne().select(
    "whatsappNumber address contactPhone",
  );
  return {
    whatsappNumber: doc?.whatsappNumber || "",
    address: doc?.address || "",
    contactPhone: doc?.contactPhone || "",
  };
};
