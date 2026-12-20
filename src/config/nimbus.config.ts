export const NIMBUS_CONFIG = {
  problemNumber: 1,
  projectName: "NimbusLab",
  hostCount: 4,
  physicalCoresPerHost: 16,
  cpuOvercommitRatio: 1.5, // 24 vCPU per host
  maxVcpuPerHost: 24,
  ramGbPerHost: 32, // Never overcommitted
  defaultPolicy: "Best-Fit" as "Best-Fit" | "First-Fit",
  billing: {
    vcpuPerHourInr: 3,
    ramGbPerHourInr: 0.5,
  },
  osImages: [
    "Ubuntu 24.04 LTS",
    "Debian 12 Bookworm",
    "Rocky Linux 9",
    "Alpine Linux 3.20",
  ],
} as const;
