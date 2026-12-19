import { mount } from "nsh";
import { createClient, type Flow, type Phase } from "../ui/client";
import type { Profile } from "../ui/model";
import { Shell } from "../ui/Shell";

const profile: Profile = {
  proxies: [{ id: 7, kind: "SOCKS5", name: "Alpha", host: "127.0.0.1", port: 1080,
    username: "", password: "", sendDomain: true }],
  rules: [{ id: 8, name: "Web", process: "browser.exe", hosts: "*", ports: "*",
    action: "PROXY", proxyId: 7, enabled: true, protocol: "BOTH" }],
};

const flow: Flow = {
  id: "123456789", process: "browser.exe", pid: 42, host: "example.com", port: 443, protocol: "TCP",
  sent: 2048, received: 8192, ageMs: 60000, ruleId: 8, proxyId: 7,
};

const examples = [
  { process: "browser.exe", host: "downloads.example.org", port: 443, received: 8251220 },
  { process: "browser.exe", host: "assets.example.org", port: 443, received: 320145, protocol: "UDP" },
  { process: "browser.exe", host: "2001:db8::7", port: 8443, received: 250910 },
  { process: "browser.exe", host: "images.example.com", port: 443, received: 91320 },
  { process: "browser.exe", host: "an-extremely-long-subdomain-for-layout-checks.example.net", port: 8080, received: 15423, ruleId: 999, proxyId: 998 },
].map((item, i) => ({ ...flow, ...item, id: String(i), pid: 1512 + i, sent: i * 29314 + 5631 }));

function SessionApp() {
  let phase: Phase = "idle";
  const client = createClient({
    load: () => JSON.stringify({ profile }),
    save: () => "",
    start: () => { phase = "running"; return ""; },
    command: action => {
      phase = action === "stop" ? "idle" : action === "pause" ? "paused" : "running";
      return "";
    },
    poll: () => JSON.stringify({ phase, events: [], flows: phase === "idle" ? [] : [flow, ...examples] }),
  });
  return <Shell client={client} quit={() => {}} />;
}

mount(SessionApp);
