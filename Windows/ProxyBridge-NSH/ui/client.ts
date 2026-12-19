import { batch, computed, signal } from "nsh";
import type { Profile } from "./model";

export const statuses = {
  idle: "未启动", starting: "正在启动", running: "运行中", pausing: "正在暂停",
  paused: "已暂停", resuming: "正在恢复", stopping: "正在停止", failed: "连接失败",
};
export type Phase = keyof typeof statuses;
export type Page = "connections" | "servers" | "rules" | "logs";
export type Action = "start" | "pause" | "resume" | "stop";

export interface Flow {
  id: string;
  pid: number;
  process: string;
  host: string;
  port: number;
  protocol: string;
  sent: number;
  received: number;
  ageMs: number | null;
  ruleId: number;
  proxyId: number;
}

interface Feed {
  phase: Phase;
  error: string | null;
  events: string[];
  flows?: Flow[];
}

interface NativeClient {
  load(): string;
  save(json: string): string;
  start(json: string): string;
  command(action: string): string;
  poll(watch: boolean): string;
}

interface LogLine {
  id: number;
  time: string;
  message: string;
}

export function createClient(native: NativeClient) {
  const initial: { profile: Profile; portable?: boolean } | { error: string } = JSON.parse(native.load());
  const portable = "profile" in initial && initial.portable === true;
  const loadError = "error" in initial ? initial.error : "";
  const profile = signal<Profile>("profile" in initial ? initial.profile : { proxies: [], rules: [] });
  const active = signal<Profile | null>(null);
  const phase = signal<Phase>("idle");
  const error = signal(loadError);
  const dirty = signal(false);
  const page = signal<Page>("connections");
  const flows = signal<Flow[]>([]);
  const logs = signal<LogLine[]>([]);
  const pending = computed(() => active() !== null && active() !== profile());
  const busy = computed(() => !["idle", "running", "paused", "failed"].includes(phase()));
  const ready = computed(() => profile().rules.some(rule => rule.enabled));
  let sequence = 0;

  function append(lines: string[]) {
    if (!lines.length) return;
    const now = new Date();
    const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(n => String(n).padStart(2, "0")).join(":");
    const rows = lines.map(message => ({ id: ++sequence, time, message }));
    logs.update(old => rows.reverse().concat(old).slice(0, 500));
  }

  if (loadError) {
    const cause = loadError.includes("格式") ? "配置格式无效，请从备份恢复。" :
      "请确认当前 Windows 账户拥有配置文件的访问和解密权限。";
    append(["无法读取本地配置。" + cause]);
  }

  function save(next: Profile) {
    if (loadError) return loadError;
    const message = native.save(JSON.stringify(next));
    if (!message) {
      profile.set(next);
      error.set("");
      append(["本地配置已保存"]);
    }
    return message;
  }

  function poll(watch: boolean) {
    const update: Feed = JSON.parse(native.poll(watch));
    batch(() => {
      if (phase() !== update.phase) {
        phase.set(update.phase);
        if (update.phase === "failed" || update.phase === "idle") {
          active.set(null);
          flows.set([]);
        }
        error.set(update.error ?? "");
        append([update.error ?? "代理" + statuses[update.phase]]);
      }
      append(update.events);
      if (update.flows) flows.set(update.flows);
    });
  }

  function act(action: Action) {
    if (busy()) return;
    if (action === "start" && dirty()) return;
    if (action === "start" && !ready()) {
      page.set(profile().proxies.length || profile().rules.length ? "rules" : "servers");
      error.set(loadError || "请先添加并启用一条分流规则");
      return;
    }
    const selected = profile();
    const message = action === "start" ? native.start(JSON.stringify(selected)) : native.command(action);
    if (message) {
      error.set(message);
      append([message]);
      return;
    }
    if (action === "start") {
      active.set(selected);
      phase.set("starting");
      error.set("");
    }
    poll(page() === "connections");
  }

  return { profile, portable, active, dirty, page, flows, logs, pending, busy, ready, phase, error, loadError, save, act, poll };
}

export type Client = ReturnType<typeof createClient>;
