import { readFile, statfs } from 'node:fs/promises';
import { uptime } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';

export function counters(stat:string) {
  // Guest time is already included in user and nice time.
  const ticks = stat.split('\n',1)[0]!.trim().split(/\s+/).slice(1,9).map(Number);
  return {total:ticks.reduce((a,b) => a+b,0), idle:ticks[3]! + ticks[4]!};
}

export function utilization(start:string, end:string) {
  const a = counters(start), b = counters(end);
  const elapsed = b.total-a.total;
  if (!(elapsed>0)) throw new Error('No CPU interval');
  return Math.max(0, Math.min(1000,Math.round(1000*(1-(b.idle-a.idle)/elapsed))));
}

export function memory(info:string) {
  const total = Number(/^MemTotal:\s+(\d+)/m.exec(info)?.[1])*1024;
  const available = Number(/^MemAvailable:\s+(\d+)/m.exec(info)?.[1])*1024;
  if (!(total>0 && available>=0 && available<=total)) throw new Error('No memory data');
  return {used:total-available,total};
}

export async function measure() {
  const start = await readFile('/proc/stat','utf8');
  await wait(500);
  const [end,info,fs] = await Promise.all([
    readFile('/proc/stat','utf8'),readFile('/proc/meminfo','utf8'),statfs('/'),
  ]);
  return {
    cpu:utilization(start,end), cores:end.match(/^cpu\d+\s/gm)?.length ?? 0,
    ram:memory(info), uptime:Math.floor(uptime()),
    disk:{used:(fs.blocks-fs.bfree)*fs.bsize,total:fs.blocks*fs.bsize},
  };
}
