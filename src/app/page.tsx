"use client";

import React, { useCallback, useEffect, useState } from "react";
import { NIMBUS_CONFIG } from "@/config/nimbus.config";

interface HostCard {
  id: string;
  name: string;
  maxVcpu: number;
  maxRamGb: number;
  usage: {
    usedVcpu: number;
    freeVcpu: number;
    usedRamGb: number;
    freeRamGb: number;
  };
}

interface VmItem {
  id: string;
  name: string;
  tenant: string;
  vcpu: number;
  ramGb: number;
  osImage: string;
  hostId: string | null;
  state: "Running" | "Stopped" | "Terminated";
  createdAt: string;
}

interface EventItem {
  id: string;
  vmId: string;
  vmName: string;
  tenant: string;
  type: string;
  fromHostId: string | null;
  toHostId: string | null;
  timestamp: string;
}

interface BillItem {
  tenant: string;
  runningHours: number;
  vcpuCost: number;
  ramCost: number;
  totalInr: number;
}

export default function NimbusLabPage() {
  const [role, setRole] = useState<"tenant" | "admin">("admin");
  const [tenantName, setTenantName] = useState("team-alpha");
  const [policy, setPolicy] = useState<"Best-Fit" | "First-Fit">("Best-Fit");
  const [hosts, setHosts] = useState<HostCard[]>([]);
  const [vms, setVms] = useState<VmItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [bills, setBills] = useState<BillItem[]>([]);
  const [message, setMessage] = useState<string>("");
  const [error, setError] = useState<string>("");

  // Create VM form state
  const [vmName, setVmName] = useState("lab-vm-1");
  const [vmTenant, setVmTenant] = useState("team-alpha");
  const [vcpu, setVcpu] = useState(4);
  const [ramGb, setRamGb] = useState(8);
  const [osImage, setOsImage] = useState<string>(NIMBUS_CONFIG.osImages[0]);
  const [migrateTargets, setMigrateTargets] = useState<Record<string, string>>({});

  const refreshState = useCallback(async () => {
    const query = new URLSearchParams({ role, tenant: tenantName });
    const res = await fetch(`/api/state?${query.toString()}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to load NimbusLab state.");
      return;
    }
    setPolicy(data.policy);
    setHosts(data.hosts);
    setVms(data.vms);
    setEvents(data.events);
    setBills(data.bills);
  }, [role, tenantName]);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  const sendAction = async (payload: Record<string, unknown>) => {
    setError("");
    setMessage("");
    const res = await fetch("/api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Action rejected.");
      return;
    }
    setMessage("Updated successfully.");
    await refreshState();
  };

  return (
    <main style={{ maxWidth: 1120, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <h1>NimbusLab — Mini IaaS Console</h1>
      <p>
        4 Hosts • 16 cores / 32 GB RAM each • 1.5x CPU overcommit (24 vCPU) • No RAM overcommit •
        ₹{NIMBUS_CONFIG.billing.vcpuPerHourInr}/vCPU-hr + ₹{NIMBUS_CONFIG.billing.ramGbPerHourInr}/GB-hr RAM
      </p>

      <section style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", marginTop: 16 }}>
        <label>
          View As:
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "tenant" | "admin")}
            style={{ marginLeft: 8, padding: 6 }}
          >
            <option value="admin">Admin (All VMs & Hosts)</option>
            <option value="tenant">Tenant (Isolated View)</option>
          </select>
        </label>

        {role === "tenant" && (
          <label>
            Tenant ID:
            <input
              value={tenantName}
              onChange={(e) => setTenantName(e.target.value)}
              style={{ marginLeft: 8, padding: 6 }}
            />
          </label>
        )}

        <label>
          Placement Policy:
          <select
            disabled={role !== "admin"}
            value={policy}
            onChange={(e) => sendAction({ action: "set-policy", policy: e.target.value })}
            style={{ marginLeft: 8, padding: 6 }}
          >
            <option value="Best-Fit">Best-Fit</option>
            <option value="First-Fit">First-Fit</option>
          </select>
        </label>
      </section>

      {error && (
        <div style={{ marginTop: 12, padding: 10, background: "#fee2e2", color: "#991b1b", borderRadius: 6 }}>
          {error}
        </div>
      )}
      {message && (
        <div style={{ marginTop: 12, padding: 10, background: "#dcfce7", color: "#166534", borderRadius: 6 }}>
          {message}
        </div>
      )}

      <section style={{ marginTop: 24 }}>
        <h2>Host Dashboard</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 12 }}>
          {hosts.map((h) => (
            <div key={h.id} style={{ border: "1px solid #cbd5e1", borderRadius: 8, padding: 12 }}>
              <strong>{h.name}</strong> ({h.id})
              <div>Physical: 16 cores / {h.maxRamGb} GB RAM</div>
              <div>Virtual Cap: {h.maxVcpu} vCPU / {h.maxRamGb} GB RAM</div>
              <div>
                vCPU: {h.usage.usedVcpu} used / <strong>{h.usage.freeVcpu} free</strong>
              </div>
              <div>
                RAM: {h.usage.usedRamGb} GB used / <strong>{h.usage.freeRamGb} GB free</strong>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginTop: 24, border: "1px solid #cbd5e1", borderRadius: 8, padding: 16 }}>
        <h2>Create VM</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
          <label>
            VM Name
            <input value={vmName} onChange={(e) => setVmName(e.target.value)} style={{ display: "block", width: "100%", padding: 6 }} />
          </label>
          <label>
            Tenant
            <input value={vmTenant} onChange={(e) => setVmTenant(e.target.value)} style={{ display: "block", width: "100%", padding: 6 }} />
          </label>
          <label>
            vCPU
            <input type="number" min={1} value={vcpu} onChange={(e) => setVcpu(Number(e.target.value))} style={{ display: "block", width: "100%", padding: 6 }} />
          </label>
          <label>
            RAM (GB)
            <input type="number" min={1} value={ramGb} onChange={(e) => setRamGb(Number(e.target.value))} style={{ display: "block", width: "100%", padding: 6 }} />
          </label>
          <label>
            OS Image
            <select value={osImage} onChange={(e) => setOsImage(e.target.value)} style={{ display: "block", width: "100%", padding: 6 }}>
              {NIMBUS_CONFIG.osImages.map((img:string) => (
                <option key={img} value={img}>{img}</option>
              ))}
            </select>
          </label>
        </div>
        <button
          onClick={() =>
            sendAction({
              action: "create-vm",
              name: vmName,
              tenant: vmTenant,
              vcpu,
              ramGb,
              osImage,
            })
          }
          style={{ marginTop: 12, padding: "8px 16px", cursor: "pointer" }}
        >
          Launch VM ({policy})
        </button>
      </section>

      <section style={{ marginTop: 24 }}>
        <h2>Virtual Machines & Lifecycle</h2>
        <table border={1} cellPadding={8} cellSpacing={0} style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Tenant</th>
              <th>Size</th>
              <th>OS</th>
              <th>Host</th>
              <th>State</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {vms.map((vm) => (
              <tr key={vm.id}>
                <td>{vm.name}</td>
                <td>{vm.tenant}</td>
                <td>{vm.vcpu} vCPU / {vm.ramGb} GB</td>
                <td>{vm.osImage}</td>
                <td>{vm.hostId || "—"}</td>
                <td><strong>{vm.state}</strong></td>
                <td style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {vm.state === "Running" && (
                    <button onClick={() => sendAction({ action: "lifecycle", vmId: vm.id, targetState: "Stopped" })}>
                      Stop
                    </button>
                  )}
                  {vm.state === "Stopped" && (
                    <button onClick={() => sendAction({ action: "lifecycle", vmId: vm.id, targetState: "Running" })}>
                      Start
                    </button>
                  )}
                  {vm.state !== "Terminated" && (
                    <button onClick={() => sendAction({ action: "lifecycle", vmId: vm.id, targetState: "Terminated" })}>
                      Terminate
                    </button>
                  )}
                  {role === "admin" && vm.state === "Running" && (
                    <>
                      <select
                        value={migrateTargets[vm.id] || ""}
                        onChange={(e) =>
                          setMigrateTargets((prev) => ({ ...prev, [vm.id]: e.target.value }))
                        }
                      >
                        <option value="">Migrate to...</option>
                        {hosts.map((h) => (
                          <option key={h.id} value={h.id}>{h.name}</option>
                        ))}
                      </select>
                      <button
                        onClick={() =>
                          migrateTargets[vm.id] &&
                          sendAction({
                            action: "migrate",
                            vmId: vm.id,
                            targetHostId: migrateTargets[vm.id],
                          })
                        }
                      >
                        Migrate
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section style={{ marginTop: 24 }}>
        <h2>Event-Log Metering & Billing (₹)</h2>
        <table border={1} cellPadding={8} cellSpacing={0} style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th>Tenant</th>
              <th>Running Hours</th>
              <th>vCPU Cost</th>
              <th>RAM Cost</th>
              <th>Total Bill</th>
            </tr>
          </thead>
          <tbody>
            {bills.map((b) => (
              <tr key={b.tenant}>
                <td>{b.tenant}</td>
                <td>{b.runningHours} hrs</td>
                <td>₹{b.vcpuCost}</td>
                <td>₹{b.ramCost}</td>
                <td><strong>₹{b.totalInr}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section style={{ marginTop: 24 }}>
        <h2>Event Log</h2>
        <ul>
          {events.map((ev) => (
            <li key={ev.id}>
              [{ev.timestamp}] <strong>{ev.type}</strong> — VM <code>{ev.vmName}</code> ({ev.tenant})
              {ev.fromHostId || ev.toHostId ? ` (${ev.fromHostId || "none"} -> ${ev.toHostId || "none"})` : ""}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
