# Cybertron

Open **Cybertron** on Home as a Pi Roam owner. The app reads Linux server data about every two seconds.

- CPU: Busy time across all logical CPUs during a half-second sample. Idle time includes I/O wait.
- RAM: Total memory minus available memory from `/proc/meminfo`.
- Disk: Used and total space on the root filesystem. Separate mounts are not included.

The app shows capacities in GiB. It does not store samples or send data to other services.

## Install

Follow the [installation instructions](../../README.md#install-one-plugin) for `plugins/cybertron`. The plugin requires Linux, `pi.home` and owner access.
