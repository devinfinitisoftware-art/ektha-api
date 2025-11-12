// models/Availability.js - FIXED
import mongoose from 'mongoose';
const { Schema } = mongoose;


// change max to 7 for dow ---> by talha 
const WeeklySlotSchema = new Schema(
  {
    dow: { type: Number, min: 1, max: 7, required: true }, // 1=Monday, 7=Sunday
    startMin: { type: Number, min: 0, max: 1439, required: true },
    endMin: { type: Number, min: 1, max: 1440, required: true },
    tz: { type: String, default: 'UTC' }
  },
  { _id: false }
);

const AvailabilitySchema = new Schema(
  {
    counselorId: { type: Schema.Types.ObjectId, ref: 'User', index: true, unique: true, required: true },
    weekly: { type: [WeeklySlotSchema], default: [] },
    slotSizeMin: { type: Number, default: 60, min: 15, max: 180 }
  },
  { timestamps: true, versionKey: false }
);

export const Availability = mongoose.model('Availability', AvailabilitySchema);