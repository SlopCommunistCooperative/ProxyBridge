import { computed, Image, keymap, List, Scroll, signal, Text, View, type InputRef } from "nsh";
import { Button, Input } from "nsh/base";
import { Action, accent, control, focus, ink, line, muted, row, tint, toolbar } from "./editors/Controls";
import type { Client, Page } from "./client";
import { bytes, connection, ConnectionGrid, copyText, pathOf, type Connection } from "./ConnectionGrid";
import { Setup } from "./Setup";
import search from "../assets/search.svg";
import close from "../assets/close.svg";
import up from "../assets/up.svg";
import down from "../assets/down.svg";
import route from "../assets/rules.svg";
import session from "../assets/activity.svg";

const secondary = { fontSize: 13, color: muted };
const tableRow = { ...row, gap: 12, paddingHorizontal: 18, borderColor: line, borderBottomWidth: 1 };
const caption = { ...row, paddingHorizontal: 18, height: 37, gap: 10, backgroundColor: "#F8F9FC", borderBottomWidth: 1, borderColor: line };
const divider = { width: 1, height: 16, backgroundColor: line };

function Search(props: { value: string; hint: string; change: (value: string) => void }) {
  let input: InputRef | undefined;
  keymap.bind("ctrl+f", () => { input?.focus(); input?.selectAll(); });
  return (
    <View style={{ ...row, ...control, width: 272, backgroundColor: "#F1F3F7", borderWidth: 0, paddingRight: 4, gap: 7 }}
      focusWithinStyle={{ backgroundColor: "#FFFFFF", borderColor: accent, outlineWidth: 1, outlineColor: accent }}>
      <Image src={search} style={{ width: 16, height: 16, tintColor: muted }} />
      <Input ref={ref => { input = ref; }} accessibilityLabel={props.hint} value={props.value} placeholder={props.hint}
        onChange={e => props.change(e.value)} style={{ flex: 1, fontSize: 13, color: ink, placeholderColor: muted, height: 28 }} />
      <If when={!!props.value} else={<Text style={{ ...secondary, marginRight: 6 }}>Ctrl+F</Text>}>
        <Action compact iconOnly icon={close} label="清除搜索" onPress={() => { props.change(""); input?.focus(); }} />
      </If>
    </View>
  );
}

function Empty(props: { title: string; hint: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 8 }}>
      <Text style={{ fontSize: 14, fontWeight: 600, color: ink }}>{props.title}</Text>
      <Text style={{ fontSize: 13, color: muted }}>{props.hint}</Text>
    </View>
  );
}

function ConnectionPane(props: { client: Client; item?: Connection; dismiss: () => void; feedback: (message: string) => void }) {
  const c = props.client;
  const configuration = () => c.active() ?? c.profile();
  const servers = () => configuration().proxies;
  const rules = () => configuration().rules.filter(rule => rule.enabled);
  const open = signal(false);
  return (
    <View style={{ borderTopWidth: 1, borderColor: line }}>
      <View style={caption}>
        <Image src={props.item ? route : session} style={{ width: 16, height: 16, tintColor: accent }} />
        <Text style={{ color: ink, fontSize: 13, fontWeight: 600 }}>{props.item ? "连接路径" : "当前会话"}</Text>
        <View style={{ flex: 1 }} />
        <If when={props.item} else={
          <Action compact label={open() ? "收起" : "展开"} onPress={() => open.set(!open())} />
        }>
          {item => <>
            <Action compact link label="复制路径" onPress={() => copyText(pathOf(item()), props.feedback)} />
            <Action compact label="关闭详情" icon={close} iconOnly onPress={props.dismiss} />
          </>}
        </If>
      </View>
      <If when={props.item} else={
        <If when={open()}>
          <View style={{ paddingHorizontal: 14, paddingVertical: 9, gap: 6 }}>
            <View style={{ ...row, gap: 12 }}>
              <Text style={{ ...secondary, width: 80 }}>代理服务器</Text>
              <Text style={{ fontSize: 13, color: ink, flex: 1, numberOfLines: 1, textOverflow: "ellipsis" }}>
                {servers().length ? servers().map(s => s.name).join("、") : rules().length ? "直连和阻断规则无需代理服务器" : "未添加"}
              </Text>
            </View>
            <View style={{ ...row, gap: 12 }}>
              <Text style={{ ...secondary, width: 80 }}>生效顺序</Text>
              <Text style={{ fontSize: 13, color: ink, flex: 1, numberOfLines: 1, textOverflow: "ellipsis" }}>
                {rules().length ? rules().map(r => r.name).join("  →  ") : "未启用规则"}
              </Text>
            </View>
            <View style={{ ...row, gap: 12 }}>
              <Text style={{ ...secondary, width: 80 }}>默认处理</Text>
              <Text style={{ color: ink, fontSize: 13 }}>未匹配的连接直连</Text>
            </View>
          </View>
        </If>
      }>
        {item => <Scroll style={{ height: 85 }} contentStyle={{ paddingHorizontal: 18, paddingVertical: 14 }}>
          <View selectable style={{ gap: 8 }}>
            <Text style={{ color: ink, fontSize: 14, fontWeight: 500 }}>{pathOf(item())}</Text>
            <Text style={secondary}>{"PID " + item().pid + "     " + item().protocol +
              (item().flow.ageMs === null ? "" : "     已连接 " + Math.floor((item().flow.ageMs ?? 0) / 1000) + " 秒") +
              "     上传 " + item().sent + "     下载 " + item().received}</Text>
          </View>
        </Scroll>}
      </If>
    </View>
  );
}

export function Connections(props: { client: Client; setup: (page: Page, create?: boolean) => void }) {
  return (
    <If when={!!props.client.active()} else={<Setup client={props.client} setup={props.setup} />}>
      <LiveConnections client={props.client} />
    </If>
  );
}

function LiveConnections(props: { client: Client }) {
  const c = props.client;
  const query = signal("");
  const protocol = signal("全部");
  const selected = signal("");
  const feedback = signal("");
  const totals = computed(() => c.flows().reduce((a, f) => [a[0] + f.sent, a[1] + f.received], [0, 0]));
  const rows = computed(() => {
    const key = query().trim().toLowerCase();
    return c.flows().filter(f => (protocol() === "全部" || protocol() === f.protocol) &&
      (!key || [f.process, f.pid, f.host, f.port, f.protocol].join(" ").toLowerCase().includes(key))).map(f => connection(c, f));
  });
  const current = computed(() => rows().find(r => r.flow.id === selected()));
  const filtered = () => query().trim().length > 0 || protocol() !== "全部";
  function select(id: string) {
    selected.set(id);
    feedback.set("");
  }
  function clear() {
    query.set("");
    protocol.set("全部");
    select("");
  }
  keymap.bind("escape", () => current() ? select("") : clear());
  return (
    <View style={{ flex: 1 }}>
      <View style={toolbar}>
        <Search value={query()} change={value => { query.set(value); select(""); }} hint="搜索进程、地址或端口" />
        <View style={divider} />
        <View style={{ ...row, gap: 4 }}>
          {["全部", "TCP", "UDP"].map(value => (
            <Button onPress={() => { protocol.set(value); select(""); }} selected={protocol() === value}
              accessibilityLabel={"筛选" + value} focusVisibleStyle={focus}
              style={{ height: 28, paddingHorizontal: 10, justifyContent: "center", borderRadius: 7,
                backgroundColor: protocol() === value ? tint : "transparent" }}
              hoverStyle={{ backgroundColor: "#E5EFF9" }}>
              <Text style={{ fontSize: 13, color: protocol() === value ? accent : ink, fontWeight: protocol() === value ? 600 : 400 }}>{value}</Text>
            </Button>
          ))}
        </View>
        <View style={{ flex: 1 }} />
        <If when={!!feedback()}><Text style={secondary}>{feedback()}</Text></If>
        <If when={filtered()}><Action compact label="重置筛选" onPress={clear} /></If>
        <Text style={secondary}>{filtered() ? "匹配 " + rows().length + " / " + c.flows().length : "共 " + rows().length + " 条"}</Text>
      </View>
      <ConnectionGrid rows={rows()} selected={selected()} select={select} feedback={feedback.set}
        empty={
          <Empty title={filtered() ? "没有匹配的连接" : c.phase() === "paused" ? "代理已暂停" : c.busy() ? "正在更新会话" : "等待连接"}
            hint={filtered() ? "重置筛选或更换关键词。" : "使用命中代理规则的应用后，连接会显示在这里。"} />
        } />
      <If when={!!c.active()}>
        <View style={{ ...row, borderTopWidth: 1, borderColor: line, paddingHorizontal: 18, gap: 7, height: 32 }}>
          <Text style={{ ...secondary, flex: 1, fontSize: 12 }}>当前快照累计传输量（最多 400 条）</Text>
          <Image src={up} style={{ width: 14, height: 14, tintColor: accent }} />
          <Text style={{ color: ink, fontSize: 12, marginRight: 14 }}>上传 {bytes(totals()[0])}</Text>
          <Image src={down} style={{ width: 14, height: 14, tintColor: accent }} />
          <Text style={{ color: ink, fontSize: 12 }}>下载 {bytes(totals()[1])}</Text>
        </View>
      </If>
      <ConnectionPane client={c} item={current()} dismiss={() => select("")} feedback={feedback.set} />
    </View>
  );
}

export function Logs(props: { client: Client }) {
  const c = props.client;
  const query = signal("");
  const undo = signal<ReturnType<typeof c.logs> | null>(null);
  const logs = computed(() => c.logs().filter(l => l.message.toLowerCase().includes(query().trim().toLowerCase())));
  keymap.bind("escape", () => query.set(""));
  function clear() {
    undo.set(c.logs());
    c.logs.set([]);
    query.set("");
  }
  function restore() {
    c.logs.update(recent => recent.concat(undo() ?? []).slice(0, 500));
    undo.set(null);
  }
  return (
    <View style={{ flex: 1 }}>
      <View style={toolbar}>
        <Text style={{ ...secondary, flex: 1 }}>最近 500 条，仅保存在内存中</Text>
        <Search value={query()} change={query.set} hint="搜索日志" />
        <If when={!!undo()}><Action label="撤销清空" onPress={restore} /></If>
        <Action label="清空" disabled={!c.logs().length} onPress={clear} />
      </View>
      <View style={caption}>
        <Text style={{ ...secondary, width: 84 }}>时间</Text>
        <Text style={secondary}>事件</Text>
      </View>
      <View style={{ flex: 1 }}>
        <If when={logs().length > 0} else={
          <Empty title={query().trim() ? "没有匹配的日志" : "暂无日志"}
            hint={query().trim() ? "清除搜索或更换关键词。" : "保存配置或启动代理后，事件会显示在这里。"} />}>
          <List each={logs()} keyExtractor={l => String(l.id)} estimatedItemSize={37} style={{ flex: 1 }}>
            {entry => (
              <View selectable style={{ ...tableRow, paddingVertical: 9, alignItems: "flex-start" }}>
                <Text style={{ ...secondary, width: 82, fontFamily: "Consolas" }}>{entry().time}</Text>
                <Text style={{ fontSize: 13, color: ink, flex: 1 }}>{entry().message}</Text>
              </View>
            )}
          </List>
        </If>
      </View>
    </View>
  );
}
