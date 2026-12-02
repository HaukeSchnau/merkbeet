import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { resolvePlants } from "#/sync/merge.ts";
import type { GardenSnapshot, PlantChange } from "#/sync/types.ts";

/**
 * Fährt den echten Server in einem eigenen Prozess hoch und spricht ihn über
 * HTTP an -- Auth, Schema, Transaktion und SQLite werden also mitgeprüft.
 */

const PASSCODE = "test-code-fuer-die-familie";
const PORT = 8791;
const base = `http://127.0.0.1:${PORT}`;

let stateDir: string;
let child: ChildProcess;

// Die gebundene Zugangscode-Datei eines Dev-Workspaces darf den Testcode nicht überschreiben.
const serverEnv = () => ({
  // oxlint-disable-next-line node/no-process-env -- Der Dienst erbt PATH und den Rest der Testumgebung.
  ...process.env,
  MERKBEET_HOST: "127.0.0.1",
  MERKBEET_PORT: String(PORT),
  MERKBEET_STATE_DIR: stateDir,
  MERKBEET_PASSCODE: PASSCODE,
  MERKBEET_PASSCODE_FILE: "",
});

/** Eine Anfrage mit Kopfzeilen als einfachem Objekt, damit sie sich mit dem Zugangscode verbinden. */
interface ApiRequest extends Omit<RequestInit, "headers"> {
  headers?: Record<string, string>;
}

const api = (path: string, init: ApiRequest = {}) =>
  fetch(`${base}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${PASSCODE}`,
      "content-type": "application/json",
      ...init.headers,
    },
  });

const push = async (changes: PlantChange[]): Promise<GardenSnapshot> => {
  const response = await api("/api/garden", { method: "POST", body: JSON.stringify({ changes }) });
  expect(response.status).toBe(200);

  return (await response.json()) as GardenSnapshot;
};

/** Startet den Dienst unter Bun, wie in Produktion, und wartet auf seine Startmeldung. */
const startServer = async () => {
  child = spawn("bun", ["server/index.ts"], {
    env: serverEnv(),
    stdio: ["ignore", "pipe", "ignore"],
  });

  const started = new Promise<boolean>((resolve) => {
    let output = "";

    child.stdout?.on("data", (chunk) => {
      output += String(chunk);

      if (output.includes("Merkbeet-Sync auf")) resolve(true);
    });
    child.once("exit", () => resolve(false));
  });

  expect(await started, "Server ist nicht gestartet").toBe(true);
};

beforeAll(async () => {
  stateDir = mkdtempSync(join(tmpdir(), "merkbeet-test-"));
  await startServer();
});

afterAll(() => {
  child?.kill();
  rmSync(stateDir, { recursive: true, force: true });
});

describe("Zugang", () => {
  it("weist Anfragen ohne Code ab", async () => {
    expect((await fetch(`${base}/api/garden`)).status).toBe(401);
  });

  it("weist einen falschen Code ab", async () => {
    const response = await fetch(`${base}/api/garden`, {
      headers: { authorization: "Bearer falsch" },
    });

    expect(response.status).toBe(401);
  });

  it("lässt Fotos ohne Code abrufen, aber nicht hochladen", async () => {
    expect((await fetch(`${base}/api/photos`, { method: "POST" })).status).toBe(401);
    expect((await fetch(`${base}/api/photos/nichtexistent.jpg`)).status).toBe(404);
  });
});

describe("Schema", () => {
  it("weist unbekannte Arten ab", async () => {
    const response = await api("/api/garden", {
      method: "POST",
      body: JSON.stringify({ changes: [{ id: "x", speciesId: "kaktus" }] }),
    });

    expect(response.status).toBe(400);
  });

  it("weist unsinnige Durchmesser ab", async () => {
    const response = await api("/api/garden", {
      method: "POST",
      body: JSON.stringify({ changes: [{ id: "rose-w1", fields: { diameterMeters: 9999 } }] }),
    });

    expect(response.status).toBe(400);
  });
});

describe("Sync", () => {
  it("zählt die Revision hoch und gibt den Stand zurück", async () => {
    const before = ((await (await api("/api/garden")).json()) as GardenSnapshot).revision;
    const after = await push([{ id: "rose-w1", fields: { notes: "erste Notiz" } }]);
    expect(after.revision).toBe(before + 1);
    expect(after.records["rose-w1"]?.fields.notes?.value).toBe("erste Notiz");
  });

  it("antwortet bei unveränderter Revision ohne Daten", async () => {
    const snapshot = (await (await api("/api/garden")).json()) as GardenSnapshot;
    const again = await (await api(`/api/garden?revision=${snapshot.revision}`)).json();
    expect(again).toEqual({ revision: snapshot.revision, unchanged: true });
  });

  it("führt gleichzeitige Änderungen an verschiedenen Feldern zusammen", async () => {
    await push([{ id: "hydrangea-s1", fields: { position: { x: 5, y: 6 } } }]);
    const snapshot = await push([{ id: "hydrangea-s1", fields: { notes: "von der Mutter" } }]);

    const plant = resolvePlants(snapshot.records).find((p) => p.id === "hydrangea-s1");
    expect(plant?.position).toEqual({ x: 5, y: 6 });
    expect(plant?.notes).toBe("von der Mutter");
  });

  it("hält drei gleichzeitig sendende Geräte auseinander", async () => {
    const snapshots = await Promise.all([
      push([{ id: "rose-s1", fields: { notes: "Vater" } }]),
      push([{ id: "rose-s2", fields: { notes: "Mutter" } }]),
      push([{ id: "rose-s3", fields: { notes: "PC" } }]),
    ]);

    // Jede Änderung muss angekommen sein, egal wer zuerst dran war.
    const final = (await (await api("/api/garden")).json()) as GardenSnapshot;
    expect(final.records["rose-s1"]?.fields.notes?.value).toBe("Vater");
    expect(final.records["rose-s2"]?.fields.notes?.value).toBe("Mutter");
    expect(final.records["rose-s3"]?.fields.notes?.value).toBe("PC");
    // Und jede Antwort muss eine eigene Revision getragen haben.
    expect(new Set(snapshots.map((s) => s.revision)).size).toBe(3);
  });

  it("nimmt ein Foto an und liefert es wieder aus", async () => {
    const png = Buffer.from(
      "89504e470d0a1a0a0000000d494844520000000100000001080600000" +
        "01f15c4890000000a49444154789c6300010000050001".padEnd(46, "0"),
      "hex",
    );

    const upload = await fetch(`${base}/api/photos`, {
      method: "POST",
      headers: { authorization: `Bearer ${PASSCODE}`, "content-type": "image/png" },
      body: png,
    });

    expect(upload.status).toBe(200);
    const { photoUri } = (await upload.json()) as { photoUri: string };
    expect(photoUri).toMatch(/^\/api\/photos\/[a-f0-9]{32}\.png$/);

    const fetched = await fetch(`${base}${photoUri}`);
    expect(fetched.status).toBe(200);
    expect(new Uint8Array(await fetched.arrayBuffer()).length).toBe(png.length);
  });

  it("lehnt Dateien ab, die keine Bilder sind", async () => {
    const response = await fetch(`${base}/api/photos`, {
      method: "POST",
      headers: { authorization: `Bearer ${PASSCODE}`, "content-type": "application/zip" },
      body: Buffer.from("PK"),
    });

    expect(response.status).toBe(415);
  });
});

describe("Dauerhaftigkeit", () => {
  it("hält den Stand über einen Neustart", async () => {
    await push([{ id: "grass-w1", fields: { name: "Haaresgras" } }]);
    const exited = once(child, "exit");
    child.kill();
    await exited;
    await startServer();

    const snapshot = (await (await api("/api/garden")).json()) as GardenSnapshot;
    expect(snapshot.records["grass-w1"]?.fields.name?.value).toBe("Haaresgras");
  });
});
