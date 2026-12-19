import { open, expect, test } from "nsh/test";

test("saves a new proxy and rule from the main window", async () => {
  const size = { width: 1120, height: 710 };
  const app = await open("../App.tsx", size);
  expect(app.texts()).toContain("尚未配置代理");
  await app.screenshot(".nsh/first-run.png");
  await app.press("添加代理服务器");
  expect(app.texts()).toContain("新增代理");
  await app.type("label:代理名称", "LocalTest");
  await app.type("label:服务器地址", "127.0.0.1");
  await app.type("label:端口", "1080");
  await app.type("label:密码", "Example-Only-5942");
  await app.press("保存");
  expect(app.texts()).toContain("LocalTest");
  await app.press("配置分流规则");
  expect(app.texts()).toContain("新增规则");
  await app.type("label:规则名称", "Browser");
  await app.type("label:进程名", "sample-test.exe");
  await app.press("保存");
  expect(app.texts()).toContain("准备就绪");
  await app.press("检查分流规则");
  expect(app.texts()).toContain("Browser");
  await app.screenshot(".nsh/profile-example.png");
});
test("opens the saved profile in a fresh Windows host", async () => {
  const size = { width: 1120, height: 710 };
  const other = await open("../App.tsx", size);
  expect(other.texts()).toContain("准备就绪");
  await other.press("label:分流规则");
  expect(other.texts()).toContain("Browser");
  expect(other.texts()).toContain("LocalTest");
  expect(other.texts()).toContain("未启动");
});
