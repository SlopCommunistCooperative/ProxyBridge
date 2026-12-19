import { cleanup, effect, mount, signal } from "nsh";
import { Application, currentWindow, isAvailable, Tray, Window } from "nsh/desktop";
import { Bridge } from "proxybridge-nsh-native";
import { createClient, statuses } from "./ui/client";
import { leaveDraft } from "./ui/draft";
import { Shell } from "./ui/Shell";
import tray from "./assets/bridge.svg";

function App() {
  const native = new Bridge();
  const client = createClient(native);
  const win = currentWindow();
  const quitting = signal(false);
  const quit = () => leaveDraft(client.dirty(), () => quitting.set(true));
  cleanup(() => native.dispose());

  effect(() => {
    const phase = client.phase();
    if (phase === "idle" || phase === "failed") return;
    const timer = setInterval(() => {
      const window = win.state();
      client.poll(client.page() === "connections" && !!window?.visible && !window.minimized);
    }, 250);
    return () => clearInterval(timer);
  });

  if (isAvailable) {
    win.on("closePress", () => win.hide());
    Application.on("reopen", () => win.focus());
    Application.on("quitRequest", quit);
    effect(() => {
      if (!quitting()) return;
      if (client.busy()) return;
      if (client.active()) client.act("stop");
      else Application.quit();
    });
    effect(() => {
      const phase = client.phase();
      const running = phase === "running";
      const canStop = running || phase === "paused";
      Tray.set({
        icon: tray,
        tooltip: "ProxyBridge · " + statuses[phase],
        onClick: () => win.focus(),
        menu: [
          { label: "显示主窗口", onSelect: () => win.focus() },
          { label: canStop ? running ? "暂停代理" : "恢复代理" : "启动代理",
            disabled: client.busy() || (!canStop && (!client.ready() || client.dirty())),
            onSelect: () => client.act(canStop ? running ? "pause" : "resume" : "start") },
          { label: "停止代理", disabled: !canStop, onSelect: () => client.act("stop") },
          { type: "separator" },
          { label: "退出客户端", onSelect: quit },
        ],
      });
    });
    cleanup(() => Tray.set(null));
  }
  return <Shell client={client} quit={quit} hide={() => win.hide()} />;
}

mount(() => (
  <Window id="main" title="ProxyBridge NSH" titleBar={{ style: "hidden", height: 60, controls: "system" }}
    defaultSize={{ width: 1060, height: 660 }}
    minSize={{ width: 800, height: 540 }} closeOnPress={false}>{App}</Window>
));
