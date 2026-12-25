import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axiosIns from "../../api/axios";

import type { Customer } from "../../pages/Customers";

/*
 * Riders in the store: only what the coupon and notification "pick riders" lists need. The Riders
 * page itself is server-paged (useRiderList), and account actions go through riderAdminApi.
 */

interface CustomerState {
  customers: Customer[];
  loading: boolean;
  error: string | null;
  /** Goes up after any rider change, so server-paged lists know to reload. */
  listVersion: number;
}

const initialState: CustomerState = {
  customers: [],
  loading: false,
  error: null,
  listVersion: 0,
};

const PAGE_SIZE = 100;
/** Pickers list at most this many riders (PAGE_SIZE × MAX_PAGES). */
const MAX_PAGES = 50;

/**
 * Every rider (deleted accounts excluded), by name, for pickers. Reads the safe list endpoint a
 * page at a time; the old GET /users sent whole rows, secrets included.
 */
export const fetchCustomers = createAsyncThunk("customers/fetchCustomers", async (_, { rejectWithValue }) => {
  try {
    const all: Customer[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await axiosIns.get("/api/users/riders", {
        params: { page, limit: PAGE_SIZE, sort: "name", order: "asc" },
      });
      const { riders, pagination } = res.data.data as { riders: Customer[]; pagination: { total: number } };
      all.push(...riders);
      if (all.length >= pagination.total || riders.length < PAGE_SIZE) break;
    }
    return all;
  } catch (err) {
    const e = err as { response?: { data?: { message?: string } }; message?: string };
    return rejectWithValue(e.response?.data?.message || e.message || "Failed to fetch riders");
  }
});

const customerSlice = createSlice({
  name: "customers",
  initialState,
  reducers: {
    clearCustomers: (state) => {
      state.customers = [];
    },
    /** Call after changing a rider: lists reload, and pickers fetch again next time they open. */
    ridersChanged: (state) => {
      state.listVersion += 1;
      state.customers = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCustomers.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCustomers.fulfilled, (state, action) => {
        state.loading = false;
        state.customers = action.payload;
      })
      .addCase(fetchCustomers.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearCustomers, ridersChanged } = customerSlice.actions;
export default customerSlice.reducer;
