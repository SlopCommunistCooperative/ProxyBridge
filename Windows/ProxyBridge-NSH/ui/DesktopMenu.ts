import { keymap } from "nsh";
import { AlertDialog } from "nsh/base";
import { isAvailable, Menu } from "nsh/desktop";
import type { Client, Page } from "./client";

export const pages: { id: Page; label: string; short: string }[] = [
  { id: "connections", label: "实时连接", short: "连接" },
  { id: "servers", label: "代理服务器", short: "代理" },
  { id: "rules", label: "分流规则", short: "规则" },
  { id: "logs", label: "运行日志", short: "日志" },
];

function showInfo(title: string, description: string) {
  return AlertDialog.show({ title, description, closeOnEscape: true, actions: [{ id: "ok", label: "确定" }] });
}

function shortcuts() {
  return showInfo("键盘快捷键",
    "Ctrl+1 至 Ctrl+4    切换视图\nCtrl+N    新增代理或规则\nCtrl+S    保存编辑\nCtrl+F    查找连接或日志\nEsc    返回或收起详情\nCtrl+Shift+H    隐藏到托盘\nCtrl+Shift+Q    退出客户端");
}

export function desktopMenu(c: Client, hide: (() => void) | undefined, quit: () => void) {
  keymap.bind("f1", shortcuts);
  if (hide) {
    keymap.bind("ctrl+shift+h", hide);
    keymap.bind("ctrl+shift+q", quit);
  }

  return () => {
    if (!isAvailable) return;
    const running = c.phase() === "running";
    const paused = c.phase() === "paused";
    return Menu.popup([
      { label: running ? "暂停代理" : paused ? "恢复代理" : "启动代理",
        disabled: c.busy() || (!c.active() && (!c.ready() || c.dirty())),
        onSelect: () => c.act(running ? "pause" : paused ? "resume" : "start") },
      { label: "停止代理", disabled: !running && !paused, onSelect: () => c.act("stop") },
      { type: "separator" },
      { label: "键盘快捷键", shortcut: "f1", onSelect: shortcuts },
      { label: "关于 ProxyBridge", onSelect: () => showInfo("ProxyBridge NSH 0.5.0",
        "Windows x64 · NSH 0.10.1\n" + (c.portable ? "解压版 · 随应用启动引擎" : "安装版 · 独立 Windows 服务") + "\n关闭窗口后驻留在系统托盘。") },
      { type: "separator" },
      { label: "隐藏到托盘", shortcut: "ctrl+shift+h", disabled: !hide, onSelect: hide },
      { label: "退出客户端", shortcut: "ctrl+shift+q", onSelect: quit },
    ]);
  };
}
