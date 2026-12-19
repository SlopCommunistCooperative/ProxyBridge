import { mount, signal, Text, View } from "nsh";
import { Servers, Rules } from "../Editors";
import type { Profile } from "../../model";

function EditorApp() {
  const profile = signal<Profile>({ proxies: [], rules: [] });
  const servers = signal(true);
  let failNextSave = false;
  function save(value: Profile) {
    if (failNextSave) {
      failNextSave = false;
      return "无法写入配置";
    }
    profile.set(value);
    return "";
  }
  return (
    <View style={{ flex: 1, padding: 16, gap: 8, backgroundColor: "#F6F8FB" }}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Text onPress={() => servers.set(true)}>服务器页</Text>
        <Text onPress={() => servers.set(false)}>规则页</Text>
        <Text onPress={() => { failNextSave = true; }}>模拟写入失败</Text>
      </View>
      <If when={servers()} else={<Rules profile={profile} save={save} />}>
        <Servers profile={profile} save={save} />
      </If>
    </View>
  );
}

mount(EditorApp);
