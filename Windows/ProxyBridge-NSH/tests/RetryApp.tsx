import { mount, Text, View } from "nsh";
import { createClient } from "../ui/client";
import type { Profile } from "../ui/model";

const profile: Profile = {
  proxies: [],
  rules: [{ id: 1, name: "Local", process: "sample.exe", hosts: "*", ports: "*",
    action: "DIRECT", proxyId: null, enabled: true, protocol: "TCP" }],
};

function RetryApp() {
  let attempts = 0;
  const client = createClient({
    load: () => JSON.stringify({ profile }),
    save: () => "",
    start: () => { attempts++; return ""; },
    command: () => "没有活动会话",
    poll: () => JSON.stringify({ phase: "failed", error: "拒绝连接 " + attempts, events: [] }),
  });
  return (
    <View>
      <Text onPress={() => client.act("start")}>启动代理</Text>
      <Text>{client.error()}</Text>
      <Text>{client.active() ? "需要停止" : "可以退出"}</Text>
    </View>
  );
}

mount(RetryApp);
