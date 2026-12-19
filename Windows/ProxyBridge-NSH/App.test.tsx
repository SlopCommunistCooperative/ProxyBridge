import { expect, open, test } from "nsh/test";

const size = { width: 1120, height: 710 };

test("launches offline with the native module and changes pages without starting the service", async () => {
  const app = await open("./App.tsx", size);
  expect(app.texts()).toContain("未启动");
  expect(app.shows("解压版需以管理员身份运行才能代理")).toBe(false);
  await app.press("label:代理服务器");
  expect(app.texts()).toContain("新增代理");
  await app.press("label:分流规则");
  expect(app.texts()).toContain("新增规则");
  await app.press("label:运行日志");
  expect(app.texts()).toContain("暂无日志");
  await app.press("label:实时连接");
  expect(app.texts()).toContain("活跃连接");
});

test("keeps the applied profile and flow labels while editing a draft", async () => {
  const app = await open("./tests/SessionApp.tsx", size);
  await app.press("启动代理");
  expect(app.texts()).toContain("运行中");
  expect(app.texts()).toContain("browser.exe");
  expect(app.texts()).toContain("2.0 KB");
  await app.type("label:搜索进程、地址或端口", "nomatch");
  expect(app.texts()).toContain("没有匹配的连接");
  await app.clear("label:搜索进程、地址或端口");
  await app.press("label:代理服务器");
  await app.press("编辑代理 Alpha");
  await app.clear("label:代理名称");
  await app.type("label:代理名称", "Beta");
  await app.press("保存");
  expect(app.texts()).toContain("配置已保存，停止并重新启动代理后生效。");
  await app.press("label:实时连接");
  expect(app.texts()).toContain("Alpha");
  await app.press("暂停代理");
  expect(app.texts()).toContain("已暂停");
  await app.press("恢复代理");
  await app.press("停止代理");
  expect(app.texts()).toContain("未启动");
  await app.press("启动代理");
  expect(app.texts()).toContain("Beta");
  await app.press("label:运行日志");
  expect(app.texts()).toContain("代理已暂停");
  await app.press("清空");
  expect(app.texts()).toContain("暂无日志");
});

test("close hides main window and keeps client alive", async () => {
  const app = await open("./App.tsx", { width: 1120, height: 710, platform: "windows" });
  const window = app.window("main");
  await window.pressClose();
  await app.wait(180);
  expect(window.state()?.visible).toBe(false);
});

test("an immediate second start failure clears the session and updates the reason", async () => {
  const app = await open("./tests/RetryApp.tsx");
  await app.press("启动代理");
  expect(app.texts()).toContain("拒绝连接 1");
  await app.press("启动代理");
  expect(app.texts()).toContain("拒绝连接 2");
  expect(app.texts()).toContain("可以退出");
});

const small = { width: 800, height: 540 };

test("selects a route, shows the applied path and clears a filter in a small window", async () => {
  const app = await open("./tests/SessionApp.tsx", small);
  await app.press("启动代理");
  const entry = "example.com:443";
  await app.press(entry);
  expect(app.texts()).toContain("browser.exe  →  Web  →  Alpha  →  example.com:443");
  expect(app.layout("关闭详情")?.clipped).toBe(false);
  expect(app.layout("停止代理")?.clipped).toBe(false);
  await app.press("关闭详情");
  expect(app.shows("连接路径")).toBe(false);
  await app.type("label:搜索进程、地址或端口", "abc.no.match");
  await app.press("清除搜索");
  expect(app.shows(entry)).toBe(true);
  await app.press("[2001:db8::7]:8443");
  expect(app.texts()).toContain("browser.exe  →  Web  →  Alpha  →  [2001:db8::7]:8443");
});

test("guards the draft on navigation and binds save and new only in the editor", async () => {
  const app = await open("./tests/SessionApp.tsx", small);
  await app.keyboard.press("ctrl+2");
  await app.keyboard.press("ctrl+n");
  await app.type("label:代理名称", "Keep");
  expect(app.enabled("启动代理")).toBe(false);
  app.onDialog(() => "继续编辑");
  await app.press("label:分流规则");
  expect(app.value("label:代理名称")).toBe("Keep");
  await app.type("label:服务器地址", "localhost");
  await app.type("label:端口", "3128");
  await app.keyboard.press("ctrl+s");
  expect(app.texts()).toContain("Keep");
  expect(app.enabled("启动代理")).toBe(true);
  await app.press("编辑代理 Keep");
  await app.type("label:代理名称", "Extra");
  app.onDialog(() => "放弃修改");
  await app.keyboard.press("ctrl+3");
  expect(app.texts()).toContain("新增规则");
  await app.press("label:代理服务器");
  expect(app.texts()).toContain("Keep");
});

test("shows both pause and pending notices and recovers cleared log lines", async () => {
  const app = await open("./tests/SessionApp.tsx", small);
  await app.press("启动代理");
  await app.press("暂停代理");
  await app.press("label:分流规则");
  await app.press("启用规则 Web");
  expect(app.texts()).toContain("代理已暂停，新连接将直连。");
  expect(app.texts()).toContain("配置已保存，停止并重新启动代理后生效。");
  await app.keyboard.press("ctrl+4");
  await app.press("清空");
  expect(app.layout("撤销清空")?.clipped).toBe(false);
  await app.press("撤销清空");
  expect(app.texts()).toContain("代理已暂停");
  await app.press("停止代理");
  await app.press("label:实时连接");
  expect(app.texts()).toContain("所有规则均已停用，请至少启用一条");
  expect(app.enabled("启动代理")).toBe(false);
  await app.press("查看分流规则");
  expect(app.texts()).toContain("Web");
});

test("keeps onboarding and direct routing usable at the minimum window size", async () => {
  const app = await open("./tests/SetupApp.tsx", small);
  expect(app.layout("解压版需以管理员身份运行才能代理")?.clipped).toBe(false);
  expect(app.layout("添加代理服务器")?.clipped).toBe(false);
  expect(app.layout("仅设直连或阻断")?.clipped).toBe(false);
  await app.press("仅设直连或阻断");
  expect(app.layout("启用规则")?.clipped).toBe(false);
  expect(app.layout("UDP")?.clipped).toBe(false);
  await app.type("label:规则名称", "Local");
  await app.type("label:进程名", "client.exe");
  expect(app.layout("保存")?.clipped).toBe(false);
  await app.keyboard.press("ctrl+s");
  expect(app.texts()).toContain("准备就绪");
  expect(app.texts()).toContain("直连和阻断规则无需代理服务器");
  await app.press("启动代理");
  expect(app.texts()).toContain("测试不启动服务");
  expect(app.layout("检查分流规则")?.clipped).toBe(false);
});

test("Escape protects changes and an explicit discard returns to setup", async () => {
  const app = await open("./tests/SetupApp.tsx", small);
  await app.press("添加代理服务器");
  await app.type("label:代理名称", "Unfinished");
  app.onDialog(() => "继续编辑");
  await app.keyboard.press("escape");
  expect(app.value("label:代理名称")).toBe("Unfinished");
  app.onDialog(() => "放弃修改");
  await app.keyboard.press("escape");
  expect(app.texts()).toContain("尚未配置代理");
});

test("does not describe unknown identifiers as a default route", async () => {
  const app = await open("./tests/SessionApp.tsx", small);
  await app.press("启动代理");
  await app.type("label:搜索进程、地址或端口", "long-subdomain");
  expect(app.texts()).toContain("未识别规则");
  expect(app.texts()).toContain("未识别代理");
  expect(app.texts()).toContain("当前快照累计传输量（最多 400 条）");
});

test("a profile read error leaves a diagnostic and does not enable starting", async () => {
  const app = await open("./tests/ProfileReadError.tsx", small);
  expect(app.texts()).toContain("无法读取配置");
  expect(app.enabled("启动代理")).toBe(false);
  await app.press("查看运行日志");
  expect(app.texts()).toContain("无法读取本地配置。请确认当前 Windows 账户拥有配置文件的访问和解密权限。");
});

test("sorts by byte count, follows a selected connection and handles keyboard navigation", async () => {
  const app = await open("./tests/SessionApp.tsx", size);
  await app.press("启动代理");
  await app.press("example.com:443");
  await app.keyboard.press("down");
  const route = "browser.exe  →  Web  →  Alpha  →  downloads.example.org:443";
  expect(app.texts()).toContain(route);
  await app.press("下载");
  expect(app.texts().indexOf("images.example.com:443")).toBeLessThan(app.texts().indexOf("downloads.example.org:443"));
  expect(app.texts()).toContain(route);
  await app.press("下载");
  expect(app.texts().indexOf("downloads.example.org:443")).toBeLessThan(app.texts().indexOf("images.example.com:443"));
  expect(app.texts()).toContain(route);
  await app.press("label:筛选UDP");
  expect(app.texts()).toContain("匹配 1 / 6");
  expect(app.shows("连接路径")).toBe(false);
  await app.press("重置筛选");
  expect(app.texts()).toContain("共 6 条");
});

test("offers commands for the clicked connection without changing the clipboard", async () => {
  const app = await open("./tests/SessionApp.tsx", { ...size, platform: "windows" });
  await app.press("启动代理");
  await app.rightClick("example.com:443");
  expect(app.menu()?.map(entry => entry.label)).toContain("复制目标地址");
  expect(app.menu()?.map(entry => entry.label)).toContain("复制连接路径");
  await app.closeMenu();
  expect(app.texts()).toContain("browser.exe  →  Web  →  Alpha  →  example.com:443");
});

test("exposes desktop commands in the title bar and keeps tabs stationary", async () => {
  const app = await open("./App.tsx", { ...small, platform: "windows" });
  const position = app.layout("label:分流规则")?.x;
  expect(app.layout("label:分流规则")?.clipped).toBe(false);
  await app.press("label:运行日志");
  expect(app.layout("label:分流规则")?.x).toBe(position);
  expect(app.layout("更多操作")?.clipped).toBe(false);
  await app.press("更多操作");
  expect(app.menu()?.map(entry => entry.label)).toContain("退出客户端");
  expect(app.menu()?.map(entry => entry.label)).toContain("键盘快捷键");
  await app.chooseMenuItem("隐藏到托盘");
  await app.wait(160);
  expect(app.window("main").state()?.visible).toBe(false);
});

test("the hide shortcut works independently of the menu", async () => {
  const app = await open("./App.tsx", { ...size, platform: "windows" });
  await app.keyboard.press("ctrl+shift+h");
  await app.wait(160);
  expect(app.window("main").state()?.visible).toBe(false);
});
