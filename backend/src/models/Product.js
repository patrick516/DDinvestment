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
    // Selling by the shot. The shelf price stays one per item; the shot price
    // is another ordinary field the owner can change any time. Old sales keep
    // the prices they were sold at, so changing these never rewrites history.
    sellByShots: { type: Boolean, default: false },
    shotsPerBottle: { type: Number, default: 24, min: 1 },
    shotPrice: { type: Number, default: 0, min: 0 },
    // The open pool: shots poured from bottles that are already open.
    // Opening a bottle takes it from the oldest batch, and its shots carry
    // that bottle's cost divided by the shots per bottle, so shot profit is
    // exact too. shotLayers keeps that cost, oldest bottle first.
    openShots: { type: Number, default: 0, min: 0 },
    shotLayers: [
      {
        shots: { type: Number, required: true, min: 0 },
        // What one shot from this bottle cost: the bottle's batch cost / shots per bottle
        unitCost: { type: Number, required: true, min: 0 },
        batch: { type: mongoose.Schema.Types.ObjectId, ref: "StockBatch" },
        _id: false,
      },
    ],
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
