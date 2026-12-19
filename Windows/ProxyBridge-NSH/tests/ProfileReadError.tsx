import { mount } from "nsh";
import { createClient } from "../ui/client";
import { Shell } from "../ui/Shell";

function ProfileReadError() {
  const client = createClient({
    load: () => JSON.stringify({ error: "配置文件已损坏，或当前 Windows 账户无法解密" }),
    save: () => "配置不可用",
    start: () => "测试不启动服务",
    command: () => "没有活动会话",
    poll: () => JSON.stringify({ phase: "idle", events: [] }),
  });
  return <Shell client={client} quit={() => {}} />;
}

mount(ProfileReadError);
