import { mount } from "nsh";
import { createClient } from "../ui/client";
import { Shell } from "../ui/Shell";

function SetupApp() {
  const client = createClient({
    load: () => JSON.stringify({ portable: true, profile: { proxies: [], rules: [] } }),
    save: () => "",
    start: () => "测试不启动服务",
    command: () => "没有活动会话",
    poll: () => JSON.stringify({ phase: "idle", events: [] }),
  });
  return <Shell client={client} quit={() => {}} />;
}

mount(SetupApp);
