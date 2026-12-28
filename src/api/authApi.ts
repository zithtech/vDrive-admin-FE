import axiosIns from "./axios";

/** Errors are shown inline on these screens, so the global error toast is turned off. */
const quiet = { silent: true } as Parameters<typeof axiosIns.post>[2];

export const authApi = {
  /** Emails a 6-digit code. Succeeds whether or not the email is registered. */
  async forgotPassword(email: string): Promise<void> {
    await axiosIns.post("/api/auth/forgot-password", { email: email.trim() }, quiet);
  },
  async verifyResetCode(email: string, otp: string): Promise<void> {
    await axiosIns.post("/api/auth/verify-reset-code", { email: email.trim(), otp }, quiet);
  },
  async resetPassword(email: string, otp: string, newPassword: string): Promise<void> {
    await axiosIns.post("/api/auth/reset-password", { email: email.trim(), otp, newPassword }, quiet);
  },
  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await axiosIns.post("/api/auth/change-password", { oldPassword, newPassword }, quiet);
  },
  async updateProfile(patch: { name?: string; contact?: string | null }): Promise<void> {
    await axiosIns.post("/api/auth/update-profile", patch, quiet);
  },
};
