import mongoose from "mongoose";

const summaryUsageSchema = new mongoose.Schema(
  {
    /** UTC calendar day, e.g. 2026-12-08 */
    day: { type: String, required: true, unique: true },
    count: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

export const SummaryUsage =
  mongoose.models.SummaryUsage ||
  mongoose.model("SummaryUsage", summaryUsageSchema);

export function utcDayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}
