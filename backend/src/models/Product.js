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
    // Mientras se recupera una pérdida, sellingPrice se mantiene un poco más
    // alto y basePrice guarda el precio normal para poder devolverlo.
    // endsAt queda vacío si el plan corre hasta cubrir todo el dinero.
    recovery: {
      type: new mongoose.Schema(
        {
          active: { type: Boolean, default: true },
          basePrice: { type: Number, min: 0, required: true },
          uplift: { type: Number, min: 0, required: true },
          startedAt: { type: Date, default: Date.now },
          endsAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: undefined,
    },
  },
  { timestamps: true },
);

productSchema.index({ name: 1, size: 1 }, { unique: true });

module.exports = mongoose.model("Product", productSchema);
