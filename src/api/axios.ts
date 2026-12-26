import axios, { AxiosError } from "axios";
import type { InternalAxiosRequestConfig } from "axios";

declare module "axios" {
  interface AxiosRequestConfig {
    /** Don't show the global error toast for this request; the caller handles failures. */
    silent?: boolean;
  }
}
import { messageApi } from "../utilities/antdStaticHolder";
import { logger } from "../utils/logger";
import { reportError, stripQuery } from "../monitoring";

// Create Axios instance
const axiosIns = axios.create({
  baseURL: import.meta.env.VITE_BACKEND_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request Interceptor
axiosIns.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("accessToken");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Dev Logging
    if (import.meta.env.DEV) {
      logger.debug(`🚀 API Request: ${config.method?.toUpperCase()} ${config.url}`, {
        headers: config.headers,
        data: config.data,
      });
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// Response Interceptor
let isRefreshing = false;
let failedQueue: { resolve: (token: string | null) => void; reject: (error: unknown) => void }[] = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });

  failedQueue = [];
};

axiosIns.interceptors.response.use(
  (response) => {
    // Dev Logging
    if (import.meta.env.DEV) {
      logger.debug(`✅ API Response: ${response.config.url}`, {
        status: response.status,
        data: response.data,
      });
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    // Dev Logging
    if (import.meta.env.DEV) {
      logger.error(`❌ API Error: ${originalRequest?.url}`, error);
    }

    // Handle 401 Unauthorized (Token Expired).
    // Not for the sign-in / password-reset calls: there a 401 means wrong credentials, not an
    // expired session, and the screen should show the server's message instead of "Session expired".
    const isAuthCall = /\/api\/auth\/(signin|refresh-token|forgot-password|verify-reset-code|reset-password)$/i.test(
      (originalRequest?.url || "").split("?")[0],
    );
    if (error.response?.status === 401 && !originalRequest._retry && !isAuthCall) {
      if (isRefreshing) {
        return new Promise<string | null>(function (resolve, reject) {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return axiosIns(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Attempt to refresh token
        const { data } = await axios.post(
          `${import.meta.env.VITE_BACKEND_URL}/api/auth/refresh-token`,
          {},
          { withCredentials: true },
        );

        const newToken = data?.data?.accessToken;

        if (newToken) {
          localStorage.setItem("accessToken", newToken);
          axiosIns.defaults.headers.common.Authorization = `Bearer ${newToken}`;
          processQueue(null, newToken);

          // Retry original request
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return axiosIns(originalRequest);
        } else {
          throw new Error("No access token returned from refresh");
        }
      } catch (refreshError) {
        processQueue(refreshError, null);
        localStorage.removeItem("accessToken");

        // Use the static message instance if available, otherwise fallback to console
        if (messageApi) {
          messageApi.error("Session expired. Please login again.");
        }

        // Redirect to login (window.location is safest for non-React files)
        if (window.location.pathname !== "/login") {
          window.location.href = "/login";
        }

        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    // Server faults go to error tracking (no-op without a DSN). Only method, route and
    // status are sent: no query string, headers or bodies.
    if (error.response && error.response.status >= 500) {
      reportError(new Error(`API ${error.response.status} ${(originalRequest?.method || "get").toUpperCase()} ${stripQuery(originalRequest?.url || "")}`), {
        status: error.response.status,
      });
    }

    // Global Error Handling for other errors (500, 403, etc.)
    if (error.response && error.response.status !== 401) {
      // Check if the request explicitly opted out of global error toasts
      if (originalRequest?.silent) {
        return Promise.reject(error);
      }

      const resData = error.response?.data as string | { message?: string; error?: string } | undefined;
      let errorMessage =
        (typeof resData === "string" ? resData : resData?.message || resData?.error) ||
        "An unexpected error occurred.";

      // If backend returned a generic or unhelpful "Error", attach HTTP status & route for clarity
      if (!errorMessage || errorMessage.trim().toLowerCase() === "error") {
        const route = originalRequest?.url?.split("?")[0] || "endpoint";
        errorMessage = `Error (${error.response.status}): Request to ${route} failed`;
      }

      if (messageApi) {
        // Prevent spamming errors if multiple requests fail at once
        messageApi.open({
          type: "error",
          content: errorMessage,
          key: "api_error_message", // Unique key prevents duplicates
        });
      }
    } else if (error.code === "ERR_NETWORK") {
      if (originalRequest?.silent) {
        return Promise.reject(error);
      }
      if (messageApi) {
        messageApi.open({
          type: "error",
          content: "Network error. Please check your connection.",
          key: "network_error",
        });
      }
    }

    return Promise.reject(error);
  },
);

export default axiosIns;
