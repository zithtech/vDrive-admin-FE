import type { Driver } from "../store/slices/driverSlice";

export const COMPLETED_ONBOARDING_STATUSES = [
  "ONBOARDING_COMPLETED",
  "SUBSCRIPTION_ACTIVE",
  "ACTIVE",
] as const;

export const MANDATORY_DOCUMENT_TYPES = [
  "profile_selfie",
  "aadhar_card",
  "pan_card",
  "driving_license",
] as const;

export type VerificationStageState =
  | "verified"
  | "in_progress"
  | "retest"
  | "rejected"
  | "pending";

export interface VerificationStageStatus {
  key: "documents" | "videoKyc" | "drivingTest";
  stepNumber: 1 | 2 | 3;
  title: string;
  shortTitle: string;
  label: string;
  state: VerificationStageState;
  detail?: string;
}

export interface DriverVerificationSummary {
  docsVerifiedCount: number;
  docsTotalCount: number;
  docs: VerificationStageStatus;
  videoKyc: VerificationStageStatus;
  drivingTest: VerificationStageStatus;
  stages: [VerificationStageStatus, VerificationStageStatus, VerificationStageStatus];
  allStagesVerified: boolean;
  isCompleted: boolean;
  overallLabel: string;
  overallColor: string;
}

const POST_DOCS_ONBOARDING_STATUSES = new Set([
  "DOCUMENTS_APPROVED",
  "DOCUMENTS_VERIFIED",
  "VIDEO_KYC_WAITING",
  "VIDEO_KYC_RETRYING",
  "VIDEO_KYC_IN_PROGRESS",
  "VIDEO_KYC_PENDING_SCHEDULING",
  "VIDEO_KYC_SCHEDULED",
  "KYC_VERIFIED",
  "DRIVING_TEST_INTRO",
  "DRIVING_TEST_ELIGIBLE",
  "DRIVING_TEST_IN_PROGRESS",
  "DRIVING_TEST_SUBMITTED",
  "DRIVING_TEST_PENDING_APPROVAL",
  "DRIVING_TEST_RETEST_REQUIRED",
  "DRIVING_TEST_RETEST",
  "ONBOARDING_COMPLETED",
  "SUBSCRIPTION_ACTIVE",
  "ACTIVE",
]);

const POST_KYC_ONBOARDING_STATUSES = new Set([
  "KYC_VERIFIED",
  "DRIVING_TEST_INTRO",
  "DRIVING_TEST_ELIGIBLE",
  "DRIVING_TEST_IN_PROGRESS",
  "DRIVING_TEST_SUBMITTED",
  "DRIVING_TEST_PENDING_APPROVAL",
  "DRIVING_TEST_RETEST_REQUIRED",
  "DRIVING_TEST_RETEST",
  "ONBOARDING_COMPLETED",
  "SUBSCRIPTION_ACTIVE",
  "ACTIVE",
]);

/**
 * Returns true only once all onboarding verification stages are finished and the driver
 * belongs on the active Drivers fleet page rather than Driver Applications.
 */
export function isOnboardingCompleted(driver: Driver): boolean {
  if (!driver) return false;
  if (
    driver.status === "pending" ||
    driver.status === "pending_verification" ||
    driver.status === "rejected"
  ) {
    return false;
  }

  const onboardingStatus = String(driver.onboarding_status || "").toUpperCase();
  if (onboardingStatus) {
    return (COMPLETED_ONBOARDING_STATUSES as readonly string[]).includes(onboardingStatus);
  }

  // Legacy active/restricted fleet drivers created without onboarding_status
  return ["active", "inactive", "suspended", "blocked"].includes(driver.status);
}

const DRIVING_TEST_STAGE_STATUSES = new Set([
  "KYC_VERIFIED",
  "DRIVING_TEST_INTRO",
  "DRIVING_TEST_ELIGIBLE",
  "DRIVING_TEST_IN_PROGRESS",
  "DRIVING_TEST_SUBMITTED",
  "DRIVING_TEST_PENDING_APPROVAL",
  "DRIVING_TEST_RETEST_REQUIRED",
  "DRIVING_TEST_RETEST",
]);

/**
 * Returns true when a driver has passed Video KYC and is currently in Stage 3 (Driving Test)
 * awaiting test completion, assessment review, or retest.
 */
export function isDrivingTestStageDriver(driver: Driver): boolean {
  if (!driver || driver.status === "rejected" || isOnboardingCompleted(driver)) return false;
  const onboarding = String(driver.onboarding_status || "").toUpperCase();
  if (DRIVING_TEST_STAGE_STATUSES.has(onboarding)) return true;
  const summary = getDriverVerificationSummary(driver);
  return summary.videoKyc.state === "verified" && !summary.allStagesVerified;
}

/**
 * Computes consistent 3-stage verification progress (Documents -> Video KYC -> Driving Test)
 * for display in tables, modals, filters, and approval guards.
 */
export function getDriverVerificationSummary(driver: Driver): DriverVerificationSummary {
  const onboarding = String(driver?.onboarding_status || "").toUpperCase();
  const isCompleted = isOnboardingCompleted(driver);
  const isOfflineDriver = String(driver?.signup_source || "").toLowerCase() === "offline";

  // 1. Documents stage
  const docs = Array.isArray(driver?.documents) ? driver.documents : [];
  const docStatusByType = new Map<string, string>();
  for (const doc of docs) {
    const docRecord = doc as {
      document_type?: string;
      license_status?: string;
      status?: string;
    };
    const type = String(docRecord.document_type || "")
      .toLowerCase()
      .replace("aadhaar_card", "aadhar_card");
    const status = String(docRecord.license_status || docRecord.status || "pending").toLowerCase();
    docStatusByType.set(type, status);
  }

  const docsVerifiedCount = MANDATORY_DOCUMENT_TYPES.filter(
    (type) => docStatusByType.get(type) === "verified",
  ).length;
  const anyDocRejected = MANDATORY_DOCUMENT_TYPES.some(
    (type) => docStatusByType.get(type) === "rejected",
  );
  const allDocsVerified =
    docsVerifiedCount === MANDATORY_DOCUMENT_TYPES.length ||
    POST_DOCS_ONBOARDING_STATUSES.has(onboarding) ||
    isCompleted;

  let docsStage: VerificationStageStatus;
  if (allDocsVerified && !anyDocRejected && onboarding !== "DOCS_REJECTED") {
    docsStage = {
      key: "documents",
      stepNumber: 1,
      title: "Documents Verification",
      shortTitle: "Docs",
      label: "Verified",
      state: "verified",
      detail: `${Math.max(docsVerifiedCount, MANDATORY_DOCUMENT_TYPES.length)}/${MANDATORY_DOCUMENT_TYPES.length} Verified`,
    };
  } else if (anyDocRejected || onboarding === "DOCS_REJECTED") {
    docsStage = {
      key: "documents",
      stepNumber: 1,
      title: "Documents Verification",
      shortTitle: "Docs",
      label: "Rejected",
      state: "rejected",
      detail: "Action Required",
    };
  } else if (onboarding === "DOCS_SUBMITTED" || docs.length > 0) {
    docsStage = {
      key: "documents",
      stepNumber: 1,
      title: "Documents Verification",
      shortTitle: "Docs",
      label: "Review Pending",
      state: "in_progress",
      detail: `${docsVerifiedCount}/${MANDATORY_DOCUMENT_TYPES.length} Verified`,
    };
  } else {
    docsStage = {
      key: "documents",
      stepNumber: 1,
      title: "Documents Verification",
      shortTitle: "Docs",
      label: "Not Uploaded",
      state: "pending",
      detail: `0/${MANDATORY_DOCUMENT_TYPES.length} Verified`,
    };
  }

  // 2. Video KYC stage
  const vkycSessionStatus = String(driver?.video_kyc?.status || "").toUpperCase();
  const isVkycVerified =
    vkycSessionStatus === "COMPLETED" ||
    POST_KYC_ONBOARDING_STATUSES.has(onboarding) ||
    isCompleted;

  let videoKycStage: VerificationStageStatus;
  if (isOfflineDriver && isCompleted && !driver?.video_kyc) {
    videoKycStage = {
      key: "videoKyc",
      stepNumber: 2,
      title: "Video KYC Verification",
      shortTitle: "Video KYC",
      label: "Offline Verified",
      state: "verified",
      detail: "Skipped (Offline)",
    };
  } else if (isVkycVerified) {
    videoKycStage = {
      key: "videoKyc",
      stepNumber: 2,
      title: "Video KYC Verification",
      shortTitle: "Video KYC",
      label: "Verified",
      state: "verified",
    };
  } else if (vkycSessionStatus === "REJECTED") {
    videoKycStage = {
      key: "videoKyc",
      stepNumber: 2,
      title: "Video KYC Verification",
      shortTitle: "Video KYC",
      label: "Rejected",
      state: "rejected",
    };
  } else if (onboarding === "VIDEO_KYC_IN_PROGRESS" || vkycSessionStatus === "IN_CALL") {
    videoKycStage = {
      key: "videoKyc",
      stepNumber: 2,
      title: "Video KYC Verification",
      shortTitle: "Video KYC",
      label: "In Call",
      state: "in_progress",
    };
  } else if (onboarding === "VIDEO_KYC_WAITING" || onboarding === "VIDEO_KYC_RETRYING") {
    videoKycStage = {
      key: "videoKyc",
      stepNumber: 2,
      title: "Video KYC Verification",
      shortTitle: "Video KYC",
      label: onboarding === "VIDEO_KYC_RETRYING" ? "Retrying" : "In Queue",
      state: "in_progress",
    };
  } else if (onboarding === "VIDEO_KYC_SCHEDULED" || vkycSessionStatus === "SCHEDULED") {
    videoKycStage = {
      key: "videoKyc",
      stepNumber: 2,
      title: "Video KYC Verification",
      shortTitle: "Video KYC",
      label: "Scheduled",
      state: "in_progress",
    };
  } else if (
    onboarding === "VIDEO_KYC_PENDING_SCHEDULING" ||
    vkycSessionStatus === "PENDING_SCHEDULING"
  ) {
    videoKycStage = {
      key: "videoKyc",
      stepNumber: 2,
      title: "Video KYC Verification",
      shortTitle: "Video KYC",
      label: "Needs Schedule",
      state: "retest",
    };
  } else if (docsStage.state === "verified") {
    videoKycStage = {
      key: "videoKyc",
      stepNumber: 2,
      title: "Video KYC Verification",
      shortTitle: "Video KYC",
      label: "Awaiting Call",
      state: "pending",
    };
  } else {
    videoKycStage = {
      key: "videoKyc",
      stepNumber: 2,
      title: "Video KYC Verification",
      shortTitle: "Video KYC",
      label: "Locked",
      state: "pending",
    };
  }

  // 3. Driving Test stage
  const testStatus = String(driver?.driving_test?.status || "").toUpperCase();
  const testDecision = String(driver?.driving_test?.admin_decision || "").toUpperCase();
  const testScore = driver?.driving_test?.score_override ?? driver?.driving_test?.drive_score;
  const scoreDetail =
    testScore !== null && testScore !== undefined ? `Score: ${testScore}/100` : undefined;

  let drivingTestStage: VerificationStageStatus;
  if (isOfflineDriver && isCompleted && !driver?.driving_test) {
    drivingTestStage = {
      key: "drivingTest",
      stepNumber: 3,
      title: "Driving Test Assessment",
      shortTitle: "Drive Test",
      label: "Offline Verified",
      state: "verified",
      detail: "Skipped (Offline)",
    };
  } else if (testDecision === "APPROVED" || isCompleted) {
    drivingTestStage = {
      key: "drivingTest",
      stepNumber: 3,
      title: "Driving Test Assessment",
      shortTitle: "Drive Test",
      label: "Passed",
      state: "verified",
      detail: scoreDetail,
    };
  } else if (
    testDecision === "REJECTED" ||
    onboarding === "REJECTED" ||
    driver?.status === "rejected"
  ) {
    drivingTestStage = {
      key: "drivingTest",
      stepNumber: 3,
      title: "Driving Test Assessment",
      shortTitle: "Drive Test",
      label: "Failed",
      state: "rejected",
      detail: scoreDetail,
    };
  } else if (
    testDecision === "RETEST_REQUESTED" ||
    onboarding === "DRIVING_TEST_RETEST_REQUIRED" ||
    onboarding === "DRIVING_TEST_RETEST"
  ) {
    drivingTestStage = {
      key: "drivingTest",
      stepNumber: 3,
      title: "Driving Test Assessment",
      shortTitle: "Drive Test",
      label: "Retest",
      state: "retest",
      detail: scoreDetail,
    };
  } else if (
    testStatus === "COMPLETED" ||
    onboarding === "DRIVING_TEST_SUBMITTED" ||
    onboarding === "DRIVING_TEST_PENDING_APPROVAL"
  ) {
    drivingTestStage = {
      key: "drivingTest",
      stepNumber: 3,
      title: "Driving Test Assessment",
      shortTitle: "Drive Test",
      label: "Pending Review",
      state: "in_progress",
      detail: scoreDetail,
    };
  } else if (testStatus === "IN_PROGRESS" || onboarding === "DRIVING_TEST_IN_PROGRESS") {
    drivingTestStage = {
      key: "drivingTest",
      stepNumber: 3,
      title: "Driving Test Assessment",
      shortTitle: "Drive Test",
      label: "In Progress",
      state: "in_progress",
    };
  } else if (videoKycStage.state === "verified") {
    drivingTestStage = {
      key: "drivingTest",
      stepNumber: 3,
      title: "Driving Test Assessment",
      shortTitle: "Drive Test",
      label: "Awaiting Test",
      state: "pending",
    };
  } else {
    drivingTestStage = {
      key: "drivingTest",
      stepNumber: 3,
      title: "Driving Test Assessment",
      shortTitle: "Drive Test",
      label: "Locked",
      state: "pending",
    };
  }

  const allStagesVerified =
    docsStage.state === "verified" &&
    videoKycStage.state === "verified" &&
    drivingTestStage.state === "verified";

  let overallLabel = "Docs Pending";
  let overallColor = "orange";
  if (driver?.status === "rejected" || onboarding === "REJECTED") {
    overallLabel = "Rejected";
    overallColor = "red";
  } else if (isOfflineDriver && isCompleted) {
    overallLabel = "Offline Onboarded";
    overallColor = "green";
  } else if (isCompleted || allStagesVerified) {
    overallLabel = "All Stages Verified";
    overallColor = "green";
  } else if (drivingTestStage.state === "retest") {
    overallLabel = "Driving Retest Required";
    overallColor = "purple";
  } else if (drivingTestStage.label === "Pending Review") {
    overallLabel = "Driving Test Review";
    overallColor = "geekblue";
  } else if (videoKycStage.state === "verified") {
    overallLabel = "Awaiting Driving Test";
    overallColor = "blue";
  } else if (videoKycStage.state === "in_progress" || videoKycStage.state === "retest") {
    overallLabel = `Video KYC: ${videoKycStage.label}`;
    overallColor = "cyan";
  } else if (docsStage.state === "verified") {
    overallLabel = "Docs Approved • Awaiting Video KYC";
    overallColor = "cyan";
  } else if (docsStage.state === "rejected") {
    overallLabel = "Docs Rejected";
    overallColor = "gold";
  } else if (docsStage.state === "in_progress") {
    overallLabel = "Docs Under Review";
    overallColor = "orange";
  }

  return {
    docsVerifiedCount,
    docsTotalCount: MANDATORY_DOCUMENT_TYPES.length,
    docs: docsStage,
    videoKyc: videoKycStage,
    drivingTest: drivingTestStage,
    stages: [docsStage, videoKycStage, drivingTestStage],
    allStagesVerified,
    isCompleted,
    overallLabel,
    overallColor,
  };
}
