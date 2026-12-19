import { cleanup, Image, signal, Text, View } from "nsh";
import chevron from "../../assets/chevron.svg";
import { Select } from "nsh/base";
import type { ProxyServer, Rule } from "../model";
import { accent, control, Field, Form, ink, line, muted, row, Segments, Toggle } from "./Controls";

interface FormProps<T> {
  initial: T;
  creating: boolean;
  cancel: () => void;
  save: (value: T) => string;
  onDirty?: (changed: boolean) => void;
}

function trackDraft(props: { onDirty?: (changed: boolean) => void }) {
  const dirty = signal(false);
  cleanup(() => props.onDirty?.(false));
  function markDirty() {
    if (!dirty()) {
      dirty.set(true);
      props.onDirty?.(true);
    }
  }
  return { dirty, markDirty };
}

export function ServerForm(props: FormProps<ProxyServer>) {
  const server = signal(props.initial);
  const port = signal(props.creating ? "" : String(props.initial.port));
  const problem = signal("");
  const { dirty, markDirty } = trackDraft(props);
  function update(fields: Partial<ProxyServer>) {
    markDirty();
    problem.set("");
    server.update((value) => ({ ...value, ...fields }));
  }

  function submit() {
    const item = server();
    if (!item.name.trim()) return problem.set("请输入代理名称。");
    if (!item.host.trim()) return problem.set("请输入服务器地址。");
    if (!/^\d{1,5}$/.test(port()) || Number(port()) < 1 || Number(port()) > 65535) {
      return problem.set("端口必须是 1 至 65535 的整数。");
    }
    problem.set(props.save({ ...item, name: item.name.trim(), host: item.host.trim(), port: Number(port()) }));
  }

  return (
    <Form dirty={dirty()} title={props.creating ? "新增代理" : "编辑代理"} problem={problem()} submit={submit} cancel={props.cancel}>
      <View style={{ ...row, gap: 20 }}>
        <Field label="代理名称" invalid={problem() === "请输入代理名称。"} value={server().name} focus placeholder="例如 本地代理" change={(name) => update({ name })} />
        <Segments<ProxyServer["kind"]> label="代理类型" choices={[["SOCKS5", "SOCKS5"], ["HTTP", "HTTP"]]}
          selected={server().kind} change={(kind) => update({ kind })} />
      </View>
      <View style={{ ...row, gap: 20 }}>
        <Field label="服务器地址" invalid={problem() === "请输入服务器地址。"} value={server().host} placeholder="IPv4 地址或域名" change={(host) => update({ host })} />
        <Field label="端口" invalid={problem().startsWith("端口")} value={port()} placeholder={server().kind === "HTTP" ? "8080" : "1080"} change={value => { markDirty(); problem.set(""); port.set(value); }} />
      </View>
      <View style={{ ...row, gap: 20 }}>
        <Field label="用户名" value={server().username} placeholder="可选" change={(username) => update({ username })} />
        <Field label="密码" value={server().password} masked placeholder="可选" change={(password) => update({ password })} />
      </View>
      <View style={{ ...row, gap: 10 }}>
        <Toggle label="由代理解析域名" checked={server().sendDomain} change={(sendDomain) => update({ sendDomain })} />
        <Text style={{ fontSize: 13, color: ink }}>由代理解析域名</Text>
        <Text style={{ fontSize: 13, color: muted }}>关闭后向代理发送目标 IP。</Text>
      </View>
    </Form>
  );
}

function ProxyPicker(props: {
  servers: ProxyServer[]; id: number | null; change: (id: number) => void;
}) {
  return (
    <View style={{ ...row, flex: 1, minWidth: 0, gap: 8 }}>
      <Text style={{ width: 78, color: ink, fontSize: 13 }}>代理服务器</Text>
      <Select
        accessibilityLabel="选择代理" items={props.servers.map((p) => ({ value: String(p.id), title: p.name }))}
        value={props.id === null ? null : String(props.id)} disabled={!props.servers.length}
        onChange={({ value }) => { if (value !== null) props.change(Number(value)); }}
        trigger={
          <View style={{ ...control, ...row, flex: 1, gap: 8, cursor: "pointer" }} focusStyle={{ borderColor: accent }}>
            <Text style={{ flex: 1, fontSize: 13, color: props.id ? ink : muted, numberOfLines: 1 }}>
              {props.servers.find((p) => p.id === props.id)?.name ?? "请先添加代理服务器"}
            </Text>
            <Image src={chevron} style={{ width: 16, height: 16, tintColor: muted }} />
          </View>
        }
        popupStyle={{ backgroundColor: "#FFFFFF", borderRadius: 7, padding: 4, borderWidth: 1, borderColor: line }}
        itemClass="rounded px-3 py-2 focus:bg-[#EEF2F6] selected:bg-[#EAF1FF]"
        itemStyle={{ color: ink, fontSize: 13 }}
      />
    </View>
  );
}

export function RuleForm(props: FormProps<Rule> & { servers: ProxyServer[] }) {
  const rule = signal(props.initial);
  const problem = signal("");
  const { dirty, markDirty } = trackDraft(props);
  function update(fields: Partial<Rule>) {
    markDirty();
    problem.set("");
    rule.update((value) => ({ ...value, ...fields }));
  }
  const requiresTcp = () => props.servers.some((p) => p.id === rule().proxyId && p.kind === "HTTP");
  function choose(action: Rule["action"], id: number | null) {
    const proxyId = action === "PROXY" ? id : null;
    const tcp = props.servers.some((p) => p.id === proxyId && p.kind === "HTTP");
    update({ action, proxyId, protocol: tcp ? "TCP" : rule().protocol });
  }

  function submit() {
    const item = rule();
    if (!item.name.trim()) return problem.set("请输入规则名称。");
    if (!item.process.trim()) return problem.set("请输入进程名，或使用 * 匹配所有进程。");
    if (item.action === "PROXY" && item.proxyId === null) return problem.set("请先添加代理服务器，或选择直连或阻断。");
    problem.set(props.save({
      ...item, name: item.name.trim(), process: item.process.trim(),
      hosts: item.hosts.trim() || "*", ports: item.ports.trim() || "*",
    }));
  }

  return (
    <Form dirty={dirty()} title={props.creating ? "新增规则" : "编辑规则"} problem={problem()} submit={submit} cancel={props.cancel}>
      <View style={{ ...row, gap: 20 }}>
        <Field label="规则名称" invalid={problem() === "请输入规则名称。"} value={rule().name} focus placeholder="例如 浏览器" change={(name) => update({ name })} />
        <Field label="进程名" invalid={problem().startsWith("请输入进程名")} value={rule().process} placeholder="chrome.exe; msedge.exe 或 *" change={(process) => update({ process })} />
      </View>
      <View style={{ ...row, gap: 20 }}>
        <Field label="目标主机" value={rule().hosts} placeholder="域名、IP 或网段，留空匹配全部" change={(hosts) => update({ hosts })} />
        <Field label="目标端口" value={rule().ports} placeholder="80; 443; 8000-8100，留空匹配全部" change={(ports) => update({ ports })} />
      </View>
      <View style={{ ...row, gap: 20 }}>
        <Segments<Rule["action"]> label="处理方式" selected={rule().action}
          choices={[["PROXY", "代理"], ["DIRECT", "直连"], ["BLOCK", "阻断"]]}
          change={(action) => choose(action, rule().proxyId ?? props.servers[0]?.id ?? null)} />
        <If when={rule().action === "PROXY"} else={<View style={{ flex: 1 }} />}>
          <ProxyPicker servers={props.servers} id={rule().proxyId} change={(id) => choose("PROXY", id)} />
        </If>
      </View>
      <View style={{ ...row, gap: 20 }}>
        <Segments<Rule["protocol"]> label="传输协议" selected={rule().protocol}
          choices={requiresTcp() ? [["TCP", "TCP"]] : [["BOTH", "TCP + UDP"], ["TCP", "TCP"], ["UDP", "UDP"]]}
          change={(protocol) => update({ protocol })} />
        <View style={{ ...row, gap: 10, flex: 1 }}>
          <Toggle label="启用规则" checked={rule().enabled} change={(enabled) => update({ enabled })} />
          <Text style={{ color: ink, fontSize: 13 }}>启用规则</Text>
          <If when={requiresTcp()}><Text style={{ color: muted, fontSize: 13 }}>HTTP 代理仅支持 TCP。</Text></If>
        </View>
      </View>
    </Form>
  );
}
