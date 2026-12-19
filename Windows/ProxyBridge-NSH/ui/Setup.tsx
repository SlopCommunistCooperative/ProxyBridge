import { computed, Image, Scroll, signal, Text, View, type ImageAsset, type JSX } from "nsh";
import { Button } from "nsh/base";
import type { Client, Page } from "./client";
import { Action, accent, focus, ink, line, muted, row } from "./editors/Controls";
import dial from "../assets/dial.svg";
import power from "../assets/power.svg";
import serversIcon from "../assets/server.svg";
import rulesIcon from "../assets/rules.svg";
import network from "../assets/network.svg";
import plus from "../assets/add.svg";

function PowerSwitch(props: { client: Client; small: boolean }) {
  const c = props.client;
  const ready = () => c.ready() && !c.loadError && !c.dirty();
  const size = () => props.small ? 146 : 184;
  const button = () => Math.round(size() * 0.67);
  return (
    <View style={{ alignItems: "center", gap: 21 }}>
      <View style={{ width: size(), height: size(), justifyContent: "center", alignItems: "center" }}>
        <Image src={dial} style={{ width: size(), height: size(), position: "absolute" }} />
        <Button accessibilityLabel="启动代理" disabled={!ready()} onPress={() => c.act("start")}
          style={{ width: button(), height: button(), borderRadius: button() / 2, alignItems: "center", justifyContent: "center",
            backgroundColor: ready() ? accent : "#FFFFFF",
            boxShadow: ready() ? "0 8px 20px rgba(74, 77, 208, 0.20)" : "0 5px 13px rgba(50, 62, 110, 0.12)" }}
          hoverStyle={{ backgroundColor: "#464AB9" }} activeStyle={{ backgroundColor: "#373BA4" }} focusVisibleStyle={focus}>
          <Image src={power} style={{ height: button() * 0.39, width: button() * 0.39, tintColor: ready() ? "#FFFFFF" : "#7E89A9" }} />
        </Button>
      </View>
      <View style={{ alignItems: "center", gap: 7 }}>
        <Text style={{ color: ink, fontSize: 18, fontWeight: 600 }}>{ready() ? "准备就绪" : c.loadError ? "无法读取配置" : "等待配置"}</Text>
        <Text style={{ fontSize: 13, color: muted }}>{ready() ? "点击电源按钮启动代理" : c.loadError ? "请查看运行日志" : "启用一条分流规则即可启动"}</Text>
        <If when={c.portable}>
          <Text style={{ fontSize: 12, color: muted }}>解压版需以管理员身份运行才能代理</Text>
        </If>
      </View>
    </View>
  );
}

function Preference(props: {
  icon: ImageAsset; label: string; detail: string; color: string; bg: string; children: JSX.Element;
}) {
  return (
    <View style={{ ...row, gap: 13, minHeight: 86, borderBottomWidth: 1, borderColor: line }}>
      <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: props.bg, alignItems: "center", justifyContent: "center" }}>
        <Image src={props.icon} style={{ width: 20, height: 20, tintColor: props.color }} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
        <Text style={{ fontSize: 15, fontWeight: 600, color: ink }}>{props.label}</Text>
        <Text style={{ fontSize: 13, color: muted, numberOfLines: 2, textOverflow: "ellipsis" }}>{props.detail}</Text>
      </View>
      {props.children}
    </View>
  );
}

export function Setup(props: { client: Client; setup: (page: Page, create?: boolean) => void }) {
  const c = props.client;
  const width = signal(1060);
  const small = computed(() => width() < 950);
  const servers = () => c.profile().proxies;
  const rules = () => c.profile().rules;
  const enabled = () => rules().filter(rule => rule.enabled);
  const rulesLabel = computed(() => c.ready() ? "检查分流规则" : rules().length ? "查看分流规则" :
    servers().length ? "配置分流规则" : "仅设直连或阻断");
  return (
    <View style={{ flex: 1, flexDirection: "row" }} onLayout={e => width.set(e.bounds.size.width)}>
      <View style={{ backgroundColor: "#F4F5FB", justifyContent: "center", width: "34%", maxWidth: 420,
        borderRightWidth: 1, borderColor: line, paddingBottom: 20 }}>
        <PowerSwitch client={c} small={small()} />
      </View>
      <Scroll style={{ flex: 1 }} contentStyle={{ flexGrow: 1, justifyContent: "center",
        paddingHorizontal: small() ? 26 : 49, paddingVertical: 16 }}>
        <View style={{ width: "100%", maxWidth: 700, alignSelf: "center", paddingBottom: 14 }}>
          <If when={!c.loadError} else={
            <View style={{ gap: 16, alignItems: "flex-start" }}>
              <Text style={{ color: ink, fontSize: 16, fontWeight: 600 }}>配置暂不可用</Text>
              <Text style={{ color: muted, fontSize: 14 }}>请检查当前 Windows 账户和配置文件。原有内容已保留。</Text>
              <Action label="查看运行日志" onPress={() => props.setup("logs")} />
            </View>
          }>
            <View style={{ ...row, marginBottom: 14 }}>
              <Text style={{ color: ink, fontSize: 19, fontWeight: 600 }}>连接配置</Text>
            </View>
            <Preference icon={serversIcon} color="#5257CE" bg="#EEEDFF" label="代理服务器"
              detail={servers().length ? servers().map(s => s.name).join("、") :
                rules().length ? "直连和阻断规则无需代理服务器" : "尚未配置代理"}>
              <If when={!!servers().length || !!rules().length} else={
                <Action primary icon={plus} label="添加代理服务器" onPress={() => props.setup("servers", true)} />}>
                <Action compact link label="管理代理" onPress={() => props.setup("servers")} />
              </If>
            </Preference>
            <Preference icon={rulesIcon} color="#2367AE" bg="#E5F1FF" label="分流规则"
              detail={c.ready() ? enabled().map(r => r.name).join("、") : rules().length ?
                "所有规则均已停用，请至少启用一条" : "按应用、地址和端口分流"}>
              <Action primary={!!servers().length && !c.ready()} compact={!servers().length || c.ready()} link
                label={rulesLabel()} onPress={() => props.setup("rules", !rules().length)} />
            </Preference>
            <Preference icon={network} color="#16756D" bg="#DFF4EE" label="默认处理" detail="未命中任何规则时">
              <Text style={{ fontSize: 14, fontWeight: 500, color: muted, marginRight: 8 }}>直连</Text>
            </Preference>
          </If>
        </View>
      </Scroll>
    </View>
  );
}
