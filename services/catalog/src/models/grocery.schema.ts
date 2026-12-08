import { Schema } from 'mongoose';

export const grocerySchema = new Schema({
  weightGrams: { type: Number, required: true, min: 1, validate: Number.isInteger },
  expiresOn: { type: Date, required: true },
});
