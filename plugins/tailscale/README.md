# Tailscale Machines

Find Tailscale SSH peers and add them as native Pi Roam SSH hosts.

## Install

Install the Tailscale CLI and OpenSSH on the Pi Roam server. Follow the [installation instructions](../../README.md#install-one-plugin) for `plugins/tailscale`. The plugin requires `pi.ssh` and owner access.

## Add a machine

1. Choose a private project if possible. In Global, permissions for Global and its child places determine who can use the host.
2. Open **Settings → Things → New → Tailscale Machines**.
3. Name the setting. Open it.
4. Select **Machines ophalen** (fetch machines).
5. Check the user and IP address. Select **Test SSH**.
6. After a successful test, select **Voeg … toe** (add the named machine).
7. In your session, select the host and working directory. Registration does not start a remote Pi Roam session.

## How it works

- `contract.ts` defines the setting. For each action, `server.ts` checks that the caller is a human owner. The plugin provides no agent tools and stores no peer list.
- On request, `discovery.ts` runs `tailscale status --json` locally. It lists only IPv4 peers in `100.64.0.0/10` that publish an Ed25519 host key through Tailscale. It does not scan ports.
- The test refreshes the list and pins the host key. OpenSSH runs only `true`, without personal keys or passwords. Tailscale may require a separate sign-in.
- After confirmation, `web.tsx` creates a `pi.ssh.host` with the tested IP address, port 22, the host key and system SSH.

Removing the plugin does not remove hosts. The plugin does not sync hosts or check for duplicates when you reopen it. Manage existing hosts in **Machines**.

## Development

Use Pi Roam 1.12.0, Node.js 26.15.1 or later, the Tailscale CLI and OpenSSH on macOS. Run these commands in `plugins/tailscale`:

```sh
npm ci --ignore-scripts
npm run check
npm test
```

After changes, select **Apply** in Pi Roam.
