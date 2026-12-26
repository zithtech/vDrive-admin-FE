/** Interview slots for video KYC appointments. */
export interface TimeSlotOption {
  id: string;
  label: string; // e.g. "04:00 PM – 05:00 PM"
  startTime: string; // "16:00"
  endTime: string;   // "17:00"
  isBooked?: boolean;
  bookedDriverName?: string;
}

export const DEFAULT_TIME_SLOTS: TimeSlotOption[] = [
  { id: "slot_09_10", label: "09:00 AM – 10:00 AM", startTime: "09:00", endTime: "10:00" },
  { id: "slot_10_11", label: "10:00 AM – 11:00 AM", startTime: "10:00", endTime: "11:00" },
  { id: "slot_11_12", label: "11:00 AM – 12:00 PM", startTime: "11:00", endTime: "12:00" },
  { id: "slot_14_15", label: "02:00 PM – 03:00 PM", startTime: "14:00", endTime: "15:00" },
  { id: "slot_15_16", label: "03:00 PM – 04:00 PM", startTime: "15:00", endTime: "16:00" },
  { id: "slot_16_17", label: "04:00 PM – 05:00 PM", startTime: "16:00", endTime: "17:00" },
  { id: "slot_17_18", label: "05:00 PM – 06:00 PM", startTime: "17:00", endTime: "18:00" },
  { id: "slot_18_19", label: "06:00 PM – 07:00 PM", startTime: "18:00", endTime: "19:00" },
];
