import { Button, Stack, Text } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { SshHost, type SshHostInput } from "@earendil-works/pi-roam/v1/ssh";
import {
	ComputerIcon,
	ErrorLine,
	type ThingSettingsProps,
	thingPage,
	useAction,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Devices, type Peer } from "./contract.ts";
import { messages } from "./messages.ts";
export default defineFacet((_, self) => {
	thingPage(self, Devices, {
		title: messages.message("title"),
		icon: ComputerIcon,
		views: [],
		configuration: true,
		settings: { component: Panel },
	});
	self.contribute(Translations, messages.translations);
});
const info = ["info"] as const;
function Panel({ workspace, held, readOnly }: ThingSettingsProps<typeof Devices>) {
	const ws = useWorkspace(workspace, info);
	const place = ws.kind === "ready" ? ws.held : undefined;
	const make = place?.can.make;
	const manage = held.can.manage;
	const action = useAction(held);
	const save = useAction(place);
	const [peers, setPeers] = useState<readonly Peer[]>();
	const [user, setUser] = useState("");
	const [checked, setChecked] = useState<{ peer: Peer; input: SshHostInput }>();
	const [added, setAdded] = useState<string[]>([]);
	const busy = action.pending || save.pending;
	if (readOnly || !manage || !make)
		return <Text>Open deze instelling als eigenaar op de plek waar deze is gemaakt.</Text>;
	return (
		<Stack gap="small">
			<Text>
				Alleen apparaten met Tailscale SSH en een Ed25519-hostsleutel. De test controleert je toegang zonder
				wachtwoord.
			</Text>
			<Button
				disabled={busy}
				onClick={() =>
					action.run(async (ctx) => {
						setChecked(undefined);
						setPeers(undefined);
						const r = await manage.discover({}, ctx);
						setPeers(r.peers);
						setUser(user || r.user);
					})
				}
			>
				{peers ? "Vernieuwen" : "Machines ophalen"}
			</Button>
			{peers && (
				<label>
					SSH-gebruiker{" "}
					<input
						value={user}
						disabled={busy}
						onChange={(e) => {
							setUser(e.target.value);
							setChecked(undefined);
						}}
					/>
				</label>
			)}
			{peers?.length === 0 && <Text>Geen machines met Tailscale SSH gevonden.</Text>}
			{peers?.map((p) => (
				<div
					key={p.ip}
					style={{ padding: "12px 0", borderTop: "1px solid currentColor", overflowWrap: "anywhere" }}
				>
					<Stack gap="small">
						<Text>
							<strong>{p.name}</strong> · {p.ip} · {p.online ? "Online" : "Offline"}
						</Text>
						{added.includes(p.ip) ? (
							<Text>Toegevoegd — kies de machine via het computericoon.</Text>
						) : checked?.peer === p ? (
							<>
								<Text>
									SSH gelukt als {user}. Hostsleutel via Tailscale: {p.fingerprint}
								</Text>
								<Text>
									Deze SSH-host gebruikt de SSH-configuratie van deze Mac. Toegang geldt volgens de rechten van
									deze plek en onderliggende projecten.
								</Text>
								<Button
									disabled={busy}
									onClick={() =>
										save.run(async (ctx) => {
											await make.makeThing({ kind: SshHost.name, name: p.name, input: checked.input }, ctx);
											setAdded((a) => [...a, p.ip]);
											setChecked(undefined);
										})
									}
								>
									Voeg {p.name} toe
								</Button>
							</>
						) : (
							p.online && (
								<Button
									disabled={busy || !user}
									onClick={() =>
										action.run(async (ctx) => {
											setChecked(undefined);
											const { keys } = await manage.test(
												{ ip: p.ip, user, fingerprint: p.fingerprint },
												ctx,
											);
											setChecked({
												peer: p,
												input: {
													address: { host: p.ip, user, port: 22 },
													hostKeys: keys,
													signIn: { kind: "system" },
												},
											});
										})
									}
								>
									Test SSH
								</Button>
							)
						)}
					</Stack>
				</div>
			))}
			<ErrorLine text={action.error} />
			<ErrorLine text={save.error} />
		</Stack>
	);
}
