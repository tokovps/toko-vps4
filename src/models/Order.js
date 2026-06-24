const mongoose = require('mongoose');

const ORDER_STATUS = ['waiting_payment', 'waiting_review', 'processing', 'success', 'cancelled', 'rejected'];

const orderSchema = new mongoose.Schema({
  invoice: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  username: { type: String, default: '' },
  name: { type: String, default: '' },

  // Slot-based (no more Product collection)
  category: { type: String, enum: ['vps', 'rdp'], required: true },
  tier: { type: String, enum: ['low', 'basic', 'medium'], required: true },
  slot: { type: Number, min: 1, max: 3, required: true },

  productName: { type: String, required: true },
  description: { type: String, default: '' },
  // New: customer selections
  region: { type: String, default: '' },
  osType: { type: String, default: '' },     // RDP only: 'windows' | 'linux'
  osFamily: { type: String, default: '' },   // VPS: Ubuntu/Debian/... ; RDP: same as osType label
  osVersion: { type: String, default: '' },
  warranty: { type: String, default: '' },
  replace: { type: String, default: '' },
  price: { type: Number, required: true },
  qty: { type: Number, default: 1 },
  total: { type: Number, required: true },

  status: { type: String, enum: ORDER_STATUS, default: 'waiting_payment', index: true },
  paymentProof: { type: String, default: '' },
  paymentProofUid: { type: String, default: '', index: true },
  paymentMethod: { type: String, default: 'qris' },
  credentials: { type: String, default: '' },
  rejectReason: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('Order', orderSchema);
module.exports.ORDER_STATUS = ORDER_STATUS;
