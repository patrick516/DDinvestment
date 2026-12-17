const Setting = require("../models/Setting");
const { getLowStockThreshold, getShop } = require("../utils/settings");

// GET /api/settings: the numbers the owner can change
exports.getSettings = async (req, res) => {
  try {
    const threshold = await getLowStockThreshold();
    const shop = await getShop();
    res.json({ success: true, data: { lowStockThreshold: threshold, shop } });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// PUT /api/settings: save a new low stock threshold and/or the shop's
// contact details (WhatsApp number, address, phone) printed on documents
exports.updateSettings = async (req, res) => {
  try {
    const update = {};

    if (req.body.lowStockThreshold !== undefined) {
      const value = Number(req.body.lowStockThreshold);
      if (!Number.isInteger(value) || value < 0)
        return res.status(400).json({
          success: false,
          message: "Enter a whole number of 0 or more",
        });
      update.lowStockThreshold = value;
    }

    if (req.body.shop !== undefined) {
      const shop = req.body.shop || {};
      const clean = (v) => String(v == null ? "" : v).trim().slice(0, 120);
      if (shop.whatsappNumber !== undefined)
        update.whatsappNumber = clean(shop.whatsappNumber);
      if (shop.address !== undefined) update.address = clean(shop.address);
      if (shop.contactPhone !== undefined)
        update.contactPhone = clean(shop.contactPhone);
    }

    if (Object.keys(update).length === 0)
      return res
        .status(400)
        .json({ success: false, message: "Nothing to save" });

    const doc = await Setting.findOneAndUpdate(
      {},
      update,
      { new: true, upsert: true, runValidators: true },
    );
    res.json({
      success: true,
      data: {
        lowStockThreshold: doc.lowStockThreshold,
        shop: {
          whatsappNumber: doc.whatsappNumber || "",
          address: doc.address || "",
          contactPhone: doc.contactPhone || "",
        },
      },
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};
