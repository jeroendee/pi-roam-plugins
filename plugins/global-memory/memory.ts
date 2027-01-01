export const source = "https://llmmd.nl/memory/memory.md";
export const prefix = `Pi Roam has fetched and validated ${source} for this session. Read the full instructions below. Do not fetch them again.\n\n`;

function stop(reason: string) {
  return `Stop before substantive work. Report that ${source} could not load: ${reason}. Do not use a substitute.`;
}

function valid(text: string) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.shift() !== "# Global memory") return false;
  let underHeading = false;
  let fence = "";
  let comment = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (fence) {
      if (line.startsWith(fence) && /^(`+|~+)$/.test(line)) fence = "";
      continue;
    }
    if (comment || line.includes("<!--")) {
      comment = line.lastIndexOf("-->") < line.lastIndexOf("<!--") || !line.includes("-->");
      continue;
    }
    if (/^( {4}|\t)/.test(raw)) continue;
    fence = /^(?:`{3,}|~{3,})/.exec(line)?.[0] ?? "";
    if (fence) continue;
    if (/^#{1,2}(?:\s|$)/.test(line)) underHeading = /^##\s+\S/.test(line);
    else if (underHeading && !line.startsWith("#") && /\p{L}/u.test(line)) return true;
  }
  return false;
}

export async function loadMemory(request = fetch) {
  const signal = AbortSignal.timeout(10_000);
  try {
    const response = await request(source, { redirect: "manual", signal });
    if (response.status !== 200 || response.url !== source || response.redirected) {
      await response.body?.cancel();
      return stop(response.status === 200 ? "unexpected URL" : `HTTP ${response.status}`);
    }
    let size = 0;
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let text = "";
    if (!response.body) return stop("empty response");
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 65536) return stop("document exceeds 64 KiB");
      text += decoder.decode(chunk, { stream: true });
    }
    text += decoder.decode();
    return valid(text) ? prefix + text : stop("invalid Global memory Markdown");
  } catch {
    return stop(signal.aborted ? "timeout" : "network or decoding error");
  }
}
