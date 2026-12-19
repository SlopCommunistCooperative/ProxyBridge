import { expect, open, test, type App } from "nsh/test";

const viewport = { width: 782, height: 550 };

async function addServer(app: App, name: string) {
  await app.press("新增代理");
  await app.type("label:代理名称", name);
  await app.type("label:服务器地址", "127.0.0.1");
  await app.type("label:端口", "1080");
  await app.press("保存");
}

async function beginRule(app: App, name: string) {
  await app.press("新增规则");
  await app.type("label:规则名称", name);
  await app.type("label:进程名", "browser.exe");
}

test("validates a proxy before saving and supports cancelling an edit", async () => {
  const app = await open("./EditorApp.tsx", viewport);
  await app.press("新增代理");
  await app.type("label:代理名称", "Alpha");
  await app.type("label:服务器地址", "127.0.0.1");
  await app.type("label:端口", "99999");
  await app.press("保存");
  expect(app.texts()).toContain("端口必须是 1 至 65535 的整数。");
  await app.clear("label:端口");
  await app.type("label:端口", "8080");
  await app.press("HTTP");
  await app.press("保存");
  expect(app.texts()).toContain("127.0.0.1:8080");
  expect(app.texts()).toContain("HTTP");
  await app.press("编辑代理 Alpha");
  await app.clear("label:代理名称");
  await app.type("label:代理名称", "Different");
  await app.press("取消");
  expect(app.texts()).toContain("Alpha");
});

test("protects referenced proxies and requires confirmation to delete", async () => {
  const app = await open("./EditorApp.tsx", viewport);
  await addServer(app, "Alpha");
  await app.press("规则页");
  await beginRule(app, "Web");
  await app.press("保存");
  expect(app.texts()).toContain("所有端口");
  await app.press("服务器页");
  await app.press("删除代理 Alpha");
  expect(app.texts()).toContain("无法删除“Alpha”。请先修改引用它的分流规则“Web”。");
  await app.press("规则页");
  await app.press("编辑规则 Web");
  await app.press("直连");
  await app.press("保存");
  expect(app.texts()).toContain("直连");
  await app.press("服务器页");
  app.onDialog(() => "取消");
  await app.press("删除代理 Alpha");
  expect(app.texts()).toContain("Alpha");
  app.onDialog(() => "确认删除");
  await app.press("删除代理 Alpha");
  expect(app.texts()).toContain("暂无代理服务器");
});

test("changes rule priority and enabled state", async () => {
  const app = await open("./EditorApp.tsx", viewport);
  await app.press("规则页");
  await beginRule(app, "One");
  await app.press("直连");
  await app.press("保存");
  await beginRule(app, "Two");
  await app.press("阻断");
  await app.press("UDP");
  await app.press("保存");
  expect(app.texts().indexOf("One")).toBeLessThan(app.texts().indexOf("Two"));
  await app.press("上移 Two");
  expect(app.texts().indexOf("Two")).toBeLessThan(app.texts().indexOf("One"));
  expect(app.enabled("上移 Two")).toBe(false);
  await app.press("启用规则 Two");
  expect(app.accessibility("启用规则 Two")?.checked).toBe("false");
});

test("selects the intended server and limits HTTP proxying to TCP", async () => {
  const app = await open("./EditorApp.tsx", viewport);
  await addServer(app, "Alpha");
  await addServer(app, "Beta");
  await app.press("编辑代理 Beta");
  await app.press("HTTP");
  await app.press("保存");
  await app.press("规则页");
  await beginRule(app, "Browser");
  await app.press("选择代理");
  await app.press("Beta");
  expect(app.shows("UDP")).toBe(false);
  expect(app.shows("HTTP 代理仅支持 TCP。")).toBe(true);
  await app.press("保存");
  expect(app.texts()).toContain("Beta");
  expect(app.texts()).toContain("TCP");
  app.onDialog(() => "确认删除");
  await app.press("删除规则 Browser");
  expect(app.texts()).toContain("暂无分流规则");
});

test("keeps a rejected draft for retry and never displays it as a saved edit", async () => {
  const app = await open("./EditorApp.tsx", viewport);
  await app.press("模拟写入失败");
  await addServer(app, "Alpha");
  expect(app.texts()).toContain("无法写入配置");
  expect(app.value("label:代理名称")).toBe("Alpha");
  await app.press("保存");
  await app.press("编辑代理 Alpha");
  await app.type("label:代理名称", "2");
  await app.press("模拟写入失败");
  await app.press("保存");
  await app.press("取消");
  expect(app.texts()).toContain("Alpha");
  expect(app.shows("Alpha2")).toBe(false);
});
