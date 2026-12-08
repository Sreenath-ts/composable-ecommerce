import { Schema } from 'mongoose';

export const apparelSchema = new Schema({
  material: { type: String, required: true, trim: true },
  careInstructions: { type: String, default: '' },
});
