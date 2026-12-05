const mongoose = require("mongoose");

// The shape of one drink
const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    size: { type: String, default: "", trim: true },
    category: { type: String, required: true, trim: true },
    barcode: { type: String, trim: true, unique: true, sparse: true },
    bottlesPerCrate: { type: Number, default: 1, min: 1 },
    costPrice: { type: Number, default: 0, min: 0 },
    sellingPrice: { type: Number, default: 0, min: 0 },
    currentStock: { type: Number, default: 0, min: 0 },
    lowStockLevel: { type: Number, default: 5, min: 0 },
    image: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

productSchema.index({ name: 1, size: 1 }, { unique: true });

module.exports = mongoose.model("Product", productSchema);
