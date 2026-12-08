import { Schema } from 'mongoose';

export const electronicsSchema = new Schema({
  warrantyMonths: { type: Number, required: true, min: 0, validate: Number.isInteger },
  voltage: { type: String, required: true, trim: true },
});
