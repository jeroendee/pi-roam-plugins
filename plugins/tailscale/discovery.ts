import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { isIPv4 } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
type Status = {
	BackendState: string;
	Peer?: Record<string, { HostName: string; TailscaleIPs: string[]; Online: boolean; sshHostKeys?: string[] }>;
};
export function machines(status: Status) {
	if (status.BackendState !== "Running") throw Error("Start Tailscale en log in.");
	return Object.values(status.Peer ?? {})
		.flatMap((p) => {
			const ip = p.TailscaleIPs?.find((s) => isIPv4(s) && /^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(s));
			const key = p.sshHostKeys?.find((k) => /^ssh-ed25519 [A-Za-z0-9+/]+={0,2}$/.test(k));
			if (!ip || !key) return [];
			const fingerprint =
				"SHA256:" +
				createHash("sha256")
					.update(Buffer.from(key.slice(12), "base64"))
					.digest("base64")
					.replace(/=+$/, "");
			return [
				{
					name: p.HostName.replace(/[^\w.-]/g, "").slice(0, 60) || ip,
					ip,
					online: p.Online === true,
					fingerprint,
					key,
				},
			];
		})
		.sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
}
export async function list() {
	for (const path of [
		"/usr/local/bin/tailscale",
		"/opt/homebrew/bin/tailscale",
		"/Applications/Tailscale.app/Contents/MacOS/Tailscale",
		"/usr/bin/tailscale",
	]) {
		try {
			const { stdout } = await run(path, ["status", "--json"], { timeout: 8000, maxBuffer: 16000000 });
			return machines(JSON.parse(stdout));
		} catch (e) {
			if ((e as NodeJS.ErrnoException).code !== "ENOENT")
				throw Error("Controleer Tailscale: status --json niet beschikbaar.");
		}
	}
	throw Error("Tailscale CLI niet gevonden.");
}
export async function probe({ ip, user, fingerprint }: { ip: string; user: string; fingerprint: string }) {
	const peer = (await list()).find((p) => p.ip === ip && p.online && p.fingerprint === fingerprint);
	if (!peer || !/^[a-zA-Z_][\w.-]{0,62}$/.test(user)) throw Error("Controleer de gebruiker en vernieuw de lijst.");
	const dir = await mkdtemp(join(tmpdir(), "pi-tail-"));
	try {
		const file = join(dir, "known_hosts");
		await writeFile(file, `${ip} ${peer.key}\n`, { mode: 0o600 });
		await run(
			"/usr/bin/ssh",
			[
				"-F",
				"/dev/null",
				"-o",
				"BatchMode=yes",
				"-o",
				"PreferredAuthentications=none",
				"-o",
				"StrictHostKeyChecking=yes",
				"-o",
				"GlobalKnownHostsFile=/dev/null",
				"-o",
				`UserKnownHostsFile="${file}"`,
				"-o",
				"HostKeyAlgorithms=ssh-ed25519",
				"-o",
				"ConnectTimeout=6",
				"-nT",
				"-l",
				user,
				ip,
				"true",
			],
			{ timeout: 12000 },
		);
		return { keys: [peer.key] };
	} catch {
		throw Error("SSH-test mislukt. Controleer gebruiker, Tailscale SSH en toegangsregels.");
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}
