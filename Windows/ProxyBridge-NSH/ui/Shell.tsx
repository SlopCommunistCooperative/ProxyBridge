import { computed, Image, keymap, signal, Text, View } from "nsh";
import { Button, TitleBar } from "nsh/base";
import { statuses, type Client, type Page } from "./client";
import { Connections, Logs } from "./Monitor";
import { Rules, Servers } from "./editors/Editors";
import { accent, Action, danger, focus, Hint, ink, line, muted, row, tint } from "./editors/Controls";
import { desktopMenu, pages } from "./DesktopMenu";
import { leaveDraft } from "./draft";
import logo from "../assets/bridge.svg";
import more from "../assets/more.svg";
import lock from "../assets/lock.svg";
import activity from "../assets/activity.svg";
import server from "../assets/server.svg";
import rules from "../assets/rules.svg";
import logs from "../assets/logs.svg";
import play from "../assets/play.svg";
import stop from "../assets/stop.svg";
import pause from "../assets/pause.svg";

const icons = { connections: activity, servers: server, rules, logs };

function SessionControls(props: { client: Client }) {
  const c = props.client;
  const playing = () => c.phase() === "running";
  const paused = () => c.phase() === "paused";
  const label = computed(() => c.busy() ? statuses[c.phase()] :
    playing() ? "暂停代理" : paused() ? "恢复代理" : "启动代理");
  return (
    <View style={{ ...row, gap: 6 }}>
      <If when={c.active() !== null}>
        <Action compact iconOnly icon={stop} iconColor={danger} label="停止代理" disabled={c.busy()} onPress={() => c.act("stop")} />
      </If>
      <Action primary={!playing()} icon={playing() ? pause : play}
        label={label()} disabled={c.busy() || !!c.loadError || (!c.active() && (!c.ready() || c.dirty()))}
        onPress={() => c.act(playing() ? "pause" : paused() ? "resume" : "start")} />
    </View>
  );
}

function Notice(props: { client: Client }) {
  const c = props.client;
  const paused = () => c.phase() === "paused";
  return (
    <If when={!!c.error() || c.pending() || paused()}>
      <View style={{ ...row, flexWrap: "wrap", gap: 10, paddingVertical: 6, paddingHorizontal: 14,
        backgroundColor: c.error() ? "#FFECEE" : "#FFF3D7" }}>
        <If when={!!c.error()}><View selectable><Text style={{ fontSize: 13, color: danger }}>{c.error()}</Text></View></If>
        <If when={paused()}><Text style={{ fontSize: 13, color: "#895007" }}>代理已暂停，新连接将直连。</Text></If>
        <If when={c.pending()}><Text style={{ fontSize: 13, color: "#895007" }}>配置已保存，停止并重新启动代理后生效。</Text></If>
      </View>
    </If>
  );
}

function StatusBar(props: { client: Client }) {
  const c = props.client;
  const stats = computed(() => c.active() ?? c.profile());
  const text = { color: muted, fontSize: 12, fontVariant: "tabular-nums" } as const;
  const color = computed(() => c.phase() === "running" ? "#087155" : c.phase() === "paused" ? "#895007" :
    c.phase() === "failed" ? danger : muted);
  return (
    <View style={{ ...row, height: 36, paddingHorizontal: 18, gap: 18, borderTopWidth: 1, borderColor: line, backgroundColor: "#F8F9FC" }}>
      <View style={{ ...row, gap: 7 }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color() }} />
        <Text style={{ ...text, color: color(), fontWeight: 500 }}>{statuses[c.phase()]}</Text>
      </View>
      <View style={{ height: 13, width: 1, backgroundColor: "#E6E8EF" }} />
      <Text style={text}>{stats().proxies.length} 个代理</Text>
      <Text style={text}>{stats().rules.filter(r => r.enabled).length} 条规则已启用</Text>
      <If when={c.page() === "connections"}>
        <View style={{ ...row, gap: 6 }}>
          <Text style={text}>活跃连接</Text>
          <Text style={text}>{c.active() ? String(c.flows().length) : "0"}</Text>
        </View>
      </If>
      <View style={{ flex: 1 }} />
      <View style={{ ...row, gap: 5 }}>
        <Image src={lock} style={{ width: 13, height: 13, tintColor: muted }} />
        <Text style={text}>配置在本机加密保存</Text>
      </View>
    </View>
  );
}

export function Shell(props: { client: Client; quit: () => void; hide?: () => void }) {
  const c = props.client;
  const quick = signal(false);
  function navigate(page: Page, create = false) {
    if (page === c.page()) return;
    leaveDraft(c.dirty(), () => {
      quick.set(create);
      c.page.set(page);
    });
  }
  function finish() {
    c.page.set("connections");
    quick.set(false);
  }
  pages.forEach((page, index) => keymap.bind("ctrl+" + (index + 1), () => navigate(page.id)));
  const showMenu = desktopMenu(c, props.hide, props.quit);
  const width = signal(1060);
  const compact = () => width() < 1000;
  const offline = () => !c.active() && c.page() === "connections";

  return (
    <View style={{ flex: 1, backgroundColor: "#FFFFFF" }} onLayout={e => width.set(e.bounds.size.width)}>
      <TitleBar style={{ ...row, height: 60, backgroundColor: "#F4F5F9", borderBottomWidth: 1, borderColor: line }}>
        <View style={{ ...row, marginLeft: 17, gap: 9, width: width() / 2 - (compact() ? 239 : 232) }}>
          <Image src={logo} style={{ width: 26, height: 26 }} />
          <If when={!compact()}><Text style={{ color: ink, fontSize: 15, fontWeight: 600 }}>ProxyBridge</Text></If>
        </View>
        <View style={{ ...row, gap: 2, borderRadius: 10, padding: 3, backgroundColor: "#E6E8EF" }}>
          {pages.map(({ id, label, short }, index) => (
            <Button accessibilityLabel={label} selected={c.page() === id} onPress={() => navigate(id)}
              tooltip={<Hint text={label + "   Ctrl+" + (index + 1)} />} focusVisibleStyle={focus}
              style={{ ...row, justifyContent: "center", height: 30, gap: 7, width: compact() ? 66 : 85,
                borderRadius: 7, cursor: "default", backgroundColor: c.page() === id ? "#FFFFFF" : "transparent",
                boxShadow: c.page() === id ? "0 1px 3px rgba(28, 34, 63, 0.14)" : "none" }}
              hoverStyle={{ backgroundColor: c.page() === id ? "#FFFFFF" : "#F7F8FB" }} activeStyle={{ backgroundColor: tint }}>
              <Image src={icons[id]} style={{ width: 16, height: 16, tintColor: c.page() === id ? accent : muted }} />
              <Text style={{ color: c.page() === id ? ink : muted, fontSize: 13, fontWeight: c.page() === id ? 600 : 500 }}>{short}</Text>
            </Button>
          ))}
        </View>
        <View style={{ flex: 1, minWidth: 8 }} />
        <View style={{ ...row, gap: compact() ? 4 : 12, paddingRight: 9 }}>
          <If when={!offline()}><SessionControls client={c} /></If>
          <Action compact iconOnly icon={more} label="更多操作" onPress={showMenu} />
        </View>
      </TitleBar>
      <Notice client={c} />
      <View style={{ flex: 1 }}>
        <If when={c.page() === "connections"}><Connections client={c} setup={navigate} /></If>
        <If when={c.page() === "servers"}>
          <Servers profile={c.profile} save={c.save} onDirty={c.dirty.set} quickAdd={quick() ? finish : undefined} />
        </If>
        <If when={c.page() === "rules"}>
          <Rules profile={c.profile} save={c.save} onDirty={c.dirty.set} quickAdd={quick() ? finish : undefined} />
        </If>
        <If when={c.page() === "logs"}><Logs client={c} /></If>
      </View>
      <StatusBar client={c} />
    </View>
  );
}
