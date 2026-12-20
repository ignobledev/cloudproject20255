import { NIMBUS_CONFIG } from "@/config/nimbus.config";

export type PlacementPolicy = "Best-Fit" | "First-Fit";
export type VmState = "Running" | "Stopped" | "Terminated";

export interface HostRecord {
  id: string;
  name: string;
  maxVcpu: number;
  maxRamGb: number;
}

export interface VmRecord {
  id: string;
  name: string;
  tenant: string;
  vcpu: number;
  ramGb: number;
  osImage: string;
  hostId: string | null;
  state: VmState;
  createdAt: string;
}

export interface EventLogEntry {
  id: string;
  vmId: string;
  vmName: string;
  tenant: string;
  type: "CREATED" | "STARTED" | "STOPPED" | "TERMINATED" | "MIGRATED";
  fromHostId: string | null;
  toHostId: string | null;
  timestamp: string;
}

export function createInitialHosts(): HostRecord[] {
  return Array.from({ length: NIMBUS_CONFIG.hostCount }, (_, i) => ({
    id: `host-${i + 1}`,
    name: `Host-${i + 1}`,
    maxVcpu: NIMBUS_CONFIG.maxVcpuPerHost,
    maxRamGb: NIMBUS_CONFIG.ramGbPerHost,
  }));
}

export function getHostUsage(host: HostRecord, vms: VmRecord[]) {
  // Stopped VMs free their vCPU and RAM; Terminated VMs are released
  const activeVms = vms.filter((vm) => vm.hostId === host.id && vm.state === "Running");
  const usedVcpu = activeVms.reduce((acc, vm) => acc + vm.vcpu, 0);
  const usedRamGb = activeVms.reduce((acc, vm) => acc + vm.ramGb, 0);
  return {
    usedVcpu,
    freeVcpu: host.maxVcpu - usedVcpu,
    usedRamGb,
    freeRamGb: host.maxRamGb - usedRamGb,
  };
}

export function selectHostForVm(
  hosts: HostRecord[],
  vms: VmRecord[],
  reqVcpu: number,
  reqRamGb: number,
  policy: PlacementPolicy,
  preferredHostId?: string
): { host: HostRecord | null; reason?: string } {
  if (reqVcpu <= 0 || reqRamGb <= 0) {
    return { host: null, reason: "vCPU and RAM must be positive numbers." };
  }
  if (reqVcpu > NIMBUS_CONFIG.maxVcpuPerHost) {
    return {
      host: null,
      reason: `Requested ${reqVcpu} vCPU exceeds max ${NIMBUS_CONFIG.maxVcpuPerHost} vCPU per host.`,
    };
  }
  if (reqRamGb > NIMBUS_CONFIG.ramGbPerHost) {
    return {
      host: null,
      reason: `Requested ${reqRamGb} GB RAM exceeds host capacity of ${NIMBUS_CONFIG.ramGbPerHost} GB.`,
    };
  }

  const candidates = hosts
    .filter((h) => !preferredHostId || h.id === preferredHostId)
    .map((host) => ({ host, usage: getHostUsage(host, vms) }))
    .filter(({ usage }) => usage.freeVcpu >= reqVcpu && usage.freeRamGb >= reqRamGb);

  if (candidates.length === 0) {
    const maxFreeRam = Math.max(...hosts.map((h) => getHostUsage(h, vms).freeRamGb));
    const maxFreeVcpu = Math.max(...hosts.map((h) => getHostUsage(h, vms).freeVcpu));
    if (maxFreeRam < reqRamGb) {
      return { host: null, reason: `No host has ${reqRamGb} GB free RAM.` };
    }
    if (maxFreeVcpu < reqVcpu) {
      return { host: null, reason: `No host has ${reqVcpu} free vCPU.` };
    }
    return {
      host: null,
      reason: `No single host has both ${reqVcpu} free vCPU and ${reqRamGb} GB free RAM together.`,
    };
  }

  if (policy === "First-Fit") {
    return { host: candidates[0].host };
  }

  // Best-Fit: pick host leaving the smallest remaining combined slack
  candidates.sort((a, b) => {
    const slackA = a.usage.freeVcpu - reqVcpu + (a.usage.freeRamGb - reqRamGb);
    const slackB = b.usage.freeVcpu - reqVcpu + (b.usage.freeRamGb - reqRamGb);
    return slackA - slackB;
  });

  return { host: candidates[0].host };
}

export function calculateBillsFromEvents(
  vms: VmRecord[],
  events: EventLogEntry[],
  nowIso: string = new Date().toISOString()
) {
  const vmMap = new Map(vms.map((v) => [v.id, v]));
  const runningStart = new Map<string, number>();
  const runningHoursByVm = new Map<string, number>();

  const sorted = [...events].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  for (const ev of sorted) {
    const t = new Date(ev.timestamp).getTime();
    if (ev.type === "CREATED" || ev.type === "STARTED") {
      const vm = vmMap.get(ev.vmId);
      if (vm && vm.state === "Running" && !runningStart.has(ev.vmId)) {
        runningStart.set(ev.vmId, t);
      } else if (ev.type === "STARTED" && !runningStart.has(ev.vmId)) {
        runningStart.set(ev.vmId, t);
      }
    } else if (ev.type === "STOPPED" || ev.type === "TERMINATED") {
      const start = runningStart.get(ev.vmId);
      if (start !== undefined) {
        const hours = Math.max(0, (t - start) / (1000 * 60 * 60));
        runningHoursByVm.set(ev.vmId, (runningHoursByVm.get(ev.vmId) ?? 0) + hours);
        runningStart.delete(ev.vmId);
      }
    }
  }

  const nowMs = new Date(nowIso).getTime();
  for (const vm of vms) {
    if (vm.state === "Running") {
      const start = runningStart.get(vm.id);
      if (start !== undefined) {
        const hours = Math.max(0, (nowMs - start) / (1000 * 60 * 60));
        runningHoursByVm.set(vm.id, (runningHoursByVm.get(vm.id) ?? 0) + hours);
      }
    }
  }

  const tenantTotals = new Map<
    string,
    { tenant: string; runningHours: number; vcpuCost: number; ramCost: number; totalInr: number }
  >();

  for (const vm of vms) {
    const hrs = Number((runningHoursByVm.get(vm.id) ?? 0).toFixed(4));
    const vcpuCost = hrs * vm.vcpu * NIMBUS_CONFIG.billing.vcpuPerHourInr;
    const ramCost = hrs * vm.ramGb * NIMBUS_CONFIG.billing.ramGbPerHourInr;
    const prev = tenantTotals.get(vm.tenant) ?? {
      tenant: vm.tenant,
      runningHours: 0,
      vcpuCost: 0,
      ramCost: 0,
      totalInr: 0,
    };
    prev.runningHours = Number((prev.runningHours + hrs).toFixed(4));
    prev.vcpuCost = Number((prev.vcpuCost + vcpuCost).toFixed(2));
    prev.ramCost = Number((prev.ramCost + ramCost).toFixed(2));
    prev.totalInr = Number((prev.vcpuCost + prev.ramCost).toFixed(2));
    tenantTotals.set(vm.tenant, prev);
  }

  return Array.from(tenantTotals.values());
}
