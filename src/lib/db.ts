import { Pool } from "pg";
import {
  createInitialHosts,
  EventLogEntry,
  HostRecord,
  PlacementPolicy,
  VmRecord,
} from "@/lib/nimbusEngine";
import { NIMBUS_CONFIG } from "@/config/nimbus.config";

declare global {
  // eslint-disable-next-line no-var
  var __nimbusPool: Pool | undefined;
}

function getPool(): Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured in environment variables.");
  }
  if (!global.__nimbusPool) {
    global.__nimbusPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    });
  }
  return global.__nimbusPool;
}

export interface NimbusState {
  policy: PlacementPolicy;
  hosts: HostRecord[];
  vms: VmRecord[];
  events: EventLogEntry[];
}

export async function ensureSchemaAndSeed(): Promise<void> {
  const pool = getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS nimbus_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS nimbus_hosts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      max_vcpu INT NOT NULL,
      max_ram_gb INT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS nimbus_vms (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tenant TEXT NOT NULL,
      vcpu INT NOT NULL,
      ram_gb INT NOT NULL,
      os_image TEXT NOT NULL,
      host_id TEXT,
      state TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS nimbus_events (
      id TEXT PRIMARY KEY,
      vm_id TEXT NOT NULL,
      vm_name TEXT NOT NULL,
      tenant TEXT NOT NULL,
      type TEXT NOT NULL,
      from_host_id TEXT,
      to_host_id TEXT,
      timestamp TEXT NOT NULL
    );
  `);

  await pool.query(
    `INSERT INTO nimbus_meta (key, value) VALUES ('policy', $1) ON CONFLICT (key) DO NOTHING`,
    [NIMBUS_CONFIG.defaultPolicy]
  );

  const existingHosts = await pool.query(`SELECT COUNT(*)::int AS count FROM nimbus_hosts`);
  if (existingHosts.rows[0].count === 0) {
    for (const h of createInitialHosts()) {
      await pool.query(
        `INSERT INTO nimbus_hosts (id, name, max_vcpu, max_ram_gb) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
        [h.id, h.name, h.maxVcpu, h.maxRamGb]
      );
    }
  }
}

export async function loadNimbusState(): Promise<NimbusState> {
  await ensureSchemaAndSeed();
  const pool = getPool();

  const [metaRes, hostsRes, vmsRes, eventsRes] = await Promise.all([
    pool.query(`SELECT value FROM nimbus_meta WHERE key = 'policy'`),
    pool.query(`SELECT id, name, max_vcpu AS "maxVcpu", max_ram_gb AS "maxRamGb" FROM nimbus_hosts ORDER BY id`),
    pool.query(
      `SELECT id, name, tenant, vcpu, ram_gb AS "ramGb", os_image AS "osImage", host_id AS "hostId", state, created_at AS "createdAt" FROM nimbus_vms ORDER BY created_at DESC`
    ),
    pool.query(
      `SELECT id, vm_id AS "vmId", vm_name AS "vmName", tenant, type, from_host_id AS "fromHostId", to_host_id AS "toHostId", timestamp FROM nimbus_events ORDER BY timestamp DESC`
    ),
  ]);

  const policy: PlacementPolicy =
    metaRes.rows[0]?.value === "First-Fit" ? "First-Fit" : "Best-Fit";

  return {
    policy,
    hosts: hostsRes.rows,
    vms: vmsRes.rows,
    events: eventsRes.rows,
  };
}

export async function setPlacementPolicy(policy: PlacementPolicy): Promise<void> {
  await ensureSchemaAndSeed();
  const pool = getPool();
  await pool.query(
    `INSERT INTO nimbus_meta (key, value) VALUES ('policy', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [policy]
  );
}

export async function saveVmAndEvent(vm: VmRecord, event: EventLogEntry): Promise<void> {
  await ensureSchemaAndSeed();
  const pool = getPool();
  await pool.query(
    `INSERT INTO nimbus_vms (id, name, tenant, vcpu, ram_gb, os_image, host_id, state, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO UPDATE SET
       host_id = EXCLUDED.host_id,
       state = EXCLUDED.state`,
    [vm.id, vm.name, vm.tenant, vm.vcpu, vm.ramGb, vm.osImage, vm.hostId, vm.state, vm.createdAt]
  );
  await pool.query(
    `INSERT INTO nimbus_events (id, vm_id, vm_name, tenant, type, from_host_id, to_host_id, timestamp)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [event.id, event.vmId, event.vmName, event.tenant, event.type, event.fromHostId, event.toHostId, event.timestamp]
  );
}
