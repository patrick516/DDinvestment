const Document = require("../models/Document");

// GET /api/documents?kind=quotation|receipt|invoice: every buyer document
// the shop has generated, newest first. Owner only.
exports.list = async (req, res) => {
  try {
    const filter = {};
    if (["quotation", "receipt", "invoice"].includes(req.query.kind))
      filter.kind = req.query.kind;
    const data = await Document.find(filter)
      .sort({ date: -1 })
      .limit(100)
      .select("kind buyer amount balance url date sale");
    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};
