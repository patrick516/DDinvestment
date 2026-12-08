const Setting = require("../models/Setting");
const { getLowStockThreshold } = require("../utils/settings");

// GET /api/settings: the numbers the owner can change
exports.getSettings = async (req, res) => {
  try {
    const threshold = await getLowStockThreshold();
    res.json({ success: true, data: { lowStockThreshold: threshold } });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// PUT /api/settings: save a new low stock threshold
exports.updateSettings = async (req, res) => {
  try {
    const value = Number(req.body.lowStockThreshold);
    if (!Number.isInteger(value) || value < 0)
      return res.status(400).json({
        success: false,
        message: "Enter a whole number of 0 or more",
      });
    const doc = await Setting.findOneAndUpdate(
      {},
      { lowStockThreshold: value },
      { new: true, upsert: true, runValidators: true },
    );
    res.json({
      success: true,
      data: { lowStockThreshold: doc.lowStockThreshold },
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};
