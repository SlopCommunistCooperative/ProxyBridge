import up from "../../assets/up.svg";
import down from "../../assets/down.svg";
import { signal, Text, View, type TextStyle } from "nsh";
import type { EditorProps, ProxyServer, Rule } from "../model";
import { accent, Action, confirmDelete, danger, Hint, ink, line, muted, row, Table, Toggle } from "./Controls";
import { RuleForm, ServerForm } from "./Forms";

const heading = { fontSize: 13, fontWeight: 500, color: muted };
const cell = { fontSize: 13, color: ink, numberOfLines: 1, textOverflow: "ellipsis" } satisfies TextStyle;
const detail = { fontSize: 13, color: muted, numberOfLines: 1, textOverflow: "ellipsis" } satisfies TextStyle;
const record = { ...row, paddingHorizontal: 19, gap: 12, height: 47, borderBottomWidth: 1, borderColor: line };

function nextId(items: { id: number }[]) {
  return Math.max(0, ...items.map((item) => item.id)) + 1;
}

function upsert<T extends { id: number }>(items: T[], item: T) {
  const index = items.findIndex((entry) => entry.id === item.id);
  return index < 0 ? [...items, item] : items.with(index, item);
}

export function Servers(props: EditorProps) {
  const draft = signal<ProxyServer | null>(null);
  const problem = signal("");
  const proxies = () => props.profile().proxies;
  function edit(server: ProxyServer) {
    problem.set("");
    draft.set(server);
  }
  function create() {
    edit({ id: nextId(proxies()), name: "", kind: "SOCKS5", host: "", port: 0, username: "", password: "", sendDomain: true });
  }
  function save(item: ProxyServer) {
    const error = props.save({ ...props.profile(), proxies: upsert(proxies(), item) });
    if (!error) {
      draft.set(null);
      props.quickAdd?.();
    }
    return error;
  }
  async function remove(server: ProxyServer) {
    const used = props.profile().rules.find((rule) => rule.proxyId === server.id);
    if (used) return problem.set(`无法删除“${server.name}”。请先修改引用它的分流规则“${used.name}”。`);
    if (await confirmDelete(server.name)) {
      problem.set(props.save({ ...props.profile(), proxies: proxies().filter((p) => p.id !== server.id) }));
    }
  }

  if (props.quickAdd) create();
  const cancel = () => {
    problem.set("");
    draft.set(null);
    props.quickAdd?.();
  };

  return (
    <View style={{ flex: 1 }}>
      <Table editing={!!draft()} title="代理服务器" hint="管理分流规则可用的 SOCKS5 和 HTTP 代理。" problem={problem()}
        addLabel="新增代理" add={create} empty={!proxies().length} emptyMessage="使用“新增代理”或 Ctrl+N 添加服务器。"
        columns={<>
          <Text style={{ ...heading, flex: 1 }}>名称</Text>
          <Text style={{ ...heading, width: 86 }}>类型</Text>
          <Text style={{ ...heading, flex: 1.4 }}>地址与端口</Text>
          <Text style={{ ...heading, width: 90 }}>域名解析</Text>
          <Text style={{ ...heading, width: 96, textAlign: "center" }}>操作</Text>
        </>}
      >
        <Each of={proxies()} key={(item) => item.id}>{(item) =>
          <View style={{ ...record, backgroundColor: draft()?.id === item().id ? "#EEEDFF" : "#FFFFFF" }} hoverStyle={{ backgroundColor: "#F7F8FC" }}>
            <Text style={{ ...cell, flex: 1, fontWeight: 600 }} tooltip={<Hint text={item().name} />}>{item().name}</Text>
            <Text style={{ ...cell, width: 86, color: accent, fontSize: 13, fontWeight: 600 }}>{item().kind}</Text>
            <Text style={{ ...cell, flex: 1.4, fontVariant: "tabular-nums" }} tooltip={<Hint text={`${item().host}:${item().port}`} />}>
              {`${item().host}:${item().port}`}
            </Text>
            <Text style={{ ...cell, width: 90 }}>{item().sendDomain ? "代理端" : "本地"}</Text>
            <View style={{ ...row, width: 96, justifyContent: "space-between" }}>
              <Action compact disabled={!!draft()} label="编辑" hint={`编辑代理 ${item().name}`} onPress={() => edit(item())} />
              <Action compact disabled={!!draft()} danger label="删除" hint={`删除代理 ${item().name}`} onPress={() => remove(item())} />
            </View>
          </View>
        }</Each>
      </Table>
      <If when={draft()}>
      {(value) => <ServerForm initial={value()} creating={!proxies().some((p) => p.id === value().id)}
        save={save} onDirty={props.onDirty} cancel={cancel} />}
      </If>
    </View>
  );
}

export function Rules(props: EditorProps) {
  const draft = signal<Rule | null>(null);
  const problem = signal("");
  const rules = () => props.profile().rules;
  const proxies = () => props.profile().proxies;

  function edit(rule: Rule) {
    problem.set("");
    draft.set(rule);
  }
  function create() {
    const first = proxies()[0];
    edit({
      id: nextId(rules()), name: "", process: "", hosts: "", ports: "", enabled: true,
      action: first ? "PROXY" : "DIRECT", proxyId: first?.id ?? null, protocol: first?.kind === "HTTP" ? "TCP" : "BOTH",
    });
  }
  function save(items: Rule[]) {
    const error = props.save({ ...props.profile(), rules: items });
    if (!error) {
      draft.set(null);
      props.quickAdd?.();
    }
    problem.set(error);
    return error;
  }
  function move(index: number, direction: 1 | -1) {
    const next = rules().slice();
    const [item] = next.splice(index, 1);
    next.splice(index + direction, 0, item);
    save(next);
  }
  async function remove(rule: Rule) {
    if (await confirmDelete(rule.name)) save(rules().filter((r) => r.id !== rule.id));
  }
  function target(rule: Rule) {
    if (rule.action === "BLOCK") return "阻断";
    if (rule.action === "DIRECT") return "直连";
    return proxies().find((p) => p.id === rule.proxyId)?.name ?? "代理已失效";
  }

  if (props.quickAdd) create();
  const cancel = () => {
    problem.set("");
    draft.set(null);
    props.quickAdd?.();
  };

  return (
    <View style={{ flex: 1 }}>
      <Table editing={!!draft()} title="分流规则" hint="从上到下匹配，首条命中的规则生效。未匹配的连接默认直连。" problem={problem()}
        addLabel="新增规则" add={create} empty={!rules().length} emptyMessage="用 Ctrl+N 添加规则，指定应用和目标的去向。"
        columns={<>
          <Text style={{ ...heading, width: 38 }}>启用</Text>
          <Text style={{ ...heading, flex: 1.1 }}>规则与进程</Text>
          <Text style={{ ...heading, flex: 1.15 }}>目标与端口</Text>
          <Text style={{ ...heading, flex: 0.9 }}>去向与协议</Text>
          <Text style={{ ...heading, width: 168, textAlign: "center" }}>顺序与操作</Text>
        </>}
      >
        <Each of={rules()} key={(item) => item.id}>{(item, index) =>
          <View style={{ ...record, height: 58, backgroundColor: draft()?.id === item().id ? "#EEEDFF" : "#FFFFFF" }} hoverStyle={{ backgroundColor: "#F7F8FC" }}>
            <View style={{ width: 38, alignItems: "flex-start" }}>
              <Toggle disabled={!!draft()} label={`启用规则 ${item().name}`} checked={item().enabled}
                change={(enabled) => save(upsert(rules(), { ...item(), enabled }))} />
            </View>
            <View style={{ flex: 1.1, gap: 1, minWidth: 0 }}>
              <Text style={{ ...cell, fontWeight: 600 }} tooltip={<Hint text={item().name} />}>{item().name}</Text>
              <Text style={detail} tooltip={<Hint text={item().process} />}>{item().process === "*" ? "所有进程" : item().process}</Text>
            </View>
            <View style={{ flex: 1.15, gap: 1, minWidth: 0 }}>
              <Text style={cell} tooltip={<Hint text={item().hosts} />}>{item().hosts === "*" ? "所有主机" : item().hosts}</Text>
              <Text style={detail} tooltip={<Hint text={item().ports} />}>{item().ports === "*" ? "所有端口" : item().ports}</Text>
            </View>
            <View style={{ flex: 0.9, gap: 1, minWidth: 0 }}>
              <Text style={{ ...cell, color: item().action === "BLOCK" ? danger : accent }} tooltip={<Hint text={target(item())} />}>{target(item())}</Text>
              <Text style={detail}>{item().protocol === "BOTH" ? "TCP + UDP" : item().protocol}</Text>
            </View>
            <View style={{ ...row, width: 168, justifyContent: "space-between" }}>
              <Action compact label="上移" iconOnly icon={up} hint={`上移 ${item().name}`} disabled={!!draft() || index() === 0} onPress={() => move(index(), -1)} />
              <Action compact label="下移" iconOnly icon={down} hint={`下移 ${item().name}`} disabled={!!draft() || index() === rules().length - 1} onPress={() => move(index(), 1)} />
              <Action compact disabled={!!draft()} label="编辑" hint={`编辑规则 ${item().name}`} onPress={() => edit(item())} />
              <Action compact disabled={!!draft()} danger label="删除" hint={`删除规则 ${item().name}`} onPress={() => remove(item())} />
            </View>
          </View>
        }</Each>
      </Table>
      <If when={draft()}>
      {(value) => <RuleForm initial={value()} creating={!rules().some((r) => r.id === value().id)} servers={proxies()}
        save={(item) => save(upsert(rules(), item))} onDirty={props.onDirty} cancel={cancel} />}
      </If>
    </View>
  );
}
